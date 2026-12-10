// 재료 타입·정규화·파싱 (서버와 클라이언트가 함께 사용, 비밀 값 없음)

export type Confidence = "high" | "medium" | "low";

export interface Ingredient {
  name: string;
  confidence: Confidence;
}

export const MAX_NAME_LENGTH = 30;

// 같은 재료의 다른 이름을 하나로 합친다. (필요할 때 계속 추가)
const SYNONYMS: Record<string, string> = {
  달걀: "계란",
  계란류: "계란",
  쇠고기: "소고기",
  돼지고기목살: "돼지고기",
  egg: "계란",
  eggs: "계란",
  milk: "우유",
};

/** 비교용 키: 공백 제거 + 소문자 */
export function ingredientKey(name: string): string {
  return name.replace(/\s+/g, "").toLowerCase();
}

/**
 * 표시용 이름 정리: 허용 문자만 남기고, 공백 정리, 동의어 처리.
 * 재료 이름은 Step 2에서 다시 프롬프트에 들어가므로 따옴표·괄호·기호 등
 * 지시문을 꾸미는 데 쓰일 수 있는 문자는 미리 제거한다. (글자, 숫자, 공백, 하이픈, 가운뎃점만 허용)
 */
export function normalizeName(raw: string): string {
  const cleaned = raw
    .replace(/[^\p{L}\p{N}\s\-·]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  return SYNONYMS[ingredientKey(cleaned)] ?? cleaned;
}

/**
 * 같은 재료를 가리키는 모든 이름의 비교용 키 (예: "계란" → 계란, 달걀, 계란류, egg, eggs).
 * 제외·알레르기 검사에서 동의어로 빠져나가는 것을 막는 데 쓴다.
 */
export function aliasKeysOf(name: string): string[] {
  const canonical = normalizeName(name);
  const keys = new Set([ingredientKey(canonical), ingredientKey(name)]);
  for (const [alias, target] of Object.entries(SYNONYMS)) {
    if (target === canonical) keys.add(ingredientKey(alias));
  }
  keys.delete("");
  return [...keys];
}

const RANK: Record<Confidence, number> = { high: 3, medium: 2, low: 1 };

function toConfidence(value: unknown): Confidence {
  const v = String(value ?? "").toLowerCase();
  if (v === "high" || v === "medium" || v === "low") return v;
  return "medium";
}

/** 정규화 + 중복 제거 (중복이면 더 높은 confidence를 남김) */
export function dedupeIngredients(items: Ingredient[]): Ingredient[] {
  const map = new Map<string, Ingredient>();
  for (const item of items) {
    const name = normalizeName(item.name);
    if (!name || name.length > MAX_NAME_LENGTH) continue;
    const key = ingredientKey(name);
    const prev = map.get(key);
    if (!prev || RANK[item.confidence] > RANK[prev.confidence]) {
      map.set(key, { name, confidence: item.confidence });
    }
  }
  return [...map.values()];
}

/**
 * 모델 응답 텍스트에서 재료 목록을 꺼낸다.
 * - ```json 코드블록, 앞뒤 설명 문장이 섞여 있어도 JSON 부분만 찾아 파싱
 * - {"ingredients":[...]} 또는 [...] 형태, 원소는 문자열 또는 {name, confidence}
 * 파싱할 수 없으면 null
 */
export function parseIngredients(text: string): Ingredient[] | null {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const candidates: string[] = [cleaned];
  const obj = cleaned.match(/\{[\s\S]*\}/);
  if (obj) candidates.push(obj[0]);
  const arr = cleaned.match(/\[[\s\S]*\]/);
  if (arr) candidates.push(arr[0]);

  for (const candidate of candidates) {
    let data: unknown;
    try {
      data = JSON.parse(candidate);
    } catch {
      continue;
    }
    const list = Array.isArray(data)
      ? data
      : (data as { ingredients?: unknown })?.ingredients;
    if (!Array.isArray(list)) continue;

    const items: Ingredient[] = [];
    for (const el of list) {
      if (typeof el === "string") {
        items.push({ name: el, confidence: "medium" });
      } else if (el && typeof el === "object" && "name" in el) {
        const { name, confidence } = el as { name: unknown; confidence?: unknown };
        if (typeof name === "string") {
          items.push({ name, confidence: toConfidence(confidence) });
        }
      }
    }
    return dedupeIngredients(items);
  }
  return null;
}
