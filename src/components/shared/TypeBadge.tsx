import type { EventType } from "../../types";
import { EVENT_TYPE_META } from "../../lib/eventTypes";
import { cn } from "../../lib/utils";

export function TypeBadge({
  type,
  className,
}: {
  type: EventType;
  className?: string;
}) {
  const meta = EVENT_TYPE_META[type];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 text-xs text-slate-500",
        className,
      )}
    >
      <span aria-hidden className={cn("h-2 w-2 rounded-full", meta.dot)} />
      {meta.label}
    </span>
  );
}
