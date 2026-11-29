export interface JobOption {
  name: string;
  group: string;
  color: string;
  textColor: string;
  iconUrl?: string;
}

export const JOBS: readonly JobOption[] = [
  // Swordsman Tree
  {
    name: 'Knight',
    group: 'Swordsman',
    color: '#DC2626',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_212.webp',
  },
  {
    name: 'Crusader',
    group: 'Swordsman',
    color: '#B91C1C',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_222.webp',
  },

  // Mage Tree
  {
    name: 'Wizard',
    group: 'Mage',
    color: '#2563EB',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_312.webp',
  },
  {
    name: 'Sage',
    group: 'Mage',
    color: '#1D4ED8',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_322.webp',
  },

  // Archer Tree
  {
    name: 'Hunter',
    group: 'Archer',
    color: '#C8731D',
    textColor: '#0F172A',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_412.webp',
  },
  {
    name: 'Bard',
    group: 'Archer',
    color: '#B15D14',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_422.webp',
  },
  {
    name: 'Dancer',
    group: 'Archer',
    color: '#B15D14',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_432.webp',
  },

  // Acolyte Tree
  {
    name: 'Priest',
    group: 'Acolyte',
    color: '#237830',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_512.webp',
  },
  {
    name: 'Monk',
    group: 'Acolyte',
    color: '#16651D',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_512.webp',
  },

  // Thief Tree
  {
    name: 'Assassin',
    group: 'Thief',
    color: '#7C3AED',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_612.webp',
  },
  {
    name: 'Rogue',
    group: 'Thief',
    color: '#6D28D9',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_622.webp',
  },

  // Merchant Tree
  {
    name: 'Blacksmith',
    group: 'Merchant',
    color: '#EA580C',
    textColor: '#0F172A',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_712.webp',
  },
  {
    name: 'Alchemist',
    group: 'Merchant',
    color: '#C2410C',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_722.webp',
  },

  // Gunslinger Tree
  {
    name: 'Rebel',
    group: 'Gunslinger',
    color: '#BE185D',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_812.webp',
  },

  // Druid Tree
  {
    name: 'Kanos',
    group: 'Druid',
    color: '#0F766E',
    textColor: '#FFFFFF',
    iconUrl: 'https://roworlddb.com/media/images/job/icon_jsxq_big_912.webp',
  },
];

export function getJobByName(name: string): JobOption {
  const found = JOBS.find((item) => item.name.toLowerCase() === name.trim().toLowerCase());
  return (
    found ?? {
      name,
      group: 'Lainnya',
      color: '#E2E8F0',
      textColor: '#0F172A',
    }
  );
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace('#', '');
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => `${ch}${ch}`)
          .join('')
      : clean;
  if (!/^[0-9a-f]{6}$/i.test(normalized)) {
    return `rgba(226, 232, 240, ${alpha})`;
  }
  const r = Number.parseInt(normalized.slice(0, 2), 16);
  const g = Number.parseInt(normalized.slice(2, 4), 16);
  const b = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

