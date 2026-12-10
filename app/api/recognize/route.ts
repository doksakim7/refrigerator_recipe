import { sniffImageType } from "@/lib/imageType";
import { AiError } from "@/lib/openrouter";
import { checkRateLimit, clientIdFrom } from "@/lib/rateLimit";
import { recognizeIngredients } from "@/lib/recognize";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 10 * 1024 * 1024; // 이미지 10MB
// multipart 경계·헤더 여유분을 더한 요청 본문 상한
const MAX_BODY_BYTES = MAX_BYTES + 512 * 1024;

function errorJson(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const limit = checkRateLimit(`recognize:${clientIdFrom(request.headers)}`);
  if (!limit.ok) {
    return errorJson(
      limit.scope === "global"
        ? "지금 요청이 몰려 있어요. 1분 뒤에 다시 시도해 주세요."
        : "요청이 너무 잦아요. 1분 뒤에 다시 시도해 주세요.",
      429,
    );
  }

  // 본문을 메모리에 읽기 전에 크기부터 확인한다
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isFinite(contentLength) || contentLength <= 0) {
    return errorJson("요청 크기를 알 수 없어요.", 411);
  }
  if (contentLength > MAX_BODY_BYTES) {
    return errorJson("이미지 크기는 10MB 이하여야 해요.", 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorJson("이미지를 읽지 못했어요.", 400);
  }

  const file = form.get("image");
  if (!(file instanceof File)) {
    return errorJson("이미지 파일이 필요해요.", 400);
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return errorJson("JPEG, PNG, WebP 이미지만 올릴 수 있어요.", 415);
  }
  if (file.size === 0) {
    return errorJson("빈 파일이에요. 다른 사진을 선택해 주세요.", 400);
  }
  if (file.size > MAX_BYTES) {
    return errorJson("이미지 크기는 10MB 이하여야 해요.", 413);
  }

  // 이미지는 메모리에서만 처리하고 디스크에 저장하지 않는다.
  const bytes = new Uint8Array(await file.arrayBuffer());
  // 선언된 MIME이 아니라 실제 바이트로 형식을 다시 확인한다
  const realType = sniffImageType(bytes);
  if (!realType) {
    return errorJson("이미지 파일이 아니거나 손상된 파일이에요.", 415);
  }
  const dataUrl = `data:${realType};base64,${Buffer.from(bytes).toString("base64")}`;

  try {
    const ingredients = await recognizeIngredients(dataUrl, request.signal);
    return Response.json({ ingredients });
  } catch (err) {
    if (err instanceof AiError) {
      if (err.status === 499) console.info("[recognize] 클라이언트가 요청을 취소해 AI 호출을 중단함");
      return errorJson(err.message, err.status);
    }
    console.error("[recognize] 예기치 않은 오류", err instanceof Error ? err.name : "unknown");
    return errorJson("알 수 없는 오류가 발생했어요.", 500);
  }
}
