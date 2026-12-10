import "server-only";

// 메모리 기반 요청 제한 (단일 서버 프로세스 기준, 재시작하면 초기화)
// - 클라이언트별 제한 + 서버 전체 제한을 함께 건다.
//   (클라이언트 식별자를 위조해도 전체 제한은 우회할 수 없음)
// - 추적하는 클라이언트 수에 상한을 둬서 메모리가 무한히 늘지 않게 한다.

const WINDOW_MS = 60_000;
const MAX_TRACKED_CLIENTS = 5_000;

export type RateLimitResult = { ok: true } | { ok: false; scope: "client" | "global" };

function prune(times: number[], now: number) {
  return times.filter((t) => now - t < WINDOW_MS);
}

/** 1분 창 기준 요청 제한기를 만든다. 제한기마다 카운터가 따로 있다. */
export function createRateLimiter(perClient: number, global: number) {
  const clients = new Map<string, number[]>();
  let globalHits: number[] = [];

  return function check(clientId: string): RateLimitResult {
    const now = Date.now();

    globalHits = prune(globalHits, now);
    if (globalHits.length >= global) return { ok: false, scope: "global" };

    const recent = prune(clients.get(clientId) ?? [], now);
    if (recent.length >= perClient) {
      clients.set(clientId, recent);
      return { ok: false, scope: "client" };
    }

    recent.push(now);
    globalHits.push(now);
    clients.delete(clientId); // 다시 넣어서 Map 순서를 "최근 사용" 순으로 유지
    clients.set(clientId, recent);

    // 상한을 넘으면 가장 오래 쓰지 않은 클라이언트부터 제거 (LRU)
    while (clients.size > MAX_TRACKED_CLIENTS) {
      const oldest = clients.keys().next().value;
      if (oldest === undefined) break;
      clients.delete(oldest);
    }
    return { ok: true };
  };
}

/** AI 호출: 클라이언트당 1분 10회, 서버 전체 1분 30회 (무료 모델 한도 보호) */
export const checkRateLimit = createRateLimiter(10, 30);

/**
 * 로그인·가입·계정 삭제 제한. 클라이언트(IP)를 구분할 수 있을 때만 의미가 있으므로
 * TRUST_PROXY=true일 때만 적용한다 (rateLimited의 trustedOnly). 클라이언트당 1분 20회.
 */
export const checkAuthRateLimit = createRateLimiter(20, 1_000);

/**
 * 이메일 단위 제한: 한 계정의 비밀번호 대입을 늦춘다. 이메일당 1분 5회.
 * IP를 구분할 수 없는 환경에서도 다른 사용자의 로그인은 막히지 않는다.
 */
export const checkEmailRateLimit = createRateLimiter(5, 1_000);

/** 계정 삭제: 사용자당 1분 3회 */
export const checkAccountDeleteRateLimit = createRateLimiter(3, 100);

/** 프로필·저장 레시피 등 일반 데이터 API: 클라이언트당 1분 60회, 전체 1분 600회 */
export const checkDataRateLimit = createRateLimiter(60, 600);

/**
 * 클라이언트 식별자.
 * X-Forwarded-For는 누구나 위조할 수 있으므로, 신뢰할 수 있는 리버스 프록시 뒤에서
 * 운영할 때(TRUST_PROXY=true)만 사용한다. 이때도 프록시가 마지막에 덧붙인 값(맨 끝)을 쓴다.
 * 그 외에는 모든 요청을 하나의 클라이언트로 보고 제한한다. (현재 127.0.0.1 전용 개발 서버)
 */
let warnedNoProxy = false;

export function clientIdFrom(headers: Headers): string {
  if (process.env.NODE_ENV === "production" && process.env.TRUST_PROXY !== "true" && !warnedNoProxy) {
    warnedNoProxy = true;
    console.warn("[rateLimit] TRUST_PROXY가 꺼져 있어 모든 요청을 한 클라이언트로 봐요. 프록시 뒤라면 TRUST_PROXY=true로 설정하세요.");
  }
  if (process.env.TRUST_PROXY === "true") {
    const hops = headers
      .get("x-forwarded-for")
      ?.split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const last = hops?.[hops.length - 1];
    if (last) return last;
  }
  return "direct";
}
