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

export function getCategoryConfig(category: LineupCategoryId): LineupCategoryConfig {
  return LINEUP_CATEGORIES.find((c) => c.id === category) ?? LINEUP_CATEGORIES[0];
}

export function getCategoryLabel(category: LineupCategoryId): string {
  return getCategoryConfig(category).label;
}
