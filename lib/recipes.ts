// 레시피 타입·옵션·검증 (서버와 클라이언트가 함께 사용, 비밀 값 없음)
import { aliasKeysOf, ingredientKey, MAX_NAME_LENGTH, normalizeName } from "./ingredients";

export const DIFFICULTIES = ["쉬움", "보통", "어려움"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const TIME_LIMITS = [15, 30, 60] as const;
export type TimeLimit = (typeof TIME_LIMITS)[number];

/** 식단 선호 태그. 자유 입력은 프롬프트 주입 통로가 되므로 정해진 목록에서만 고른다. */
export const DIET_TAGS = [
  "채식", "비건", "저염", "저당", "저탄수화물", "고단백", "매운맛 제외", "글루텐 프리", "유제품 제외",
] as const;
export type DietTag = (typeof DIET_TAGS)[number];

export function cleanDietTags(value: unknown): DietTag[] {
  if (!Array.isArray(value)) return [];
  return DIET_TAGS.filter((t) => value.includes(t));
}

/**
 * 추천 옵션. Step 3에서 프로필(알레르기·기본 인원수)을 기본값으로 주입할 수 있게
 * 재료 목록과 분리된 구조로 둔다.
 */
export interface RecipeOptions {
  servings: number; // 1~6
  maxMinutes: TimeLimit | null; // null = 제한 없음
  difficulty: Difficulty | null; // null = 상관없음
  exclude: string[]; // 제외할 재료·알레르기
  diet: DietTag[]; // 식단 선호
}

export const DEFAULT_OPTIONS: RecipeOptions = {
  servings: 2,
  maxMinutes: null,
  difficulty: null,
  exclude: [],
  diet: [],
};

export interface RecipeIngredient {
  name: string;
  amount: string;
}

export interface Recipe {
  title: string;
  summary: string;
  time_minutes: number;
  difficulty: Difficulty;
  servings: number;
  ingredients_have: RecipeIngredient[];
  ingredients_need: RecipeIngredient[];
  seasonings: string[]; // 기본 양념 (있다고 가정, "추가 필요" 개수에 포함하지 않음)
  steps: string[];
}

export interface RecipeRequest {
  ingredients: string[];
  options: RecipeOptions;
  exclude_titles: string[];
}

export const LIMITS = {
  ingredients: 30,
  exclude: 10,
  excludeTitles: 20,
  titleLength: 60,
  summaryLength: 200,
  amountLength: 30,
  stepLength: 400,
  steps: 15,
  recipeIngredients: 25,
  seasonings: 12,
} as const;

const key = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/**
 * 있다고 가정하는 기본 양념. 이 목록에 있는 것만 "양념" 칸에 둘 수 있다.
 * (굴소스·고추장·맛술 등은 기본 양념이 아니므로 보유 또는 추가 필요 재료로 분류)
 */
const BASIC_SEASONINGS = new Set(
  [
    "소금", "후추", "설탕", "식용유", "간장", "진간장", "국간장", "참기름", "들기름", "식초",
    "다진마늘", "깨", "참깨", "통깨", "고춧가루", "올리고당", "물엿", "물",
  ].map(key),
);

/** "다진 양파"처럼 재료 앞에 붙는 손질·상태 수식어 (보유 재료 판정에 사용) */
const MODIFIERS = [
  "다진", "곱게다진", "채썬", "썬", "송송썬", "깍둑썬", "어슷썬", "편썬", "얇게썬", "잘게썬",
  "삶은", "데친", "볶은", "구운", "익힌", "으깬", "간", "깐", "손질한", "불린", "찢은",
  "냉동", "생", "신선한", "슬라이스",
].map(key);

/** 한국어 조사 (긴 것부터 떼어낸다) */
const PARTICLES = ["으로", "에서", "까지", "부터", "하고", "이랑", "랑", "을", "를", "이", "가", "은", "는", "에", "의", "와", "과", "도", "로", "만"];

const DIFFICULTY_RANK: Record<Difficulty, number> = { 쉬움: 1, 보통: 2, 어려움: 3 };

/* ------------------------------------------------------------------ */
/* 재료 비교 규칙 (요청 파싱·결과 검증·UI가 모두 이 함수들을 같이 쓴다) */
/* ------------------------------------------------------------------ */

/** 보유 재료 목록을 비교용 키 집합으로 (동의어 포함) */
export function ownedKeySet(owned: string[]): Set<string> {
  return new Set(owned.flatMap(aliasKeysOf));
}

/**
 * 레시피 재료가 보유 재료인지.
 * 정확히 같은 재료(동의어 포함)이거나 "다진 양파"처럼 수식어 + 보유 재료일 때만 인정한다.
 * ("고추"를 가졌다고 "고추장"이, "새우"를 가졌다고 "새우젓"이 보유가 되지 않게)
 */
export function isOwned(name: string, owned: Set<string>): boolean {
  const k = ingredientKey(name);
  if (aliasKeysOf(name).some((a) => owned.has(a))) return true;
  return MODIFIERS.some((m) => k.startsWith(m) && owned.has(k.slice(m.length)));
}

/** 제외 재료 목록을 검사용 키 목록으로 (동의어 포함: "달걀" 제외 → 계란·달걀·egg 모두) */
export function excludeTerms(exclude: string[]): string[] {
  return [...new Set(exclude.flatMap(aliasKeysOf))];
}

/**
 * 재료 이름이 제외 대상인지 (재료·양념 이름용).
 * - 2글자 이상 제외어: 이름에 포함되면 제외 ("땅콩" → "땅콩버터")
 * - 1글자 제외어: 이름과 같거나 앞뒤에 붙을 때만 ("게" → "게", "꽃게", "게살")
 */
export function nameHitsExcluded(name: string, terms: string[]): boolean {
  const k = ingredientKey(name);
  return terms.some((t) =>
    t.length >= 2 ? k.includes(t) : k === t || k.startsWith(t) || k.endsWith(t),
  );
}

function stripParticle(token: string): string {
  for (const p of PARTICLES) {
    if (token.length > p.length && token.endsWith(p)) return token.slice(0, -p.length);
  }
  return token;
}

/**
 * 문장(제목·설명·분량·조리 단계)에 제외 재료가 나오는지.
 * - 2글자 이상 제외어: 공백을 무시하고 포함되면 제외
 * - 1글자 제외어: 조사를 뗀 단어가 정확히 같을 때만 ("게를 손질한다"는 제외, "잘게 썬다"는 통과)
 */
export function textHitsExcluded(text: string, terms: string[]): boolean {
  const lower = text.toLowerCase();
  const compact = lower.replace(/\s+/g, "");
  if (terms.some((t) => t.length >= 2 && compact.includes(t))) return true;
  const single = terms.filter((t) => t.length === 1);
  if (single.length === 0) return false;
  const tokens = lower.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stripParticle);
  return tokens.some((tok) => single.includes(tok));
}

/* ------------------------------------------------------------------ */

/** 문자열에서 제어 문자를 없애고 길이를 자른다 (모델 출력 정리용) */
function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

/** 이름 목록 정리: 정규화, 빈 값·중복 제거, 개수 제한 */
export function cleanNames(list: unknown, max: number): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    if (typeof raw !== "string") continue;
    const name = normalizeName(raw);
    if (!name || name.length > MAX_NAME_LENGTH) continue;
    const k = ingredientKey(name);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(name);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * 클라이언트가 보낸 요청 본문 검증. 문제가 있으면 오류 메시지 문자열을 돌려준다.
 * 제외 재료에 걸리는 보유 재료는 목록에서 빼서 모델에 전달되지 않게 한다.
 */
export function parseRecipeRequest(body: unknown): RecipeRequest | string {
  if (!body || typeof body !== "object") return "요청 형식이 올바르지 않아요.";
  const b = body as Record<string, unknown>;
  const o = (b.options && typeof b.options === "object" ? b.options : {}) as Record<string, unknown>;

  const servings = Number(o.servings ?? DEFAULT_OPTIONS.servings);
  if (!Number.isInteger(servings) || servings < 1 || servings > 6) {
    return "인원수는 1~6명 중에서 골라 주세요.";
  }
  const maxMinutes =
    o.maxMinutes == null ? null : (TIME_LIMITS as readonly number[]).includes(Number(o.maxMinutes))
      ? (Number(o.maxMinutes) as TimeLimit)
      : undefined;
  if (maxMinutes === undefined) return "조리 시간 옵션이 올바르지 않아요.";
  const difficulty =
    o.difficulty == null ? null : (DIFFICULTIES as readonly string[]).includes(String(o.difficulty))
      ? (o.difficulty as Difficulty)
      : undefined;
  if (difficulty === undefined) return "난이도 옵션이 올바르지 않아요.";

  const exclude = cleanNames(o.exclude, LIMITS.exclude);
  const terms = excludeTerms(exclude);
  const all = cleanNames(b.ingredients, LIMITS.ingredients);
  if (all.length === 0) return "재료를 1개 이상 확정해 주세요.";
  const ingredients = all.filter((name) => !nameHitsExcluded(name, terms));
  if (ingredients.length === 0) {
    return "모든 재료가 제외 목록에 걸려 있어요. 제외할 재료를 확인해 주세요.";
  }

  const exclude_titles = Array.isArray(b.exclude_titles)
    ? b.exclude_titles
        .map((t) => normalizeName(cleanText(t, LIMITS.titleLength)))
        .filter(Boolean)
        .slice(-LIMITS.excludeTitles)
    : [];

  const diet = cleanDietTags(o.diet);
  return { ingredients, options: { servings, maxMinutes, difficulty, exclude, diet }, exclude_titles };
}

function toIngredientList(value: unknown): RecipeIngredient[] {
  if (!Array.isArray(value)) return [];
  const out: RecipeIngredient[] = [];
  for (const el of value) {
    const name = normalizeName(
      typeof el === "string" ? el : cleanText((el as { name?: unknown })?.name, MAX_NAME_LENGTH * 2),
    ).slice(0, MAX_NAME_LENGTH);
    if (!name) continue;
    const amount = typeof el === "string" ? "" : cleanText((el as { amount?: unknown })?.amount, LIMITS.amountLength);
    out.push({ name, amount });
    if (out.length >= LIMITS.recipeIngredients) break;
  }
  return out;
}

/** 모델 응답 텍스트에서 JSON 객체를 꺼낸다 */
function extractJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  for (const candidate of [cleaned, cleaned.match(/\{[\s\S]*\}/)?.[0]]) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // 다음 후보 시도
    }
  }
  return null;
}

/**
 * 모델 응답을 검증·정리한다.
 * - 필수 필드가 빠졌거나 조리 단계가 없는 레시피는 버린다 (일부만 유효하면 유효한 것만)
 * - 재료는 보유 / 추가 필요 / 기본 양념으로 서버가 다시 분류한다 (모델의 분류를 믿지 않음)
 * - 제외 재료가 재료·양념 이름이나 제목·설명·분량·조리 단계에 나오면 버린다 (동의어 포함)
 * - 최대 조리 시간·선택 난이도를 넘거나, 이전에 추천한 제목과 같은 레시피는 버린다
 * - 인원수는 요청 값으로 맞춘다
 * - 추가 필요 재료가 적은 순 → 조리 시간이 짧은 순으로 정렬
 * JSON 자체를 읽을 수 없으면 null (재시도 대상), 읽었지만 유효한 레시피가 없으면 [].
 */
export function validateRecipes(text: string, req: RecipeRequest): Recipe[] | null {
  const data = extractJson(text);
  const list = Array.isArray(data) ? data : (data as { recipes?: unknown } | null)?.recipes;
  if (!Array.isArray(list)) return null;

  const owned = ownedKeySet(req.ingredients);
  const terms = excludeTerms(req.options.exclude);
  const seenTitles = new Set(req.exclude_titles.map(ingredientKey));
  const maxRank = req.options.difficulty ? DIFFICULTY_RANK[req.options.difficulty] : 3;

  const recipes: Recipe[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;

    const title = normalizeName(cleanText(r.title, LIMITS.titleLength));
    const steps = (Array.isArray(r.steps) ? r.steps : [])
      .map((s) => cleanText(s, LIMITS.stepLength).replace(/^\d+[.)]\s*/, ""))
      .filter(Boolean)
      .slice(0, LIMITS.steps);
    if (!title || steps.length === 0) continue;
    const titleKey = ingredientKey(title);
    if (seenTitles.has(titleKey)) continue;

    const time = Math.round(Number(r.time_minutes));
    if (!Number.isFinite(time) || time <= 0 || time > 600) continue;
    if (req.options.maxMinutes && time > req.options.maxMinutes) continue;

    const difficulty = (DIFFICULTIES as readonly string[]).includes(String(r.difficulty))
      ? (r.difficulty as Difficulty)
      : "보통";
    if (DIFFICULTY_RANK[difficulty] > maxRank) continue; // 선택한 난이도보다 어려운 레시피 제외

    // 재료 재분류: 모델이 보유·필요·양념 어디에 넣었든 서버 기준으로 다시 나눈다
    const candidates = [
      ...toIngredientList(r.ingredients_have),
      ...toIngredientList(r.ingredients_need),
      ...cleanNames(r.seasonings, LIMITS.recipeIngredients).map((name) => ({ name, amount: "" })),
    ];
    const have: RecipeIngredient[] = [];
    const need: RecipeIngredient[] = [];
    const seasonings: string[] = [];
    const used = new Set<string>();
    for (const item of candidates) {
      const k = ingredientKey(item.name);
      if (used.has(k)) continue;
      used.add(k);
      if (isOwned(item.name, owned)) have.push(item);
      else if (BASIC_SEASONINGS.has(k)) {
        if (seasonings.length < LIMITS.seasonings) seasonings.push(item.name);
      } else need.push(item);
    }
    if (have.length === 0) continue; // 가진 재료를 하나도 쓰지 않는 레시피는 추천 의미가 없음

    const summary = cleanText(r.summary, LIMITS.summaryLength);
    const names = [...have, ...need].map((i) => i.name).concat(seasonings);
    const sentences = [title, summary, ...steps, ...have.map((i) => i.amount), ...need.map((i) => i.amount)];
    if (names.some((n) => nameHitsExcluded(n, terms))) continue;
    if (sentences.some((s) => s && textHitsExcluded(s, terms))) continue;

    seenTitles.add(titleKey); // 같은 응답 안의 중복 제목도 제거
    recipes.push({
      title,
      summary,
      time_minutes: time,
      difficulty,
      servings: req.options.servings, // 분량을 요청 인원 기준으로 쓰라고 지시했으므로 요청 값으로 표시
      ingredients_have: have,
      ingredients_need: need,
      seasonings,
      steps,
    });
  }

  return recipes.sort(
    (a, b) =>
      a.ingredients_need.length - b.ingredients_need.length || a.time_minutes - b.time_minutes,
  );
}

/**
 * 저장 요청으로 들어온 레시피를 정리한다. (Step 3)
 * 클라이언트가 보낸 값이므로 타입·길이를 다시 검사하고, 분류는 그대로 둔다.
 * 형식이 맞지 않으면 null.
 */
export function sanitizeSavedRecipe(value: unknown): Recipe | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Record<string, unknown>;
  const title = normalizeName(cleanText(r.title, LIMITS.titleLength));
  const steps = (Array.isArray(r.steps) ? r.steps : [])
    .map((s) => cleanText(s, LIMITS.stepLength))
    .filter(Boolean)
    .slice(0, LIMITS.steps);
  const time = Math.round(Number(r.time_minutes));
  const servings = Math.round(Number(r.servings));
  if (!title || steps.length === 0) return null;
  if (!Number.isFinite(time) || time <= 0 || time > 600) return null;
  if (!Number.isInteger(servings) || servings < 1 || servings > 6) return null;
  const difficulty = (DIFFICULTIES as readonly string[]).includes(String(r.difficulty))
    ? (r.difficulty as Difficulty)
    : null;
  if (!difficulty) return null;
  return {
    title,
    summary: cleanText(r.summary, LIMITS.summaryLength),
    time_minutes: time,
    difficulty,
    servings,
    ingredients_have: toIngredientList(r.ingredients_have),
    ingredients_need: toIngredientList(r.ingredients_need),
    seasonings: cleanNames(r.seasonings, LIMITS.seasonings),
    steps,
  };
}
