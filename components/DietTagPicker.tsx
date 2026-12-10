"use client";

import { useId } from "react";
import { DIET_TAGS, type DietTag } from "@/lib/recipes";

interface Props {
  value: DietTag[];
  disabled?: boolean;
  onChange: (next: DietTag[]) => void;
}

/** 식단 선호 태그 (정해진 목록에서 켜고 끄기) */
export default function DietTagPicker({ value, disabled, onChange }: Props) {
  // 숨겨진 페이지(Activity)도 DOM에 남으므로 고정 id 대신 인스턴스별 id를 쓴다
  const labelId = useId();
  return (
    <div className="option option-wide">
      <span id={labelId}>식단 선호</span>
      <div className="toggle-group" role="group" aria-labelledby={labelId}>
        {DIET_TAGS.map((tag) => {
          const on = value.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              className={`toggle${on ? " toggle-on" : ""}`}
              aria-pressed={on}
              disabled={disabled}
              onClick={() => onChange(on ? value.filter((t) => t !== tag) : DIET_TAGS.filter((t) => t === tag || value.includes(t)))}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </div>
  );
}
