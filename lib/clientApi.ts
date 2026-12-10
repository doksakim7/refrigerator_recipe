// 브라우저에서 우리 API를 부르는 얇은 도우미 (같은 출처 요청이라 Origin 헤더와 쿠키가 자동으로 붙는다)

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T & { error?: string };
}

export async function api<T = Record<string, unknown>>(
  url: string,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: init.method ?? "GET",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: init.signal,
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    return { ok: res.ok, status: res.status, data };
  } catch (err) {
    if (init.signal?.aborted) throw err;
    return {
      ok: false,
      status: 0,
      data: { error: "네트워크 연결을 확인해 주세요." } as T & { error?: string },
    };
  }
}
