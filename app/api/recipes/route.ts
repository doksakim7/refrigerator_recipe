import { AiError } from "@/lib/openrouter";
import { checkRateLimit, clientIdFrom } from "@/lib/rateLimit";
import { generateRecipes } from "@/lib/recipeGenerator";
import { parseRecipeRequest } from "@/lib/recipes";

const MAX_BODY_BYTES = 16 * 1024; // 재료·옵션 JSON이면 충분한 크기

function errorJson(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const limit = checkRateLimit(`recipes:${clientIdFrom(request.headers)}`);
  if (!limit.ok) {
    return errorJson(
      limit.scope === "global"
        ? "지금 요청이 몰려 있어요. 1분 뒤에 다시 시도해 주세요."
        : "요청이 너무 잦아요. 1분 뒤에 다시 시도해 주세요.",
      429,
    );
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isFinite(contentLength) || contentLength <= 0) {
    return errorJson("요청 크기를 알 수 없어요.", 411);
  }
  if (contentLength > MAX_BODY_BYTES) {
    return errorJson("요청이 너무 커요.", 413);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorJson("요청 형식이 올바르지 않아요.", 400);
  }

  const parsed = parseRecipeRequest(body);
  if (typeof parsed === "string") {
    return errorJson(parsed, 400);
  }

  try {
    const started = Date.now();
    const recipes = await generateRecipes(parsed, request.signal);
    return Response.json({ recipes, elapsed_ms: Date.now() - started });
  } catch (err) {
    if (err instanceof AiError) {
      if (err.status === 499) console.info("[recipes] 클라이언트가 요청을 취소해 AI 호출을 중단함");
      return errorJson(err.message, err.status);
    }
    console.error("[recipes] 예기치 않은 오류", err instanceof Error ? err.name : "unknown");
    return errorJson("알 수 없는 오류가 발생했어요.", 500);
  }
}
