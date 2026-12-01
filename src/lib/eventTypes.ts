import type { EventType } from "../types";

export interface EventTypeMeta {
  label: string;
  /** 種別を示す点の色 */
  dot: string;
}

export const EVENT_TYPE_META: Record<EventType, EventTypeMeta> = {
  class: {
    label: "授業",
    dot: "bg-sky-500",
  },
  assignment: {
    label: "課題",
    dot: "bg-amber-500",
  },
  exam: {
    label: "試験",
    dot: "bg-rose-500",
  },
  jobhunt: {
    label: "就活",
    dot: "bg-indigo-500",
  },
  shift: {
    label: "バイト",
    dot: "bg-emerald-500",
  },
  personal: {
    label: "その他",
    dot: "bg-slate-400",
  },
};

/** モーダルの種別選択などで使う表示順 */
export const EVENT_TYPE_ORDER: EventType[] = [
  "class",
  "assignment",
  "exam",
  "jobhunt",
  "shift",
  "personal",
];
