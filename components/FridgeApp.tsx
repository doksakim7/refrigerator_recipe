"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import ImageUploader from "./ImageUploader";
import IngredientEditor from "./IngredientEditor";
import RecipePanel from "./RecipePanel";
import { useSession } from "./SessionProvider";
import { resizeImage } from "@/lib/resizeImage";
import { ingredientKey, type Ingredient } from "@/lib/ingredients";
import type { Profile } from "@/lib/profile";
import { DEFAULT_OPTIONS, LIMITS, type RecipeOptions } from "@/lib/recipes";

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
  // 추천 옵션은 재료가 바뀌어도 유지한다. 로그인하면 프로필 값을 기본값으로 채운다.
  const [recipeOptions, setRecipeOptions] = useState<RecipeOptions>(DEFAULT_OPTIONS);
  const { profile } = useSession();
  // 사용자가 옵션을 직접 바꿨는지. 바꿨다면 프로필 값으로 조용히 덮어쓰지 않는다.
  const optionsTouchedRef = useRef(false);
  // 마지막으로 적용·확인한 프로필과, 그때 넣은 알레르기 (프로필에서 지운 알레르기를 빼기 위해)
  const seenProfileRef = useRef<string | null>(null);
  const appliedAllergiesRef = useRef<string[]>([]);
  const [profileOffer, setProfileOffer] = useState(false);

  const applyProfile = useCallback((p: Profile) => {
    const previous = new Set(appliedAllergiesRef.current.map(ingredientKey));
    setRecipeOptions((o) => {
      const manual = o.exclude.filter((x) => !previous.has(ingredientKey(x)));
      const merged = [...p.allergies, ...manual].filter(
        (x, i, all) => all.findIndex((y) => ingredientKey(y) === ingredientKey(x)) === i,
      );
      return { ...o, servings: p.default_servings, exclude: merged.slice(0, LIMITS.exclude), diet: p.diet_tags };
    });
    appliedAllergiesRef.current = p.allergies;
    optionsTouchedRef.current = false;
    setProfileOffer(false);
  }, []);

  // 프로필(알레르기·식단 선호·기본 인원수)을 옵션 기본값으로 넣는다.
  // - 사용자가 아직 옵션을 건드리지 않았으면 바로 적용
  // - 이미 바꿨다면(예: 추천을 받다가 로그인 모달로 로그인) 덮어쓰지 않고 "프로필 값 적용"을 제안
  useEffect(() => {
    if (!profile) return;
    const signature = JSON.stringify(profile);
    if (seenProfileRef.current === signature) return;
    seenProfileRef.current = signature;
    if (optionsTouchedRef.current) setProfileOffer(true);
    else applyProfile(profile);
  }, [profile, applyProfile]);

  const changeOptions = useCallback((next: RecipeOptions) => {
    optionsTouchedRef.current = true;
    setRecipeOptions(next);
  }, []);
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
          {profileOffer && profile && (
            <div className="notice profile-offer" role="status">
              <span>
                프로필 기본값({profile.default_servings}인분
                {profile.allergies.length > 0 && ` · 제외 ${profile.allergies.join(", ")}`}
                {profile.diet_tags.length > 0 && ` · ${profile.diet_tags.join(", ")}`})이 있어요. 지금 옵션은 그대로 뒀어요.
              </span>
              <span className="profile-offer-actions">
                <button type="button" className="btn btn-sm" onClick={() => applyProfile(profile)}>
                  프로필 값 적용
                </button>
                <button type="button" className="link-btn" onClick={() => setProfileOffer(false)}>
                  닫기
                </button>
              </span>
            </div>
          )}
          <RecipePanel
            key={recipePanelKey}
            ingredients={confirmedNames}
            confirmed={phase === "confirmed"}
            options={recipeOptions}
            onOptionsChange={changeOptions}
            onEditIngredients={editIngredients}
          />
        </section>
      </main>
  );
}
