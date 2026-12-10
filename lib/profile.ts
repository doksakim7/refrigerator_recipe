// 프로필·인증 입력 검증과 타입 (서버·클라이언트 공용)
import { cleanDietTags, cleanNames, LIMITS, type DietTag, type Recipe } from "./recipes";

export interface Profile {
  nickname: string;
  allergies: string[];
  diet_tags: DietTag[];
  default_servings: number;
}

export interface SavedRecipe {
  id: string;
  title: string;
  recipe: Recipe;
  source_ingredients: string[];
  note: string | null;
  created_at: string;
}

/** 계정 삭제 때 직접 입력해야 하는 확인 문구 */
export const ACCOUNT_DELETE_CONFIRM = "계정 삭제";

export const PROFILE_LIMITS = {
  nickname: 20,
  note: 200,
  email: 254,
  passwordMin: 8,
  passwordMax: 72, // 비밀번호 해시(bcrypt)가 72바이트까지만 쓰므로 그 이상은 받지 않는다
  savedRecipes: 200, // 사용자당 저장 개수 상한
} as const;

/** 제어 문자를 없애고 공백을 정리한 뒤 길이를 자른다 */
export function cleanLine(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function parseNickname(value: unknown): string | null {
  const nick = cleanLine(value, PROFILE_LIMITS.nickname + 1);
  if (!nick || nick.length > PROFILE_LIMITS.nickname) return null;
  return nick;
}

/** 프로필 수정 요청 검증. 문제가 있으면 오류 메시지 문자열 */
export function parseProfileInput(body: unknown): Profile | string {
  if (!body || typeof body !== "object") return "요청 형식이 올바르지 않아요.";
  const b = body as Record<string, unknown>;
  const nickname = parseNickname(b.nickname);
  if (!nickname) return `닉네임은 1~${PROFILE_LIMITS.nickname}자로 입력해 주세요.`;
  const servings = Number(b.default_servings);
  if (!Number.isInteger(servings) || servings < 1 || servings > 6) {
    return "기본 인원수는 1~6명 중에서 골라 주세요.";
  }
  return {
    nickname,
    allergies: cleanNames(b.allergies, LIMITS.exclude),
    diet_tags: cleanDietTags(b.diet_tags),
    default_servings: servings,
  };
}

/** 가입·로그인 입력 검증 */
export function parseCredentials(
  body: unknown,
  mode: "login" | "signup",
): { email: string; password: string; nickname: string } | string {
  if (!body || typeof body !== "object") return "요청 형식이 올바르지 않아요.";
  const b = body as Record<string, unknown>;
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  const password = typeof b.password === "string" ? b.password : "";
  if (!email || email.length > PROFILE_LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "이메일 주소를 확인해 주세요.";
  }
  if (password.length < (mode === "signup" ? PROFILE_LIMITS.passwordMin : 1) || password.length > PROFILE_LIMITS.passwordMax) {
    return mode === "signup"
      ? `비밀번호는 ${PROFILE_LIMITS.passwordMin}~${PROFILE_LIMITS.passwordMax}자로 입력해 주세요.`
      : "비밀번호를 입력해 주세요.";
  }
  if (mode === "login") return { email, password, nickname: "" };
  const nickname = parseNickname(b.nickname);
  if (!nickname) return `닉네임은 1~${PROFILE_LIMITS.nickname}자로 입력해 주세요.`;
  return { email, password, nickname };
}

/**
 * 로그인 후 돌아갈 경로. 외부 주소로 보내는 오픈 리다이렉트를 막기 위해 내부 경로만 허용한다.
 * 문자열 검사만 하면 "/\t/evil.com"처럼 URL 파서가 탭·개행을 지운 뒤 "//evil.com"이 되는
 * 우회가 생기므로, 제어 문자·역슬래시를 거부하고 실제 URL로 해석해 같은 출처인지 확인한다.
 */
export function safeNextPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(value)) {
    return "/";
  }
  const base = "http://same-origin.invalid";
  try {
    const url = new URL(value, base);
    if (url.origin !== base) return "/";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/";
  }
}

/** 여러 줄 메모 정리: 줄바꿈은 남기고 나머지 제어 문자를 없앤다 */
export function cleanMultiline(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}
