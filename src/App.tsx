import { useState } from "react";
import type { EventDraft, EventItem } from "./types";
import { useAuth } from "./context/AuthContext";
import { useEvents } from "./hooks/useEvents";
import { useSettings } from "./hooks/useSettings";
import { Home } from "./pages/Home";
import { CalendarPage } from "./pages/CalendarPage";
import { DeadlinePage } from "./pages/DeadlinePage";
import { SettingsPage } from "./pages/SettingsPage";
import { EventModal } from "./components/EventModal/EventModal";
import { EventTypeSelector } from "./components/EventModal/EventTypeSelector";
import type { EventMode } from "./components/EventModal/EventTypeSelector";
import { TimetableModal } from "./components/Timetable/TimetableModal";
import { VisionImportModal } from "./components/Vision/VisionImportModal";
import type { TimetableSeed } from "./lib/timetable";
import { NavIcon } from "./components/shared/NavIcon";
import { cn, formatDateJa, todayKey } from "./lib/utils";

type Tab = "home" | "calendar" | "deadline" | "settings";

const TABS: { id: Tab; label: string }[] = [
  { id: "home", label: "ホーム" },
  { id: "calendar", label: "カレンダー" },
  { id: "deadline", label: "締切" },
  { id: "settings", label: "設定" },
];

const TAB_TITLE: Record<Tab, string> = {
  home: "MOTIO",
  calendar: "カレンダー",
  deadline: "締切リスト",
  settings: "設定",
};

export default function App() {
  const { loading } = useAuth();
  const {
    events,
    source,
    addEvent,
    addManyEvents,
    updateEvent,
    deleteEvent,
    deleteManyEvents,
    toggleDone,
  } = useEvents();
  const { settings, updateSettings } = useSettings();

  const [tab, setTab] = useState<Tab>("home");

  // ① セレクタ（予定 / 締切 / 時間割 を選ぶボトムシート）
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [pendingDate, setPendingDate] = useState<string>(todayKey());

  // ② モーダル（フォーム本体）
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<EventMode | undefined>(undefined);
  const [editing, setEditing] = useState<EventItem | null>(null);

  // ③ 時間割モーダル
  const [timetableOpen, setTimetableOpen] = useState(false);
  const [timetableSeed, setTimetableSeed] = useState<TimetableSeed | null>(null);

  // ④ 写真から登録（VLM）
  const [visionOpen, setVisionOpen] = useState(false);

  /** FAB / カレンダーの「この日に追加」→ セレクタを開く */
  function openSelector(date?: string) {
    setPendingDate(date ?? todayKey());
    setSelectorOpen(true);
  }

  /** セレクタでモードを選んだ → モーダルへ */
  function handleModeSelected(mode: EventMode) {
    setSelectorOpen(false);
    setEditing(null);
    setModalMode(mode);
    setModalOpen(true);
  }

  /** 既存イベントのタップ → セレクタをスキップして直接モーダルへ */
  function openEdit(event: EventItem) {
    setEditing(event);
    setModalMode(undefined); // 編集時は mode 不要
    setModalOpen(true);
  }

  /** セレクタで時間割を選んだ */
  function handleTimetableSelected() {
    setSelectorOpen(false);
    setTimetableSeed(null);
    setTimetableOpen(true);
  }

  /** セレクタで写真から登録を選んだ */
  function handleVisionSelected() {
    setSelectorOpen(false);
    setVisionOpen(true);
  }

  /** 写真から読み取った時間割 → 時間割エディタで確認してから登録 */
  function handleVisionTimetable(seed: TimetableSeed) {
    setVisionOpen(false);
    setTimetableSeed(seed);
    setTimetableOpen(true);
  }

  function handleSave(draft: EventDraft, id?: string) {
    if (id) void updateEvent(id, draft);
    else void addEvent(draft);
  }

  /** 時間割の一括登録（replace=true なら既存の時間割イベントを削除してから追加） */
  function handleTimetableSubmit(drafts: EventDraft[], replace: boolean) {
    if (replace) {
      const oldIds = events
        .filter((e) => e.seriesId?.startsWith("tt-"))
        .map((e) => e.id);
      void deleteManyEvents(oldIds);
    }
    void addManyEvents(drafts);
  }

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center text-slate-400">
        読み込み中…
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col">
      {/* ヘッダー */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-3.5">
        <h1 className="text-lg font-bold text-slate-900">{TAB_TITLE[tab]}</h1>
        {tab === "home" && (
          <span className="text-sm font-medium text-slate-400">
            {formatDateJa(todayKey())}
          </span>
        )}
      </header>

      {/* 本文 */}
      <main className="flex-1 px-4 pb-28 pt-5">
        {tab === "home" && (
          <Home events={events} onToggleDone={toggleDone} onSelectEvent={openEdit} />
        )}
        {tab === "calendar" && (
          <CalendarPage
            events={events}
            onSelectEvent={openEdit}
            onAddOnDate={openSelector}
          />
        )}
        {tab === "deadline" && (
          <DeadlinePage events={events} onToggleDone={toggleDone} onSelectEvent={openEdit} />
        )}
        {tab === "settings" && (
          <SettingsPage settings={settings} updateSettings={updateSettings} source={source} />
        )}
      </main>

      {/* 下部固定：FAB ＋ ボトムナビ */}
      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-md">
        <button
          type="button"
          onClick={() => openSelector()}
          aria-label="予定・締切を追加"
          className="absolute -top-16 right-5 flex h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-2xl text-white hover:bg-brand-700"
        >
          ＋
        </button>
        <nav className="border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-4">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    "flex flex-col items-center gap-1 py-2.5 text-[11px]",
                    active ? "font-bold text-slate-900" : "text-slate-400",
                  )}
                >
                  <NavIcon name={t.id} />
                  {t.label}
                </button>
              );
            })}
          </div>
        </nav>
      </div>

      {/* ① 種別セレクタ */}
      <EventTypeSelector
        open={selectorOpen}
        onClose={() => setSelectorOpen(false)}
        onSelect={handleModeSelected}
        onTimetable={handleTimetableSelected}
        onVision={handleVisionSelected}
      />

      {/* ③ 時間割モーダル */}
      <TimetableModal
        open={timetableOpen}
        onClose={() => setTimetableOpen(false)}
        onSubmit={handleTimetableSubmit}
        seed={timetableSeed}
      />

      {/* ④ 写真から登録 */}
      <VisionImportModal
        open={visionOpen}
        onClose={() => setVisionOpen(false)}
        events={events}
        onTimetable={handleVisionTimetable}
        onShifts={(drafts) => void addManyEvents(drafts)}
      />

      {/* ② フォームモーダル */}
      <EventModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        onDelete={deleteEvent}
        initial={editing}
        defaultDate={pendingDate}
        mode={modalMode}
      />
    </div>
  );
}
