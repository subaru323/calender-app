import { useEffect, useMemo, useRef, useState } from "react";
import type { EventDraft, EventItem } from "../../types";
import type { TimetableSeed } from "../../lib/timetable";
import { compressImage } from "../../lib/image";
import { requestVision } from "../../lib/visionClient";
import {
  isDuplicateShift,
  shiftDrafts,
  shiftsFromRaw,
  timetableFromRaw,
  type ShiftCandidate,
  type VisionKind,
} from "../../lib/vision";
import { cn, formatDateJa } from "../../lib/utils";
import { Modal } from "../shared/Modal";

const inputCls =
  "w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-slate-800 outline-none transition focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-100";

type Step = "input" | "loading" | "review";

export function VisionImportModal({
  open,
  onClose,
  events,
  onTimetable,
  onShifts,
}: {
  open: boolean;
  onClose: () => void;
  events: EventItem[];
  /** 時間割の読み取り結果 → 時間割エディタに流し込む */
  onTimetable: (seed: TimetableSeed) => void;
  /** 選択したシフトを登録する */
  onShifts: (drafts: EventDraft[]) => void;
}) {
  const [kind, setKind] = useState<VisionKind>("timetable");
  const [file, setFile] = useState<File | null>(null);
  const [personName, setPersonName] = useState("");
  const [shiftTitle, setShiftTitle] = useState("バイト");
  const [step, setStep] = useState<Step>("input");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<ShiftCandidate[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  // 読み取り中に閉じた場合、遅れて届いた結果を捨てるための実行 ID
  const runId = useRef(0);

  // 選択画像のプレビュー URL（ファイルが変わったら古い URL を解放）
  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  /** 閉じるときは入力段階に戻し、実行中の読み取りを無効にする */
  function handleClose() {
    runId.current++;
    setStep("input");
    setError(null);
    setNotice(null);
    onClose();
  }

  async function handleRead() {
    if (!file) return;
    const id = ++runId.current;
    setError(null);
    setNotice(null);
    setStep("loading");
    try {
      const image = await compressImage(file);
      if (kind === "timetable") {
        const raw = await requestVision("timetable", image);
        if (id !== runId.current) return;
        const seed = timetableFromRaw(raw);
        if (Object.keys(seed.grid).length === 0) {
          throw new Error("時間割を読み取れませんでした。表全体が写るように撮り直してください。");
        }
        setStep("input");
        onTimetable({ grid: seed.grid, periods: seed.periods, includeSat: seed.includeSat });
        return;
      }

      const raw = await requestVision("shift", image, personName);
      if (id !== runId.current) return;
      const { shifts, skipped } = shiftsFromRaw(raw);
      if (shifts.length === 0) {
        throw new Error(
          personName.trim()
            ? `「${personName.trim()}」さんのシフトが見つかりませんでした。名前の表記を確認してください。`
            : "シフトを読み取れませんでした。表全体が写るように撮り直してください。",
        );
      }
      setCandidates(shifts);
      // 登録済みと重なるものは最初から外しておく
      setSelected(
        new Set(shifts.flatMap((s, i) => (isDuplicateShift(s, events) ? [] : [i]))),
      );
      if (skipped > 0) setNotice(`読み取れなかった項目が ${skipped} 件ありました。`);
      setStep("review");
    } catch (e) {
      if (id !== runId.current) return;
      setError(e instanceof Error ? e.message : "読み取りに失敗しました。");
      setStep("input");
    }
  }

  function toggle(i: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }

  function handleRegister() {
    const chosen = candidates.filter((_, i) => selected.has(i));
    if (chosen.length === 0) return;
    onShifts(shiftDrafts(chosen, shiftTitle));
    handleClose();
  }

  return (
    <Modal open={open} onClose={handleClose} title="写真から登録">
      {step === "review" ? (
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-600">
              予定のタイトル
            </label>
            <input
              className={inputCls}
              value={shiftTitle}
              onChange={(e) => setShiftTitle(e.target.value)}
              placeholder="例: カフェ バイト"
            />
          </div>

          <div className="flex items-center justify-between px-1">
            <p className="text-sm font-bold text-slate-600">
              読み取ったシフト（{candidates.length}件）
            </p>
            <button
              type="button"
              onClick={() =>
                setSelected(
                  selected.size === candidates.length
                    ? new Set()
                    : new Set(candidates.map((_, i) => i)),
                )
              }
              className="text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              {selected.size === candidates.length ? "すべて外す" : "すべて選択"}
            </button>
          </div>

          {notice && <p className="px-1 text-xs text-amber-600">{notice}</p>}

          <div className="space-y-1.5">
            {candidates.map((s, i) => {
              const dup = isDuplicateShift(s, events);
              const on = selected.has(i);
              return (
                <label
                  key={`${s.date}-${s.start}`}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 transition",
                    on ? "border-emerald-200 bg-emerald-50" : "border-slate-100 bg-white",
                  )}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(i)}
                    className="h-5 w-5 accent-emerald-600"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-700">
                      {formatDateJa(s.date)}
                      <span className="ml-2 font-normal text-slate-500">
                        {s.start}
                        {s.end ? `〜${s.end}` : ""}
                      </span>
                    </p>
                    {s.note && <p className="truncate text-xs text-slate-400">{s.note}</p>}
                  </div>
                  {dup && (
                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500">
                      登録済み
                    </span>
                  )}
                </label>
              );
            })}
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => setStep("input")}
              className="rounded-xl px-4 py-3 font-semibold text-slate-500 hover:bg-slate-100"
            >
              戻る
            </button>
            <button
              type="button"
              onClick={handleRegister}
              disabled={selected.size === 0}
              className="flex-1 rounded-xl bg-emerald-600 py-3 font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {selected.size}件のシフトを登録
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* 種別 */}
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { k: "timetable", emoji: "📚", label: "時間割", hint: "学期の授業表" },
                { k: "shift", emoji: "🛍️", label: "シフト表", hint: "バイトの勤務表" },
              ] as const
            ).map((o) => (
              <button
                key={o.k}
                type="button"
                onClick={() => setKind(o.k)}
                disabled={step === "loading"}
                className={cn(
                  "rounded-2xl border-2 px-3 py-3 text-left transition",
                  kind === o.k
                    ? "border-brand-500 bg-brand-50"
                    : "border-slate-100 bg-white hover:border-slate-200",
                )}
              >
                <p className="font-bold text-slate-700">
                  {o.emoji} {o.label}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">{o.hint}</p>
              </button>
            ))}
          </div>

          {/* 写真 */}
          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-600">写真</label>
            <label
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed transition",
                previewUrl
                  ? "border-slate-200 bg-white"
                  : "border-slate-200 bg-slate-50 py-8 hover:border-brand-300",
              )}
            >
              {previewUrl ? (
                <img src={previewUrl} alt="選択した画像" className="max-h-56 w-full object-contain" />
              ) : (
                <>
                  <span className="text-3xl" aria-hidden>
                    📷
                  </span>
                  <span className="mt-1 text-sm font-medium text-slate-500">
                    撮影する / 画像を選ぶ
                  </span>
                  <span className="mt-0.5 text-xs text-slate-400">スクショでもOK</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={step === "loading"}
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setError(null);
                }}
              />
            </label>
          </div>

          {/* シフト表のみ: 本人の名前 */}
          {kind === "shift" && (
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-600">
                あなたの名前（任意）
              </label>
              <input
                className={inputCls}
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                placeholder="例: 片山"
                disabled={step === "loading"}
              />
              <p className="mt-1 text-xs text-slate-400">
                複数人のシフト表なら、表に書かれている名前を入れると自分の分だけ読み取ります。
              </p>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">{error}</p>
          )}

          <button
            type="button"
            onClick={handleRead}
            disabled={!file || step === "loading"}
            className="w-full rounded-xl bg-brand-600 py-3.5 font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {step === "loading" ? "AIが読み取り中…" : "読み取る"}
          </button>
          <p className="text-center text-[11px] text-slate-400">
            画像は読み取りのためにAI（Google Gemini）へ送信されます。
          </p>
        </div>
      )}
    </Modal>
  );
}
