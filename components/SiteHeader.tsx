"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { useSession } from "./SessionProvider";

export default function SiteHeader() {
  const { status, profile, email, logout } = useSession();
  const pathname = usePathname();
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDetailsElement>(null);
  const closeMenu = () => menuRef.current?.removeAttribute("open");

  return (
    <header className="header">
      <Link href="/" className="logo">
        <span aria-hidden>🧊</span> 냉장고 레시피
      </Link>
      <nav className="header-nav" aria-label="계정">
        {status === "loading" && <span className="muted small">확인 중...</span>}
        {status === "guest" && pathname !== "/login" && (
          <Link className="btn btn-ghost btn-sm" href={`/login?next=${encodeURIComponent(pathname)}`}>
            로그인 / 가입
          </Link>
        )}
        {status === "user" && (
          <details ref={menuRef} className="user-menu">
            <summary>
              <span aria-hidden>👤</span> {profile?.nickname ?? email ?? "내 계정"}
            </summary>
            <ul>
              <li>
                <Link href="/profile" onClick={closeMenu}>
                  프로필
                </Link>
              </li>
              <li>
                <Link href="/my-recipes" onClick={closeMenu}>
                  내 레시피
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={async () => {
                    closeMenu();
                    setLogoutError(null);
                    // 성공하면 첫 화면으로 전체 새로고침된다. 실패하면 로그인 상태 그대로 두고 알린다.
                    setLogoutError(await logout());
                  }}
                >
                  로그아웃
                </button>
              </li>
            </ul>
          </details>
        )}
        {logoutError && (
          <p className="alert header-alert" role="alert">
            {logoutError}
          </p>
        )}
      </nav>
    </header>
  );
}
