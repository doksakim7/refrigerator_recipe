"use client";

import { useId, useState } from "react";
import { ingredientKey, MAX_NAME_LENGTH, normalizeName } from "@/lib/ingredients";

interface Props {
  label: string;
  items: string[];
  max: number;
  placeholder?: string;
  addLabel?: string;
  hint?: string;
  disabled?: boolean;
  onChange: (next: string[]) => void;
}

/**
 * 재료 이름 태그 입력 (제외 재료·알레르기).
 * 다른 <form> 안에서도 쓸 수 있게 자체 form을 만들지 않고 Enter·버튼으로 추가한다.
 */
export default function TagInput({ label, items, max, placeholder, addLabel = "추가", hint, disabled, onChange }: Props) {
  const id = useId();
  const [input, setInput] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  function add() {
    const name = normalizeName(input);
    if (!name) {
      setMessage("재료 이름을 입력해 주세요.");
      return;
    }
    if (items.some((x) => ingredientKey(x) === ingredientKey(name))) {
      setMessage(`"${name}"은(는) 이미 목록에 있어요.`);
      return;
    }
    if (items.length >= max) {
      setMessage(`최대 ${max}개까지 넣을 수 있어요.`);
      return;
    }
    onChange([...items, name]);
    setInput("");
    setMessage(null);
  }

  return (
    <div className="option option-wide">
      <span id={`${id}-label`}>{label}</span>
      {items.length > 0 && (
        <ul className="chips" aria-labelledby={`${id}-label`}>
          {items.map((name) => (
            <li key={ingredientKey(name)} className="chip chip-exclude">
              <span className="chip-text">{name}</span>
              <button
                type="button"
                className="chip-remove"
                aria-label={`${name} 빼기`}
                disabled={disabled}
                onClick={() => onChange(items.filter((x) => x !== name))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="add-form">
        <input
          value={input}
          maxLength={MAX_NAME_LENGTH}
          placeholder={placeholder}
          aria-label={`${label}에 추가할 이름`}
          disabled={disabled}
          onChange={(e) => {
            setInput(e.target.value);
            if (message) setMessage(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault(); // 바깥 form 제출 방지
            if (!e.nativeEvent.isComposing) add(); // 한글 조합 중 Enter는 무시
          }}
        />
        <button type="button" className="btn" onClick={add} disabled={disabled}>
          {addLabel}
        </button>
      </div>
      {message && (
        <p className="field-error" role="alert">
          {message}
        </p>
      )}
      {hint && <p className="muted small">{hint}</p>}
    </div>
  );
}
