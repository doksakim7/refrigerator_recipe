"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/clientApi";
import { PROFILE_LIMITS } from "@/lib/profile";

type Mode = "login" | "signup";

interface Props {
  /** 로그인(또는 즉시 로그인되는 가입)에 성공했을 때 */
  onSuccess: () => void | Promise<void>;
  initialMode?: Mode;
  /** 폼 위에 보여줄 안내 (예: "레시피를 저장하려면 로그인해 주세요") */
  notice?: string;
}

export default function AuthForm({ onSuccess, initialMode = "login", notice }: Props) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setInfo(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    const res = await api<{ needsConfirmation?: boolean }>(`/api/auth/${mode}`, {
      method: "POST",
      body: mode === "signup" ? { email, password, nickname } : { email, password },
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.data.error ?? "다시 시도해 주세요.");
      return;
    }
    if (mode === "signup" && res.data.needsConfirmation) {
      // 이메일 인증이 켜져 있으면 메일 링크를 눌러야 로그인된다
      setMode("login");
      setPassword("");
      setInfo(`${email}로 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.`);
      return;
    }
    setPassword("");
    await onSuccess();
  }

  const signup = mode === "signup";
  return (
    <form className="auth-form" onSubmit={submit}>
      {notice && <p className="notice">{notice}</p>}
      <div className="tabs" role="group" aria-label="로그인 또는 가입">
        <button type="button" className={`tab${!signup ? " tab-on" : ""}`} aria-pressed={!signup} onClick={() => switchMode("login")}>
          로그인
        </button>
        <button type="button" className={`tab${signup ? " tab-on" : ""}`} aria-pressed={signup} onClick={() => switchMode("signup")}>
          가입
        </button>
      </div>

      <label className="field">
        <span>이메일</span>
        <input type="email" required autoComplete="email" maxLength={PROFILE_LIMITS.email} value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="field">
        <span>비밀번호{signup && ` (${PROFILE_LIMITS.passwordMin}자 이상)`}</span>
        <input
          type="password"
          required
          autoComplete={signup ? "new-password" : "current-password"}
          minLength={signup ? PROFILE_LIMITS.passwordMin : undefined}
          maxLength={PROFILE_LIMITS.passwordMax}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {signup && (
        <>
          <label className="field">
            <span>닉네임</span>
            <input required maxLength={PROFILE_LIMITS.nickname} autoComplete="nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </label>
          <div className="privacy small">
            <strong>개인정보 안내</strong>
            <ul>
              <li>수집 항목: 이메일, 닉네임, 알레르기·식단 선호, 저장한 레시피와 당시 재료 목록</li>
              <li>냉장고 사진은 저장하지 않아요. 재료 인식에만 쓰고 버려요.</li>
              <li>비밀번호는 인증 서비스(Supabase Auth)가 암호화해 보관하고, 이 앱은 볼 수 없어요.</li>
              <li>프로필 화면에서 언제든 계정을 삭제할 수 있고, 삭제하면 모든 데이터가 함께 지워져요.</li>
            </ul>
          </div>
        </>
      )}

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      {info && (
        <p className="notice" role="status">
          {info}
        </p>
      )}

      <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
        {busy ? <span className="spinner" aria-hidden /> : null}
        {signup ? (busy ? " 가입하는 중..." : "가입하기") : busy ? " 로그인하는 중..." : "로그인"}
      </button>
    </form>
  );
}
