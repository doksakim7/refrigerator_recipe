"use client";

import { useState } from "react";
import { useSession } from "./SessionProvider";
import { api } from "@/lib/clientApi";
import type { Recipe } from "@/lib/recipes";

export interface SaverMessage {
  key: string;
  kind: "info" | "error";
  text: string;
}

/**
 * 레시피를 내용으로 구분하는 키. 서버도 내용(해시)으로 중복을 판별하므로,
 * 제목은 같고 내용이 다른 레시피를 같은 것으로 보지 않게 제목 대신 이 키를 쓴다.
 */
const recipeKey = (r: Recipe) => JSON.stringify(r);

/**
 * 추천 레시피 저장/저장 취소.
 * - 비로그인이면 로그인 모달을 띄우고, 로그인에 성공하면 그 레시피 저장을 이어서 한다.
 * - 저장 취소는 화면을 먼저 바꾸고(낙관적), 실패하면 되돌린다.
 */
export function useRecipeSaver(sourceIngredients: string[]) {
  const session = useSession();
  const [savedIds, setSavedIds] = useState<Record<string, string>>({}); // 레시피 키 → 저장 ID
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<SaverMessage | null>(null);
  const [pendingLogin, setPendingLogin] = useState<Recipe | null>(null);

  const markSaved = (key: string, id: string) => setSavedIds((s) => ({ ...s, [key]: id }));
  const unmark = (key: string) =>
    setSavedIds((s) => {
      const next = { ...s };
      delete next[key];
      return next;
    });

  async function save(recipe: Recipe) {
    const key = recipeKey(recipe);
    setBusyKey(key);
    setMessage(null);
    const res = await api<{ recipe?: { id: string }; id?: string }>("/api/recipes/saved", {
      method: "POST",
      body: { recipe, source_ingredients: sourceIngredients },
    });
    setBusyKey(null);
    if (res.ok && res.data.recipe) {
      markSaved(key, res.data.recipe.id);
      setMessage({ key, kind: "info", text: "내 레시피에 저장했어요." });
    } else if (res.status === 409 && res.data.id) {
      markSaved(key, res.data.id);
      setMessage({ key, kind: "info", text: "이미 저장된 레시피예요." });
    } else if (res.status === 401) {
      // 세션 만료: 화면 상태는 그대로 두고 다시 로그인하게 한다
      session.markSignedOut();
      setPendingLogin(recipe);
    } else {
      setMessage({ key, kind: "error", text: res.data.error ?? "저장하지 못했어요. 다시 시도해 주세요." });
    }
  }

  async function unsave(recipe: Recipe, id: string) {
    const key = recipeKey(recipe);
    setBusyKey(key);
    setMessage(null);
    unmark(key); // 낙관적 반영
    const res = await api(`/api/recipes/saved/${id}`, { method: "DELETE", body: {} });
    setBusyKey(null);
    if (res.ok || res.status === 404) {
      setMessage({ key, kind: "info", text: "저장을 취소했어요." });
      return;
    }
    markSaved(key, id); // 실패하면 되돌린다
    if (res.status === 401) {
      session.markSignedOut();
      setPendingLogin(recipe);
      return;
    }
    setMessage({ key, kind: "error", text: res.data.error ?? "저장 취소에 실패했어요. 다시 시도해 주세요." });
  }

  function toggle(recipe: Recipe) {
    if (busyKey) return;
    const id = savedIds[recipeKey(recipe)];
    if (id) void unsave(recipe, id);
    else if (session.status !== "user") setPendingLogin(recipe);
    else void save(recipe);
  }

  /** 로그인 모달에서 로그인에 성공했을 때 */
  async function onLoggedIn() {
    const recipe = pendingLogin;
    setPendingLogin(null);
    const status = await session.refresh();
    if (status === "user" && recipe) await save(recipe);
  }

  return {
    isSaved: (recipe: Recipe) => Boolean(savedIds[recipeKey(recipe)]),
    isBusy: (recipe: Recipe) => busyKey === recipeKey(recipe),
    messageFor: (recipe: Recipe) => (message?.key === recipeKey(recipe) ? message : null),
    toggle,
    pendingLogin,
    cancelLogin: () => setPendingLogin(null),
    onLoggedIn,
  };
}
