import {
  formatPartySlotLabel,
  getCategoryLabel,
  LINEUP_CATEGORIES,
  normalizePartyCount,
  SLOTS_PER_TEAM,
} from '../constants/teams';
import type {
  GuildLeagueFixedParty,
  GuildLeagueFixedPartySlot,
  GuildLeagueSignup,
  GuildLineupParty,
  GuildLineupPartySlot,
} from '../types/signup';

function escapeCsvCell(rawValue: string | number): string {
  let str = String(rawValue);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsvContent(headers: string[], rows: (string | number)[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
}

function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function getTodayDateSlug(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatDateTimeId(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function downloadSignupsCsv(signups: GuildLeagueSignup[]): void {
  const headers = ['No', 'Nick In Game', 'Job', 'Waktu Daftar'];
  const rows = signups.map((member, index) => [
    index + 1,
    member.nickname,
    member.job,
    formatDateTimeId(member.created_at),
  ]);

  const csv = buildCsvContent(headers, rows);
  triggerCsvDownload(`java-glitch-daftar-anggota-${getTodayDateSlug()}.csv`, csv);
}

export function downloadTeamRosterCsv(
  parties: GuildLineupParty[],
  partySlots: GuildLineupPartySlot[],
  signups: GuildLeagueSignup[],
): void {
  const signupMap = new Map<string, GuildLeagueSignup>();
  for (const member of signups) {
    signupMap.set(member.id, member);
  }

  const slotMap = new Map<string, GuildLineupPartySlot>();
  for (const slot of partySlots) {
    slotMap.set(slot.slot_key, slot);
  }

  const headers = ['Kategori', 'Nama Party Raid', 'Slot', 'Nick In Game', 'Job'];
  const rows: (string | number)[][] = [];

  for (const category of LINEUP_CATEGORIES) {
    const categoryLabel = getCategoryLabel(category.id);
    const categoryParties = parties.filter((p) => p.category === category.id);
    for (const party of categoryParties) {
      const totalSlots = normalizePartyCount(party.party_count) * SLOTS_PER_TEAM;
      for (let slotNum = 1; slotNum <= totalSlots; slotNum += 1) {
        const slot = slotMap.get(`${party.id}:${slotNum}`);
        const member = slot ? signupMap.get(slot.signup_id) : undefined;
        if (member) {
          rows.push([
            categoryLabel,
            party.name,
            formatPartySlotLabel(slotNum, party.party_count),
            member.nickname,
            member.job,
          ]);
        }
      }
    }
  }

  const csv = buildCsvContent(headers, rows);
  triggerCsvDownload(`java-glitch-lineup-${getTodayDateSlug()}.csv`, csv);
}

export function downloadFixedPartiesCsv(
  parties: GuildLeagueFixedParty[],
  partySlots: GuildLeagueFixedPartySlot[],
  signups: GuildLeagueSignup[],
): void {
  const signupMap = new Map<string, GuildLeagueSignup>();
  for (const member of signups) {
    signupMap.set(member.id, member);
  }

  const slotMap = new Map<string, GuildLeagueFixedPartySlot>();
  for (const slot of partySlots) {
    slotMap.set(slot.slot_key, slot);
  }

  const headers = ['Nama Team', 'Slot', 'Nick In Game', 'Job'];
  const rows: (string | number)[][] = [];

  for (const party of parties) {
    for (let slotNum = 1; slotNum <= SLOTS_PER_TEAM; slotNum += 1) {
      const slot = slotMap.get(`${party.id}:${slotNum}`);
      const member = slot ? signupMap.get(slot.signup_id) : undefined;
      if (member) {
        rows.push([party.name, slotNum, member.nickname, member.job]);
      }
    }
  }

  const csv = buildCsvContent(headers, rows);
  triggerCsvDownload(`java-glitch-party-tetap-${getTodayDateSlug()}.csv`, csv);
}
