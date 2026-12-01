// 画像を長辺 maxSide px の JPEG に縮小し、base64（data: 接頭辞なし）で返す。
// サーバー関数の本文サイズ上限に収めるため、送信前に必ず通す。

export interface CompressedImage {
  base64: string;
  mimeType: "image/jpeg";
  bytes: number;
  width: number;
  height: number;
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("この画像は読み込めませんでした。JPEG か PNG でお試しください。"));
    };
    img.src = url;
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("画像の変換に失敗しました。"));
    reader.readAsDataURL(blob);
  });
}

export async function compressImage(
  file: File,
  maxSide = 1600,
  quality = 0.85,
): Promise<CompressedImage> {
  if (!file.type.startsWith("image/")) {
    throw new Error("画像ファイルを選んでください。");
  }
  const img = await loadImage(file);
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("画像の変換に失敗しました。");
  // 透過 PNG のスクショ対策で白背景を敷く
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("画像の変換に失敗しました。"))),
      "image/jpeg",
      quality,
    ),
  );
  return {
    base64: await blobToBase64(blob),
    mimeType: "image/jpeg",
    bytes: blob.size,
    width,
    height,
  };
}
