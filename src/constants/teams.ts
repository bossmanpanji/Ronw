export type LineupCategoryId = 'guild-league' | 'siege' | 'polarity';

export interface LineupCategoryConfig {
  id: LineupCategoryId;
  label: string;
  placeholder: string;
  color: string;
  textColor: string;
  softBg: string;
  softBorder: string;
}

export const LINEUP_CATEGORIES: readonly LineupCategoryConfig[] = [
  {
    id: 'guild-league',
    label: 'Guild League',
    placeholder: 'Contoh: Main Field 1 / Sub Field 1',
    color: '#DC2626',
    textColor: '#FFFFFF',
    softBg: '#FEF2F2',
    softBorder: '#FECACA',
  },
  {
    id: 'siege',
    label: 'Siege',
    placeholder: 'Contoh: Siege Raid 1 / Team Rusher',
    color: '#7C3AED',
    textColor: '#FFFFFF',
    softBg: '#F5F3FF',
    softBorder: '#DDD6FE',
  },
  {
    id: 'polarity',
    label: 'Polarity',
    placeholder: 'Contoh: Polarity Raid 1 / Squad Inti',
    color: '#2563EB',
    textColor: '#FFFFFF',
    softBg: '#EFF6FF',
    softBorder: '#BFDBFE',
  },
];

export const SLOTS_PER_TEAM = 5;
export const MIN_PARTIES_PER_RAID = 1;
export const MAX_PARTIES_PER_RAID = 8;
export const DEFAULT_PARTIES_PER_RAID = 1;

export function normalizePartyCount(value: unknown): number {
  const num = typeof value === 'number' ? Math.trunc(value) : Number(value);
  if (!Number.isFinite(num)) return DEFAULT_PARTIES_PER_RAID;
  return Math.min(MAX_PARTIES_PER_RAID, Math.max(MIN_PARTIES_PER_RAID, num));
}

export function formatPartySlotLabel(slotNumber: number, partyCount = 1): string {
  const normalizedCount = normalizePartyCount(partyCount);
  const safeSlot = Math.max(1, Math.trunc(slotNumber));
  const partyNumber = Math.floor((safeSlot - 1) / SLOTS_PER_TEAM) + 1;
  const slotInParty = ((safeSlot - 1) % SLOTS_PER_TEAM) + 1;
  if (normalizedCount <= 1 && partyNumber === 1) {
    return `Slot ${slotInParty}`;
  }
  return `Party ${partyNumber} · Slot ${slotInParty}`;
}

export function getCategoryConfig(category: LineupCategoryId): LineupCategoryConfig {
  return LINEUP_CATEGORIES.find((c) => c.id === category) ?? LINEUP_CATEGORIES[0];
}

export function getCategoryLabel(category: LineupCategoryId): string {
  return getCategoryConfig(category).label;
}
