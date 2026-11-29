import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { makeSlotKey, type DivisionId } from '../constants/teams';
import type {
  AuthSession,
  AuthUser,
  GuildEventLeave,
  GuildLeagueFixedParty,
  GuildLeagueFixedPartySlot,
  GuildLeagueRosterTitle,
  GuildLeagueSignup,
  GuildLeagueTeamSlot,
  MemberRole,
} from '../types/signup';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

const TABLE_NAME = 'guild_league_signups';
const TEAM_SLOTS_TABLE = 'guild_league_team_slots';
const FIXED_PARTIES_TABLE = 'guild_league_fixed_parties';
const FIXED_PARTY_SLOTS_TABLE = 'guild_league_fixed_party_slots';
const ROSTER_TITLES_TABLE = 'guild_league_roster_titles';
const SETTINGS_TABLE = 'guild_league_settings';
const GUILD_LOGO_SETTING_KEY = 'guild_logo';
const PUBLISH_MESSAGE_ID_KEY = 'publish_message_id';
const PUBLISH_MESSAGE_EN_KEY = 'publish_message_en';
const LEAVE_SETTING_PREFIX = 'leave:';

let clientInstance: SupabaseClient | null = null;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey || !isValidHttpUrl(supabaseUrl)) {
    return null;
  }
  if (!clientInstance) {
    clientInstance = createClient(supabaseUrl, supabaseAnonKey);
  }
  return clientInstance;
}

export function getMissingConfigMessage(): string | null {
  if (!supabaseUrl || !supabaseAnonKey || !isValidHttpUrl(supabaseUrl)) {
    return 'Koneksi database belum diatur. Pastikan environment variable VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY sudah diisi dengan benar.';
  }
  return null;
}

function toFriendlyErrorMessage(error: unknown, fallback: string): string {
  const missingMsg = getMissingConfigMessage();
  if (missingMsg) {
    return missingMsg;
  }

  if (error && typeof error === 'object') {
    const code = 'code' in error ? String((error as { code: unknown }).code) : '';
    const rawOriginal = 'message' in error ? String((error as { message: unknown }).message) : '';
    const raw = rawOriginal.toLowerCase();

    if (rawOriginal.includes('ERR_INVALID_CREDENTIALS')) {
      return 'Nick in game atau kode PIN 6 digit salah.';
    }
    if (rawOriginal.includes('ERR_PIN_ALREADY_SET')) {
      return 'Akun ini sudah memiliki kode PIN. Silakan masuk menggunakan PIN kamu.';
    }
    if (rawOriginal.includes('ERR_NICK_TAKEN')) {
      return 'Nick tersebut sudah dipakai anggota lain. Gunakan nick yang berbeda.';
    }
    if (rawOriginal.includes('ERR_INVALID_PIN')) {
      return 'Kode PIN harus berupa tepat 6 digit angka.';
    }
    if (rawOriginal.includes('ERR_UNAUTHORIZED')) {
      return 'Sesi login kamu sudah berakhir. Silakan masuk kembali.';
    }
    if (rawOriginal.includes('ERR_FORBIDDEN')) {
      return 'Akses ditolak. Hanya Admin atau pemilik akun yang dapat melakukan aksi ini.';
    }
    if (rawOriginal.includes('ERR_LAST_ADMIN')) {
      return 'Minimal harus ada 1 akun Admin yang aktif di guild.';
    }
    if (rawOriginal.includes('ERR_NOT_FOUND')) {
      return 'Data akun tidak ditemukan.';
    }
    if (
      code === 'PGRST202' ||
      code === '42883' ||
      raw.includes('could not find the function') ||
      (raw.includes('function') && raw.includes('does not exist'))
    ) {
      return 'Fungsi login membership belum dibuat di Supabase. Jalankan skrip SQL Membership di Supabase SQL Editor terlebih dahulu.';
    }

    if (code === '23505' || raw.includes('duplicate key') || raw.includes('unique constraint')) {
      return 'Nick tersebut sudah dipakai anggota lain. Gunakan nick yang berbeda.';
    }
    if (code === '23514' || raw.includes('check constraint')) {
      return 'Constraint divisi di database belum mendukung divisi Siege (siege-1 s/d siege-4). Perbarui check constraint kolom division pada tabel guild_league_team_slots di Supabase.';
    }
    if (raw.includes('failed to fetch') || raw.includes('network') || raw.includes('fetch')) {
      return 'Tidak dapat terhubung ke server. Periksa koneksi internet kamu lalu coba lagi.';
    }
    if (
      code === '42501' ||
      raw.includes('permission') ||
      raw.includes('rls') ||
      raw.includes('row-level security')
    ) {
      return 'Akses database ditolak. Pastikan skrip SQL Membership dan policy RLS sudah dijalankan di Supabase.';
    }
    if (
      code === '42P01' ||
      code === 'PGRST205' ||
      raw.includes('schema cache') ||
      (raw.includes('relation') && raw.includes('does not exist'))
    ) {
      if (raw.includes(TEAM_SLOTS_TABLE)) {
        return 'Tabel guild_league_team_slots belum dibuat. Jalankan skrip SQL tabel team di Supabase SQL Editor terlebih dahulu.';
      }
      if (raw.includes(FIXED_PARTIES_TABLE) || raw.includes(FIXED_PARTY_SLOTS_TABLE)) {
        return 'Tabel Party Tetap belum dibuat di Supabase. Jalankan skrip SQL Party Tetap di Supabase SQL Editor terlebih dahulu.';
      }
      if (raw.includes(ROSTER_TITLES_TABLE)) {
        return 'Tabel judul team belum dibuat di Supabase. Jalankan skrip SQL judul team di Supabase SQL Editor terlebih dahulu.';
      }
      if (raw.includes(SETTINGS_TABLE)) {
        return 'Tabel logo guild belum dibuat di Supabase. Jalankan skrip SQL logo guild di Supabase SQL Editor terlebih dahulu.';
      }
      return 'Tabel guild_league_signups belum ditemukan. Jalankan skrip SQL di Supabase SQL Editor terlebih dahulu.';
    }
  }

  return fallback;
}

function parseAuthSessionPayload(data: unknown): AuthSession {
  const payload = data as {
    token?: unknown;
    user?: {
      id?: unknown;
      nickname?: unknown;
      job?: unknown;
      role?: unknown;
    };
  } | null;

  if (
    !payload ||
    typeof payload.token !== 'string' ||
    !payload.user ||
    typeof payload.user.id !== 'string' ||
    typeof payload.user.nickname !== 'string' ||
    typeof payload.user.job !== 'string' ||
    (payload.user.role !== 'admin' && payload.user.role !== 'anggota')
  ) {
    throw new Error('Respons login tidak valid. Silakan coba lagi.');
  }

  return {
    token: payload.token,
    user: {
      id: payload.user.id,
      nickname: payload.user.nickname,
      job: payload.user.job,
      role: payload.user.role,
    },
  };
}

export type LoginResult =
  | { status: 'authenticated'; session: AuthSession }
  | { status: 'needs_pin_setup'; nickname: string };

export async function loginWithPin(nickname: string, pin: string): Promise<LoginResult> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client.rpc('guild_login', {
    p_nickname: nickname.trim(),
    p_pin: pin.trim(),
  });

  if (error) {
    const rawMsg = typeof error.message === 'string' ? error.message : '';
    if (rawMsg.includes('ERR_PIN_NOT_SET')) {
      return { status: 'needs_pin_setup', nickname: nickname.trim() };
    }
    throw new Error(toFriendlyErrorMessage(error, 'Gagal masuk. Periksa nick dan PIN kamu.'));
  }

  return {
    status: 'authenticated',
    session: parseAuthSessionPayload(data),
  };
}

export async function claimFirstPin(nickname: string, pin: string): Promise<AuthSession> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client.rpc('guild_claim_pin', {
    p_nickname: nickname.trim(),
    p_pin: pin.trim(),
  });

  if (error) {
    throw new Error(toFriendlyErrorMessage(error, 'Gagal membuat kode PIN. Silakan coba lagi.'));
  }

  return parseAuthSessionPayload(data);
}

export async function registerMember(params: {
  nickname: string;
  job: string;
  pin: string;
}): Promise<AuthSession> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client.rpc('guild_register', {
    p_nickname: params.nickname.trim(),
    p_job: params.job,
    p_pin: params.pin.trim(),
  });

  if (error) {
    throw new Error(toFriendlyErrorMessage(error, 'Gagal mendaftar akun baru. Silakan coba lagi.'));
  }

  return parseAuthSessionPayload(data);
}

export async function logoutSession(token: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client || !token) return;
  try {
    await client.rpc('guild_logout', { p_token: token });
  } catch {
    // Ignore logout RPC errors
  }
}

export async function fetchGuildLeagueSignups(token: string): Promise<GuildLeagueSignup[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client.rpc('guild_list_members', {
    p_token: token,
  });

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat daftar anggota. Silakan coba muat ulang.'),
    );
  }

  return (data ?? []) as GuildLeagueSignup[];
}

export async function adminCreateMember(
  token: string,
  params: {
    nickname: string;
    job: string;
    pin: string;
  },
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client.rpc('guild_admin_create_member', {
    p_token: token,
    p_nickname: params.nickname.trim(),
    p_job: params.job,
    p_pin: params.pin.trim(),
  });

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menambahkan anggota baru. Silakan coba lagi.'),
    );
  }
}

export async function updateMemberAccount(
  token: string,
  params: {
    id: string;
    nickname: string;
    job: string;
    newPin?: string | null;
    role?: MemberRole | null;
  },
): Promise<AuthUser> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const cleanPin = params.newPin?.trim();
  const { data, error } = await client.rpc('guild_update_member', {
    p_token: token,
    p_target_id: params.id,
    p_nickname: params.nickname.trim(),
    p_job: params.job,
    p_new_pin: cleanPin && cleanPin.length > 0 ? cleanPin : null,
    p_role: params.role ?? null,
  });

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memperbarui data akun. Silakan coba lagi.'),
    );
  }

  const row = data as {
    id?: unknown;
    nickname?: unknown;
    job?: unknown;
    role?: unknown;
  } | null;

  if (
    !row ||
    typeof row.id !== 'string' ||
    typeof row.nickname !== 'string' ||
    typeof row.job !== 'string' ||
    (row.role !== 'admin' && row.role !== 'anggota')
  ) {
    throw new Error('Gagal membaca data pembaruan akun.');
  }

  return {
    id: row.id,
    nickname: row.nickname,
    job: row.job,
    role: row.role,
  };
}

export async function deleteMemberAccount(token: string, targetId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client.rpc('guild_delete_member', {
    p_token: token,
    p_target_id: targetId,
  });

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menghapus data anggota. Silakan coba lagi.'),
    );
  }
}

export async function fetchGuildLeagueTeamSlots(): Promise<GuildLeagueTeamSlot[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client
    .from(TEAM_SLOTS_TABLE)
    .select('slot_key, division, team_number, slot_number, signup_id, updated_at')
    .order('team_number', { ascending: true })
    .order('slot_number', { ascending: true });

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat Lineup. Silakan coba muat ulang.'),
    );
  }

  return (data ?? []) as GuildLeagueTeamSlot[];
}

export async function upsertGuildLeagueTeamSlot(params: {
  division: DivisionId;
  teamNumber: number;
  slotNumber: number;
  signupId: string;
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const slotKey = makeSlotKey(params.division, params.teamNumber, params.slotNumber);

  const { error } = await client.from(TEAM_SLOTS_TABLE).upsert(
    {
      slot_key: slotKey,
      division: params.division,
      team_number: params.teamNumber,
      slot_number: params.slotNumber,
      signup_id: params.signupId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'slot_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan anggota ke slot team. Silakan coba lagi.'),
    );
  }
}

export async function clearGuildLeagueTeamSlot(slotKey: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client.from(TEAM_SLOTS_TABLE).delete().eq('slot_key', slotKey);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal mengosongkan slot team. Silakan coba lagi.'),
    );
  }
}

export async function fetchGuildLeagueFixedParties(): Promise<GuildLeagueFixedParty[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client
    .from(FIXED_PARTIES_TABLE)
    .select('id, name, created_at')
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat daftar party tetap. Silakan coba muat ulang.'),
    );
  }

  return (data ?? []) as GuildLeagueFixedParty[];
}

export async function createGuildLeagueFixedParty(name: string): Promise<GuildLeagueFixedParty> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const cleanName = name.trim();
  const { data, error } = await client
    .from(FIXED_PARTIES_TABLE)
    .insert({ name: cleanName })
    .select('id, name, created_at')
    .single();

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menambahkan team baru. Silakan coba lagi.'),
    );
  }

  return data as GuildLeagueFixedParty;
}

export async function renameGuildLeagueFixedParty(id: string, name: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const cleanName = name.trim();
  const { data, error } = await client
    .from(FIXED_PARTIES_TABLE)
    .update({ name: cleanName })
    .eq('id', id)
    .select('id');

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal mengubah nama team. Silakan coba lagi.'),
    );
  }

  if (!data || data.length === 0) {
    throw new Error('Team tidak ditemukan atau izin ubah ditolak. Silakan muat ulang.');
  }
}

export async function deleteGuildLeagueFixedParty(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client
    .from(FIXED_PARTIES_TABLE)
    .delete()
    .eq('id', id)
    .select('id');

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menghapus team. Silakan coba lagi.'),
    );
  }

  if (!data || data.length === 0) {
    throw new Error('Team tidak ditemukan atau izin hapus ditolak. Silakan muat ulang.');
  }
}

export async function fetchGuildLeagueFixedPartySlots(): Promise<GuildLeagueFixedPartySlot[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client
    .from(FIXED_PARTY_SLOTS_TABLE)
    .select('slot_key, party_id, slot_number, signup_id, updated_at')
    .order('slot_number', { ascending: true });

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(
        error,
        'Gagal memuat susunan anggota party tetap. Silakan coba muat ulang.',
      ),
    );
  }

  return (data ?? []) as GuildLeagueFixedPartySlot[];
}

export async function upsertGuildLeagueFixedPartySlot(params: {
  partyId: string;
  slotNumber: number;
  signupId: string;
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const slotKey = `${params.partyId}:${params.slotNumber}`;

  const { error } = await client.from(FIXED_PARTY_SLOTS_TABLE).upsert(
    {
      slot_key: slotKey,
      party_id: params.partyId,
      slot_number: params.slotNumber,
      signup_id: params.signupId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'slot_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan anggota ke party tetap. Silakan coba lagi.'),
    );
  }
}

export async function clearGuildLeagueFixedPartySlot(slotKey: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client.from(FIXED_PARTY_SLOTS_TABLE).delete().eq('slot_key', slotKey);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal mengosongkan slot party tetap. Silakan coba lagi.'),
    );
  }
}

function isMissingTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code: unknown }).code) : '';
  const raw =
    'message' in error ? String((error as { message: unknown }).message).toLowerCase() : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    raw.includes('schema cache') ||
    (raw.includes('relation') && raw.includes('does not exist'))
  );
}

export async function fetchGuildLeagueRosterTitles(): Promise<GuildLeagueRosterTitle[]> {
  const client = getSupabaseClient();
  if (!client) {
    return [];
  }

  const { data, error } = await client
    .from(ROSTER_TITLES_TABLE)
    .select('title_key, title, updated_at');

  if (error) {
    if (isMissingTableError(error)) {
      return [];
    }
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat judul team. Silakan coba muat ulang.'),
    );
  }

  return (data ?? []) as GuildLeagueRosterTitle[];
}

export async function upsertGuildLeagueRosterTitle(
  titleKey: string,
  title: string,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const cleanTitle = title.trim();
  const { error } = await client.from(ROSTER_TITLES_TABLE).upsert(
    {
      title_key: titleKey,
      title: cleanTitle,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'title_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan judul team. Silakan coba lagi.'),
    );
  }
}

export async function deleteGuildLeagueRosterTitle(titleKey: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client
    .from(ROSTER_TITLES_TABLE)
    .delete()
    .eq('title_key', titleKey);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal mereset judul team. Silakan coba lagi.'),
    );
  }
}

export async function fetchGuildLogo(): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client) {
    return null;
  }

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_value')
    .eq('setting_key', GUILD_LOGO_SETTING_KEY)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return null;
    }
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat logo guild. Silakan coba muat ulang.'),
    );
  }

  const value = (data as { setting_value?: unknown } | null)?.setting_value;
  if (typeof value === 'string' && value.startsWith('data:image/')) {
    return value;
  }
  return null;
}

export async function saveGuildLogo(dataUrl: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: GUILD_LOGO_SETTING_KEY,
      setting_value: dataUrl,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan logo guild ke database. Silakan coba lagi.'),
    );
  }
}

export interface PublishLineupMessages {
  idMessage: string | null;
  enMessage: string | null;
}

export async function fetchPublishLineupMessages(): Promise<PublishLineupMessages> {
  const client = getSupabaseClient();
  if (!client) {
    return { idMessage: null, enMessage: null };
  }

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_key, setting_value')
    .in('setting_key', [PUBLISH_MESSAGE_ID_KEY, PUBLISH_MESSAGE_EN_KEY]);

  if (error) {
    if (isMissingTableError(error)) {
      return { idMessage: null, enMessage: null };
    }
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat pesan publikasi. Silakan coba muat ulang.'),
    );
  }

  let idMessage: string | null = null;
  let enMessage: string | null = null;

  for (const row of (data ?? []) as { setting_key?: unknown; setting_value?: unknown }[]) {
    if (row.setting_key === PUBLISH_MESSAGE_ID_KEY && typeof row.setting_value === 'string') {
      idMessage = row.setting_value;
    } else if (
      row.setting_key === PUBLISH_MESSAGE_EN_KEY &&
      typeof row.setting_value === 'string'
    ) {
      enMessage = row.setting_value;
    }
  }

  return { idMessage, enMessage };
}

export async function savePublishLineupMessages(params: {
  idMessage: string;
  enMessage: string;
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const now = new Date().toISOString();
  const { error } = await client.from(SETTINGS_TABLE).upsert(
    [
      {
        setting_key: PUBLISH_MESSAGE_ID_KEY,
        setting_value: params.idMessage,
        updated_at: now,
      },
      {
        setting_key: PUBLISH_MESSAGE_EN_KEY,
        setting_value: params.enMessage,
        updated_at: now,
      },
    ],
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(
        error,
        'Gagal menyimpan pesan publikasi ke database. Silakan coba lagi.',
      ),
    );
  }
}

function makeLeaveSettingKey(eventKey: string, signupId: string): string {
  return `${LEAVE_SETTING_PREFIX}${eventKey}:${signupId}`;
}

export async function fetchGuildEventLeaves(activeEventKey: string): Promise<GuildEventLeave[]> {
  const client = getSupabaseClient();
  if (!client) {
    return [];
  }

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_key, setting_value, updated_at')
    .like('setting_key', `${LEAVE_SETTING_PREFIX}%`);

  if (error) {
    if (isMissingTableError(error)) {
      return [];
    }
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat status izin anggota. Silakan coba muat ulang.'),
    );
  }

  const activePrefix = `${LEAVE_SETTING_PREFIX}${activeEventKey}:`;
  const activeLeaves: GuildEventLeave[] = [];
  const expiredKeys: string[] = [];

  for (const row of (data ?? []) as {
    setting_key?: unknown;
    setting_value?: unknown;
    updated_at?: unknown;
  }[]) {
    if (typeof row.setting_key !== 'string' || typeof row.setting_value !== 'string') {
      continue;
    }

    if (!row.setting_key.startsWith(activePrefix)) {
      expiredKeys.push(row.setting_key);
      continue;
    }

    const signupId = row.setting_key.slice(activePrefix.length);
    if (!signupId) continue;

    try {
      const parsed = JSON.parse(row.setting_value) as { message?: unknown; updated_at?: unknown };
      const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
      if (!message) continue;
      activeLeaves.push({
        event_key: activeEventKey,
        signup_id: signupId,
        message,
        updated_at:
          typeof parsed.updated_at === 'string'
            ? parsed.updated_at
            : typeof row.updated_at === 'string'
              ? row.updated_at
              : new Date().toISOString(),
      });
    } catch {
      // Ignore malformed leave entries
    }
  }

  if (expiredKeys.length > 0) {
    void client.from(SETTINGS_TABLE).delete().in('setting_key', expiredKeys);
  }

  return activeLeaves;
}

export async function upsertGuildEventLeave(params: {
  eventKey: string;
  signupId: string;
  message: string;
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const now = new Date().toISOString();
  const cleanMessage = params.message.trim();
  const settingKey = makeLeaveSettingKey(params.eventKey, params.signupId);

  const { error } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: settingKey,
      setting_value: JSON.stringify({
        event_key: params.eventKey,
        signup_id: params.signupId,
        message: cleanMessage,
        updated_at: now,
      }),
      updated_at: now,
    },
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan izin hadir ke database. Silakan coba lagi.'),
    );
  }
}

export async function deleteGuildEventLeave(eventKey: string, signupId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const settingKey = makeLeaveSettingKey(eventKey, signupId);
  const { error } = await client.from(SETTINGS_TABLE).delete().eq('setting_key', settingKey);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal membatalkan status izin. Silakan coba lagi.'),
    );
  }
}

export async function cleanupExpiredGuildEventLeaves(activeEventKey: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const activePrefix = `${LEAVE_SETTING_PREFIX}${activeEventKey}:`;
  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_key')
    .like('setting_key', `${LEAVE_SETTING_PREFIX}%`);

  if (error || !data) return;

  const expiredKeys = (data as { setting_key?: unknown }[])
    .map((r) => (typeof r.setting_key === 'string' ? r.setting_key : null))
    .filter((key): key is string => Boolean(key && !key.startsWith(activePrefix)));

  if (expiredKeys.length > 0) {
    await client.from(SETTINGS_TABLE).delete().in('setting_key', expiredKeys);
  }
}
