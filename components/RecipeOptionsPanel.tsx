"use client";

import { useState, type FormEvent } from "react";
import { ingredientKey, MAX_NAME_LENGTH, normalizeName } from "@/lib/ingredients";
import {
  DIFFICULTIES,
  LIMITS,
  TIME_LIMITS,
  type Difficulty,
  type RecipeOptions,
  type TimeLimit,
} from "@/lib/recipes";

interface Props {
  value: RecipeOptions;
  disabled?: boolean;
  onChange: (next: RecipeOptions) => void;
}

export default function RecipeOptionsPanel({ value, disabled, onChange }: Props) {
  const [excludeInput, setExcludeInput] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const set = <K extends keyof RecipeOptions>(key: K, v: RecipeOptions[K]) =>
    onChange({ ...value, [key]: v });

  function addExclude(e: FormEvent) {
    e.preventDefault();
    const name = normalizeName(excludeInput);
    if (!name) {
      setMessage("제외할 재료 이름을 입력해 주세요.");
      return;
    }
    if (value.exclude.some((x) => ingredientKey(x) === ingredientKey(name))) {
      setMessage(`"${name}"은(는) 이미 제외 목록에 있어요.`);
      return;
    }
    if (value.exclude.length >= LIMITS.exclude) {
      setMessage(`제외 재료는 최대 ${LIMITS.exclude}개까지 넣을 수 있어요.`);
      return;
    }
    set("exclude", [...value.exclude, name]);
    setExcludeInput("");
    setMessage(null);
  }

  const summary = [
    `${value.servings}인분`,
    value.maxMinutes ? `${value.maxMinutes}분 이내` : "시간 제한 없음",
    value.difficulty ?? "난이도 상관없음",
    value.exclude.length ? `제외 ${value.exclude.length}개` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <details className="options">
      <summary>
        <span>추천 옵션</span>
        <span className="muted small">{summary}</span>
      </summary>

      <fieldset className="options-body" disabled={disabled}>
        <label className="option">
          <span>인원수</span>
          <select
            value={value.servings}
            onChange={(e) => set("servings", Number(e.target.value))}
          >
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}인분
              </option>
            ))}
          </select>
        </label>

        <label className="option">
          <span>최대 조리 시간</span>
          <select
            value={value.maxMinutes ?? ""}
            onChange={(e) =>
              set("maxMinutes", e.target.value ? (Number(e.target.value) as TimeLimit) : null)
            }
          >
            <option value="">제한 없음</option>
            {TIME_LIMITS.map((m) => (
              <option key={m} value={m}>
                {m}분 이내
              </option>
            ))}
          </select>
        </label>

        <label className="option">
          <span>난이도</span>
          <select
            value={value.difficulty ?? ""}
            onChange={(e) =>
              set("difficulty", e.target.value ? (e.target.value as Difficulty) : null)
            }
          >
            <option value="">상관없음</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>

        <div className="option option-wide">
          <span id="exclude-label">제외할 재료 · 알레르기</span>
          {value.exclude.length > 0 && (
            <ul className="chips" aria-labelledby="exclude-label">
              {value.exclude.map((name) => (
                <li key={ingredientKey(name)} className="chip chip-exclude">
                  <span className="chip-text">{name}</span>
                  <button
                    type="button"
                    className="chip-remove"
                    aria-label={`${name} 제외 해제`}
                    onClick={() =>
                      set(
                        "exclude",
                        value.exclude.filter((x) => x !== name),
                      )
                    }
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form className="add-form" onSubmit={addExclude}>
            <input
              value={excludeInput}
              maxLength={MAX_NAME_LENGTH}
              placeholder="예: 땅콩, 새우"
              aria-label="제외할 재료 이름"
              onChange={(e) => {
                setExcludeInput(e.target.value);
                if (message) setMessage(null);
              }}
              onKeyDown={(e) => {
                // 한글 조합 중 Enter로 폼이 두 번 제출되는 것 방지
                if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault();
              }}
            />
            <button type="submit" className="btn">
              제외
            </button>
          </form>
          {message && (
            <p className="field-error" role="alert">
              {message}
            </p>
          )}
          <p className="muted small">
            제외한 재료는 레시피의 재료·양념·조리 과정 어디에도 쓰이지 않아요. 보유 재료 목록에 있어도 추천에서 빠져요.
          </p>
        </div>
      </fieldset>
    </details>
  );
}
