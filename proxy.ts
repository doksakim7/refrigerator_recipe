import { NextResponse, type NextRequest } from "next/server";
import { createUserClient } from "@/lib/supabase/server";

/**
 * 로그인이 필요한 화면(프로필·내 레시피)만 지킨다.
 * - 세션 토큰이 만료됐으면 여기서 갱신해 쿠키를 새로 내려준다.
 * - 로그인하지 않았으면 /login?next=원래경로 로 보낸다.
 * 데이터 API는 각 Route Handler가 다시 인증을 확인하므로 Proxy에만 의존하지 않는다.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createUserClient({
    getAll: () => request.cookies.getAll(),
    setAll: (list) => {
      for (const { name, value } of list) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of list) response.cookies.set(name, value, options);
    },
  });

  // createUserClient와 getClaims 사이에 다른 코드를 넣지 않는다 (Supabase 가이드)
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`;
    const redirect = NextResponse.redirect(url);
    // 토큰 갱신이 실패하면 Supabase가 만료된 세션 쿠키를 지우라고 기록한다.
    // 새로 만든 리다이렉트 응답에도 그 쿠키 변경을 옮겨 담아야 망가진 쿠키가 남지 않는다.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/profile", "/my-recipes"],
};
