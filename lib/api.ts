import "server-only";

import { clientIdFrom, type RateLimitResult } from "./rateLimit";

/** 사용자별 데이터가 담긴 응답은 어디에도 캐시되지 않게 한다 */
const NO_STORE = { "Cache-Control": "private, no-store" };

export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: NO_STORE });
}

export function errorJson(message: string, status: number) {
  return json({ error: message }, status);
}

export const unauthorized = () => errorJson("로그인이 필요해요.", 401);

/** 요청 제한 확인. 막혔으면 429 응답을, 통과하면 null을 돌려준다. */
export function rateLimited(
  request: Request,
  scope: string,
  check: (id: string) => RateLimitResult,
  opts: { trustedOnly?: boolean } = {},
): Response | null {
  const clientId = clientIdFrom(request.headers);
  // 클라이언트를 구분할 수 없으면("direct") 모든 사용자가 한 카운터를 나눠 쓰게 된다.
  // 로그인처럼 한 명이 다른 사람을 막을 수 있는 경로는 이 경우 클라이언트 제한을 건너뛴다.
  if (opts.trustedOnly && clientId === "direct") return null;
  return limitResponse(check(`${scope}:${clientId}`));
}

/** 클라이언트가 아닌 다른 기준(이메일·사용자 ID)으로 제한할 때 */
export function limitedBy(key: string, check: (id: string) => RateLimitResult): Response | null {
  return limitResponse(check(key));
}

function limitResponse(result: RateLimitResult): Response | null {
  if (result.ok) return null;
  return errorJson(
    result.scope === "global"
      ? "지금 요청이 몰려 있어요. 1분 뒤에 다시 시도해 주세요."
      : "요청이 너무 잦아요. 1분 뒤에 다시 시도해 주세요.",
    429,
  );
}

/**
 * 상태를 바꾸는 요청(POST·PUT·PATCH·DELETE)이 우리 사이트에서 왔는지 확인한다. (CSRF 방어)
 * SameSite=Lax 쿠키와 함께 이중으로 막는다. Origin이 없으면(오래된 클라이언트 등) 거부한다.
 */
export function crossSiteBlocked(request: Request): Response | null {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (origin && host) {
    try {
      if (new URL(origin).host === host) return null;
    } catch {
      // 잘못된 Origin → 아래에서 거부
    }
  }
  return errorJson("허용되지 않은 요청이에요.", 403);
}

/**
 * 메일 링크·리다이렉트에 쓰는 이 앱의 주소.
 * 배포 환경에서는 Host 헤더를 믿지 않고 APP_ORIGIN 환경변수만 쓴다. (Host를 위조해
 * 확인 메일의 링크를 다른 사이트로 바꾸는 것을 막기 위함)
 * 개발 중에 APP_ORIGIN이 없으면 접속한 주소를 쓴다.
 */
export function appOrigin(request: Request): string {
  const fixed = process.env.APP_ORIGIN?.replace(/\/+$/, "");
  if (fixed) return fixed;
  if (process.env.NODE_ENV === "production") {
    throw new Error("APP_ORIGIN 환경변수가 없어요. 배포 환경에서는 반드시 설정해야 해요.");
  }
  return requestOrigin(request);
}

/**
 * 브라우저가 실제로 접속한 주소의 origin. 개발 서버에서는 request.url의 호스트가
 * localhost로 바뀌어 들어오므로(127.0.0.1로 접속해도) Host 헤더를 기준으로 만든다.
 * 쿠키는 호스트별로 저장되므로, 리다이렉트 주소의 호스트가 달라지면 세션이 끊긴다.
 */
export function requestOrigin(request: Request): string {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const proto =
    process.env.TRUST_PROXY === "true"
      ? (request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? url.protocol.replace(":", ""))
      : url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

/** 크기를 먼저 확인한 뒤 JSON 본문을 읽는다. 실패하면 오류 응답을 돌려준다. */
export async function readJson(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  const length = Number(request.headers.get("content-length"));
  if (!Number.isFinite(length) || length <= 0) {
    return { ok: false, response: errorJson("요청 크기를 알 수 없어요.", 411) };
  }
  if (length > maxBytes) return { ok: false, response: errorJson("요청이 너무 커요.", 413) };
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return { ok: false, response: errorJson("요청 형식이 올바르지 않아요.", 400) };
  }
}
