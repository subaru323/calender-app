import type { CompressedImage } from "./image";
import type { RawShifts, RawTimetable, TimetableFilter, VisionKind } from "./vision";
import { todayKey } from "./utils";

/** /api/vision へのリクエスト本文（api/vision.ts と同じ形） */
export interface VisionRequestBody {
  kind: VisionKind;
  image: string; // base64（data: 接頭辞なし）
  mimeType: string;
  today: string; // "YYYY-MM-DD"
  personName?: string; // シフト表で本人の行を特定する名前
  filter?: TimetableFilter; // 時間割表で自分の分を特定する条件
}

export interface VisionOptions {
  personName?: string;
  filter?: TimetableFilter;
}

/**
 * 画像を VLM（サーバー側の Gemini）に渡して、時間割/シフトの生データを得る。
 * API キーはサーバー関数側にのみ置き、ブラウザには出さない。
 */
export async function requestVision(
  kind: "timetable",
  image: CompressedImage,
  options?: VisionOptions,
): Promise<RawTimetable>;
export async function requestVision(
  kind: "shift",
  image: CompressedImage,
  options?: VisionOptions,
): Promise<RawShifts>;
export async function requestVision(
  kind: VisionKind,
  image: CompressedImage,
  { personName, filter }: VisionOptions = {},
): Promise<RawTimetable | RawShifts> {
  const body: VisionRequestBody = {
    kind,
    image: image.base64,
    mimeType: image.mimeType,
    today: todayKey(),
    ...(personName?.trim() ? { personName: personName.trim() } : {}),
    ...(filter ? { filter } : {}),
  };

  let res: Response;
  try {
    res = await fetch("/api/vision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("通信に失敗しました。電波の良い場所でもう一度お試しください。");
  }

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `読み取りに失敗しました（${res.status}）。`;
    throw new Error(message);
  }
  if (!data || typeof data !== "object") {
    throw new Error("読み取り結果の形式が正しくありません。");
  }
  return data as RawTimetable | RawShifts;
}
