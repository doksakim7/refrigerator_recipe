"use client";

import { useSearchParams } from "next/navigation";

/** 가입 확인 링크·계정 삭제 뒤 첫 화면으로 돌아왔을 때 안내 */
export default function HomeNotice() {
  const params = useSearchParams();
  if (params.get("confirmed") === "1") {
    return (
      <p className="notice" role="status">
        이메일 인증이 끝났어요. 로그인된 상태예요.
      </p>
    );
  }
  if (params.get("deleted") === "1") {
    return (
      <p className="notice" role="status">
        계정과 저장한 데이터를 모두 삭제했어요.
      </p>
    );
  }
  return null;
}
