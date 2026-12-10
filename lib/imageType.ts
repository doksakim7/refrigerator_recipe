// 파일 앞부분 바이트(매직 바이트)로 실제 이미지 형식을 판별한다.
// 클라이언트가 보낸 MIME 타입은 위조할 수 있으므로 이것으로 다시 확인한다.
export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export function sniffImageType(bytes: Uint8Array): ImageMime | null {
  const at = (i: number) => bytes[i];
  const ascii = (start: number, text: string) =>
    [...text].every((ch, i) => bytes[start + i] === ch.charCodeAt(0));

  // JPEG: FF D8 FF
  if (bytes.length >= 3 && at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((b, i) => at(i) === b)) {
    return "image/png";
  }
  // WebP: "RIFF" ???? "WEBP"
  if (bytes.length >= 12 && ascii(0, "RIFF") && ascii(8, "WEBP")) {
    return "image/webp";
  }
  return null;
}
