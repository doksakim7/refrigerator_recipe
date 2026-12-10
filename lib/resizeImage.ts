// 브라우저에서 이미지를 긴 변 기준 maxSide 이하로 줄이고 JPEG로 압축한다.
// 실패하면(지원하지 않는 브라우저 등) 원본 파일을 그대로 돌려준다.
export async function resizeImage(file: File, maxSide = 1280, quality = 0.85): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality),
    );
    // 줄였는데 오히려 커졌다면 원본 사용
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
