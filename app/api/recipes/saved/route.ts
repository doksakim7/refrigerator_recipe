import { createHash } from "node:crypto";
import { crossSiteBlocked, errorJson, json, rateLimited, readJson, unauthorized } from "@/lib/api";
import { PROFILE_LIMITS } from "@/lib/profile";
import { checkDataRateLimit } from "@/lib/rateLimit";
import { cleanNames, LIMITS, sanitizeSavedRecipe } from "@/lib/recipes";
import { getAuthedUser } from "@/lib/supabase/server";

const COLUMNS = "id, title, recipe, source_ingredients, note, created_at";
const MAX_QUERY = 30;

/** 내 저장 레시피 목록 (최신순). ?q= 로 제목 검색 */
export async function GET(request: Request) {
  const limited = rateLimited(request, "data", checkDataRateLimit);
  if (limited) return limited;
  const auth = await getAuthedUser();
  if (!auth) return unauthorized();

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, MAX_QUERY);
  // user_id 조건은 RLS가 이미 걸지만, 의도를 분명히 하고 인덱스를 타도록 직접도 건다
  let query = auth.supabase
    .from("saved_recipes")
    .select(COLUMNS)
    .eq("user_id", auth.userId)
    .order("created_at", { ascending: false })
    .limit(PROFILE_LIMITS.savedRecipes);
  if (q) {
    // LIKE 특수문자(% _ \)는 글자 그대로 찾도록 이스케이프
    query = query.ilike("title", `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  }
  const { data, error } = await query;
  if (error) {
    console.error("[saved] 목록 조회 실패", error.code);
    return errorJson("저장한 레시피를 불러오지 못했어요.", 502);
  }
  return json({ recipes: data });
}

/** 레시피 저장. 같은 내용(해시)이 이미 있으면 409와 기존 ID */
export async function POST(request: Request) {
  const blocked = crossSiteBlocked(request) ?? rateLimited(request, "data", checkDataRateLimit);
  if (blocked) return blocked;
  const auth = await getAuthedUser();
  if (!auth) return unauthorized();

  const read = await readJson(request, 32 * 1024);
  if (!read.ok) return read.response;
  const body = read.body as { recipe?: unknown; source_ingredients?: unknown } | null;
  const recipe = sanitizeSavedRecipe(body?.recipe);
  if (!recipe) return errorJson("저장할 레시피 형식이 올바르지 않아요.", 400);
  const source_ingredients = cleanNames(body?.source_ingredients, LIMITS.ingredients);

  // 정리된 레시피는 키 순서가 고정이므로 JSON 문자열의 해시로 "같은 제목·같은 내용"을 판별한다
  const content_hash = createHash("sha256").update(JSON.stringify(recipe)).digest("hex");

  const findExisting = () =>
    auth.supabase
      .from("saved_recipes")
      .select("id")
      .eq("user_id", auth.userId)
      .eq("content_hash", content_hash)
      .maybeSingle();
  const duplicate = (id: string) => json({ error: "이미 저장된 레시피예요.", id }, 409);

  const existing = await findExisting();
  if (existing.error) {
    console.error("[saved] 중복 확인 실패", existing.error.code);
    return errorJson("레시피를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.", 502);
  }
  if (existing.data) return duplicate(existing.data.id);

  // 개수를 세지 못하면 상한을 확인할 수 없으므로 저장하지 않는다
  // (동시 요청으로 상한을 몇 개 넘을 수는 있다: 앱 수준 상한이라 허용)
  const counted = await auth.supabase
    .from("saved_recipes")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.userId);
  if (counted.error || counted.count === null) {
    console.error("[saved] 개수 확인 실패", counted.error?.code);
    return errorJson("레시피를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.", 502);
  }
  if (counted.count >= PROFILE_LIMITS.savedRecipes) {
    return errorJson(`레시피는 ${PROFILE_LIMITS.savedRecipes}개까지 저장할 수 있어요. 안 쓰는 레시피를 지워 주세요.`, 409);
  }

  const { data, error } = await auth.supabase
    .from("saved_recipes")
    .insert({ user_id: auth.userId, title: recipe.title, recipe, source_ingredients, content_hash })
    .select(COLUMNS)
    .single();
  if (error) {
    if (error.code === "23505") {
      // 같은 레시피를 동시에 두 번 저장한 경우: 먼저 저장된 쪽의 ID를 알려준다
      const again = await findExisting();
      if (again.data) return duplicate(again.data.id);
      return errorJson("이미 저장된 레시피예요.", 409);
    }
    console.error("[saved] 저장 실패", error.code);
    return errorJson("레시피를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.", 502);
  }
  return json({ recipe: data }, 201);
}
