import { crossSiteBlocked, errorJson, json, rateLimited, readJson, unauthorized } from "@/lib/api";
import { cleanMultiline, PROFILE_LIMITS } from "@/lib/profile";
import { checkDataRateLimit } from "@/lib/rateLimit";
import { getAuthedUser } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Ctx = { params: Promise<{ id: string }> };

async function prepare(request: Request, ctx: Ctx) {
  const blocked = crossSiteBlocked(request) ?? rateLimited(request, "data", checkDataRateLimit);
  if (blocked) return { response: blocked };
  const auth = await getAuthedUser();
  if (!auth) return { response: unauthorized() };
  const { id } = await ctx.params;
  if (!UUID.test(id)) return { response: errorJson("레시피를 찾을 수 없어요.", 404) };
  return { auth, id };
}

/** 내 레시피가 아니면 RLS 때문에 0행이 되고, 없는 레시피와 똑같이 404로 답한다 (존재 여부도 숨김) */
function notFound(op: string) {
  console.warn(`[saved] ${op}: 대상 없음 또는 다른 사용자의 레시피 접근 시도`);
  return errorJson("레시피를 찾을 수 없어요.", 404);
}

export async function DELETE(request: Request, ctx: Ctx) {
  const p = await prepare(request, ctx);
  if (!p.auth) return p.response;
  const { data, error } = await p.auth.supabase.from("saved_recipes").delete().eq("id", p.id).select("id");
  if (error) {
    console.error("[saved] 삭제 실패", error.code);
    return errorJson("삭제하지 못했어요. 잠시 후 다시 시도해 주세요.", 502);
  }
  if (!data || data.length === 0) return notFound("삭제");
  return json({ ok: true });
}

/** 메모 수정 (레시피 내용 자체는 편집하지 않는다) */
export async function PATCH(request: Request, ctx: Ctx) {
  const p = await prepare(request, ctx);
  if (!p.auth) return p.response;
  const read = await readJson(request, 2 * 1024);
  if (!read.ok) return read.response;
  const raw = (read.body as { note?: unknown })?.note;
  if (raw !== null && typeof raw !== "string") return errorJson("메모 형식이 올바르지 않아요.", 400);
  const note = typeof raw === "string" ? cleanMultiline(raw, PROFILE_LIMITS.note + 1) : "";
  if (note.length > PROFILE_LIMITS.note) return errorJson(`메모는 ${PROFILE_LIMITS.note}자까지 쓸 수 있어요.`, 400);

  const { data, error } = await p.auth.supabase
    .from("saved_recipes")
    .update({ note: note || null })
    .eq("id", p.id)
    .select("id, note");
  if (error) {
    console.error("[saved] 메모 저장 실패", error.code);
    return errorJson("메모를 저장하지 못했어요.", 502);
  }
  if (!data || data.length === 0) return notFound("메모 수정");
  return json({ note: data[0].note });
}
