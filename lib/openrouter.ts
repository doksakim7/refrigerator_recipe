// OpenRouter 공통 호출 (서버 전용: API 키를 다루므로 클라이언트 컴포넌트에서 import하면 빌드 오류)
import "server-only";

/** 사용자에게 보여줄 수 있는 오류 (키나 내부 응답·설정 정보는 담지 않는다) */
export class AiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export const timeoutError = () =>
  new AiError("AI 응답이 너무 오래 걸려요. 잠시 후 다시 시도해 주세요.", 504);

/** 클라이언트가 요청을 취소함 (499: 비표준이지만 nginx 등에서 쓰는 "client closed request") */
export const cancelledError = () => new AiError("요청이 취소됐어요.", 499);

type ContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } };

/**
 * OpenRouter reasoning 파라미터 (https://openrouter.ai/docs/guides/best-practices/reasoning-tokens)
 * effort와 max_tokens 중 하나만 지정한다. 모델이 지원하지 않으면 무시될 수 있다.
 */
export type ReasoningConfig =
  | { effort: "high" | "medium" | "low" | "minimal" | "none"; exclude?: boolean }
  | { max_tokens: number; exclude?: boolean }
  | { enabled: boolean };

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string | ContentPart[];
}

function config() {
  const key = process.env.OPENROUTER_API_KEY;
  const base = process.env.OPENROUTER_BASE_URL;
  if (!key || !base) {
    // 어떤 설정이 빠졌는지는 서버 로그에만 남긴다
    console.error("[openrouter] OPENROUTER_API_KEY 또는 OPENROUTER_BASE_URL 환경변수가 없음");
    throw new AiError("서버 설정 문제로 지금은 처리할 수 없어요.", 500);
  }
  return { key, base: base.replace(/\/+$/, "") };
}

function isTimeout(err: unknown) {
  return err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
}

/**
 * chat/completions 1회 호출. 응답 텍스트(content)를 돌려주며, 비어 있으면 "".
 * 응답 헤더와 본문 읽기까지 timeoutMs 하나로 묶는다.
 */
export async function chatOnce(opts: {
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  timeoutMs: number;
  tag: string; // 로그 구분용
  reasoning?: ReasoningConfig;
  /** 클라이언트 연결이 끊기면 OpenRouter 호출도 멈추기 위한 신호 (request.signal) */
  cancel?: AbortSignal;
}): Promise<{ content: string; finishReason: string | null }> {
  const { key, base } = config();
  const timeout = AbortSignal.timeout(opts.timeoutMs);
  const signal = opts.cancel ? AbortSignal.any([timeout, opts.cancel]) : timeout;
  // 클라이언트가 취소한 경우는 타임아웃과 구분한다 (응답을 받을 사람이 없으므로 조용히 끝냄)
  const failFromAbort = (err: unknown) => {
    if (opts.cancel?.aborted) return cancelledError();
    if (isTimeout(err)) return timeoutError();
    return null;
  };

  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: opts.model,
        // nemotron 모델들은 추론 토큰을 먼저 쓰므로 넉넉히 잡는다 (작으면 content가 빈 문자열)
        max_tokens: opts.maxTokens,
        messages: opts.messages,
        ...(opts.reasoning ? { reasoning: opts.reasoning } : {}),
      }),
      signal,
    });
  } catch (err) {
    throw failFromAbort(err) ?? new AiError("AI 서버에 연결하지 못했어요.", 502);
  }

  if (res.status === 429) {
    throw new AiError("요청이 많아 잠시 쉬어야 해요. 잠시 후 다시 시도해 주세요.", 429);
  }
  if (!res.ok) {
    // 상태 코드만 기록 (응답 본문·헤더에 민감 정보가 섞일 수 있어 남기지 않음)
    console.error(`[${opts.tag}] OpenRouter HTTP ${res.status}`);
    throw new AiError("AI 서버에서 오류가 발생했어요. 다시 시도해 주세요.", 502);
  }

  let data: {
    choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  };
  try {
    data = await res.json();
  } catch (err) {
    const abortErr = failFromAbort(err);
    if (abortErr) throw abortErr;
    console.error(`[${opts.tag}] OpenRouter 응답 본문이 JSON이 아님`);
    return { content: "", finishReason: null }; // 빈 응답과 똑같이 재시도 대상으로 처리
  }
  const choice = data.choices?.[0];
  return {
    content: choice?.message?.content?.trim() ?? "",
    finishReason: choice?.finish_reason ?? null,
  };
}

/**
 * 마감 시간 안에서 최대 2회 시도한다. 재시도는 항상 retryMaxTokens로 한다.
 * - content가 비면 재시도 (추론 토큰이 한도를 다 쓴 경우)
 * - parse가 null을 돌려주면(파싱·검증 실패) 재시도 (응답이 max_tokens에서 잘린 경우도 포함)
 */
export async function chatWithRetry<T>(opts: {
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  retryMaxTokens: number;
  deadlineMs: number;
  minAttemptMs: number;
  tag: string;
  parse: (content: string) => T | null;
  failMessage: string;
  reasoning?: ReasoningConfig;
  cancel?: AbortSignal;
}): Promise<T> {
  const deadline = Date.now() + opts.deadlineMs;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < opts.minAttemptMs) throw timeoutError();
    const maxTokens = attempt === 1 ? opts.maxTokens : opts.retryMaxTokens;

    const started = Date.now();
    const { content, finishReason } = await chatOnce({
      model: opts.model,
      messages: opts.messages,
      maxTokens,
      timeoutMs: remaining,
      tag: opts.tag,
      reasoning: opts.reasoning,
      cancel: opts.cancel,
    });
    const sec = ((Date.now() - started) / 1000).toFixed(1);
    const info = `attempt ${attempt}, max_tokens ${maxTokens}, finish ${finishReason}, ${sec}s`;

    if (!content) {
      console.warn(`[${opts.tag}] 빈 응답 (${info})`);
      continue;
    }
    const parsed = opts.parse(content);
    if (parsed !== null) {
      console.info(`[${opts.tag}] 성공 (${info}, ${content.length}자)`);
      return parsed;
    }
    console.warn(`[${opts.tag}] 파싱·검증 실패 (${info})`);
  }
  throw new AiError(opts.failMessage, 502);
}
