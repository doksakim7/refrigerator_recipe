"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import AuthForm from "@/components/AuthForm";
import { useSession } from "@/components/SessionProvider";
import { safeNextPath } from "@/lib/profile";

export default function LoginView() {
  const params = useSearchParams();
  const router = useRouter();
  const { status, refresh } = useSession();
  const next = safeNextPath(params.get("next"));
  const confirmFailed = params.get("error") === "confirm";

  // 이미 로그인돼 있으면 원래 가려던 곳으로
  useEffect(() => {
    if (status === "user") router.replace(next);
  }, [status, next, router]);

  return (
    <section className="card" aria-labelledby="login-title">
      <h1 id="login-title" className="card-title">
        로그인
      </h1>
      {confirmFailed && (
        <p className="alert" role="alert">
          이 브라우저에서는 인증을 마무리하지 못했어요. 가입한 기기와 다른 곳에서 링크를 열었다면 이메일 인증은 이미 끝났을 수 있으니, 먼저 로그인해 보세요. 로그인이 안 되면 링크가 만료된 것이니 다시 가입해 주세요.
        </p>
      )}
      <AuthForm
        notice={next !== "/" ? "로그인하면 보던 화면으로 돌아가요." : undefined}
        onSuccess={async () => {
          await refresh(); // 상태가 user가 되면 위 effect가 이동시킨다
        }}
      />
    </section>
  );
}
