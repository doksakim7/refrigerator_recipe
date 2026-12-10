"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import DietTagPicker from "@/components/DietTagPicker";
import { useSession } from "@/components/SessionProvider";
import TagInput from "@/components/TagInput";
import { api } from "@/lib/clientApi";
import { ACCOUNT_DELETE_CONFIRM, PROFILE_LIMITS, type Profile } from "@/lib/profile";
import { LIMITS } from "@/lib/recipes";

const EMPTY: Profile = { nickname: "", allergies: [], diet_tags: [], default_servings: 2 };

export default function ProfileView() {
  const router = useRouter();
  const session = useSession();
  const [form, setForm] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const toLogin = () => router.replace("/login?next=%2Fprofile");
  const loadedRef = useRef(false);

  useEffect(() => {
    // Activity로 숨겨졌다 다시 보일 때도 effect가 다시 실행된다.
    // 이미 불러왔다면 편집 중인 내용을 서버 값으로 덮어쓰지 않는다.
    if (loadedRef.current) return;
    let alive = true;
    api<{ profile: Profile | null }>("/api/profile").then((res) => {
      if (!alive) return;
      if (res.status === 401) return toLogin();
      if (!res.ok) return setLoadError(res.data.error ?? "프로필을 불러오지 못했어요.");
      loadedRef.current = true;
      setForm(res.data.profile ?? EMPTY);
    });
    return () => {
      alive = false;
    };
    // 처음 한 번만 불러온다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setResult(null);
    const res = await api<{ profile: Profile }>("/api/profile", { method: "PUT", body: form });
    setSaving(false);
    if (res.status === 401) {
      session.markSignedOut();
      return toLogin();
    }
    if (!res.ok) return setResult({ kind: "error", text: res.data.error ?? "저장하지 못했어요." });
    setForm(res.data.profile);
    session.setProfile(res.data.profile);
    setResult({ kind: "info", text: "저장했어요. 다음 레시피 추천부터 이 값이 기본으로 들어가요." });
  }

  async function deleteAccount(e: FormEvent) {
    e.preventDefault();
    if (!window.confirm("정말 계정을 삭제할까요? 프로필과 저장한 레시피가 모두 지워지고 되돌릴 수 없어요.")) return;
    setDeleting(true);
    setDeleteError(null);
    const res = await api("/api/account", { method: "DELETE", body: { confirm: confirmText } });
    setDeleting(false);
    if (!res.ok) return setDeleteError(res.data.error ?? "계정을 삭제하지 못했어요.");
    // 이전 사용자의 화면 상태가 남지 않도록 전체 새로고침 (로그아웃과 같은 이유)
    window.location.assign("/?deleted=1");
  }

  if (loadError) {
    return (
      <p className="alert" role="alert">
        {loadError}
      </p>
    );
  }
  if (!form) return <p className="muted">불러오는 중...</p>;

  const set = <K extends keyof Profile>(key: K, v: Profile[K]) => setForm({ ...form, [key]: v });

  return (
    <>
      <section className="card" aria-labelledby="profile-title">
        <h1 id="profile-title" className="card-title">
          프로필
        </h1>
        {session.email && <p className="muted small">로그인 계정: {session.email}</p>}
        <form className="profile-form" onSubmit={save}>
          <fieldset className="options-body" disabled={saving}>
            <label className="field option-wide">
              <span>닉네임</span>
              <input
                required
                maxLength={PROFILE_LIMITS.nickname}
                value={form.nickname}
                onChange={(e) => set("nickname", e.target.value)}
              />
            </label>

            <label className="option">
              <span>기본 인원수</span>
              <select value={form.default_servings} onChange={(e) => set("default_servings", Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    {n}인분
                  </option>
                ))}
              </select>
            </label>

            <TagInput
              label="알레르기 · 늘 빼는 재료"
              items={form.allergies}
              max={LIMITS.exclude}
              placeholder="예: 땅콩, 새우"
              onChange={(next) => set("allergies", next)}
              hint="레시피를 추천받을 때 제외 재료로 자동으로 들어가요. 추천 화면에서 그때그때 뺄 수도 있어요."
            />

            <DietTagPicker value={form.diet_tags} onChange={(next) => set("diet_tags", next)} />
          </fieldset>

          {result && (
            <p className={result.kind === "error" ? "alert" : "notice"} role={result.kind === "error" ? "alert" : "status"}>
              {result.text}
            </p>
          )}
          <div className="actions">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "저장하는 중..." : "저장"}
            </button>
          </div>
        </form>
      </section>

      <section className="card danger-zone" aria-labelledby="delete-title">
        <h2 id="delete-title" className="card-title">
          계정 삭제
        </h2>
        <p className="muted small">
          계정을 삭제하면 프로필과 저장한 레시피가 모두 지워지고 되돌릴 수 없어요. 계속하려면 아래에 &quot;
          {ACCOUNT_DELETE_CONFIRM}&quot;를 입력해 주세요.
        </p>
        <form className="add-form" onSubmit={deleteAccount}>
          <input
            value={confirmText}
            aria-label="확인 문구 입력"
            placeholder={ACCOUNT_DELETE_CONFIRM}
            onChange={(e) => setConfirmText(e.target.value)}
          />
          <button type="submit" className="btn btn-danger" disabled={deleting || confirmText !== ACCOUNT_DELETE_CONFIRM}>
            {deleting ? "삭제하는 중..." : "계정 삭제"}
          </button>
        </form>
        {deleteError && (
          <p className="alert" role="alert">
            {deleteError}
          </p>
        )}
      </section>
    </>
  );
}
