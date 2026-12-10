import type { Metadata } from "next";
import { Suspense } from "react";
import LoginView from "./LoginView";

export const metadata: Metadata = { title: "로그인 · 냉장고 레시피" };

export default function LoginPage() {
  return (
    <main className="main narrow">
      {/* 주소의 ?next= 를 읽는 부분만 요청 시점에 렌더 */}
      <Suspense fallback={<p className="muted">불러오는 중...</p>}>
        <LoginView />
      </Suspense>
    </main>
  );
}
