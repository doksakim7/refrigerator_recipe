import "server-only";

import type { AuthError } from "@supabase/supabase-js";

/**
 * Supabase Auth 오류 코드를 사용자용 한국어 문구로 바꾼다.
 * 원문 메시지는 내부 정보가 섞일 수 있어 그대로 보내지 않는다.
 * 코드 목록: https://supabase.com/docs/guides/auth/debugging/error-codes
 */
export function authErrorMessage(error: AuthError): { message: string; status: number } {
  switch (error.code) {
    case "invalid_credentials":
      return { message: "이메일 또는 비밀번호가 맞지 않아요.", status: 400 };
    case "email_not_confirmed":
      return { message: "이메일 인증을 아직 마치지 않았어요. 받은 메일의 링크를 눌러 주세요.", status: 403 };
    case "user_already_exists":
    case "email_exists":
      return { message: "이미 가입된 이메일이에요. 로그인해 주세요.", status: 409 };
    case "weak_password":
      return { message: "비밀번호가 너무 약해요. 더 길거나 복잡하게 만들어 주세요.", status: 400 };
    case "email_address_invalid":
      return { message: "사용할 수 없는 이메일 주소예요.", status: 400 };
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return { message: "요청이 너무 잦아요. 잠시 후 다시 시도해 주세요.", status: 429 };
    case "signup_disabled":
      return { message: "지금은 가입을 받지 않고 있어요.", status: 403 };
    default:
      console.error("[auth] 처리하지 못한 오류 코드", error.code ?? "(없음)", error.status ?? "");
      return { message: "로그인 처리 중 문제가 생겼어요. 잠시 후 다시 시도해 주세요.", status: 502 };
  }
}
