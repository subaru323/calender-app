import type { EventItem } from "../../types";
import { topPriorityTask } from "../../lib/priority";
import { deadlineCountdown, todayKey } from "../../lib/utils";
import { EventRow } from "../shared/EventRow";
import { EmptyState } from "../shared/EmptyState";
import { TypeBadge } from "../shared/TypeBadge";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-2 text-sm font-bold text-slate-700">
      {children}
    </h2>
  );
}

/** 1つの予定の持ち物カード */
function ItemsCard({
  event,
  onSelect,
}: {
  event: EventItem;
  onSelect: (e: EventItem) => void;
}) {
  const items = event.items ?? [];

  return (
    <button
      type="button"
      onClick={() => onSelect(event)}
      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left transition hover:border-slate-400"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="truncate text-sm font-medium text-slate-800">{event.title}</p>
        <TypeBadge type={event.type} />
      </div>
      <p className="mt-1.5 text-sm text-slate-500">
        {items.length > 0 ? items.join("、") : "なし"}
      </p>
    </button>
  );
}

export function HomeBrief({
  events,
  onToggleDone,
  onSelectEvent,
}: {
  events: EventItem[];
  onToggleDone: (id: string) => void;
  onSelectEvent: (event: EventItem) => void;
}) {
  const today = todayKey();
  const todays = [...events]
    .filter((e) => e.date === today)
    .sort((a, b) => (a.time ?? "99:99").localeCompare(b.time ?? "99:99"));

  const top = topPriorityTask(events);
  const countdown = top?.deadline ? deadlineCountdown(top.deadline) : null;

  // 今日の予定のうち、持ち物がある（または items 配列が存在する）もの
  const eventsWithItems = todays.filter((e) => (e.items?.length ?? 0) > 0);

  return (
    <div className="space-y-6">
      {/* 朝の最優先1タスク（情報を絞る＝絶対ルール2） */}
      <section>
        <SectionTitle>最優先タスク</SectionTitle>
        {top ? (
          <div className="rounded-xl border border-slate-900 bg-white p-4">
            <button
              type="button"
              onClick={() => onSelectEvent(top)}
              className="block w-full text-left"
            >
              <div className="flex items-center justify-between">
                <TypeBadge type={top.type} />
                {countdown && (
                  <span
                    className={
                      countdown.urgent
                        ? "text-sm font-bold text-red-600"
                        : "text-sm font-bold text-slate-700"
                    }
                  >
                    {countdown.label}
                  </span>
                )}
              </div>
              <p className="mt-2 text-xl font-bold leading-snug text-slate-900">{top.title}</p>
              {top.estimatedMinutes ? (
                <p className="mt-1 text-sm text-slate-500">
                  着手の目安 {top.estimatedMinutes}分
                </p>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => onToggleDone(top.id)}
              className="mt-3 w-full rounded-lg bg-brand-600 py-2.5 text-sm font-bold text-white hover:bg-brand-700"
            >
              完了にする
            </button>
          </div>
        ) : (
          <EmptyState title="締切タスクはありません" />
        )}
      </section>

      {/* 今日の予定 */}
      <section>
        <SectionTitle>今日の予定</SectionTitle>
        {todays.length > 0 ? (
          <div className="space-y-2">
            {todays.map((e) => (
              <EventRow
                key={e.id}
                event={e}
                onToggle={onToggleDone}
                onSelect={onSelectEvent}
              />
            ))}
          </div>
        ) : (
          <EmptyState title="今日の予定はありません" />
        )}
      </section>

      {/* 持ち物（予定ごとに表示） */}
      <section>
        <SectionTitle>今日の持ち物</SectionTitle>
        {eventsWithItems.length > 0 ? (
          <div className="space-y-2">
            {eventsWithItems.map((e) => (
              <ItemsCard key={e.id} event={e} onSelect={onSelectEvent} />
            ))}
          </div>
        ) : (
          <EmptyState title="持ち物のある予定はありません" />
        )}
      </section>
    </div>
  );
}
