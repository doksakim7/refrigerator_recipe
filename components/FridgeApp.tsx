"use client";

import { useEffect, useRef, useState } from "react";
import ImageUploader from "./ImageUploader";
import IngredientEditor from "./IngredientEditor";
import RecipePanel from "./RecipePanel";
import { resizeImage } from "@/lib/resizeImage";
import type { Ingredient } from "@/lib/ingredients";
import { DEFAULT_OPTIONS, type RecipeOptions } from "@/lib/recipes";

type Phase = "empty" | "selected" | "recognizing" | "editing" | "confirmed";

/** 서버로 보내는 이미지 상한 (리사이즈 후 기준, 서버와 동일) */
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/** 서버 전체 마감(60초)보다 약간 길게 잡은 클라이언트 타임아웃 */
const CLIENT_TIMEOUT_MS = 70_000;

export default function FridgeApp() {
  const [phase, setPhase] = useState<Phase>("empty");
  const [image, setImage] = useState<Blob | null>(null); // 리사이즈된 전송용 이미지
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [recognizeError, setRecognizeError] = useState<string | null>(null);
  // 추천 옵션은 재료가 바뀌어도 유지한다 (Step 3에서 프로필 값으로 초기화 예정)
  const [recipeOptions, setRecipeOptions] = useState<RecipeOptions>(DEFAULT_OPTIONS);
  const abortRef = useRef<AbortController | null>(null);
  const selectTokenRef = useRef(0);
  const ingredientSectionRef = useRef<HTMLElement>(null);

  // 미리보기 blob URL 정리
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const hasWork = ingredients.length > 0 && (phase === "editing" || phase === "confirmed");

  async function selectFile(next: File) {
    if (
      hasWork &&
      !window.confirm("새 사진을 올리면 지금 재료 목록이 지워져요. 계속할까요?")
    ) {
      return;
    }

    // 사진을 연달아 고르면 마지막 선택만 반영한다
    const token = ++selectTokenRef.current;
    abortRef.current?.abort();
    setUploadError(null);
    setRecognizeError(null);
    setPreparing(true);

    // 고해상도 사진도 받을 수 있게, 먼저 줄인 뒤 크기를 판단한다
    const resized = await resizeImage(next);
    if (token !== selectTokenRef.current) return;
    setPreparing(false);

    if (resized.size > MAX_UPLOAD_BYTES) {
      setUploadError("사진을 줄여도 10MB가 넘어요. 다른 사진을 선택해 주세요.");
      return;
    }

    setImage(resized);
    setPreviewUrl(URL.createObjectURL(next));
    setIngredients([]);
    setPhase("selected");
  }

  async function recognize() {
    if (!image) return;
    if (
      phase === "editing" &&
      ingredients.length > 0 &&
      !window.confirm("다시 인식하면 지금 편집한 재료 목록이 새 결과로 바뀌어요. 계속할까요?")
    ) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, CLIENT_TIMEOUT_MS);

    // "다시 인식"이 실패하면 편집하던 목록으로 돌아간다
    const fallbackPhase: Phase = phase === "editing" ? "editing" : "selected";

    setPhase("recognizing");
    setRecognizeError(null);
    setUploadError(null);
    try {
      const form = new FormData();
      const ext = image.type === "image/jpeg" ? "jpg" : image.type.split("/")[1];
      form.append("image", image, `fridge.${ext}`);

      const res = await fetch("/api/recognize", {
        method: "POST",
        body: form,
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ingredients?: Ingredient[];
        error?: string;
      };
      if (!res.ok || !data.ingredients) {
        throw new Error(data.error ?? "재료 인식에 실패했어요. 다시 시도해 주세요.");
      }
      setIngredients(data.ingredients);
      setPhase("editing");
    } catch (err) {
      // 사용자가 새 사진을 골라 취소한 경우는 조용히 끝낸다
      if (controller.signal.aborted && !timedOut) return;
      setRecognizeError(
        timedOut
          ? "응답이 너무 늦어요. 잠시 후 다시 시도해 주세요."
          : err instanceof TypeError
            ? "네트워크 연결을 확인해 주세요."
            : err instanceof Error
              ? err.message
              : "재료 인식에 실패했어요.",
      );
      setPhase(fallbackPhase);
    } finally {
      clearTimeout(timer);
    }
  }

  function editIngredients() {
    setPhase("editing");
    ingredientSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const busy = phase === "recognizing";
  const showEditor = phase === "editing" || phase === "confirmed";
  const confirmedNames = phase === "confirmed" ? ingredients.map((i) => i.name) : [];
  // 확정된 재료 구성이 바뀌면 레시피 패널을 새로 만들어 이전 추천 결과를 비운다
  const recipePanelKey = ingredients.map((i) => i.name).join("|");

  return (
    <div className="page">
      <header className="header">
        <h1 className="logo">
          <span aria-hidden>🧊</span> 냉장고 레시피
        </h1>
        {/* Step 3: 로그인 / 프로필 버튼 자리 */}
        <div className="header-slot" aria-hidden />
      </header>

      <main className="main">
        <p className="intro">
          냉장고 사진을 올리면 AI가 재료를 찾아줘요. 틀린 재료는 고치고, 빠진 재료는 추가해 주세요.
        </p>

        <div className="grid">
          <section className="card" aria-labelledby="photo-title">
            <h2 id="photo-title" className="card-title">
              <span className="step">1</span> 냉장고 사진
            </h2>
            <ImageUploader
              previewUrl={previewUrl}
              disabled={busy || preparing}
              onSelect={selectFile}
              onError={(message) => {
                setUploadError(message);
              }}
            />
            {preparing && <p className="muted small">사진을 준비하는 중...</p>}
            {uploadError && (
              <p className="alert" role="alert">
                {uploadError}
              </p>
            )}
          </section>

          <section
            ref={ingredientSectionRef}
            className="card"
            aria-labelledby="ingredient-title"
            aria-busy={busy}
          >
            <h2 id="ingredient-title" className="card-title">
              <span className="step">2</span> 재료 목록
            </h2>

            {phase === "empty" && (
              <p className="muted">먼저 왼쪽에 냉장고 사진을 올려 주세요.</p>
            )}

            {(phase === "selected" || busy) && (
              <button type="button" className="btn btn-primary btn-block" onClick={recognize} disabled={busy}>
                {busy ? (
                  <>
                    <span className="spinner" aria-hidden /> 재료 인식 중... (최대 1분)
                  </>
                ) : recognizeError ? (
                  "다시 시도"
                ) : (
                  "재료 인식"
                )}
              </button>
            )}

            {recognizeError && (
              <p className="alert" role="alert">
                {recognizeError}
              </p>
            )}

            {showEditor && (
              <>
                <IngredientEditor
                  items={ingredients}
                  readOnly={phase === "confirmed"}
                  onChange={setIngredients}
                />
                <div className="actions">
                  {phase === "editing" ? (
                    <>
                      <button type="button" className="btn btn-ghost" onClick={recognize}>
                        다시 인식
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={ingredients.length === 0}
                        onClick={() => setPhase("confirmed")}
                      >
                        이 재료로 확정 ({ingredients.length})
                      </button>
                    </>
                  ) : (
                    <button type="button" className="btn btn-ghost" onClick={() => setPhase("editing")}>
                      재료 다시 편집
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        </div>

        <section className="card recipe-slot" aria-labelledby="recipe-title">
          <h2 id="recipe-title" className="card-title">
            <span className="step">3</span> 레시피 추천
          </h2>
          <RecipePanel
            key={recipePanelKey}
            ingredients={confirmedNames}
            confirmed={phase === "confirmed"}
            options={recipeOptions}
            onOptionsChange={setRecipeOptions}
            onEditIngredients={editIngredients}
          />
        </section>
      </main>
    </div>
  );
}
