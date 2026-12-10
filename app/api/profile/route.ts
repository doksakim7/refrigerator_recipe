import { crossSiteBlocked, errorJson, json, rateLimited, readJson, unauthorized } from "@/lib/api";
import { parseProfileInput } from "@/lib/profile";
import { checkDataRateLimit } from "@/lib/rateLimit";
import { getAuthedUser } from "@/lib/supabase/server";

const COLUMNS = "nickname, allergies, diet_tags, default_servings";

export async function GET(request: Request) {
  const limited = rateLimited(request, "data", checkDataRateLimit);
  if (limited) return limited;
  const auth = await getAuthedUser();
  if (!auth) return unauthorized();

  const { data, error } = await auth.supabase.from("profiles").select(COLUMNS).eq("user_id", auth.userId).maybeSingle();
  if (error) {
    console.error("[profile] 조회 실패", error.code);
    return errorJson("프로필을 불러오지 못했어요.", 502);
  }
  return json({ profile: data });
}

export async function PUT(request: Request) {
  const blocked = crossSiteBlocked(request) ?? rateLimited(request, "data", checkDataRateLimit);
  if (blocked) return blocked;
  const auth = await getAuthedUser();
  if (!auth) return unauthorized();

  const read = await readJson(request, 4 * 1024);
  if (!read.ok) return read.response;
  const profile = parseProfileInput(read.body);
  if (typeof profile === "string") return errorJson(profile, 400);

  // upsert: 트리거가 만들지 못한 경우(트리거 도입 전 가입자 등)에도 프로필이 생기게 한다
  const { data, error } = await auth.supabase
    .from("profiles")
    .upsert({ user_id: auth.userId, ...profile })
    .select(COLUMNS)
    .single();
  if (error) {
    console.error("[profile] 저장 실패", error.code);
    return errorJson("프로필을 저장하지 못했어요.", 502);
  }
  return json({ profile: data });
}
