"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  ingredientKey,
  MAX_NAME_LENGTH,
  normalizeName,
  type Ingredient,
} from "@/lib/ingredients";

interface Props {
  items: Ingredient[];
  readOnly?: boolean;
  onChange: (items: Ingredient[]) => void;
}

const CONFIDENCE_LABEL = { high: "확실", medium: "보통", low: "확인 필요" } as const;

/** 이름 검증: 오류 메시지 또는 null */
function validate(name: string, items: Ingredient[], exceptIndex = -1): string | null {
  if (!name) return "재료 이름을 입력해 주세요.";
  if (name.length > MAX_NAME_LENGTH) return `재료 이름은 ${MAX_NAME_LENGTH}자 이하로 입력해 주세요.`;
  const key = ingredientKey(name);
  if (items.some((it, i) => i !== exceptIndex && ingredientKey(it.name) === key)) {
    return `"${name}"은(는) 이미 목록에 있어요.`;
  }
  return null;
}

export default function IngredientEditor({ items, readOnly, onChange }: Props) {
  const [newName, setNewName] = useState("");
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  // Esc로 취소한 직후 입력창이 사라지며 생기는 blur가 저장으로 이어지지 않게 막는다
  const skipBlurRef = useRef(false);

  function add(e: FormEvent) {
    e.preventDefault();
    const name = normalizeName(newName);
    const error = validate(name, items);
    if (error) {
      setMessage(error);
      return;
    }
    // 직접 추가한 재료는 사용자가 확인한 것이므로 high
    onChange([...items, { name, confidence: "high" }]);
    setNewName("");
    setMessage(null);
  }

  function startEdit(index: number) {
    if (readOnly) return;
    skipBlurRef.current = false; // 이전 취소에서 blur가 오지 않았어도 플래그가 남지 않게
    setEditIndex(index);
    setEditValue(items[index].name);
    setMessage(null);
  }

  function commitEdit() {
    if (skipBlurRef.current) {
      skipBlurRef.current = false;
      return;
    }
    if (editIndex === null) return;
    const name = normalizeName(editValue);
    const error = validate(name, items, editIndex);
    if (error) {
      setMessage(error);
      return;
    }
    // 사용자가 고친 재료는 확인된 것으로 본다
    onChange(items.map((it, i) => (i === editIndex ? { name, confidence: "high" } : it)));
    setEditIndex(null);
    setMessage(null);
  }

  function cancelEdit() {
    skipBlurRef.current = true;
    setEditIndex(null);
    setMessage(null);
  }

  function remove(index: number) {
    onChange(items.filter((_, i) => i !== index));
    if (editIndex === null) return;
    if (editIndex === index) {
      setEditIndex(null);
      setMessage(null);
    } else if (index < editIndex) {
      // 앞쪽 항목이 지워지면 편집 중인 항목의 위치도 한 칸 당겨진다
      setEditIndex(editIndex - 1);
    }
  }

  return (
    <div className="editor">
      {items.length > 0 ? (
        <ul className="chips" aria-label="인식된 재료 목록">
          {items.map((item, i) => (
            // 이름은 목록 안에서 항상 고유하므로(중복 차단) 위치 대신 이름을 key로 쓴다
            <li key={ingredientKey(item.name)} className={`chip chip-${item.confidence}`}>
              {editIndex === i ? (
                <input
                  className="chip-input"
                  value={editValue}
                  autoFocus
                  onFocus={(e) => e.currentTarget.select()} // 바로 덮어쓸 수 있게 전체 선택
                  maxLength={MAX_NAME_LENGTH}
                  aria-label={`${item.name} 이름 수정`}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    // 한글 조합 중 Enter는 무시 (조합 확정 Enter와 중복 처리 방지)
                    if (e.nativeEvent.isComposing) return;
                    if (e.key === "Enter") {
                      e.preventDefault();
                      commitEdit();
                    } else if (e.key === "Escape") {
                      cancelEdit();
                    }
                  }}
                  onBlur={commitEdit}
                />
              ) : (
                <button
                  type="button"
                  className="chip-name"
                  onClick={() => startEdit(i)}
                  disabled={readOnly}
                  title={readOnly ? undefined : "클릭해서 수정"}
                  aria-label={`${item.name}${item.confidence === "low" ? " (확인 필요)" : ""}, 클릭해서 수정`}
                >
                  {item.name}
                  {item.confidence === "low" && (
                    <span className="chip-badge">{CONFIDENCE_LABEL.low}</span>
                  )}
                </button>
              )}
              {!readOnly && (
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={`${item.name} 삭제`}
                  onMouseDown={(e) => e.preventDefault()} // 편집 중 blur 저장보다 먼저 처리
                  onClick={() => remove(i)}
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">재료를 찾지 못했어요. 아래에서 직접 추가해 주세요.</p>
      )}

      {!readOnly && (
        <form className="add-form" onSubmit={add}>
          <input
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              if (message) setMessage(null);
            }}
            onKeyDown={(e) => {
              // 한글 조합 중 Enter로 폼이 제출되면 마지막 글자가 남거나 두 번 제출됨
              if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault();
            }}
            placeholder="빠진 재료 추가 (예: 대파)"
            maxLength={MAX_NAME_LENGTH}
            aria-label="추가할 재료 이름"
          />
          <button type="submit" className="btn">
            추가
          </button>
        </form>
      )}

      {message && (
        <p className="field-error" role="alert">
          {message}
        </p>
      )}

      {!readOnly && items.some((it) => it.confidence === "low") && (
        <p className="muted small">
          <span className="legend-low" aria-hidden /> 표시된 재료는 AI가 확신하지 못한 항목이에요. 한 번 확인해 주세요.
        </p>
      )}
    </div>
  );
}
