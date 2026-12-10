"use client";

import { useEffect, useRef } from "react";
import AuthForm from "./AuthForm";

interface Props {
  open: boolean;
  notice?: string;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

/** 화면을 떠나지 않고 로그인하는 모달 (작업 중이던 레시피·재료 상태를 그대로 유지) */
export default function AuthDialog({ open, notice, onClose, onSuccess }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog ref={ref} className="recipe-dialog auth-dialog" aria-label="로그인" onClose={onClose}>
      {open && (
        <div className="dialog-body">
          <header className="dialog-header">
            <h2>로그인</h2>
            <button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}>
              ×
            </button>
          </header>
          <AuthForm notice={notice} onSuccess={onSuccess} />
        </div>
      )}
    </dialog>
  );
}
