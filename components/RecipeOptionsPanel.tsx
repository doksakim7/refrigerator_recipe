"use client";

import DietTagPicker from "./DietTagPicker";
import TagInput from "./TagInput";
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
  const set = <K extends keyof RecipeOptions>(key: K, v: RecipeOptions[K]) =>
    onChange({ ...value, [key]: v });

  const summary = [
    `${value.servings}인분`,
    value.maxMinutes ? `${value.maxMinutes}분 이내` : "시간 제한 없음",
    value.difficulty ?? "난이도 상관없음",
    value.exclude.length ? `제외 ${value.exclude.length}개` : null,
    value.diet.length ? value.diet.join("·") : null,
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

        <TagInput
          label="제외할 재료 · 알레르기"
          items={value.exclude}
          max={LIMITS.exclude}
          placeholder="예: 땅콩, 새우"
          addLabel="제외"
          disabled={disabled}
          onChange={(next) => set("exclude", next)}
          hint="제외한 재료는 레시피의 재료·양념·조리 과정 어디에도 쓰이지 않아요. 보유 재료 목록에 있어도 추천에서 빠져요."
        />

        <DietTagPicker value={value.diet} disabled={disabled} onChange={(next) => set("diet", next)} />
      </fieldset>
    </details>
  );
}
