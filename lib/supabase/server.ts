import "server-only";

import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

// 인증은 모두 우리 서버를 거친다. 브라우저용 Supabase 클라이언트를 쓰지 않으므로
// 세션 쿠키를 HttpOnly로 둬서 자바스크립트(XSS)로 토큰을 읽을 수 없게 한다.
export const AUTH_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

function env(name: "SUPABASE_URL" | "SUPABASE_PUBLISHABLE_KEY" | "SUPABASE_SERVICE_ROLE_KEY") {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 환경변수가 없어요.`);
  return value;
}

/** 쿠키 읽기·쓰기 방식만 받아서 사용자 세션용 클라이언트를 만든다 (Route Handler·Proxy 공용) */
export function createUserClient(cookieStore: {
  getAll: () => { name: string; value: string }[];
  setAll: (list: { name: string; value: string; options: Record<string, unknown> }[]) => void;
}): SupabaseClient {
  return createServerClient(env("SUPABASE_URL"), env("SUPABASE_PUBLISHABLE_KEY"), {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll: cookieStore.getAll,
      setAll: (list) =>
        cookieStore.setAll(list.map((c) => ({ ...c, options: { ...c.options, ...AUTH_COOKIE_OPTIONS } }))),
    },
  });
}

/**
 * Route Handler용 사용자 클라이언트.
 * publishable 키 + 사용자 토큰으로 DB에 접근하므로 RLS가 그대로 적용된다.
 */
export async function supabaseForRequest(): Promise<SupabaseClient> {
  const store = await cookies();
  return createUserClient({
    getAll: () => store.getAll(),
    setAll: (list) => {
      for (const { name, value, options } of list) store.set(name, value, options);
    },
  });
}

export interface AuthedUser {
  supabase: SupabaseClient;
  userId: string;
  email: string | null;
}

/**
 * 로그인한 사용자를 확인한다. getClaims()는 토큰 서명을 검증하고, 만료됐으면 갱신한다.
 * (getSession()은 서명을 검증하지 않으므로 서버에서 신뢰하지 않는다)
 */
export async function getAuthedUser(): Promise<AuthedUser | null> {
  const supabase = await supabaseForRequest();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || typeof sub !== "string") return null;
  const email = typeof data?.claims?.email === "string" ? data.claims.email : null;
  return { supabase, userId: sub, email };
}

/**
 * 관리자 클라이언트 (RLS 우회). 계정 삭제처럼 사용자 권한으로 할 수 없는 일에만 쓴다.
 * secret 키는 서버 환경변수에만 있고 브라우저로 보내지 않는다.
 */
export function supabaseAdmin(): SupabaseClient {
  return createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
