import { cookies } from "next/headers";
import { crossSiteBlocked, errorJson, json, limitedBy, rateLimited, readJson, unauthorized } from "@/lib/api";
import { ACCOUNT_DELETE_CONFIRM as CONFIRM_TEXT } from "@/lib/profile";
import { checkAccountDeleteRateLimit, checkAuthRateLimit } from "@/lib/rateLimit";
import { getAuthedUser, supabaseAdmin } from "@/lib/supabase/server";

/**
 * 계정 삭제. auth.users 행을 지우면 profiles·saved_recipes가 외래키(on delete cascade)로 함께 지워진다.
 * 사용자 권한으로는 auth.users를 지울 수 없어서 이 경로에서만 관리자 키를 쓴다.
 * 지우는 대상은 반드시 "검증된 세션의 사용자 ID"로만 정한다 (요청 본문의 ID를 쓰지 않음).
 */
export async function DELETE(request: Request) {
  const blocked = crossSiteBlocked(request) ?? rateLimited(request, "auth", checkAuthRateLimit, { trustedOnly: true });
  if (blocked) return blocked;
  const auth = await getAuthedUser();
  if (!auth) return unauthorized();
  const limited = limitedBy(`delete:${auth.userId}`, checkAccountDeleteRateLimit);
  if (limited) return limited;

  const read = await readJson(request, 1024);
  if (!read.ok) return read.response;
  if ((read.body as { confirm?: unknown })?.confirm !== CONFIRM_TEXT) {
    return errorJson(`확인 문구 "${CONFIRM_TEXT}"를 정확히 입력해 주세요.`, 400);
  }

  const { error } = await supabaseAdmin().auth.admin.deleteUser(auth.userId);
  if (error) {
    console.error("[account] 삭제 실패", error.code ?? error.status);
    return errorJson("계정을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.", 502);
  }

  // 사용자가 사라졌으므로 서버 로그아웃 호출 대신 세션 쿠키를 직접 지운다
  const store = await cookies();
  for (const c of store.getAll()) {
    if (c.name.startsWith("sb-")) store.delete(c.name);
  }
  console.info("[account] 계정과 관련 데이터를 삭제함");
  return json({ ok: true });
}
