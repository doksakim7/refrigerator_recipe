"use client";

import { useRef, useState, type DragEvent } from "react";

export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
/** 원본 사진 상한. 선택 후 브라우저에서 줄이므로 서버 상한(10MB)보다 크게 받는다. */
export const MAX_RAW_BYTES = 40 * 1024 * 1024;

interface Props {
  previewUrl: string | null;
  disabled?: boolean;
  onSelect: (file: File) => void;
  onError: (message: string) => void;
}

export default function ImageUploader({ previewUrl, disabled, onSelect, onError }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      onError("JPEG, PNG, WebP 이미지만 올릴 수 있어요.");
      return;
    }
    if (file.size === 0) {
      onError("빈 파일이에요. 다른 사진을 선택해 주세요.");
      return;
    }
    if (file.size > MAX_RAW_BYTES) {
      onError("사진이 너무 커요. 40MB 이하 사진을 선택해 주세요.");
      return;
    }
    onSelect(file);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (!disabled) handleFiles(e.dataTransfer.files);
  }

  const openPicker = () => inputRef.current?.click();

  return (
    <div className="uploader">
      <div
        className={`dropzone${dragging ? " dragging" : ""}${previewUrl ? " has-image" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-label="냉장고 사진 올리기: 클릭하거나 파일을 끌어다 놓으세요"
        aria-disabled={disabled}
        onClick={() => !disabled && openPicker()}
        onKeyDown={(e) => {
          if (!disabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            openPicker();
          }
        }}
      >
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- 로컬 blob 미리보기
          <img src={previewUrl} alt="업로드한 냉장고 사진 미리보기" className="preview" />
        ) : (
          <div className="dropzone-guide">
            <span className="dropzone-icon" aria-hidden>
              📷
            </span>
            <strong>냉장고 사진을 끌어다 놓거나 클릭해서 선택하세요</strong>
            <span className="muted">JPEG · PNG · WebP (큰 사진은 자동으로 줄여서 보내요)</span>
          </div>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        hidden
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = ""; // 같은 파일을 다시 골라도 onChange가 동작하도록
        }}
      />

      {previewUrl && (
        <button type="button" className="btn btn-ghost" onClick={openPicker} disabled={disabled}>
          다른 사진으로 바꾸기
        </button>
      )}
    </div>
  );
}
