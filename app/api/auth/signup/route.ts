import { crossSiteBlocked, errorJson, json, limitedBy, rateLimited, readJson, appOrigin } from "@/lib/api";
import { parseCredentials } from "@/lib/profile";
import { checkAuthRateLimit, checkEmailRateLimit } from "@/lib/rateLimit";
import { authErrorMessage } from "@/lib/supabase/authErrors";
import { supabaseForRequest } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const blocked = crossSiteBlocked(request) ?? rateLimited(request, "auth", checkAuthRateLimit, { trustedOnly: true });
  if (blocked) return blocked;

  const read = await readJson(request, 4 * 1024);
  if (!read.ok) return read.response;
  const input = parseCredentials(read.body, "signup");
  if (typeof input === "string") return errorJson(input, 400);
  const emailLimited = limitedBy(`email:${input.email}`, checkEmailRateLimit);
  if (emailLimited) return emailLimited;

  const supabase = await supabaseForRequest();
  const { data, error } = await supabase.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      // 프로필 행은 DB 트리거(handle_new_user)가 이 닉네임으로 만든다
      data: { nickname: input.nickname },
      emailRedirectTo: `${appOrigin(request)}/auth/callback`,
    },
  });
  if (error) {
    const { message, status } = authErrorMessage(error);
    return errorJson(message, status);
  }
  // 이메일 인증이 켜져 있으면 세션 없이 사용자만 생성된다
  return json({ ok: true, needsConfirmation: !data.session });
}
