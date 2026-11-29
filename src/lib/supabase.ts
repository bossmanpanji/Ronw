import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  normalizePartyCount,
  SLOTS_PER_TEAM,
  type LineupCategoryId,
} from '../constants/teams';
import type {
  AuthSession,
  AuthUser,
  GuildAnnouncement,
  GuildEventLeave,
  GuildInboxSummary,
  GuildLeagueFixedParty,
  GuildLeagueFixedPartySlot,
  GuildLeagueSignup,
  GuildLineupParty,
  GuildLineupPartySlot,
  GuildPlayerMessage,
  MemberRole,
} from '../types/signup';
import { isSafeDisplayImageUrl, type ProcessedUploadImage } from '../utils/image';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ?? '';
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ?? '';

const FIXED_PARTIES_TABLE = 'guild_league_fixed_parties';
const FIXED_PARTY_SLOTS_TABLE = 'guild_league_fixed_party_slots';
const SETTINGS_TABLE = 'guild_league_settings';
const MEDIA_BUCKET = 'guild-media';
const GUILD_LOGO_SETTING_KEY = 'guild_logo';
const PUBLISH_MESSAGE_ID_KEY = 'publish_message_id';
const PUBLISH_MESSAGE_EN_KEY = 'publish_message_en';
const LEAVE_SETTING_PREFIX = 'leave:';
const LINEUP_PARTY_PREFIX = 'lineup_party:';
const LINEUP_SLOT_PREFIX = 'lineup_slot:';
const USER_AVATAR_PREFIX = 'user_avatar:';
const MEMBER_ORDER_KEY = 'member_order';
const LINEUP_PARTY_ORDER_PREFIX = 'lineup_party_order:';
const FIXED_PARTY_ORDER_KEY = 'fixed_party_order';
const GUILD_ANNOUNCEMENT_KEY = 'guild_announcement';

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
    if (rawOriginal.includes('ERR_SELF_MESSAGE')) {
      return 'Tidak dapat mengirim pesan ke akun sendiri.';
    }
    if (rawOriginal.includes('ERR_EMPTY_MESSAGE')) {
      return 'Isi pesan tidak boleh kosong.';
    }
    if (rawOriginal.includes('ERR_MESSAGE_TOO_LONG')) {
      return 'Panjang pesan maksimal 1000 karakter.';
    }
    if (rawOriginal.includes('ERR_RECIPIENT_NOT_FOUND')) {
      return 'Pemain tujuan tidak ditemukan.';
    }
    if (
      code === 'PGRST202' ||
      code === '42883' ||
      raw.includes('could not find the function') ||
      (raw.includes('function') && raw.includes('does not exist'))
    ) {
      if (
        raw.includes('guild_list_inbox') ||
        raw.includes('guild_list_messages') ||
        raw.includes('guild_send_message') ||
        raw.includes('guild_mark_messages_read')
      ) {
        return 'Fitur pesan antar pemain belum diaktifkan di Supabase. Jalankan skrip SQL Pesan Antar Pemain di Supabase SQL Editor terlebih dahulu.';
      }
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
      if (raw.includes(FIXED_PARTIES_TABLE) || raw.includes(FIXED_PARTY_SLOTS_TABLE)) {
        return 'Tabel Party Tetap belum dibuat di Supabase. Jalankan skrip SQL Party Tetap di Supabase SQL Editor terlebih dahulu.';
      }
      if (raw.includes(SETTINGS_TABLE)) {
        return 'Tabel pengaturan guild belum dibuat di Supabase. Jalankan skrip SQL pengaturan guild di Supabase SQL Editor terlebih dahulu.';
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

async function postAuthApi(
  endpoint: string,
  payload: Record<string, unknown>,
): Promise<{ handled: true; data: unknown } | { handled: false }> {
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify(payload),
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.includes('application/json')) {
      return { handled: false };
    }

    const body = (await response.json()) as Record<string, unknown>;
    if (!response.ok) {
      const msg =
        typeof body.message === 'string' && body.message
          ? body.message
          : 'Permintaan autentikasi gagal. Silakan coba lagi.';
      throw new Error(msg);
    }

    return { handled: true, data: body };
  } catch (error) {
    if (error instanceof TypeError) {
      return { handled: false };
    }
    throw error;
  }
}

export async function restoreAuthSession(): Promise<AuthSession | null> {
  try {
    const response = await fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });

    const contentType = response.headers.get('content-type') ?? '';
    if (!response.ok || !contentType.includes('application/json')) {
      return null;
    }

    const body = (await response.json()) as { session?: unknown };
    if (!body.session) {
      return null;
    }

    return parseAuthSessionPayload(body.session);
  } catch {
    return null;
  }
}

export type LoginResult =
  | { status: 'authenticated'; session: AuthSession }
  | { status: 'needs_pin_setup'; nickname: string };

export async function loginWithPin(nickname: string, pin: string): Promise<LoginResult> {
  const cleanNickname = nickname.trim();
  const cleanPin = pin.trim();

  const apiResult = await postAuthApi('/api/auth/login', {
    nickname: cleanNickname,
    pin: cleanPin,
  });

  if (apiResult.handled) {
    const payload = apiResult.data as { status?: unknown; nickname?: unknown; session?: unknown };
    if (payload.status === 'needs_pin_setup') {
      return {
        status: 'needs_pin_setup',
        nickname: typeof payload.nickname === 'string' ? payload.nickname : cleanNickname,
      };
    }
    return {
      status: 'authenticated',
      session: parseAuthSessionPayload(payload.session),
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client.rpc('guild_login', {
    p_nickname: cleanNickname,
    p_pin: cleanPin,
  });

  if (error) {
    const rawMsg = typeof error.message === 'string' ? error.message : '';
    if (rawMsg.includes('ERR_PIN_NOT_SET')) {
      return { status: 'needs_pin_setup', nickname: cleanNickname };
    }
    throw new Error(toFriendlyErrorMessage(error, 'Gagal masuk. Periksa nick dan PIN kamu.'));
  }

  return {
    status: 'authenticated',
    session: parseAuthSessionPayload(data),
  };
}

export async function claimFirstPin(nickname: string, pin: string): Promise<AuthSession> {
  const cleanNickname = nickname.trim();
  const cleanPin = pin.trim();

  const apiResult = await postAuthApi('/api/auth/claim-pin', {
    nickname: cleanNickname,
    pin: cleanPin,
  });

  if (apiResult.handled) {
    const payload = apiResult.data as { session?: unknown };
    return parseAuthSessionPayload(payload.session);
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client.rpc('guild_claim_pin', {
    p_nickname: cleanNickname,
    p_pin: cleanPin,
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
  const cleanNickname = params.nickname.trim();
  const cleanPin = params.pin.trim();

  const apiResult = await postAuthApi('/api/auth/register', {
    nickname: cleanNickname,
    job: params.job,
    pin: cleanPin,
  });

  if (apiResult.handled) {
    const payload = apiResult.data as { session?: unknown };
    return parseAuthSessionPayload(payload.session);
  }

  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client.rpc('guild_register', {
    p_nickname: cleanNickname,
    p_job: params.job,
    p_pin: cleanPin,
  });

  if (error) {
    throw new Error(toFriendlyErrorMessage(error, 'Gagal mendaftar akun baru. Silakan coba lagi.'));
  }

  return parseAuthSessionPayload(data);
}

export async function logoutSession(token?: string): Promise<void> {
  try {
    const apiResult = await postAuthApi('/api/auth/logout', token ? { token } : {});
    if (apiResult.handled) {
      return;
    }
  } catch {
    // Fall back to direct RPC logout below if server endpoint failed
  }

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

  try {
    await deleteUserAvatar(targetId);
  } catch {
    // Best-effort cleanup of avatar storage/setting for deleted member
  }
}

function generatePartyId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isLineupCategoryId(value: unknown): value is LineupCategoryId {
  return value === 'guild-league' || value === 'siege' || value === 'polarity';
}

export async function fetchGuildLineupParties(): Promise<GuildLineupParty[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_key, setting_value, updated_at')
    .like('setting_key', `${LINEUP_PARTY_PREFIX}%`);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat daftar party raid lineup. Silakan coba muat ulang.'),
    );
  }

  const parties: GuildLineupParty[] = [];
  for (const row of (data ?? []) as {
    setting_key?: unknown;
    setting_value?: unknown;
    updated_at?: unknown;
  }[]) {
    if (typeof row.setting_key !== 'string' || typeof row.setting_value !== 'string') continue;
    try {
      const parsed = JSON.parse(row.setting_value) as {
        id?: unknown;
        category?: unknown;
        name?: unknown;
        party_count?: unknown;
        created_at?: unknown;
      };
      const id =
        typeof parsed.id === 'string' && parsed.id
          ? parsed.id
          : row.setting_key.slice(LINEUP_PARTY_PREFIX.length);
      const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
      if (!id || !name || !isLineupCategoryId(parsed.category)) continue;

      parties.push({
        id,
        category: parsed.category,
        name,
        party_count: normalizePartyCount(parsed.party_count),
        created_at:
          typeof parsed.created_at === 'string'
            ? parsed.created_at
            : typeof row.updated_at === 'string'
              ? row.updated_at
              : new Date().toISOString(),
      });
    } catch {
      // Ignore malformed lineup party rows
    }
  }

  parties.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return parties;
}

export async function createGuildLineupParty(
  category: LineupCategoryId,
  name: string,
  partyCount = 1,
): Promise<GuildLineupParty> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const id = generatePartyId();
  const now = new Date().toISOString();
  const cleanName = name.trim();
  const party: GuildLineupParty = {
    id,
    category,
    name: cleanName,
    party_count: normalizePartyCount(partyCount),
    created_at: now,
  };

  const { error } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: `${LINEUP_PARTY_PREFIX}${id}`,
      setting_value: JSON.stringify(party),
      updated_at: now,
    },
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menambahkan party raid baru. Silakan coba lagi.'),
    );
  }

  return party;
}

export async function updateGuildLineupParty(
  party: GuildLineupParty,
  updates: { name?: string; partyCount?: number },
): Promise<GuildLineupParty> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const cleanName = typeof updates.name === 'string' ? updates.name.trim() : party.name;
  const nextPartyCount =
    updates.partyCount !== undefined
      ? normalizePartyCount(updates.partyCount)
      : normalizePartyCount(party.party_count);
  const now = new Date().toISOString();

  const updatedParty: GuildLineupParty = {
    id: party.id,
    category: party.category,
    name: cleanName,
    party_count: nextPartyCount,
    created_at: party.created_at,
  };

  const { error } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: `${LINEUP_PARTY_PREFIX}${party.id}`,
      setting_value: JSON.stringify(updatedParty),
      updated_at: now,
    },
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memperbarui pengaturan party raid. Silakan coba lagi.'),
    );
  }

  const maxSlotAllowed = nextPartyCount * SLOTS_PER_TEAM;
  if (nextPartyCount < normalizePartyCount(party.party_count)) {
    const { data: existingSlots } = await client
      .from(SETTINGS_TABLE)
      .select('setting_key')
      .like('setting_key', `${LINEUP_SLOT_PREFIX}${party.id}:%`);

    const keysToRemove = ((existingSlots ?? []) as { setting_key?: unknown }[])
      .map((row) => (typeof row.setting_key === 'string' ? row.setting_key : null))
      .filter((key): key is string => {
        if (!key) return false;
        const slotPart = key.slice(`${LINEUP_SLOT_PREFIX}${party.id}:`.length);
        const slotNum = Number(slotPart);
        return Number.isFinite(slotNum) && slotNum > maxSlotAllowed;
      });

    if (keysToRemove.length > 0) {
      await client.from(SETTINGS_TABLE).delete().in('setting_key', keysToRemove);
    }
  }

  return updatedParty;
}

export async function renameGuildLineupParty(
  party: GuildLineupParty,
  name: string,
): Promise<void> {
  await updateGuildLineupParty(party, { name });
}

export async function deleteGuildLineupParty(partyId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error: slotsError } = await client
    .from(SETTINGS_TABLE)
    .delete()
    .like('setting_key', `${LINEUP_SLOT_PREFIX}${partyId}:%`);

  if (slotsError) {
    throw new Error(
      toFriendlyErrorMessage(slotsError, 'Gagal menghapus slot party raid. Silakan coba lagi.'),
    );
  }

  const { error } = await client
    .from(SETTINGS_TABLE)
    .delete()
    .eq('setting_key', `${LINEUP_PARTY_PREFIX}${partyId}`);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menghapus party raid. Silakan coba lagi.'),
    );
  }
}

export async function fetchGuildLineupPartySlots(): Promise<GuildLineupPartySlot[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_key, setting_value, updated_at')
    .like('setting_key', `${LINEUP_SLOT_PREFIX}%`);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat susunan anggota lineup. Silakan coba muat ulang.'),
    );
  }

  const slots: GuildLineupPartySlot[] = [];
  for (const row of (data ?? []) as {
    setting_key?: unknown;
    setting_value?: unknown;
    updated_at?: unknown;
  }[]) {
    if (typeof row.setting_key !== 'string' || typeof row.setting_value !== 'string') continue;
    try {
      const parsed = JSON.parse(row.setting_value) as {
        slot_key?: unknown;
        party_id?: unknown;
        slot_number?: unknown;
        signup_id?: unknown;
        updated_at?: unknown;
      };
      const slotKey =
        typeof parsed.slot_key === 'string' && parsed.slot_key
          ? parsed.slot_key
          : row.setting_key.slice(LINEUP_SLOT_PREFIX.length);
      if (
        typeof parsed.party_id !== 'string' ||
        typeof parsed.slot_number !== 'number' ||
        typeof parsed.signup_id !== 'string'
      ) {
        continue;
      }

      slots.push({
        slot_key: slotKey,
        party_id: parsed.party_id,
        slot_number: parsed.slot_number,
        signup_id: parsed.signup_id,
        updated_at:
          typeof parsed.updated_at === 'string'
            ? parsed.updated_at
            : typeof row.updated_at === 'string'
              ? row.updated_at
              : new Date().toISOString(),
      });
    } catch {
      // Ignore malformed lineup slot rows
    }
  }

  slots.sort((a, b) => a.slot_number - b.slot_number);
  return slots;
}

export async function upsertGuildLineupPartySlot(params: {
  partyId: string;
  slotNumber: number;
  signupId: string;
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const slotKey = `${params.partyId}:${params.slotNumber}`;
  const now = new Date().toISOString();
  const payload: GuildLineupPartySlot = {
    slot_key: slotKey,
    party_id: params.partyId,
    slot_number: params.slotNumber,
    signup_id: params.signupId,
    updated_at: now,
  };

  const { error } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: `${LINEUP_SLOT_PREFIX}${slotKey}`,
      setting_value: JSON.stringify(payload),
      updated_at: now,
    },
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan anggota ke party raid. Silakan coba lagi.'),
    );
  }
}

export async function clearGuildLineupPartySlot(slotKey: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client
    .from(SETTINGS_TABLE)
    .delete()
    .eq('setting_key', `${LINEUP_SLOT_PREFIX}${slotKey}`);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal mengosongkan slot party raid. Silakan coba lagi.'),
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

function sanitizeStorageSegment(value: string): string {
  return value.trim().replace(/[^a-zA-Z0-9_-]/g, '');
}

function extractStoragePathFromPublicUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const marker = `/storage/v1/object/public/${MEDIA_BUCKET}/`;
    const markerIdx = parsed.pathname.indexOf(marker);
    if (markerIdx === -1) return null;
    const rawPath = decodeURIComponent(parsed.pathname.slice(markerIdx + marker.length));
    const segments = rawPath.split('/').filter(Boolean);
    if (segments.length === 0 || segments.some((seg) => seg === '.' || seg === '..')) {
      return null;
    }
    return segments.join('/');
  } catch {
    return null;
  }
}

function toFriendlyStorageErrorMessage(error: unknown, fallback: string): string {
  const missingMsg = getMissingConfigMessage();
  if (missingMsg) return missingMsg;

  if (error && typeof error === 'object') {
    const raw = 'message' in error ? String((error as { message: unknown }).message).toLowerCase() : '';
    const statusCode =
      'statusCode' in error
        ? String((error as { statusCode: unknown }).statusCode)
        : 'status' in error
          ? String((error as { status: unknown }).status)
          : '';

    if (raw.includes('bucket not found') || statusCode === '404') {
      return `Bucket Supabase Storage "${MEDIA_BUCKET}" belum dibuat. Buat bucket public bernama "${MEDIA_BUCKET}" dan aktifkan policy-nya di Supabase.`;
    }
    if (
      statusCode === '403' ||
      statusCode === '401' ||
      raw.includes('row-level security') ||
      raw.includes('permission') ||
      raw.includes('unauthorized') ||
      raw.includes('policy')
    ) {
      return `Akses unggah ke Supabase Storage "${MEDIA_BUCKET}" ditolak. Pastikan policy Storage untuk bucket "${MEDIA_BUCKET}" sudah diaktifkan di Supabase.`;
    }
    if (statusCode === '413' || raw.includes('payload too large') || raw.includes('maximum allowed size')) {
      return 'Ukuran gambar melebihi batas unggahan Supabase Storage.';
    }
  }

  return toFriendlyErrorMessage(error, fallback);
}

async function getSettingRawValue(
  client: SupabaseClient,
  settingKey: string,
): Promise<string | null> {
  try {
    const { data, error } = await client
      .from(SETTINGS_TABLE)
      .select('setting_value')
      .eq('setting_key', settingKey)
      .maybeSingle();
    if (error || !data) return null;
    const value = (data as { setting_value?: unknown }).setting_value;
    return typeof value === 'string' ? value : null;
  } catch {
    return null;
  }
}

async function removeStorageObjectByUrl(
  client: SupabaseClient,
  imageUrl: string | null | undefined,
): Promise<void> {
  if (!imageUrl) return;
  const objectPath = extractStoragePathFromPublicUrl(imageUrl);
  if (!objectPath) return;
  try {
    await client.storage.from(MEDIA_BUCKET).remove([objectPath]);
  } catch {
    // Ignore cleanup errors for stale/missing storage objects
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
  if (isSafeDisplayImageUrl(value)) {
    return value;
  }
  return null;
}

export async function saveGuildLogo(image: ProcessedUploadImage): Promise<string> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const previousUrl = await getSettingRawValue(client, GUILD_LOGO_SETTING_KEY);
  const objectPath = `guild/logo-${Date.now()}.${image.extension}`;

  const { error: uploadError } = await client.storage
    .from(MEDIA_BUCKET)
    .upload(objectPath, image.blob, {
      contentType: image.contentType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(
      toFriendlyStorageErrorMessage(
        uploadError,
        'Gagal mengunggah logo guild ke Supabase Storage. Silakan coba lagi.',
      ),
    );
  }

  const { data: publicUrlData } = client.storage.from(MEDIA_BUCKET).getPublicUrl(objectPath);
  const publicUrl = publicUrlData.publicUrl;

  const { error: dbError } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: GUILD_LOGO_SETTING_KEY,
      setting_value: publicUrl,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'setting_key' },
  );

  if (dbError) {
    await removeStorageObjectByUrl(client, publicUrl);
    throw new Error(
      toFriendlyErrorMessage(dbError, 'Gagal menyimpan URL logo guild ke database. Silakan coba lagi.'),
    );
  }

  if (previousUrl && previousUrl !== publicUrl) {
    await removeStorageObjectByUrl(client, previousUrl);
  }

  return publicUrl;
}

export async function fetchAllUserAvatars(): Promise<Record<string, string>> {
  const client = getSupabaseClient();
  if (!client) {
    return {};
  }

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_key, setting_value')
    .like('setting_key', `${USER_AVATAR_PREFIX}%`);

  if (error) {
    if (isMissingTableError(error)) {
      return {};
    }
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat logo anggota. Silakan coba muat ulang.'),
    );
  }

  const avatars: Record<string, string> = {};
  for (const row of (data ?? []) as { setting_key?: unknown; setting_value?: unknown }[]) {
    if (typeof row.setting_key !== 'string' || !isSafeDisplayImageUrl(row.setting_value)) {
      continue;
    }
    const userId = row.setting_key.slice(USER_AVATAR_PREFIX.length);
    if (userId) {
      avatars[userId] = row.setting_value;
    }
  }
  return avatars;
}

export async function fetchUserAvatar(userId: string): Promise<string | null> {
  const client = getSupabaseClient();
  if (!client || !userId) {
    return null;
  }

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_value')
    .eq('setting_key', `${USER_AVATAR_PREFIX}${userId}`)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return null;
    }
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat logo akun. Silakan coba muat ulang.'),
    );
  }

  const value = (data as { setting_value?: unknown } | null)?.setting_value;
  if (isSafeDisplayImageUrl(value)) {
    return value;
  }
  return null;
}

export async function saveUserAvatar(
  userId: string,
  image: ProcessedUploadImage,
): Promise<string> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const safeUserId = sanitizeStorageSegment(userId);
  if (!safeUserId) {
    throw new Error('ID anggota tidak valid untuk unggah foto.');
  }

  const settingKey = `${USER_AVATAR_PREFIX}${userId}`;
  const previousUrl = await getSettingRawValue(client, settingKey);
  const objectPath = `avatars/${safeUserId}/${Date.now()}.${image.extension}`;

  const { error: uploadError } = await client.storage
    .from(MEDIA_BUCKET)
    .upload(objectPath, image.blob, {
      contentType: image.contentType,
      cacheControl: '31536000',
      upsert: false,
    });

  if (uploadError) {
    throw new Error(
      toFriendlyStorageErrorMessage(
        uploadError,
        'Gagal mengunggah foto profil ke Supabase Storage. Silakan coba lagi.',
      ),
    );
  }

  const { data: publicUrlData } = client.storage.from(MEDIA_BUCKET).getPublicUrl(objectPath);
  const publicUrl = publicUrlData.publicUrl;

  const { error: dbError } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: settingKey,
      setting_value: publicUrl,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'setting_key' },
  );

  if (dbError) {
    await removeStorageObjectByUrl(client, publicUrl);
    throw new Error(
      toFriendlyErrorMessage(dbError, 'Gagal menyimpan URL logo akun ke database. Silakan coba lagi.'),
    );
  }

  if (previousUrl && previousUrl !== publicUrl) {
    await removeStorageObjectByUrl(client, previousUrl);
  }

  return publicUrl;
}

export async function deleteUserAvatar(userId: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const settingKey = `${USER_AVATAR_PREFIX}${userId}`;
  const previousUrl = await getSettingRawValue(client, settingKey);

  const { error } = await client.from(SETTINGS_TABLE).delete().eq('setting_key', settingKey);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menghapus logo akun. Silakan coba lagi.'),
    );
  }

  await removeStorageObjectByUrl(client, previousUrl);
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

function normalizeActiveEventKeys(activeEventKeys: string | string[]): string[] {
  const list = Array.isArray(activeEventKeys) ? activeEventKeys : [activeEventKeys];
  return Array.from(new Set(list.filter((key) => typeof key === 'string' && key.length > 0)));
}

export async function fetchGuildEventLeaves(
  activeEventKeys: string | string[],
): Promise<GuildEventLeave[]> {
  const client = getSupabaseClient();
  if (!client) {
    return [];
  }

  const normalizedKeys = normalizeActiveEventKeys(activeEventKeys);
  if (normalizedKeys.length === 0) {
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

  const activePrefixes = normalizedKeys.map((eventKey) => ({
    eventKey,
    prefix: `${LEAVE_SETTING_PREFIX}${eventKey}:`,
  }));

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

    const settingKey = row.setting_key;
    const settingValue = row.setting_value;

    const matched = activePrefixes.find((entry) => settingKey.startsWith(entry.prefix));
    if (!matched) {
      expiredKeys.push(settingKey);
      continue;
    }

    const signupId = settingKey.slice(matched.prefix.length);
    if (!signupId) continue;

    try {
      const parsed = JSON.parse(settingValue) as { message?: unknown; updated_at?: unknown };
      const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
      if (!message) continue;
      activeLeaves.push({
        event_key: matched.eventKey,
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

export async function cleanupExpiredGuildEventLeaves(
  activeEventKeys: string | string[],
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const normalizedKeys = normalizeActiveEventKeys(activeEventKeys);
  if (normalizedKeys.length === 0) return;

  const activePrefixes = normalizedKeys.map((eventKey) => `${LEAVE_SETTING_PREFIX}${eventKey}:`);
  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_key')
    .like('setting_key', `${LEAVE_SETTING_PREFIX}%`);

  if (error || !data) return;

  const expiredKeys = (data as { setting_key?: unknown }[])
    .map((r) => (typeof r.setting_key === 'string' ? r.setting_key : null))
    .filter((key): key is string =>
      Boolean(key && !activePrefixes.some((prefix) => key.startsWith(prefix))),
    );

  if (expiredKeys.length > 0) {
    await client.from(SETTINGS_TABLE).delete().in('setting_key', expiredKeys);
  }
}

function parseIdArraySetting(rawValue: unknown): string[] {
  if (typeof rawValue !== 'string') return [];
  try {
    const parsed = JSON.parse(rawValue) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  } catch {
    return [];
  }
}

export async function fetchMemberOrder(): Promise<string[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_value')
    .eq('setting_key', MEMBER_ORDER_KEY)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) return [];
    throw new Error(toFriendlyErrorMessage(error, 'Gagal memuat urutan anggota.'));
  }

  return parseIdArraySetting((data as { setting_value?: unknown } | null)?.setting_value);
}

export async function saveMemberOrder(orderedIds: string[]): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: MEMBER_ORDER_KEY,
      setting_value: JSON.stringify(orderedIds),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan urutan daftar anggota. Silakan coba lagi.'),
    );
  }
}

export async function fetchGuildLineupPartyOrders(): Promise<Record<string, string[]>> {
  const client = getSupabaseClient();
  if (!client) return {};

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_key, setting_value')
    .like('setting_key', `${LINEUP_PARTY_ORDER_PREFIX}%`);

  if (error) {
    if (isMissingTableError(error)) return {};
    throw new Error(toFriendlyErrorMessage(error, 'Gagal memuat urutan party lineup.'));
  }

  const orders: Record<string, string[]> = {};
  for (const row of (data ?? []) as { setting_key?: unknown; setting_value?: unknown }[]) {
    if (typeof row.setting_key !== 'string') continue;
    const category = row.setting_key.slice(LINEUP_PARTY_ORDER_PREFIX.length);
    if (!isLineupCategoryId(category)) continue;
    orders[category] = parseIdArraySetting(row.setting_value);
  }
  return orders;
}

export async function saveGuildLineupPartyOrder(
  category: LineupCategoryId,
  orderedPartyIds: string[],
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: `${LINEUP_PARTY_ORDER_PREFIX}${category}`,
      setting_value: JSON.stringify(orderedPartyIds),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan urutan party lineup. Silakan coba lagi.'),
    );
  }
}

export async function fetchFixedPartyOrder(): Promise<string[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_value')
    .eq('setting_key', FIXED_PARTY_ORDER_KEY)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) return [];
    throw new Error(toFriendlyErrorMessage(error, 'Gagal memuat urutan party tetap.'));
  }

  return parseIdArraySetting((data as { setting_value?: unknown } | null)?.setting_value);
}

export async function saveFixedPartyOrder(orderedPartyIds: string[]): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: FIXED_PARTY_ORDER_KEY,
      setting_value: JSON.stringify(orderedPartyIds),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan urutan party tetap. Silakan coba lagi.'),
    );
  }
}

export async function fetchGuildAnnouncement(): Promise<GuildAnnouncement | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const { data, error } = await client
    .from(SETTINGS_TABLE)
    .select('setting_value, updated_at')
    .eq('setting_key', GUILD_ANNOUNCEMENT_KEY)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) return null;
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat pengumuman guild. Silakan coba muat ulang.'),
    );
  }

  const row = data as { setting_value?: unknown; updated_at?: unknown } | null;
  if (!row || typeof row.setting_value !== 'string') {
    return null;
  }

  try {
    const parsed = JSON.parse(row.setting_value) as {
      message?: unknown;
      updated_at?: unknown;
      updated_by?: unknown;
    };
    const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
    if (!message) return null;
    return {
      message,
      updated_at:
        typeof parsed.updated_at === 'string'
          ? parsed.updated_at
          : typeof row.updated_at === 'string'
            ? row.updated_at
            : new Date().toISOString(),
      updated_by: typeof parsed.updated_by === 'string' ? parsed.updated_by : undefined,
    };
  } catch {
    const plain = row.setting_value.trim();
    if (!plain) return null;
    return {
      message: plain,
      updated_at: typeof row.updated_at === 'string' ? row.updated_at : new Date().toISOString(),
    };
  }
}

export async function saveGuildAnnouncement(
  message: string,
  updatedBy?: string,
): Promise<GuildAnnouncement> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const cleanMessage = message.trim();
  const now = new Date().toISOString();
  const payload: GuildAnnouncement = {
    message: cleanMessage,
    updated_at: now,
    updated_by: updatedBy?.trim() || undefined,
  };

  const { error } = await client.from(SETTINGS_TABLE).upsert(
    {
      setting_key: GUILD_ANNOUNCEMENT_KEY,
      setting_value: JSON.stringify(payload),
      updated_at: now,
    },
    { onConflict: 'setting_key' },
  );

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menyimpan pengumuman guild. Silakan coba lagi.'),
    );
  }

  return payload;
}

export async function deleteGuildAnnouncement(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { error } = await client
    .from(SETTINGS_TABLE)
    .delete()
    .eq('setting_key', GUILD_ANNOUNCEMENT_KEY);

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal menghapus pengumuman guild. Silakan coba lagi.'),
    );
  }
}

export const MAX_PLAYER_MESSAGE_LENGTH = 1000;

function isMessagingFunctionMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = 'code' in error ? String((error as { code: unknown }).code) : '';
  const raw =
    'message' in error ? String((error as { message: unknown }).message).toLowerCase() : '';
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    code === '42P01' ||
    code === 'PGRST205' ||
    raw.includes('could not find the function') ||
    (raw.includes('function') && raw.includes('does not exist')) ||
    (raw.includes('relation') && raw.includes('does not exist'))
  );
}

function getUserMessageChannelName(userId: string): string {
  return `guild-dm-user:${sanitizeStorageSegment(userId)}`;
}

async function broadcastMessageSignal(
  targetUserId: string,
  eventName: 'message:new' | 'message:read',
  payload: Record<string, unknown>,
): Promise<void> {
  const client = getSupabaseClient();
  const safeId = sanitizeStorageSegment(targetUserId);
  if (!client || !safeId) return;

  const channel = client.channel(getUserMessageChannelName(safeId));
  try {
    await channel.httpSend(eventName, payload);
  } catch {
    // Ignore transient realtime broadcast issues; database state remains authoritative
  } finally {
    void client.removeChannel(channel);
  }
}

export async function fetchGuildInbox(
  token: string,
  options?: { silentIfNotSetup?: boolean },
): Promise<GuildInboxSummary[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client.rpc('guild_list_inbox', {
    p_token: token,
  });

  if (error) {
    if (options?.silentIfNotSetup && isMessagingFunctionMissingError(error)) {
      return [];
    }
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat daftar pesan. Silakan coba muat ulang.'),
    );
  }

  return ((data ?? []) as GuildInboxSummary[]).map((row) => ({
    partner_id: String(row.partner_id),
    last_message_id: String(row.last_message_id),
    last_sender_id: String(row.last_sender_id),
    last_body: String(row.last_body ?? ''),
    last_created_at: String(row.last_created_at),
    unread_count: Number(row.unread_count ?? 0),
  }));
}

export async function fetchGuildConversationMessages(
  token: string,
  partnerId: string,
): Promise<GuildPlayerMessage[]> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const { data, error } = await client.rpc('guild_list_messages', {
    p_token: token,
    p_partner_id: partnerId,
  });

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memuat riwayat percakapan. Silakan coba lagi.'),
    );
  }

  return ((data ?? []) as GuildPlayerMessage[]).map((row) => ({
    id: String(row.id),
    sender_id: String(row.sender_id),
    recipient_id: String(row.recipient_id),
    body: String(row.body ?? ''),
    read_at: row.read_at ? String(row.read_at) : null,
    created_at: String(row.created_at),
  }));
}

export async function sendGuildPlayerMessage(
  token: string,
  recipientId: string,
  body: string,
): Promise<GuildPlayerMessage> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(getMissingConfigMessage() ?? 'Konfigurasi Supabase belum lengkap.');
  }

  const cleanBody = body.trim();
  if (!cleanBody) {
    throw new Error('Isi pesan tidak boleh kosong.');
  }
  if (cleanBody.length > MAX_PLAYER_MESSAGE_LENGTH) {
    throw new Error(`Panjang pesan maksimal ${MAX_PLAYER_MESSAGE_LENGTH} karakter.`);
  }

  const { data, error } = await client.rpc('guild_send_message', {
    p_token: token,
    p_recipient_id: recipientId,
    p_body: cleanBody,
  });

  if (error) {
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal mengirim pesan. Silakan coba lagi.'),
    );
  }

  const rawRow = Array.isArray(data) ? data[0] : data;
  const row = rawRow as GuildPlayerMessage | null;
  if (!row || typeof row.id !== 'string') {
    throw new Error('Respons pengiriman pesan tidak valid.');
  }

  const savedMessage: GuildPlayerMessage = {
    id: String(row.id),
    sender_id: String(row.sender_id),
    recipient_id: String(row.recipient_id),
    body: String(row.body),
    read_at: row.read_at ? String(row.read_at) : null,
    created_at: String(row.created_at),
  };

  void broadcastMessageSignal(savedMessage.recipient_id, 'message:new', {
    id: savedMessage.id,
    sender_id: savedMessage.sender_id,
    recipient_id: savedMessage.recipient_id,
    created_at: savedMessage.created_at,
  });

  return savedMessage;
}

export async function markGuildConversationRead(
  token: string,
  partnerId: string,
  currentUserId: string,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  const { error } = await client.rpc('guild_mark_messages_read', {
    p_token: token,
    p_partner_id: partnerId,
  });

  if (error) {
    if (isMessagingFunctionMissingError(error)) return;
    throw new Error(
      toFriendlyErrorMessage(error, 'Gagal memperbarui status baca pesan.'),
    );
  }

  void broadcastMessageSignal(partnerId, 'message:read', {
    reader_id: currentUserId,
  });
}

export function subscribeToPlayerMessages(
  userId: string,
  handlers: {
    onNewMessage: (payload: {
      id?: string;
      sender_id?: string;
      recipient_id?: string;
      created_at?: string;
    }) => void;
    onMessagesRead: (payload: { reader_id?: string }) => void;
  },
): () => void {
  const client = getSupabaseClient();
  const safeId = sanitizeStorageSegment(userId);
  if (!client || !safeId) {
    return () => {};
  }

  const channel = client
    .channel(getUserMessageChannelName(safeId), {
      config: { broadcast: { self: false } },
    })
    .on('broadcast', { event: 'message:new' }, (message) => {
      const payload = (message.payload ?? {}) as {
        id?: string;
        sender_id?: string;
        recipient_id?: string;
        created_at?: string;
      };
      handlers.onNewMessage(payload);
    })
    .on('broadcast', { event: 'message:read' }, (message) => {
      const payload = (message.payload ?? {}) as { reader_id?: string };
      handlers.onMessagesRead(payload);
    })
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}

