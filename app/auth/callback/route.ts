import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/api";
import { safeNextPath } from "@/lib/profile";
import { supabaseForRequest } from "@/lib/supabase/server";

/**
 * 가입 확인 메일의 링크가 돌아오는 곳.
 * PKCE 방식이라 주소의 code를 가입 때 쿠키에 저장된 검증값과 함께 세션으로 바꾼다.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNextPath(url.searchParams.get("next"));
  const origin = appOrigin(request);

  if (code) {
    const supabase = await supabaseForRequest();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(`${next}${next.includes("?") ? "&" : "?"}confirmed=1`, origin));
    console.error("[auth/callback] 코드 교환 실패", error.code);
  }
  return NextResponse.redirect(new URL("/login?error=confirm", origin));
}
