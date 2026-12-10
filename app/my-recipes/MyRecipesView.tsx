"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import RecipeDetail from "@/components/RecipeDetail";
import { useSession } from "@/components/SessionProvider";
import { api } from "@/lib/clientApi";
import { PROFILE_LIMITS, type SavedRecipe } from "@/lib/profile";

const dateFormat = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" });

export default function MyRecipesView() {
  const router = useRouter();
  const session = useSession();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SavedRecipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<SavedRecipe | null>(null);
  const [note, setNote] = useState("");
  const [noteState, setNoteState] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  function handleUnauthorized() {
    session.markSignedOut();
    router.replace("/login?next=%2Fmy-recipes");
  }

  // 검색어가 바뀌면 잠깐 기다렸다가 다시 불러온다 (타이핑마다 요청하지 않도록)
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const q = query.trim();
      try {
        const res = await api<{ recipes: SavedRecipe[] }>(
          `/api/recipes/saved${q ? `?q=${encodeURIComponent(q)}` : ""}`,
          { signal: controller.signal },
        );
        if (res.status === 401) return handleUnauthorized();
        if (!res.ok) return setError(res.data.error ?? "불러오지 못했어요.");
        setError(null);
        setItems(res.data.recipes);
      } catch {
        // 새 검색으로 취소된 요청
      }
    }, query ? 300 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function open(item: SavedRecipe) {
    setSelected(item);
    setNote(item.note ?? "");
    setNoteState(null);
  }

  async function remove(item: SavedRecipe) {
    if (!window.confirm(`"${item.title}" 레시피를 삭제할까요? 되돌릴 수 없어요.`)) return;
    setSelected(null);
    setItems((list) => list?.filter((r) => r.id !== item.id) ?? null); // 낙관적 반영
    const res = await api(`/api/recipes/saved/${item.id}`, { method: "DELETE", body: {} });
    if (res.ok || res.status === 404) return;
    // 실패하면 지운 항목 하나만 제자리(최신순)에 되돌린다. 그사이 바뀐 다른 항목·검색 결과는 유지
    setItems((list) => {
      if (!list || list.some((r) => r.id === item.id)) return list;
      return [...list, item].sort((a, b) => b.created_at.localeCompare(a.created_at));
    });
    if (res.status === 401) return handleUnauthorized();
    setError(res.data.error ?? "삭제하지 못했어요. 다시 시도해 주세요.");
  }

  async function saveNote(item: SavedRecipe) {
    setBusy(true);
    setNoteState(null);
    const res = await api<{ note: string | null }>(`/api/recipes/saved/${item.id}`, {
      method: "PATCH",
      body: { note },
    });
    setBusy(false);
    if (res.status === 401) return handleUnauthorized();
    if (!res.ok) return setNoteState({ kind: "error", text: res.data.error ?? "메모를 저장하지 못했어요." });
    const updated = { ...item, note: res.data.note };
    setItems((list) => list?.map((r) => (r.id === item.id ? updated : r)) ?? null);
    setSelected(updated);
    setNote(res.data.note ?? "");
    setNoteState({ kind: "info", text: "메모를 저장했어요." });
  }

  return (
    <section className="card" aria-labelledby="my-title">
      <h1 id="my-title" className="card-title">
        내 레시피
      </h1>
      <input
        className="search"
        type="search"
        value={query}
        maxLength={30}
        placeholder="제목으로 검색"
        aria-label="저장한 레시피 제목 검색"
        onChange={(e) => setQuery(e.target.value)}
      />

      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}

      {items === null && !error && <p className="muted">불러오는 중...</p>}

      {items && items.length === 0 && (
        <p className="empty">
          {query.trim() ? "검색 결과가 없어요." : "아직 저장한 레시피가 없어요. 추천받은 레시피에서 ☆ 저장을 눌러 보세요."}
        </p>
      )}

      {items && items.length > 0 && (
        <ul className="recipe-grid" aria-label="저장한 레시피">
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" className="recipe-card" onClick={() => open(item)}>
                <strong className="recipe-title">{item.title}</strong>
                {item.recipe.summary && <span className="recipe-summary">{item.recipe.summary}</span>}
                <span className="recipe-meta">
                  <span>⏱ {item.recipe.time_minutes}분</span>
                  <span>{item.recipe.difficulty}</span>
                  <span>{item.recipe.servings}인분</span>
                </span>
                {item.note && <span className="saved-note">📝 {item.note}</span>}
                <span className="muted small">{dateFormat.format(new Date(item.created_at))} 저장</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <RecipeDetail
        recipe={selected?.recipe ?? null}
        onClose={() => setSelected(null)}
        actions={
          selected && (
            <button type="button" className="btn btn-danger" onClick={() => remove(selected)}>
              삭제
            </button>
          )
        }
      >
        {selected && (
          <section>
            <h3>메모</h3>
            {selected.source_ingredients.length > 0 && (
              <p className="muted small">저장할 때 재료: {selected.source_ingredients.join(", ")}</p>
            )}
            <textarea
              className="note-input"
              value={note}
              maxLength={PROFILE_LIMITS.note}
              rows={3}
              placeholder="예: 간장 반 숟갈 줄이기"
              aria-label="레시피 메모"
              onChange={(e) => setNote(e.target.value)}
            />
            <div className="note-row">
              <span className="muted small">
                {note.length}/{PROFILE_LIMITS.note}
              </span>
              <button
                type="button"
                className="btn"
                disabled={busy || note === (selected.note ?? "")}
                onClick={() => saveNote(selected)}
              >
                {busy ? "저장하는 중..." : "메모 저장"}
              </button>
            </div>
            {noteState && (
              <p className={noteState.kind === "error" ? "alert" : "notice"} role="status">
                {noteState.text}
              </p>
            )}
          </section>
        )}
      </RecipeDetail>
    </section>
  );
}
