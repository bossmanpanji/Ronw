import { useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Megaphone, Pencil, Plus, Trash2, X } from 'lucide-react';
import { deleteGuildAnnouncement, saveGuildAnnouncement } from '../lib/supabase';
import type { GuildAnnouncement } from '../types/signup';
import type { ToastData } from './Toast';

const MAX_ANNOUNCEMENT_LENGTH = 240;

interface AnnouncementBannerProps {
  announcement: GuildAnnouncement | null;
  isAdmin: boolean;
  adminNickname?: string;
  onAnnouncementChanged: (next: GuildAnnouncement | null) => void;
  onNotify: (toast: Omit<ToastData, 'id'>) => void;
}

function formatAnnouncementTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return '';
  }
}

export function AnnouncementBanner({
  announcement,
  isAdmin,
  adminNickname,
  onAnnouncementChanged,
  onNotify,
}: AnnouncementBannerProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [touched, setTouched] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!announcement && !isAdmin) {
    return null;
  }

  const trimmedDraft = draft.trim();
  const validationError =
    trimmedDraft.length === 0
      ? 'Isi pengumuman wajib diisi.'
      : trimmedDraft.length < 3
        ? 'Pengumuman minimal 3 karakter.'
        : null;

  const isBusy = isSaving || isDeleting;

  function openEditor() {
    setDraft(announcement?.message ?? '');
    setTouched(false);
    setErrorMessage(null);
    setIsEditing(true);
  }

  function closeEditor() {
    if (isBusy) return;
    setIsEditing(false);
    setErrorMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin || isBusy) return;
    setTouched(true);
    if (validationError) return;

    setIsSaving(true);
    setErrorMessage(null);
    try {
      const saved = await saveGuildAnnouncement(trimmedDraft, adminNickname);
      onAnnouncementChanged(saved);
      setIsEditing(false);
      onNotify({
        type: 'success',
        title: announcement ? 'Pengumuman diperbarui' : 'Pengumuman diterbitkan',
        message: saved.message,
      });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Gagal menyimpan pengumuman. Silakan coba lagi.';
      setErrorMessage(msg);
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!isAdmin || !announcement || isBusy) return;
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      await deleteGuildAnnouncement();
      onAnnouncementChanged(null);
      setIsEditing(false);
      onNotify({
        type: 'success',
        title: 'Pengumuman dihapus',
        message: 'Banner pengumuman telah dihapus dari halaman atas.',
      });
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Gagal menghapus pengumuman. Silakan coba lagi.';
      setErrorMessage(msg);
    } finally {
      setIsDeleting(false);
    }
  }

  if (isAdmin && isEditing) {
    return (
      <section aria-label="Editor pengumuman guild" className="max-w-2xl mx-auto">
        <div className="bg-white/85 backdrop-blur-md rounded-2xl border border-amber-200/90 ring-1 ring-amber-300/40 shadow-[0_8px_28px_rgb(15,23,42,0.06)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0">
                <Megaphone aria-hidden="true" className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  {announcement ? 'Ubah Pengumuman Guild' : 'Buat Pengumuman Guild'}
                </h2>
                <p className="text-xs text-slate-500">
                  Akan tampil sebagai banner di bagian atas halaman saat anggota login.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeEditor}
              disabled={isBusy}
              aria-label="Tutup editor pengumuman"
              className="min-h-[38px] min-w-[38px] rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition-colors disabled:opacity-50"
            >
              <X aria-hidden="true" className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} noValidate className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="guild-announcement-input"
                  className="text-xs font-semibold text-slate-700"
                >
                  Isi Pengumuman Singkat
                </label>
                <span className="text-xs text-slate-400 tabular-nums">
                  {draft.length}/{MAX_ANNOUNCEMENT_LENGTH}
                </span>
              </div>
              <textarea
                id="guild-announcement-input"
                rows={2}
                maxLength={MAX_ANNOUNCEMENT_LENGTH}
                autoFocus
                value={draft}
                disabled={isBusy}
                placeholder="Contoh: Kumpul di Guild Hall jam 20:45 WIB sebelum Guild League dimulai!"
                onChange={(e) => {
                  setDraft(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                onBlur={() => setTouched(true)}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm sm:text-base text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] resize-y disabled:opacity-60 ${
                  touched && validationError
                    ? 'border-red-400'
                    : 'border-slate-300 hover:border-slate-400'
                }`}
              />
              {touched && validationError && (
                <p className="mt-1 text-xs font-medium text-red-600" role="alert">
                  {validationError}
                </p>
              )}
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-red-900 flex items-start gap-2"
              >
                <AlertCircle aria-hidden="true" className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              {announcement ? (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={isBusy}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-xs sm:text-sm font-semibold text-red-700 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
                >
                  {isDeleting ? (
                    <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 aria-hidden="true" className="w-4 h-4" />
                  )}
                  <span>{isDeleting ? 'Menghapus...' : 'Hapus'}</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeEditor}
                  disabled={isBusy}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isBusy || Boolean(validationError)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#3730A3] hover:bg-[#312E81] text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 transition-colors disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                >
                  {isSaving && <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />}
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan Pengumuman'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </section>
    );
  }

  if (!announcement) {
    return (
      <section aria-label="Buat pengumuman guild" className="max-w-2xl mx-auto">
        <div className="bg-white/65 backdrop-blur-md rounded-2xl border border-dashed border-amber-300/90 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-xl bg-amber-100/90 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0">
              <Megaphone aria-hidden="true" className="w-4 h-4" />
            </span>
            <p className="text-xs sm:text-sm text-slate-600">
              Belum ada pengumuman banner aktif di atas halaman.
            </p>
          </div>
          <button
            type="button"
            onClick={openEditor}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-xs sm:text-sm font-bold text-slate-950 shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
          >
            <Plus aria-hidden="true" className="w-4 h-4" />
            <span>Buat Pengumuman</span>
          </button>
        </div>
      </section>
    );
  }

  const formattedTime = formatAnnouncementTime(announcement.updated_at);

  return (
    <section aria-label="Pengumuman Guild" className="max-w-2xl mx-auto">
      <div
        role="status"
        className="bg-gradient-to-r from-amber-50/90 via-white/85 to-indigo-50/85 backdrop-blur-md rounded-2xl border border-amber-200/90 ring-1 ring-amber-300/40 shadow-[0_8px_28px_rgb(15,23,42,0.06)] px-4 py-3.5 sm:px-5 sm:py-4 flex items-start justify-between gap-3"
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-300 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
            <Megaphone aria-hidden="true" className="w-4 h-4" />
          </span>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                Pengumuman Guild
              </span>
              {(announcement.updated_by || formattedTime) && (
                <span className="text-[11px] font-medium text-slate-500">
                  {announcement.updated_by ? `oleh ${announcement.updated_by}` : ''}
                  {announcement.updated_by && formattedTime ? ' · ' : ''}
                  {formattedTime ? `${formattedTime} WIB` : ''}
                </span>
              )}
            </div>
            <p className="text-sm sm:text-base font-medium text-slate-900 whitespace-pre-line break-words leading-relaxed">
              {announcement.message}
            </p>
          </div>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={openEditor}
              aria-label="Ubah pengumuman"
              title="Ubah pengumuman"
              className="min-h-[38px] min-w-[38px] rounded-xl text-slate-600 hover:text-[#3730A3] hover:bg-white/90 transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
            >
              <Pencil aria-hidden="true" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={isDeleting}
              aria-label="Hapus pengumuman"
              title="Hapus pengumuman"
              className="min-h-[38px] min-w-[38px] rounded-xl text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-50"
            >
              {isDeleting ? (
                <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 aria-hidden="true" className="w-4 h-4" />
              )}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
