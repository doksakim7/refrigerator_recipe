import { errorJson, json, rateLimited } from "@/lib/api";
import { checkDataRateLimit } from "@/lib/rateLimit";
import { getAuthedUser } from "@/lib/supabase/server";

/** 현재 로그인 상태와 프로필. 비로그인이면 user: null (401이 아님: 비로그인도 정상 상태) */
export async function GET(request: Request) {
  const limited = rateLimited(request, "data", checkDataRateLimit);
  if (limited) return limited;

  const auth = await getAuthedUser();
  if (!auth) return json({ user: null, profile: null });

  const { data, error } = await auth.supabase
    .from("profiles")
    .select("nickname, allergies, diet_tags, default_servings")
    .eq("user_id", auth.userId)
    .maybeSingle();
  if (error) {
    console.error("[me] 프로필 조회 실패", error.code);
    return errorJson("프로필을 불러오지 못했어요.", 502);
  }
  return json({ user: { email: auth.email }, profile: data });
}
