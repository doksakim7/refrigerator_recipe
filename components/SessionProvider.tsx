"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/clientApi";
import type { Profile } from "@/lib/profile";

type Status = "loading" | "guest" | "user";

interface SessionValue {
  status: Status;
  email: string | null;
  profile: Profile | null;
  /** 서버에 로그인 상태를 다시 묻는다 (로그인 직후 등) */
  refresh: () => Promise<Status>;
  setProfile: (p: Profile) => void;
  /** 성공하면 페이지를 새로 불러오므로 돌아오지 않는다. 실패하면 오류 문구를 돌려준다. */
  logout: () => Promise<string>;
  /** API가 401을 돌려줬을 때: 세션이 만료된 것으로 표시 */
  markSignedOut: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

/**
 * 로그인 상태를 앱 전체에 공유한다. 토큰은 HttpOnly 쿠키에 있어서
 * 브라우저 코드는 토큰을 볼 수 없고, /api/auth/me 응답으로만 상태를 안다.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [email, setEmail] = useState<string | null>(null);
  const [profile, setProfileState] = useState<Profile | null>(null);

  const markSignedOut = useCallback(() => {
    setStatus("guest");
    setEmail(null);
    setProfileState(null);
  }, []);

  const refresh = useCallback(async (): Promise<Status> => {
    const res = await api<{ user: { email: string | null } | null; profile: Profile | null }>("/api/auth/me");
    if (res.ok && res.data.user) {
      setEmail(res.data.user.email);
      setProfileState(res.data.profile);
      setStatus("user");
      return "user";
    }
    if (res.ok) {
      markSignedOut();
      return "guest";
    }
    // 서버 오류·네트워크 문제: 처음 확인 중이었다면 비로그인으로 보고, 이미 알던 상태는 유지
    setStatus((s) => (s === "loading" ? "guest" : s));
    return "guest";
  }, [markSignedOut]);

  useEffect(() => {
    // 첫 화면에서 로그인 상태를 한 번 확인한다
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    const res = await api("/api/auth/logout", { method: "POST", body: {} });
    if (!res.ok) return res.data.error ?? "로그아웃하지 못했어요. 다시 시도해 주세요.";
    // Cache Components의 Activity는 다녀간 화면을 숨긴 채 상태를 보관한다.
    // 이전 사용자의 레시피·프로필이 메모리에 남지 않도록 전체 새로고침한다.
    // (Next 문서: guides/preserving-ui-state.md "State and authentication")
    window.location.assign("/");
    return new Promise<string>(() => {}); // 페이지가 바뀔 때까지 대기
  }, []);

  const value = useMemo(
    () => ({ status, email, profile, refresh, setProfile: setProfileState, logout, markSignedOut }),
    [status, email, profile, refresh, logout, markSignedOut],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession은 SessionProvider 안에서만 쓸 수 있어요.");
  return ctx;
}
