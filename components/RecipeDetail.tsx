"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import type { Recipe } from "@/lib/recipes";

interface Props {
  recipe: Recipe | null;
  onClose: () => void;
  /** 하단 버튼들 (추천 화면: 저장·재료 수정·다시 추천 / 내 레시피: 삭제) */
  actions?: ReactNode;
  /** 조리 순서 아래에 붙는 영역 (예: 메모) */
  children?: ReactNode;
}

/** 레시피 상세 모달 (네이티브 <dialog>: 포커스 가두기·Esc 닫기를 브라우저가 처리) */
export default function RecipeDetail({ recipe, onClose, actions, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId(); // 추천 화면과 내 레시피 화면에 동시에 있을 수 있어 인스턴스별 id

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (recipe && !dialog.open) dialog.showModal();
    if (!recipe && dialog.open) dialog.close();
  }, [recipe]);

  return (
    <dialog
      ref={ref}
      className="recipe-dialog"
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        // 바깥(배경) 클릭 시 닫기
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {recipe && (
        <div className="dialog-body">
          <header className="dialog-header">
            <div>
              <h2 id={titleId}>{recipe.title}</h2>
              {recipe.summary && <p className="muted">{recipe.summary}</p>}
            </div>
            <button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}>
              ×
            </button>
          </header>

          <p className="meta">
            <span>⏱ {recipe.time_minutes}분</span>
            <span>· {recipe.difficulty}</span>
            <span>· {recipe.servings}인분</span>
          </p>

          <section>
            <h3>재료</h3>
            <ul className="ingredient-list">
              {recipe.ingredients_have.map((i) => (
                <li key={`h-${i.name}`} className="have">
                  <span className="tag tag-have">보유</span>
                  <span>{i.name}</span>
                  {i.amount && <span className="amount">{i.amount}</span>}
                </li>
              ))}
              {recipe.ingredients_need.map((i) => (
                <li key={`n-${i.name}`} className="need">
                  <span className="tag tag-need">필요</span>
                  <span>{i.name}</span>
                  {i.amount && <span className="amount">{i.amount}</span>}
                </li>
              ))}
            </ul>
            {recipe.seasonings.length > 0 && (
              <p className="muted small seasonings">
                기본 양념(있다고 가정): {recipe.seasonings.join(", ")}
              </p>
            )}
          </section>

          <section>
            <h3>조리 순서</h3>
            <ol className="steps">
              {recipe.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </section>

          {children}

          {actions && <footer className="actions">{actions}</footer>}
        </div>
      )}
    </dialog>
  );
}
