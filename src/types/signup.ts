import type { LineupCategoryId } from '../constants/teams';

export type FieldType = 'main' | 'sub';

export type MemberRole = 'admin' | 'anggota';

export interface AuthUser {
  id: string;
  nickname: string;
  job: string;
  role: MemberRole;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface GuildLeagueSignup {
  id: string;
  nickname: string;
  nickname_key: string;
  job: string;
  field: FieldType;
  role?: MemberRole | null;
  has_pin?: boolean;
  created_at: string;
}

export interface GuildLineupParty {
  id: string;
  category: LineupCategoryId;
  name: string;
  party_count: number;
  created_at: string;
}

export interface GuildLineupPartySlot {
  slot_key: string;
  party_id: string;
  slot_number: number;
  signup_id: string;
  updated_at: string;
}

export interface GuildLeagueFixedParty {
  id: string;
  name: string;
  created_at: string;
}

export interface GuildLeagueFixedPartySlot {
  slot_key: string;
  party_id: string;
  slot_number: number;
  signup_id: string;
  updated_at: string;
}

export interface GuildEventLeave {
  event_key: string;
  signup_id: string;
  message: string;
  updated_at: string;
}

export interface GuildAnnouncement {
  message: string;
  updated_at: string;
  updated_by?: string;
}

export interface GuildPlayerMessage {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface GuildInboxSummary {
  partner_id: string;
  last_message_id: string;
  last_sender_id: string;
  last_body: string;
  last_created_at: string;
  unread_count: number;
}

