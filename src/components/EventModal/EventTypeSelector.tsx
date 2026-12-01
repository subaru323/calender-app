import { useEffect } from "react";

export type EventMode = "schedule" | "deadline";

export function EventTypeSelector({
  open,
  onClose,
  onSelect,
  onTimetable,
  onVision,
}: {
  open: boolean;
  onClose: () => void;
  onSelect: (mode: EventMode) => void;
  onTimetable?: () => void;
  onVision?: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;

  const options = [
    { label: "予定", hint: "授業・バイト・サークルなど", onClick: () => onSelect("schedule") },
    { label: "締切タスク", hint: "課題・試験・就活ESなど", onClick: () => onSelect("deadline") },
    { label: "時間割をまとめて登録", hint: "曜日と時限で学期分を一括", onClick: onTimetable },
    { label: "写真から登録", hint: "時間割表・シフト表を読み取る", onClick: onVision },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />

      <div className="relative w-full max-w-md rounded-t-xl bg-white px-5 pt-4 pb-6">
        <p className="mb-2 text-sm font-bold text-slate-700">追加する</p>

        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {options.map(
            (o) =>
              o.onClick && (
                <button
                  key={o.label}
                  type="button"
                  onClick={o.onClick}
                  className="flex w-full items-center justify-between py-3.5 text-left hover:bg-slate-50"
                >
                  <span>
                    <span className="block font-medium text-slate-900">{o.label}</span>
                    <span className="block text-xs text-slate-500">{o.hint}</span>
                  </span>
                  <span className="text-slate-400" aria-hidden>
                    ›
                  </span>
                </button>
              ),
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-3 w-full py-2 text-sm text-slate-500 hover:text-slate-800"
        >
          キャンセル
        </button>
      </div>
    </div>
  );
}
