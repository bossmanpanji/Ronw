import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react';
import {
  Castle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Sparkles,
  Trees,
  Trophy,
  UserCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { GuildEventLeave, GuildLeagueSignup } from '../types/signup';
import {
  getUpcomingGuildEvents,
  MAX_UPCOMING_EVENT_CARDS,
  splitRemainingTime,
  type ActiveGuildEventState,
  type GuildEventKind,
} from '../utils/guildEvents';

interface EventCountdownProps {
  currentUserId?: string;
  signups: GuildLeagueSignup[];
  leaves: GuildEventLeave[];
  isCancellingLeave?: boolean;
  onOpenLeaveModal: (eventState: ActiveGuildEventState) => void;
  onCancelOwnLeave: (eventState: ActiveGuildEventState) => void;
  onActiveEventChange: (
    selectedEvent: ActiveGuildEventState,
    upcomingEventKeys: string[],
  ) => void;
}

const EVENT_VISUALS: Record<
  GuildEventKind,
  {
    icon: typeof Trophy;
    iconBoxClass: string;
    activePillClass: string;
    dotColorClass: string;
  }
> = {
  'guild-league': {
    icon: Trophy,
    iconBoxClass: 'bg-red-50 border-red-200 text-red-700',
    activePillClass: 'bg-red-50/90 border-red-300 text-red-900 ring-1 ring-red-200/80',
    dotColorClass: 'bg-red-600',
  },
  'guild-siege': {
    icon: Castle,
    iconBoxClass: 'bg-violet-50 border-violet-200 text-violet-700',
    activePillClass: 'bg-violet-50/90 border-violet-300 text-violet-900 ring-1 ring-violet-200/80',
    dotColorClass: 'bg-violet-600',
  },
  'mirror-world': {
    icon: Sparkles,
    iconBoxClass: 'bg-sky-50 border-sky-200 text-sky-700',
    activePillClass: 'bg-sky-50/90 border-sky-300 text-sky-900 ring-1 ring-sky-200/80',
    dotColorClass: 'bg-sky-600',
  },
  'hazy-forest': {
    icon: Trees,
    iconBoxClass: 'bg-emerald-50 border-emerald-200 text-emerald-700',
    activePillClass: 'bg-emerald-50/90 border-emerald-300 text-emerald-900 ring-1 ring-emerald-200/80',
    dotColorClass: 'bg-emerald-600',
  },
  'guild-polarity': {
    icon: Zap,
    iconBoxClass: 'bg-blue-50 border-blue-200 text-blue-700',
    activePillClass: 'bg-blue-50/90 border-blue-300 text-blue-900 ring-1 ring-blue-200/80',
    dotColorClass: 'bg-blue-600',
  },
};

export function EventCountdown({
  currentUserId,
  signups,
  leaves,
  isCancellingLeave = false,
  onOpenLeaveModal,
  onCancelOwnLeave,
  onActiveEventChange,
}: EventCountdownProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedEventKey, setSelectedEventKey] = useState<string | null>(null);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [expandedLeaveKey, setExpandedLeaveKey] = useState<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const upcomingEvents = useMemo(
    () => getUpcomingGuildEvents(nowMs, MAX_UPCOMING_EVENT_CARDS),
    [nowMs],
  );

  const upcomingKeySignature = useMemo(
    () => upcomingEvents.map((item) => item.eventKey).join('|'),
    [upcomingEvents],
  );

  const selectedIndex = useMemo(() => {
    if (!selectedEventKey) return 0;
    const idx = upcomingEvents.findIndex((item) => item.eventKey === selectedEventKey);
    return idx >= 0 ? idx : 0;
  }, [upcomingEvents, selectedEventKey]);

  const activeEvent = upcomingEvents[selectedIndex] ?? upcomingEvents[0];

  useEffect(() => {
    if (
      selectedEventKey &&
      !upcomingEvents.some((item) => item.eventKey === selectedEventKey)
    ) {
      setSelectedEventKey(upcomingEvents[0]?.eventKey ?? null);
    }
  }, [selectedEventKey, upcomingEvents]);

  useEffect(() => {
    if (!activeEvent) return;
    onActiveEventChange(
      activeEvent,
      upcomingEvents.map((item) => item.eventKey),
    );
  }, [activeEvent.eventKey, upcomingKeySignature, activeEvent, upcomingEvents, onActiveEventChange]);

  const signupMap = useMemo(() => {
    const map = new Map<string, GuildLeagueSignup>();
    for (const member of signups) {
      map.set(member.id, member);
    }
    return map;
  }, [signups]);

  const activeLeaveEntries = useMemo(() => {
    return leaves
      .filter((leave) => leave.event_key === activeEvent.eventKey)
      .map((leave) => ({
        leave,
        member: signupMap.get(leave.signup_id),
      }))
      .filter((entry): entry is { leave: GuildEventLeave; member: GuildLeagueSignup } =>
        Boolean(entry.member),
      );
  }, [leaves, activeEvent.eventKey, signupMap]);

  const hasCurrentUserLeave = useMemo(() => {
    if (!currentUserId) return false;
    return leaves.some(
      (leave) => leave.event_key === activeEvent.eventKey && leave.signup_id === currentUserId,
    );
  }, [leaves, activeEvent.eventKey, currentUserId]);

  const remainingMs = activeEvent.countdownTargetMs - nowMs;
  const { days, hours, minutes, seconds } = splitRemainingTime(remainingMs);
  const isLive = activeEvent.status === 'live';
  const showLeavePreview = expandedLeaveKey === activeEvent.eventKey;

  const countdownUnits = [
    { label: 'Hari', value: String(days).padStart(2, '0') },
    { label: 'Jam', value: String(hours).padStart(2, '0') },
    { label: 'Menit', value: String(minutes).padStart(2, '0') },
    { label: 'Detik', value: String(seconds).padStart(2, '0') },
  ];

  function goToIndex(nextIndex: number) {
    if (upcomingEvents.length <= 1) return;
    const clamped =
      ((nextIndex % upcomingEvents.length) + upcomingEvents.length) % upcomingEvents.length;
    if (clamped === selectedIndex) return;
    setSlideDirection(clamped > selectedIndex ? 1 : -1);
    setSelectedEventKey(upcomingEvents[clamped].eventKey);
  }

  function handlePrev() {
    if (selectedIndex <= 0) return;
    setSlideDirection(-1);
    setSelectedEventKey(upcomingEvents[selectedIndex - 1].eventKey);
  }

  function handleNext() {
    if (selectedIndex >= upcomingEvents.length - 1) return;
    setSlideDirection(1);
    setSelectedEventKey(upcomingEvents[selectedIndex + 1].eventKey);
  }

  function handleTouchStart(event: TouchEvent<HTMLDivElement>) {
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  }

  function handleTouchEnd(event: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || event.changedTouches.length === 0) return;

    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (Math.abs(dx) < 42 || Math.abs(dx) <= Math.abs(dy)) return;
    if (dx < 0 && selectedIndex < upcomingEvents.length - 1) {
      handleNext();
    } else if (dx > 0 && selectedIndex > 0) {
      handlePrev();
    }
  }

  const activeVisual = EVENT_VISUALS[activeEvent.event.kind];
  const ActiveIcon = activeVisual.icon;

  return (
    <section aria-labelledby="countdown-heading" className="max-w-2xl mx-auto">
      <div className="bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 shadow-[0_8px_28px_rgb(15,23,42,0.05)] p-4 sm:p-5 space-y-4">
        <div
          role="tablist"
          aria-label="Urutan event guild mendatang"
          className="grid grid-cols-3 gap-1.5 sm:gap-2"
        >
          {upcomingEvents.map((item, idx) => {
            const isSelected = idx === selectedIndex;
            const visual = EVENT_VISUALS[item.event.kind];
            const ItemIcon = visual.icon;
            const itemIsLive = item.status === 'live';

            return (
              <button
                key={item.eventKey}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => goToIndex(idx)}
                className={`min-h-[46px] px-2 sm:px-3 py-1.5 rounded-xl border text-left transition-all flex items-center gap-2 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
                  isSelected
                    ? visual.activePillClass
                    : 'bg-white/60 border-slate-200/80 text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${visual.iconBoxClass}`}
                >
                  <ItemIcon aria-hidden="true" className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 min-w-0">
                    <span className="text-[11px] sm:text-xs font-bold truncate">
                      {item.event.name}
                    </span>
                    {itemIsLive && (
                      <span
                        aria-label="Sedang berlangsung"
                        className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 animate-pulse"
                      />
                    )}
                  </span>
                  <span className="block text-[10px] sm:text-[11px] font-medium opacity-80 truncate">
                    {itemIsLive ? 'LIVE sekarang' : item.shortDayTimeLabel}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="overflow-hidden touch-pan-y"
        >
          <AnimatePresence mode="wait" initial={false} custom={slideDirection}>
            <motion.div
              key={activeEvent.eventKey}
              custom={slideDirection}
              variants={{
                enter: (dir: 1 | -1) => ({ opacity: 0, x: dir * 28 }),
                center: { opacity: 1, x: 0 },
                exit: (dir: 1 | -1) => ({ opacity: 0, x: dir * -28 }),
              }}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="countdown-heading"
                      className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2"
                    >
                      <span
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${activeVisual.iconBoxClass}`}
                      >
                        <ActiveIcon aria-hidden="true" className="w-4 h-4" />
                      </span>
                      <span>{activeEvent.event.name}</span>
                    </h2>
                    {isLive ? (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-xs font-bold text-emerald-800">
                        Berlangsung
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600 tabular-nums">
                        Urutan #{selectedIndex + 1}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600">{activeEvent.dateLabelWib}</p>
                </div>

                {hasCurrentUserLeave ? (
                  <button
                    type="button"
                    disabled={isCancellingLeave}
                    onClick={() => onCancelOwnLeave(activeEvent)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed text-xs sm:text-sm font-bold text-red-700 shadow-xs transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
                  >
                    {isCancellingLeave ? (
                      <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                    ) : (
                      <XCircle aria-hidden="true" className="w-4 h-4" />
                    )}
                    <span>{isCancellingLeave ? 'Membatalkan...' : 'Batalkan Izin Hadir'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenLeaveModal(activeEvent)}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-xs sm:text-sm font-bold text-slate-950 shadow-xs transition-all inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2"
                  >
                    <UserCheck aria-hidden="true" className="w-4 h-4" />
                    <span>Izin Hadir</span>
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">
                  {isLive
                    ? `Event sedang berlangsung · sisa waktu menuju selesai (${activeEvent.endTimeLabel} UTC+7):`
                    : 'Hitung mundur menuju event dimulai:'}
                </p>
                <div className="grid grid-cols-4 gap-2 sm:gap-3">
                  {countdownUnits.map((unit) => (
                    <div
                      key={unit.label}
                      className={`rounded-xl py-2.5 sm:py-3 px-2 text-center ${
                        isLive
                          ? 'bg-emerald-50 border border-emerald-200/80'
                          : 'bg-slate-50/90 border border-slate-200/60'
                      }`}
                    >
                      <div
                        className={`text-xl sm:text-2xl font-bold tabular-nums leading-tight ${
                          isLive ? 'text-emerald-900' : 'text-slate-900'
                        }`}
                      >
                        {unit.value}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-slate-500">{unit.label}</div>
                    </div>
                  ))}
                </div>
              </div>

              {activeLeaveEntries.length > 0 && (
                <div className="pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedLeaveKey((prev) =>
                        prev === activeEvent.eventKey ? null : activeEvent.eventKey,
                      )
                    }
                    aria-expanded={showLeavePreview}
                    className="w-full min-h-[40px] px-2 py-1.5 rounded-xl hover:bg-slate-50 text-left flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                  >
                    <span className="text-xs sm:text-sm font-semibold text-amber-900 tabular-nums">
                      {activeLeaveEntries.length} anggota berstatus Izin untuk event ini
                    </span>
                    <ChevronDown
                      aria-hidden="true"
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        showLeavePreview ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {showLeavePreview && (
                    <ul className="mt-2 space-y-1.5 px-2 pb-1">
                      {activeLeaveEntries.map(({ leave, member }) => (
                        <li
                          key={leave.signup_id}
                          className="rounded-xl bg-amber-50/75 border border-amber-200/80 px-3 py-2 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-2"
                        >
                          <span className="font-bold text-slate-900 shrink-0">{member.nickname}</span>
                          <span className="text-slate-700 break-words">{leave.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
          <button
            type="button"
            onClick={handlePrev}
            disabled={selectedIndex <= 0}
            aria-label="Event sebelumnya"
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white/80 hover:bg-white text-xs font-semibold text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
          >
            <ChevronLeft aria-hidden="true" className="w-4 h-4" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </button>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5" aria-label="Navigasi slide event">
              {upcomingEvents.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                const visual = EVENT_VISUALS[item.event.kind];
                return (
                  <button
                    key={item.eventKey}
                    type="button"
                    onClick={() => goToIndex(idx)}
                    aria-label={`Lihat event ${idx + 1}: ${item.event.name}`}
                    className={`h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
                      isSelected ? `w-6 ${visual.dotColorClass}` : 'w-2 bg-slate-300 hover:bg-slate-400'
                    }`}
                  />
                );
              })}
            </div>
            <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
              {selectedIndex + 1}/{upcomingEvents.length}
            </span>
          </div>

          <button
            type="button"
            onClick={handleNext}
            disabled={selectedIndex >= upcomingEvents.length - 1}
            aria-label="Event berikutnya"
            className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white/80 hover:bg-white text-xs font-semibold text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight aria-hidden="true" className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
