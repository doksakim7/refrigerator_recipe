"use client";

import { useEffect, useRef, useState } from "react";
import AuthDialog from "./AuthDialog";
import RecipeDetail from "./RecipeDetail";
import RecipeOptionsPanel from "./RecipeOptionsPanel";
import { useRecipeSaver } from "./useRecipeSaver";
import {
  excludeTerms,
  LIMITS,
  nameHitsExcluded,
  type Recipe,
  type RecipeOptions,
} from "@/lib/recipes";

/** 서버 마감(90초)보다 약간 길게 잡은 클라이언트 타임아웃 */
const CLIENT_TIMEOUT_MS = 100_000;

interface Props {
  ingredients: string[]; // 확정된 재료 (확정 전이면 빈 배열)
  confirmed: boolean;
  options: RecipeOptions;
  onOptionsChange: (next: RecipeOptions) => void;
  onEditIngredients: () => void;
}

type Status = "idle" | "loading" | "done" | "error";

export default function RecipePanel({
  ingredients,
  confirmed,
  options,
  onOptionsChange,
  onEditIngredients,
}: Props) {
  const [status, setStatus] = useState<Status>("idle");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const seenTitlesRef = useRef<string[]>([]); // "다시 추천" 시 중복을 피할 이전 제목들
  const abortRef = useRef<AbortController | null>(null);
  const statusRef = useRef<HTMLDivElement>(null); // 진행 상황 안내 영역 (항상 렌더)
  const saver = useRecipeSaver(ingredients);

  // 언마운트 시 진행 중인 요청 취소
  useEffect(() => () => abortRef.current?.abort(), []);

  // 로딩 경과 시간 표시
  useEffect(() => {
    if (status !== "loading") return;
    const started = Date.now();
    setElapsed(0);
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, [status]);

  async function generate() {
    if (!confirmed || ingredients.length === 0) return;
    setSelected(null);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CLIENT_TIMEOUT_MS);

    setStatus("loading");
    setError(null);
    try {
      const res = await fetch("/api/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredients,
          options,
          exclude_titles: seenTitlesRef.current.slice(-LIMITS.excludeTitles),
        }),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as { recipes?: Recipe[]; error?: string };
      if (!res.ok || !data.recipes) {
        throw new Error(data.error ?? "레시피를 만들지 못했어요. 다시 시도해 주세요.");
      }
      seenTitlesRef.current = [...seenTitlesRef.current, ...data.recipes.map((r) => r.title)];
      setRecipes(data.recipes);
      setStatus("done");
    } catch (err) {
      if (controller.signal.aborted && !timedOut) return;
      setError(
        timedOut
          ? "응답이 너무 늦어요. 잠시 후 다시 시도해 주세요."
          : err instanceof TypeError
            ? "네트워크 연결을 확인해 주세요."
            : err instanceof Error
              ? err.message
              : "레시피를 만들지 못했어요.",
      );
      setStatus("error");
    } finally {
      clearTimeout(timer);
    }
  }

  const loading = status === "loading";

  // 서버(parseRecipeRequest)와 같은 함수로 제외 재료에 걸리는 보유 재료를 표시한다
  const terms = excludeTerms(options.exclude);
  const isExcluded = (name: string) => nameHitsExcluded(name, terms);
  const excludedCount = ingredients.filter(isExcluded).length;
  const usableCount = ingredients.length - excludedCount;

  if (!confirmed) {
    return (
      <div className="recipe-panel">
        <p className="muted">재료를 확정하면 여기에서 레시피를 추천받을 수 있어요.</p>
        <button type="button" className="btn btn-primary" disabled>
          레시피 추천
        </button>
      </div>
    );
  }

  return (
    <div className="recipe-panel">
      <div className="using">
        <span className="muted small">
          사용할 재료 {usableCount}개
          {excludedCount > 0 && ` (제외 ${excludedCount}개)`}
        </span>
        <ul className="chips chips-small" aria-label="레시피에 사용할 재료">
          {ingredients.map((name) => {
            const excluded = isExcluded(name);
            return (
              <li key={name} className={`chip${excluded ? " chip-excluded" : ""}`}>
                <span className="chip-text">
                  {name}
                  {excluded && <span className="sr-only"> (제외됨)</span>}
                </span>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          className="link-btn"
          onClick={onEditIngredients}
          disabled={loading}
          title={loading ? "레시피를 만드는 중에는 재료를 바꿀 수 없어요" : undefined}
        >
          재료 수정
        </button>
      </div>

      <RecipeOptionsPanel value={options} disabled={loading} onChange={onOptionsChange} />

      <div className="actions actions-start">
        <button
          type="button"
          className="btn btn-primary"
          onClick={generate}
          disabled={loading || usableCount === 0}
        >
          {loading ? (
            <>
              <span className="spinner" aria-hidden /> 레시피 만드는 중... {elapsed}초
            </>
          ) : status === "idle" ? (
            "레시피 추천"
          ) : (
            "다시 추천"
          )}
        </button>
        {/* 스크린리더가 변경을 읽도록 영역은 항상 두고 내용만 바꾼다 */}
        <div ref={statusRef} className="muted small" role="status" tabIndex={-1}>
          {loading
            ? "레시피를 만드는 중이에요. 보통 40~60초쯤 걸리고, 최대 1분 30초까지 기다려 주세요."
            : status === "done"
              ? `레시피 ${recipes.length}개를 추천했어요.`
              : ""}
        </div>
      </div>

      {usableCount === 0 && (
        <p className="alert" role="alert">
          모든 재료가 제외 목록에 걸려 있어요. 제외할 재료를 확인해 주세요.
        </p>
      )}

      {status === "error" && error && (
        <div className="alert" role="alert">
          <p>{error}</p>
        </div>
      )}

      {loading && (
        <ul className="recipe-grid" aria-hidden>
          {[0, 1, 2].map((i) => (
            <li key={i} className="recipe-card skeleton">
              <span className="sk sk-title" />
              <span className="sk sk-line" />
              <span className="sk sk-line short" />
            </li>
          ))}
        </ul>
      )}

      {!loading && status !== "idle" && recipes.length > 0 && (
        <ul className="recipe-grid" aria-label="추천 레시피">
          {recipes.map((r) => (
            <li key={r.title}>
              <button type="button" className="recipe-card" onClick={() => setSelected(r)}>
                <strong className="recipe-title">{r.title}</strong>
                {r.summary && <span className="recipe-summary">{r.summary}</span>}
                <span className="recipe-meta">
                  <span>⏱ {r.time_minutes}분</span>
                  <span>{r.difficulty}</span>
                  <span>{r.servings}인분</span>
                </span>
                <span className={`badge ${r.ingredients_need.length === 0 ? "badge-ok" : "badge-need"}`}>
                  {r.ingredients_need.length === 0
                    ? "지금 재료로 바로 가능"
                    : `추가 필요 재료 ${r.ingredients_need.length}개`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!loading && status === "done" && recipes.length === 0 && (
        <p className="empty">조건에 맞는 레시피가 없어요. 다른 재료 조합이나 옵션으로 시도해 보세요.</p>
      )}

      <RecipeDetail
        recipe={selected}
        onClose={() => setSelected(null)}
        actions={
          selected && (
            <>
              {saver.messageFor(selected) && (
                <p className={saver.messageFor(selected)?.kind === "error" ? "alert save-msg" : "notice save-msg"} role="status">
                  {saver.messageFor(selected)?.text}
                </p>
              )}
              <button
                type="button"
                className={`btn ${saver.isSaved(selected) ? "btn-saved" : "btn-ghost"}`}
                aria-pressed={saver.isSaved(selected)}
                disabled={saver.isBusy(selected)}
                onClick={() => saver.toggle(selected)}
              >
                {saver.isSaved(selected) ? "★ 저장됨" : "☆ 저장"}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setSelected(null);
                  onEditIngredients();
                }}
              >
                재료 수정
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  // 모달이 닫히면 포커스가 돌아갈 카드가 스켈레톤으로 사라지므로, 진행 안내로 옮긴다
                  setSelected(null);
                  void generate();
                  requestAnimationFrame(() => statusRef.current?.focus());
                }}
              >
                다시 추천
              </button>
            </>
          )
        }
      />

      <AuthDialog
        open={saver.pendingLogin !== null}
        notice="레시피를 저장하려면 로그인해 주세요. 로그인하면 바로 저장돼요."
        onClose={saver.cancelLogin}
        onSuccess={saver.onLoggedIn}
      />
    </div>
  );
}
