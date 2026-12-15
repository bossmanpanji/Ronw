import { LogOut, MessageSquare, Pencil, Shield, Swords, User } from 'lucide-react';
import { getJobByName } from '../constants/jobs';
import {
  formatPartySlotLabel,
  getCategoryConfig,
  type LineupCategoryId,
} from '../constants/teams';
import type { AuthUser } from '../types/signup';
import { FeatureHelpButton } from './FeatureHelpButton';
import { JobIcon } from './JobIcon';

export interface UserLineupPosition {
  slotKey: string;
  category: LineupCategoryId;
  categoryLabel: string;
  partyName: string;
  partyCount: number;
  slotNumber: number;
}

interface AccountStatusCardProps {
  user: AuthUser;
  lineupPositions: UserLineupPosition[];
  hasCurrentUserLeave?: boolean;
  leaveMessage?: string | null;
  unreadMessagesCount?: number;
  isMessagesActive?: boolean;
  onOpenMessages: () => void;
  onEdit: () => void;
  onLogout: () => void;
}

export function AccountStatusCard({
  user,
  lineupPositions,
  hasCurrentUserLeave = false,
  leaveMessage,
  unreadMessagesCount = 0,
  isMessagesActive = false,
  onOpenMessages,
  onEdit,
  onLogout,
}: AccountStatusCardProps) {
  const isAdmin = user.role === 'admin';
  const jobMeta = getJobByName(user.job);
  const initials = user.nickname.trim().slice(0, 2).toUpperCase() || 'JG';

  return (
    <section
      aria-label="Kartu status akun"
      className="max-w-2xl mx-auto bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 shadow-[0_8px_28px_rgb(15,23,42,0.05)] p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
          <div
            aria-label={`Icon job ${jobMeta.name}`}
            className="relative w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0"
          >
            {jobMeta.iconUrl ? (
              <JobIcon
                job={jobMeta}
                sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                roundedClass="rounded-xl"
              />
            ) : (
              <span className="text-base font-bold text-slate-600 select-none">
                {initials}
              </span>
            )}
          </div>

          <div className="min-w-0 space-y-1.5 pt-0.5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 break-words">
                {user.nickname}
              </h2>
              <FeatureHelpButton topic="account-status" isAdmin={isAdmin} />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span
                style={{
                  backgroundColor: jobMeta.color,
                  color: jobMeta.textColor,
                }}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <JobIcon
                  job={jobMeta}
                  sizeClass="w-4 h-4"
                  roundedClass="rounded-xs"
                  className="bg-white/90 p-0.5"
                />
                <span>{jobMeta.name}</span>
              </span>

              {isAdmin ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-xs font-bold text-amber-900 shrink-0">
                  <Shield aria-hidden="true" className="w-3 h-3" />
                  <span>Admin</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-xs font-bold text-[#3730A3] shrink-0">
                  <User aria-hidden="true" className="w-3 h-3" />
                  <span>Anggota</span>
                </span>
              )}

              {hasCurrentUserLeave && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 shrink-0">
                  Izin Hadir
                </span>
              )}
            </div>

            {hasCurrentUserLeave && leaveMessage && (
              <p className="text-xs text-amber-800 break-words">
                Alasan izin: {leaveMessage}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMessages}
            aria-pressed={isMessagesActive}
            className={`flex-1 sm:flex-initial min-h-[40px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
              isMessagesActive
                ? 'border-[#3730A3] bg-[#3730A3] text-white shadow-sm shadow-indigo-950/15'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-[#3730A3]'
            }`}
          >
            <MessageSquare aria-hidden="true" className="w-4 h-4 shrink-0" />
            <span>Pesan</span>
            {unreadMessagesCount > 0 && (
              <span
                className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${
                  isMessagesActive
                    ? 'bg-white text-[#3730A3]'
                    : 'bg-[#3730A3] text-white'
                }`}
              >
                {unreadMessagesCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onEdit}
            className="flex-1 sm:flex-initial min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-[#3730A3] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
          >
            <Pencil aria-hidden="true" className="w-4 h-4 shrink-0" />
            <span>Edit Data</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="flex-1 sm:flex-initial min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            <LogOut aria-hidden="true" className="w-4 h-4 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      <div className="pt-3 border-t border-slate-100 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Swords aria-hidden="true" className="w-3.5 h-3.5 text-[#3730A3] shrink-0" />
          <span>Posisi di Lineup</span>
        </div>

        {lineupPositions.length > 0 ? (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {lineupPositions.map((pos) => {
              const categoryConfig = getCategoryConfig(pos.category);
              return (
                <li
                  key={pos.slotKey}
                  style={{
                    backgroundColor: categoryConfig.softBg,
                    borderColor: categoryConfig.softBorder,
                  }}
                  className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2 min-w-0"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{
                        backgroundColor: categoryConfig.color,
                        color: categoryConfig.textColor,
                      }}
                      className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold whitespace-nowrap shrink-0"
                    >
                      {pos.categoryLabel}
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {pos.partyName}
                    </span>
                  </div>

                  <span className="text-xs font-semibold text-slate-600 tabular-nums whitespace-nowrap shrink-0">
                    {formatPartySlotLabel(pos.slotNumber, pos.partyCount)}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-2 text-xs sm:text-sm text-slate-500">
            Belum terdaftar di party raid lineup
          </div>
        )}
      </div>
    </section>
  );
}
