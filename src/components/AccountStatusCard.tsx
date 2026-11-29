import { useRef, useState, type ChangeEvent } from 'react';
import {
  ImagePlus,
  Loader2,
  LogOut,
  Pencil,
  Shield,
  Swords,
  Trash2,
  User,
} from 'lucide-react';
import { getJobByName } from '../constants/jobs';
import {
  formatPartySlotLabel,
  getCategoryConfig,
  type LineupCategoryId,
} from '../constants/teams';
import { deleteUserAvatar, saveUserAvatar } from '../lib/supabase';
import type { AuthUser } from '../types/signup';
import { rasterizeImageForUpload, validateImageUploadFile } from '../utils/image';
import type { ToastData } from './Toast';

export const USER_AVATAR_STORAGE_PREFIX = 'javaglitch-user-avatar-v1:';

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
  avatarUrl: string | null;
  lineupPositions: UserLineupPosition[];
  hasCurrentUserLeave?: boolean;
  leaveMessage?: string | null;
  onAvatarSaved: (nextAvatarUrl: string) => void;
  onAvatarDeleted: () => void;
  onEdit: () => void;
  onLogout: () => void;
  onNotify: (toast: Omit<ToastData, 'id'>) => void;
}

export function AccountStatusCard({
  user,
  avatarUrl,
  lineupPositions,
  hasCurrentUserLeave = false,
  leaveMessage,
  onAvatarSaved,
  onAvatarDeleted,
  onEdit,
  onLogout,
  onNotify,
}: AccountStatusCardProps) {
  const [isUpdatingAvatar, setIsUpdatingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isAdmin = user.role === 'admin';
  const jobMeta = getJobByName(user.job);
  const initials = user.nickname.trim().slice(0, 2).toUpperCase() || 'JG';

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || isUpdatingAvatar) return;

    const validationError = validateImageUploadFile(file);
    if (validationError) {
      onNotify({
        type: 'error',
        title: validationError.title,
        message: validationError.message,
      });
      return;
    }

    setIsUpdatingAvatar(true);
    try {
      const processedImage = await rasterizeImageForUpload(file);
      const nextAvatarUrl = await saveUserAvatar(user.id, processedImage);
      try {
        window.localStorage.setItem(
          `${USER_AVATAR_STORAGE_PREFIX}${user.id}`,
          nextAvatarUrl,
        );
      } catch {
        // Ignore local cache quota issues
      }
      onAvatarSaved(nextAvatarUrl);
      onNotify({
        type: 'success',
        title: 'Logo akun diperbarui',
        message: 'Logo akun kamu berhasil disimpan ke Supabase Storage.',
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal menyimpan logo akun.';
      onNotify({
        type: 'error',
        title: 'Gagal mengunggah logo',
        message,
      });
    } finally {
      setIsUpdatingAvatar(false);
    }
  }

  async function handleDeleteAvatar() {
    if (!avatarUrl || isUpdatingAvatar) return;

    setIsUpdatingAvatar(true);
    try {
      await deleteUserAvatar(user.id);
      try {
        window.localStorage.removeItem(`${USER_AVATAR_STORAGE_PREFIX}${user.id}`);
      } catch {
        // Ignore local cache issues
      }
      onAvatarDeleted();
      onNotify({
        type: 'success',
        title: 'Logo akun dihapus',
        message: 'Logo akun kamu telah dihapus.',
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal menghapus logo akun.';
      onNotify({
        type: 'error',
        title: 'Gagal menghapus logo',
        message,
      });
    } finally {
      setIsUpdatingAvatar(false);
    }
  }

  return (
    <section
      aria-label="Kartu status akun"
      className="max-w-2xl mx-auto bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 shadow-[0_8px_28px_rgb(15,23,42,0.05)] p-4 sm:p-5 space-y-4"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        disabled={isUpdatingAvatar}
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Upload logo akun"
      />

      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
          <div className="shrink-0 flex flex-col items-center gap-1.5">
            <button
              type="button"
              disabled={isUpdatingAvatar}
              onClick={() => fileInputRef.current?.click()}
              aria-label={avatarUrl ? 'Ganti logo akun' : 'Upload logo akun'}
              title={avatarUrl ? 'Klik untuk ganti logo akun' : 'Klik untuk upload logo akun'}
              className="relative w-[72px] h-[72px] sm:w-20 sm:h-20 rounded-2xl border border-slate-200 bg-slate-50 hover:border-[#3730A3]/60 hover:bg-indigo-50/40 transition-colors overflow-hidden flex items-center justify-center shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:opacity-70"
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={`Logo ${user.nickname}`}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-1 text-slate-500 group-hover:text-[#3730A3] transition-colors px-1">
                  <ImagePlus aria-hidden="true" className="w-5 h-5" />
                  <span className="text-[11px] font-semibold leading-tight text-center">
                    {initials}
                  </span>
                </div>
              )}

              {isUpdatingAvatar && (
                <div className="absolute inset-0 bg-white/80 flex items-center justify-center">
                  <Loader2 aria-hidden="true" className="w-5 h-5 animate-spin text-[#3730A3]" />
                </div>
              )}
            </button>

            <div className="flex items-center justify-center gap-1">
              <button
                type="button"
                disabled={isUpdatingAvatar}
                onClick={() => fileInputRef.current?.click()}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold text-[#3730A3] hover:bg-indigo-50 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
              >
                {avatarUrl ? 'Ubah' : 'Upload'}
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  disabled={isUpdatingAvatar}
                  onClick={() => void handleDeleteAvatar()}
                  aria-label="Hapus logo akun"
                  title="Hapus logo akun"
                  className="p-1 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="min-w-0 space-y-1.5 pt-0.5">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 break-words">
              {user.nickname}
            </h2>

            <div className="flex flex-wrap items-center gap-1.5">
              <span
                style={{
                  backgroundColor: jobMeta.color,
                  color: jobMeta.textColor,
                }}
                className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0"
              >
                {jobMeta.name}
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

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onEdit}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-[#3730A3] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
          >
            <Pencil aria-hidden="true" className="w-4 h-4" />
            <span>Edit Data</span>
          </button>

          <button
            type="button"
            onClick={onLogout}
            className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            <LogOut aria-hidden="true" className="w-4 h-4" />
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
