import { useMemo, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  GripVertical,
  Loader2,
  MessageSquare,
  Pencil,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import { getJobByName } from '../constants/jobs';
import { useTouchDrag } from '../hooks/useTouchDrag';
import { saveMemberOrder } from '../lib/supabase';
import type { AuthUser, GuildEventLeave, GuildLeagueSignup } from '../types/signup';
import { downloadSignupsCsv } from '../utils/csv';
import { reorderList } from '../utils/order';
import { DeleteConfirmModal } from './DeleteConfirmModal';
import { EditMemberModal } from './EditMemberModal';
import { FeatureHelpButton } from './FeatureHelpButton';
import {
  getJobFilterLabel,
  JobFilterDropdown,
  type JobFilterValue,
} from './JobFilterDropdown';
import { JobIcon } from './JobIcon';
import { ModalPortal } from './ModalPortal';
import type { ToastData } from './Toast';

interface SignupListProps {
  currentUser: AuthUser;
  sessionToken: string;
  signups: GuildLeagueSignup[];
  leaveBySignupId?: Map<string, GuildEventLeave>;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void> | void;
  onOrderChanged?: (orderedIds: string[]) => void;
  onCurrentUserUpdated: (nextUser: AuthUser) => void;
  onStartChat?: (member: GuildLeagueSignup) => void;
  onNotify?: (toast: Omit<ToastData, 'id'>) => void;
}

export function SignupList({
  currentUser,
  sessionToken,
  signups,
  leaveBySignupId,
  isLoading,
  error,
  onRefresh,
  onOrderChanged,
  onCurrentUserUpdated,
  onStartChat,
  onNotify,
}: SignupListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [jobFilter, setJobFilter] = useState<JobFilterValue>({ kind: 'all' });
  const [editingMember, setEditingMember] = useState<GuildLeagueSignup | null>(null);
  const [deletingMember, setDeletingMember] = useState<GuildLeagueSignup | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [draggingMemberId, setDraggingMemberId] = useState<string | null>(null);
  const [dropTargetMemberId, setDropTargetMemberId] = useState<string | null>(null);
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  const isAdmin = currentUser.role === 'admin';
  const trimmedQuery = searchQuery.trim().toLowerCase();
  const hasActiveFilter = Boolean(trimmedQuery) || jobFilter.kind !== 'all';
  const canReorder = isAdmin && !hasActiveFilter && !isSavingOrder && signups.length > 1;

  async function handleReorderMembers(sourceId: string, targetId: string) {
    if (!isAdmin || hasActiveFilter || sourceId === targetId || isSavingOrder) return;

    const fromIndex = signups.findIndex((m) => m.id === sourceId);
    const toIndex = signups.findIndex((m) => m.id === targetId);
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;

    const reordered = reorderList(signups, fromIndex, toIndex);
    const orderedIds = reordered.map((m) => m.id);

    onOrderChanged?.(orderedIds);
    setIsSavingOrder(true);
    try {
      await saveMemberOrder(orderedIds);
      onNotify?.({
        type: 'success',
        title: 'Urutan anggota diperbarui',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan urutan daftar anggota.';
      onNotify?.({
        type: 'error',
        title: 'Gagal menyimpan urutan',
        message: msg,
      });
      await onRefresh();
    } finally {
      setIsSavingOrder(false);
    }
  }

  const { touchDrag, startTouchDrag } = useTouchDrag<string>((sourceId, targetId) => {
    void handleReorderMembers(sourceId, targetId);
  });

  function handleRowDragStart(event: DragEvent<HTMLLIElement>, memberId: string) {
    if (!canReorder) {
      event.preventDefault();
      return;
    }
    setDraggingMemberId(memberId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', memberId);
  }

  function handleRowDragOver(event: DragEvent<HTMLLIElement>, memberId: string) {
    if (!canReorder || !draggingMemberId || draggingMemberId === memberId) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (dropTargetMemberId !== memberId) {
      setDropTargetMemberId(memberId);
    }
  }

  function handleRowDrop(event: DragEvent<HTMLLIElement>, targetId: string) {
    event.preventDefault();
    const sourceId = draggingMemberId || event.dataTransfer.getData('text/plain');
    setDraggingMemberId(null);
    setDropTargetMemberId(null);
    if (sourceId && sourceId !== targetId) {
      void handleReorderMembers(sourceId, targetId);
    }
  }

  function handleRowDragEnd() {
    setDraggingMemberId(null);
    setDropTargetMemberId(null);
  }

  const filteredEntries = useMemo(() => {
    const indexed = signups.map((member, idx) => ({
      member,
      orderNumber: idx + 1,
    }));
    if (!hasActiveFilter) return indexed;

    return indexed.filter(({ member }) => {
      if (trimmedQuery && !member.nickname.toLowerCase().includes(trimmedQuery)) {
        return false;
      }
      if (jobFilter.kind === 'job') {
        return member.job.toLowerCase() === jobFilter.jobName.toLowerCase();
      }
      if (jobFilter.kind === 'group') {
        return getJobByName(member.job).group === jobFilter.group;
      }
      return true;
    });
  }, [signups, trimmedQuery, jobFilter, hasActiveFilter]);

  return (
    <section aria-labelledby="list-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <h2 id="list-heading" className="text-lg sm:text-xl font-bold text-slate-900 tabular-nums">
            Daftar Anggota ({signups.length})
          </h2>
          <FeatureHelpButton topic="member-list" isAdmin={isAdmin} />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => downloadSignupsCsv(signups)}
            disabled={isLoading || signups.length === 0}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.98] transition-all duration-150 inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download aria-hidden="true" className="w-4 h-4" />
            <span>Unduh CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActionNotice(null);
              void onRefresh();
            }}
            disabled={isLoading}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.98] transition-all duration-150 inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <RefreshCw
              aria-hidden="true"
              className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
            />
            <span>Muat ulang</span>
          </button>
        </div>
      </div>

      {signups.length > 0 && (
        <div className="space-y-1.5">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search
                aria-hidden="true"
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              />
              <input
                id="member-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nick in-game anggota..."
                aria-label="Cari nick in-game anggota"
                className={`w-full min-h-[44px] pl-10 py-2.5 rounded-xl border border-slate-300 bg-white text-sm sm:text-base text-slate-900 placeholder:text-slate-400 shadow-xs transition-colors hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 ${
                  searchQuery ? 'pr-11' : 'pr-3.5'
                }`}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus pencarian"
                  className="min-h-[44px] min-w-[44px] absolute right-0 top-1/2 -translate-y-1/2 rounded-xl text-slate-400 hover:text-slate-700 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                >
                  <X aria-hidden="true" className="w-4 h-4" />
                </button>
              )}
            </div>

            <JobFilterDropdown
              signups={signups}
              value={jobFilter}
              onChange={setJobFilter}
            />
          </div>
          {hasActiveFilter && (
            <p className="text-xs text-slate-500 tabular-nums px-1">
              Menampilkan {filteredEntries.length} dari {signups.length} anggota
              {jobFilter.kind !== 'all' ? ` · ${getJobFilterLabel(jobFilter)}` : ''}
              {isAdmin ? ' · Reset filter untuk drag & drop urutan' : ''}
            </p>
          )}
          {!hasActiveFilter && isAdmin && signups.length > 1 && (
            <p className="text-xs text-slate-500 px-1 flex items-center gap-1.5">
              <GripVertical aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                {isSavingOrder
                  ? 'Menyimpan urutan daftar anggota...'
                  : 'Seret anggota untuk mengubah urutan daftar anggota.'}
              </span>
            </p>
          )}
        </div>
      )}

      {actionNotice && (
        <div
          role="status"
          className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-900 flex items-center gap-2.5"
        >
          <CheckCircle2 aria-hidden="true" className="w-5 h-5 text-emerald-700 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3.5 text-sm font-medium text-red-900 flex items-start gap-2.5"
        >
          <AlertCircle aria-hidden="true" className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 shadow-[0_8px_28px_rgb(15,23,42,0.05)] overflow-hidden">
        {isLoading && signups.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
            <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin text-slate-400" />
            <span>Memuat Daftar Anggota...</span>
          </div>
        ) : signups.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500">
            Belum ada yang mendaftar.
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-slate-500 space-y-2">
            <p>
              Tidak ada anggota yang cocok
              {trimmedQuery ? ` dengan nama "${searchQuery.trim()}"` : ''}
              {jobFilter.kind !== 'all' ? ` pada ${getJobFilterLabel(jobFilter)}` : ''}.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setJobFilter({ kind: 'all' });
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-[#3730A3] hover:bg-indigo-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
            >
              Reset filter
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filteredEntries.map(({ member, orderNumber }) => {
              const jobMeta = getJobByName(member.job);
              const memberLeave = leaveBySignupId?.get(member.id);
              const initials = member.nickname.trim().slice(0, 2).toUpperCase() || 'JG';
              const isSelf = member.id === currentUser.id;
              const canEdit = isAdmin || isSelf;
              const canDelete = isAdmin;

              const isDragging =
                draggingMemberId === member.id || touchDrag?.payload === member.id;
              const isDropTarget =
                (dropTargetMemberId === member.id && draggingMemberId !== member.id) ||
                (touchDrag?.overDropId === member.id && touchDrag?.payload !== member.id);

              return (
                <li
                  key={member.id}
                  data-dnd-type={canReorder ? 'member-row' : undefined}
                  data-dnd-id={canReorder ? member.id : undefined}
                  draggable={canReorder}
                  onDragStart={(e) => handleRowDragStart(e, member.id)}
                  onDragOver={(e) => handleRowDragOver(e, member.id)}
                  onDragLeave={() => {
                    if (dropTargetMemberId === member.id) setDropTargetMemberId(null);
                  }}
                  onDrop={(e) => handleRowDrop(e, member.id)}
                  onDragEnd={handleRowDragEnd}
                  className={`px-4 sm:px-5 py-3 min-h-[56px] flex items-center justify-between gap-2 sm:gap-3 transition-colors ${
                    isDragging ? 'opacity-45 bg-slate-100/80' : isSelf ? 'bg-indigo-50/40' : ''
                  } ${isDropTarget ? 'ring-2 ring-inset ring-[#3730A3] bg-indigo-50/80' : ''}`}
                >
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                    {isAdmin && !hasActiveFilter && signups.length > 1 && (
                      <span
                        role="button"
                        tabIndex={-1}
                        aria-label={`Seret untuk mengurutkan ${member.nickname}`}
                        title="Seret untuk mengubah urutan"
                        onTouchStart={(e) => {
                          if (!canReorder) return;
                          startTouchDrag(e, member.id, member.nickname, 'member-row');
                        }}
                        className="touch-none cursor-grab active:cursor-grabbing p-1 -ml-1.5 rounded-lg text-slate-400 hover:text-[#3730A3] hover:bg-slate-100/80 shrink-0"
                      >
                        <GripVertical aria-hidden="true" className="w-4 h-4" />
                      </span>
                    )}
                    <span className="text-xs font-medium text-slate-400 tabular-nums w-6 shrink-0">
                      {orderNumber}.
                    </span>

                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                      {jobMeta.iconUrl ? (
                        <JobIcon
                          job={jobMeta}
                          sizeClass="w-8 h-8 sm:w-9 sm:h-9"
                          roundedClass="rounded-full"
                          lazy
                        />
                      ) : (
                        <span className="text-xs font-bold text-slate-600 select-none">
                          {initials}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span className="text-sm sm:text-base font-medium text-slate-900 break-words min-w-0">
                            {member.nickname}
                          </span>
                          {isSelf && (
                            <span className="text-xs font-semibold text-[#3730A3] shrink-0">
                              (Akun Saya)
                            </span>
                          )}
                          {isAdmin && member.role === 'admin' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-900 shrink-0">
                              <Shield aria-hidden="true" className="w-3 h-3" />
                              <span>Admin</span>
                            </span>
                          )}
                          {memberLeave && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-900 shrink-0">
                              Izin
                            </span>
                          )}
                        </div>
                        <span
                          style={{
                            backgroundColor: jobMeta.color,
                            color: jobMeta.textColor,
                          }}
                          className="self-start sm:self-auto shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-md text-xs font-semibold whitespace-nowrap"
                        >
                          <JobIcon
                            job={jobMeta}
                            sizeClass="w-4 h-4"
                            roundedClass="rounded-xs"
                            lazy
                            className="bg-white/90 p-0.5"
                          />
                          <span>{jobMeta.name}</span>
                        </span>
                      </div>
                      {memberLeave && (
                        <p className="text-xs text-amber-800 break-words">
                          Izin: {memberLeave.message}
                        </p>
                      )}
                    </div>
                  </div>

                  {(!isSelf && onStartChat) || canEdit || canDelete ? (
                    <div className="flex items-center gap-1 shrink-0">
                      {!isSelf && onStartChat && (
                        <button
                          type="button"
                          onClick={() => onStartChat(member)}
                          aria-label={`Kirim pesan ke ${member.nickname}`}
                          title={`Kirim pesan ke ${member.nickname}`}
                          className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:text-[#3730A3] hover:bg-indigo-50 active:scale-[0.97] transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                        >
                          <MessageSquare aria-hidden="true" className="w-4 h-4" />
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionNotice(null);
                            setEditingMember(member);
                          }}
                          aria-label={isSelf ? 'Edit akun saya' : `Edit ${member.nickname}`}
                          title={isSelf ? 'Edit akun saya' : 'Edit'}
                          className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:text-[#3730A3] hover:bg-slate-100 active:scale-[0.97] transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                        >
                          <Pencil aria-hidden="true" className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionNotice(null);
                            setDeletingMember(member);
                          }}
                          aria-label={`Hapus ${member.nickname}`}
                          title="Hapus"
                          className="min-h-[44px] min-w-[44px] rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 active:scale-[0.97] transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                        >
                          <Trash2 aria-hidden="true" className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {editingMember && (
        <EditMemberModal
          sessionToken={sessionToken}
          isAdmin={isAdmin}
          isSelf={editingMember.id === currentUser.id}
          member={editingMember}
          onClose={() => setEditingMember(null)}
          onSaved={async (updatedUser) => {
            if (updatedUser.id === currentUser.id) {
              onCurrentUserUpdated(updatedUser);
            }
            setEditingMember(null);
            setActionNotice('Data akun berhasil diperbarui');
            await onRefresh();
          }}
        />
      )}

      {deletingMember && (
        <DeleteConfirmModal
          sessionToken={sessionToken}
          member={deletingMember}
          onClose={() => setDeletingMember(null)}
          onDeleted={async () => {
            setDeletingMember(null);
            setActionNotice('Anggota berhasil dihapus dari Daftar Anggota');
            await onRefresh();
          }}
        />
      )}

      {touchDrag && (
        <ModalPortal>
          <div
            aria-hidden="true"
            style={{
              left: touchDrag.x,
              top: touchDrag.y,
              transform: 'translate(-50%, -125%)',
            }}
            className="fixed z-50 pointer-events-none px-3.5 py-2 rounded-xl bg-[#3730A3] text-white text-xs font-bold shadow-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <GripVertical className="w-3.5 h-3.5" />
            <span>{touchDrag.label}</span>
          </div>
        </ModalPortal>
      )}
    </section>
  );
}
