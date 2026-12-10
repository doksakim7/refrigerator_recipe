import { crossSiteBlocked, errorJson, json, limitedBy, rateLimited, readJson } from "@/lib/api";
import { parseCredentials } from "@/lib/profile";
import { checkAuthRateLimit, checkEmailRateLimit } from "@/lib/rateLimit";
import { authErrorMessage } from "@/lib/supabase/authErrors";
import { supabaseForRequest } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const blocked = crossSiteBlocked(request) ?? rateLimited(request, "auth", checkAuthRateLimit, { trustedOnly: true });
  if (blocked) return blocked;

  const read = await readJson(request, 4 * 1024);
  if (!read.ok) return read.response;
  const input = parseCredentials(read.body, "login");
  if (typeof input === "string") return errorJson(input, 400);
  const emailLimited = limitedBy(`email:${input.email}`, checkEmailRateLimit);
  if (emailLimited) return emailLimited;

  const supabase = await supabaseForRequest();
  const { error } = await supabase.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });
  if (error) {
    const { message, status } = authErrorMessage(error);
    return errorJson(message, status);
  }
  return json({ ok: true }); // 세션은 HttpOnly 쿠키로만 전달된다
}
