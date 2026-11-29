const UTC7_OFFSET_MS = 7 * 60 * 60 * 1000;

export type GuildEventId =
  | 'guild-siege'
  | 'guild-league-tue'
  | 'mirror-world-thu'
  | 'hazy-forest-thu'
  | 'guild-league-thu'
  | 'guild-polarity-sat';

export type GuildEventKind =
  | 'guild-siege'
  | 'guild-league'
  | 'mirror-world'
  | 'hazy-forest'
  | 'guild-polarity';

export interface GuildEventDefinition {
  id: GuildEventId;
  kind: GuildEventKind;
  name: string;
  dayOfWeek: number; // 0 = Minggu ... 6 = Sabtu (UTC+7)
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  scheduleLabel: string;
}

export const MAX_UPCOMING_EVENT_CARDS = 3;

export const GUILD_EVENTS: readonly GuildEventDefinition[] = [
  {
    id: 'guild-siege',
    kind: 'guild-siege',
    name: 'Guild Siege',
    dayOfWeek: 0, // Minggu
    startHour: 21,
    startMinute: 0,
    endHour: 22,
    endMinute: 0,
    scheduleLabel: 'Setiap Minggu · 21:00 – 22:00 UTC+7',
  },
  {
    id: 'guild-league-tue',
    kind: 'guild-league',
    name: 'Guild League',
    dayOfWeek: 2, // Selasa
    startHour: 21,
    startMinute: 0,
    endHour: 22,
    endMinute: 30,
    scheduleLabel: 'Setiap Selasa · 21:00 – 22:30 UTC+7',
  },
  {
    id: 'mirror-world-thu',
    kind: 'mirror-world',
    name: 'Mirror World',
    dayOfWeek: 4, // Kamis
    startHour: 21,
    startMinute: 0,
    endHour: 21,
    endMinute: 15,
    scheduleLabel: 'Setiap Kamis · 21:00 – 21:15 UTC+7',
  },
  {
    id: 'hazy-forest-thu',
    kind: 'hazy-forest',
    name: 'Hazy Forest',
    dayOfWeek: 4, // Kamis
    startHour: 21,
    startMinute: 30,
    endHour: 21,
    endMinute: 45,
    scheduleLabel: 'Setiap Kamis · 21:30 – 21:45 UTC+7',
  },
  {
    id: 'guild-league-thu',
    kind: 'guild-league',
    name: 'Guild League',
    dayOfWeek: 4, // Kamis
    startHour: 22,
    startMinute: 0,
    endHour: 22,
    endMinute: 30,
    scheduleLabel: 'Setiap Kamis · 22:00 – 22:30 UTC+7',
  },
  {
    id: 'guild-polarity-sat',
    kind: 'guild-polarity',
    name: 'Guild Polarity',
    dayOfWeek: 6, // Sabtu
    startHour: 20,
    startMinute: 0,
    endHour: 20,
    endMinute: 30,
    scheduleLabel: 'Setiap Sabtu · 20:00 – 20:30 UTC+7',
  },
];

export interface ActiveGuildEventState {
  event: GuildEventDefinition;
  eventKey: string;
  status: 'upcoming' | 'live';
  startMs: number;
  endMs: number;
  countdownTargetMs: number;
  dateLabelWib: string;
  shortDayTimeLabel: string;
  endTimeLabel: string;
}

const MONTH_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

const DAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

const DAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function makeWibDateSlug(wibYear: number, wibMonthZeroBased: number, wibDate: number): string {
  const normalized = new Date(Date.UTC(wibYear, wibMonthZeroBased, wibDate));
  return `${normalized.getUTCFullYear()}-${pad2(normalized.getUTCMonth() + 1)}-${pad2(
    normalized.getUTCDate(),
  )}`;
}

function formatWibEventLabel(
  wibYear: number,
  wibMonthZeroBased: number,
  wibDate: number,
  event: GuildEventDefinition,
): string {
  const normalized = new Date(Date.UTC(wibYear, wibMonthZeroBased, wibDate));
  const dayName = DAY_NAMES_ID[normalized.getUTCDay()] ?? 'Minggu';
  const monthName = MONTH_SHORT_ID[normalized.getUTCMonth()] ?? '';
  return `${dayName}, ${normalized.getUTCDate()} ${monthName} ${normalized.getUTCFullYear()} · ${pad2(
    event.startHour,
  )}:${pad2(event.startMinute)}–${pad2(event.endHour)}:${pad2(event.endMinute)} UTC+7`;
}

function getEventOccurrenceState(
  event: GuildEventDefinition,
  nowMs: number,
): ActiveGuildEventState {
  const nowWib = new Date(nowMs + UTC7_OFFSET_MS);

  const wibYear = nowWib.getUTCFullYear();
  const wibMonth = nowWib.getUTCMonth();
  const wibDate = nowWib.getUTCDate();
  const wibDay = nowWib.getUTCDay();

  let daysUntilEvent = (event.dayOfWeek - wibDay + 7) % 7;

  const candidateStartMs =
    Date.UTC(wibYear, wibMonth, wibDate + daysUntilEvent, event.startHour, event.startMinute, 0, 0) -
    UTC7_OFFSET_MS;
  const candidateEndMs =
    Date.UTC(wibYear, wibMonth, wibDate + daysUntilEvent, event.endHour, event.endMinute, 0, 0) -
    UTC7_OFFSET_MS;

  // If today is event day and event already ended, advance to next week's occurrence
  if (daysUntilEvent === 0 && nowMs >= candidateEndMs) {
    daysUntilEvent = 7;
  }

  const targetDateOffset = wibDate + daysUntilEvent;
  const startMs =
    daysUntilEvent === 0
      ? candidateStartMs
      : Date.UTC(
          wibYear,
          wibMonth,
          targetDateOffset,
          event.startHour,
          event.startMinute,
          0,
          0,
        ) - UTC7_OFFSET_MS;
  const endMs =
    daysUntilEvent === 0
      ? candidateEndMs
      : Date.UTC(
          wibYear,
          wibMonth,
          targetDateOffset,
          event.endHour,
          event.endMinute,
          0,
          0,
        ) - UTC7_OFFSET_MS;

  const isLive = nowMs >= startMs && nowMs < endMs;
  const shortDay = DAY_SHORT_ID[event.dayOfWeek] ?? 'Min';
  const startTimeLabel = `${pad2(event.startHour)}:${pad2(event.startMinute)}`;
  const endTimeLabel = `${pad2(event.endHour)}:${pad2(event.endMinute)}`;

  return {
    event,
    eventKey: `${event.id}:${makeWibDateSlug(wibYear, wibMonth, targetDateOffset)}`,
    status: isLive ? 'live' : 'upcoming',
    startMs,
    endMs,
    countdownTargetMs: isLive ? endMs : startMs,
    dateLabelWib: formatWibEventLabel(wibYear, wibMonth, targetDateOffset, event),
    shortDayTimeLabel: `${shortDay} · ${startTimeLabel}`,
    endTimeLabel,
  };
}

export function getUpcomingGuildEvents(
  nowMs: number = Date.now(),
  limit: number = MAX_UPCOMING_EVENT_CARDS,
): ActiveGuildEventState[] {
  const occurrences = GUILD_EVENTS.map((event) => getEventOccurrenceState(event, nowMs));

  occurrences.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'live' ? -1 : 1;
    }
    if (a.startMs !== b.startMs) {
      return a.startMs - b.startMs;
    }
    return a.endMs - b.endMs;
  });

  return occurrences.slice(0, Math.max(1, limit));
}

export function getActiveGuildEvent(nowMs: number = Date.now()): ActiveGuildEventState {
  return getUpcomingGuildEvents(nowMs, 1)[0];
}

export function splitRemainingTime(diffMs: number) {
  const totalSeconds = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}
