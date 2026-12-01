import type { EventDraft } from "../types";
import { inferItemsSync } from "./items";
import { addDays, dateKey, parseDateKey, todayKey } from "./utils";
import {
  DEFAULT_PERIODS,
  cellKey,
  type Period,
  type TimetableGrid,
  type TimetableSeed,
} from "./timetable";

// ---- 画像からの読み取り（VLM）: モデル出力の検証・正規化 ----
// モデルの出力は信頼できない入力として扱い、ここで型・範囲・日付の妥当性を確定させる。

export type VisionKind = "timetable" | "shift";

/** 学部・学年などが混在する時間割表から、自分の分を絞り込む条件 */
export interface TimetableFilter {
  department?: string; // 学部・学科
  grade?: string; // 学年
  className?: string; // クラス・コース
  term?: string; // 学期
}

/** /api/vision が返す時間割の生データ */
export interface RawTimetable {
  /** 複数の学部・学年などが載っていて、条件なしでは絞れない */
  multipleGroups?: unknown;
  periods?: Array<{ label?: unknown; start?: unknown }>;
  cells?: Array<{ weekday?: unknown; period?: unknown; subject?: unknown; room?: unknown }>;
}

/** /api/vision が返すシフトの生データ */
export interface RawShifts {
  shifts?: Array<{
    year?: unknown;
    month?: unknown;
    day?: unknown;
    start?: unknown;
    end?: unknown;
    note?: unknown;
  }>;
}

export interface ShiftCandidate {
  date: string; // "YYYY-MM-DD"
  start: string; // "HH:MM"
  end?: string; // "HH:MM"（24時以降は "25:00" のように保持）
  note?: string;
}

const SHIFT_SERIES_PREFIX = "sf-";

function asInt(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v.trim()) : v;
  return typeof n === "number" && Number.isInteger(n) ? n : null;
}

function asText(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/**
 * "9:00" / "09:00" / "9：00" / "9時" / "9時30分" → "09:00"。
 * maxHour を 29 にすると "25:00" のような深夜表記を許容する。
 */
export function normalizeTime(v: unknown, maxHour = 23): string | null {
  if (typeof v !== "string") return null;
  const m = v.trim().match(/^(\d{1,2})\s*[:：時]\s*(\d{1,2})?\s*分?/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] === undefined ? 0 : Number(m[2]);
  if (h < 0 || h > maxHour || min < 0 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** 時間割の生データ → TimetableModal に渡せるシード */
export function timetableFromRaw(
  raw: RawTimetable,
): TimetableSeed & { skipped: number; conflicts: string[] } {
  const rawPeriods = Array.isArray(raw.periods) ? raw.periods : [];
  const periods: Period[] = rawPeriods.length
    ? rawPeriods.slice(0, 10).map((p, i) => ({
        label: asText(p?.label, 8) || `${i + 1}限`,
        time: normalizeTime(p?.start) ?? DEFAULT_PERIODS[i]?.time ?? "",
      }))
    : DEFAULT_PERIODS.map((p) => ({ ...p }));

  const grid: TimetableGrid = {};
  let skipped = 0;
  // 同じコマに別の科目があった場合の候補（選択科目や条件の絞り漏れ）
  const others = new Map<string, string[]>();
  const cells = Array.isArray(raw.cells) ? raw.cells : [];

  for (const c of cells) {
    const weekday = asInt(c?.weekday);
    const period = asInt(c?.period);
    const subject = asText(c?.subject, 40);
    if (weekday === null || weekday < 1 || weekday > 6 || period === null || period < 1 || period > 10 || !subject) {
      skipped++;
      continue;
    }
    const idx = period - 1;
    // 時限数が足りなければ補完
    while (periods.length <= idx) {
      const i = periods.length;
      periods.push({ label: `${i + 1}限`, time: DEFAULT_PERIODS[i]?.time ?? "" });
    }
    const key = cellKey(weekday, idx);
    if (grid[key]) {
      skipped++;
      const list = others.get(key) ?? [];
      if (grid[key].subject !== subject && !list.includes(subject)) {
        others.set(key, [...list, subject]);
      }
      continue;
    }
    const room = asText(c?.room, 20);
    grid[key] = room ? { subject, room } : { subject };
  }

  const includeSat = Object.keys(grid).some((k) => k.startsWith("6-"));
  const conflicts = [...others].map(([key, list]) => {
    const [weekday, idx] = key.split("-").map(Number);
    const day = "日月火水木金土"[weekday];
    return `${day}曜${periods[idx].label}: ${[grid[key].subject, ...list].join(" / ")}`;
  });
  return { grid, periods, includeSat, skipped, conflicts };
}

/** 月日が実在するか（2/30 などを弾く） */
function validYmd(y: number, m: number, d: number): boolean {
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

/**
 * 年が省略された月日の年を決める。
 * シフト表は「今月〜来月」が普通なので、今日より 60 日以上前になる場合は翌年とみなす
 * （12 月に 1 月分のシフト表を読む場合など）。
 */
export function inferYear(month: number, day: number, today: Date): number {
  const y = today.getFullYear();
  const candidate = new Date(y, month - 1, day);
  return candidate < addDays(today, -60) ? y + 1 : y;
}

/** シフトの生データ → 検証済み候補（日付・開始時刻順、重複除去） */
export function shiftsFromRaw(
  raw: RawShifts,
  today: Date = parseDateKey(todayKey()),
): { shifts: ShiftCandidate[]; skipped: number } {
  const list = Array.isArray(raw.shifts) ? raw.shifts : [];
  const seen = new Set<string>();
  const shifts: ShiftCandidate[] = [];
  let skipped = 0;
  const thisYear = today.getFullYear();

  for (const s of list) {
    const month = asInt(s?.month);
    const day = asInt(s?.day);
    const start = normalizeTime(s?.start);
    if (month === null || day === null || month < 1 || month > 12 || !start) {
      skipped++;
      continue;
    }
    const givenYear = asInt(s?.year);
    const year =
      givenYear !== null && givenYear >= thisYear - 1 && givenYear <= thisYear + 2
        ? givenYear
        : inferYear(month, day, today);
    if (!validYmd(year, month, day)) {
      skipped++;
      continue;
    }
    const date = dateKey(new Date(year, month - 1, day));
    const dedupeKey = `${date}|${start}`;
    if (seen.has(dedupeKey)) {
      skipped++;
      continue;
    }
    seen.add(dedupeKey);

    const end = normalizeTime(s?.end, 29) ?? undefined;
    const note = asText(s?.note, 40) || undefined;
    shifts.push({ date, start, ...(end ? { end } : {}), ...(note ? { note } : {}) });
  }

  shifts.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  return { shifts, skipped };
}

/** 選択されたシフト候補 → 登録用ドラフト（1 回の取り込みで 1 シリーズ） */
export function shiftDrafts(shifts: ShiftCandidate[], title: string): EventDraft[] {
  const seriesId = `${SHIFT_SERIES_PREFIX}${Date.now()}`;
  const items = inferItemsSync("shift");
  const name = title.trim() || "バイト";
  return shifts.map((s) => {
    const memo = [s.end ? `${s.start}〜${s.end}` : "", s.note ?? ""]
      .filter(Boolean)
      .join(" / ");
    return {
      title: name,
      type: "shift",
      date: s.date,
      time: s.start,
      importance: 2,
      done: false,
      items,
      seriesId,
      ...(memo ? { memo } : {}),
    };
  });
}

/** 既に同じ日・同じ開始時刻のバイト予定があるか（重複登録の防止用） */
export function isDuplicateShift(
  s: ShiftCandidate,
  existing: Array<{ type: string; date: string; time?: string }>,
): boolean {
  return existing.some((e) => e.type === "shift" && e.date === s.date && e.time === s.start);
}
