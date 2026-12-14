import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertCircle, Briefcase, CalendarOff, CheckCircle2, Loader2, RotateCcw, Search, Users, X } from 'lucide-react';
import { getJobByName, JOBS } from '../constants/jobs';
import {
  formatPartySlotLabel,
  getCategoryConfig,
  getCategoryLabel,
} from '../constants/teams';
import { clearGuildLineupPartySlot, upsertGuildLineupPartySlot } from '../lib/supabase';
import type {
  GuildEventLeave,
  GuildLeagueSignup,
  GuildLineupParty,
  GuildLineupPartySlot,
} from '../types/signup';
import { ModalPortal } from './ModalPortal';

interface MemberPickerModalProps {
  party: GuildLineupParty;
  slotNumber: number;
  currentSlot: GuildLineupPartySlot | undefined;
  signups: GuildLeagueSignup[];
  parties: GuildLineupParty[];
  allSlots: GuildLineupPartySlot[];
  leaveBySignupId?: Map<string, GuildEventLeave>;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

type MemberPickerStatusFilter = 'all' | 'unassigned' | 'leave';

const MEMBER_PICKER_STATUS_STORAGE_KEY = 'ronw-raid-member-picker-status-v1';

function loadInitialStatusFilter(): MemberPickerStatusFilter {
  if (typeof window === 'undefined') return 'all';
  try {
    const raw = window.localStorage.getItem(MEMBER_PICKER_STATUS_STORAGE_KEY);
    if (raw === 'unassigned' || raw === 'leave' || raw === 'all') {
      return raw;
    }
    return 'all';
  } catch {
    return 'all';
  }
}

function saveStatusFilter(filter: MemberPickerStatusFilter): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MEMBER_PICKER_STATUS_STORAGE_KEY, filter);
  } catch {
    // Ignore storage errors (private browsing / quota)
  }
}

export function MemberPickerModal({
  party,
  slotNumber,
  currentSlot,
  signups,
  parties,
  allSlots,
  leaveBySignupId,
  onClose,
  onSaved,
}: MemberPickerModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<MemberPickerStatusFilter>(() =>
    loadInitialStatusFilter(),
  );
  const [selectedJob, setSelectedJob] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const jobFilterId = useId();

  function handleChangeStatusFilter(next: MemberPickerStatusFilter) {
    setStatusFilter(next);
    saveStatusFilter(next);
  }

  function handleResetFilters() {
    setSearchQuery('');
    setSelectedJob('');
    handleChangeStatusFilter('all');
  }

  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape' && !isSaving) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSaving, onClose]);

  const partyMap = useMemo(() => {
    const map = new Map<string, GuildLineupParty>();
    for (const p of parties) {
      map.set(p.id, p);
    }
    return map;
  }, [parties]);

  const assignmentsBySignupId = useMemo(() => {
    const map = new Map<string, GuildLineupPartySlot[]>();
    for (const slot of allSlots) {
      if (!partyMap.has(slot.party_id)) continue;
      const existing = map.get(slot.signup_id) ?? [];
      existing.push(slot);
      map.set(slot.signup_id, existing);
    }
    return map;
  }, [allSlots, partyMap]);

  const assignedInCategoryIds = useMemo(() => {
    const set = new Set<string>();
    for (const slot of allSlots) {
      if (slot.slot_key === currentSlot?.slot_key) continue;
      const slotParty = partyMap.get(slot.party_id);
      if (slotParty?.category === party.category) {
        set.add(slot.signup_id);
      }
    }
    return set;
  }, [allSlots, currentSlot?.slot_key, party.category, partyMap]);

  const unassignedCount = useMemo(
    () => signups.filter((member) => !assignedInCategoryIds.has(member.id)).length,
    [signups, assignedInCategoryIds],
  );

  const leaveCount = useMemo(
    () => signups.filter((member) => Boolean(leaveBySignupId?.get(member.id))).length,
    [signups, leaveBySignupId],
  );

  const statusFilteredSignups = useMemo(() => {
    if (statusFilter === 'unassigned') {
      return signups.filter((member) => !assignedInCategoryIds.has(member.id));
    }
    if (statusFilter === 'leave') {
      return signups.filter((member) => Boolean(leaveBySignupId?.get(member.id)));
    }
    return signups;
  }, [signups, statusFilter, assignedInCategoryIds, leaveBySignupId]);

  const jobFilterOptions = useMemo(() => {
    const totalByKey = new Map<string, string>();
    for (const member of signups) {
      const trimmed = member.job.trim();
      const key = trimmed.toLowerCase();
      if (key && !totalByKey.has(key)) {
        totalByKey.set(key, getJobByName(trimmed).name);
      }
    }

    const statusCountByKey = new Map<string, number>();
    for (const member of statusFilteredSignups) {
      const key = member.job.trim().toLowerCase();
      if (!key) continue;
      statusCountByKey.set(key, (statusCountByKey.get(key) ?? 0) + 1);
    }

    const ordered: { name: string; count: number }[] = [];
    const seen = new Set<string>();

    for (const job of JOBS) {
      const key = job.name.toLowerCase();
      if (totalByKey.has(key)) {
        seen.add(key);
        ordered.push({
          name: job.name,
          count: statusCountByKey.get(key) ?? 0,
        });
      }
    }

    const extra: { name: string; count: number }[] = [];
    for (const [key, displayName] of totalByKey) {
      if (!seen.has(key)) {
        extra.push({
          name: displayName,
          count: statusCountByKey.get(key) ?? 0,
        });
      }
    }
    extra.sort((a, b) => a.name.localeCompare(b.name, 'id'));

    return [...ordered, ...extra];
  }, [signups, statusFilteredSignups]);

  const filteredSignups = useMemo(() => {
    const normalizedJob = selectedJob.trim().toLowerCase();
    const query = searchQuery.trim().toLowerCase();

    return statusFilteredSignups.filter((member) => {
      if (normalizedJob && member.job.trim().toLowerCase() !== normalizedJob) {
        return false;
      }
      if (!query) return true;
      return (
        member.nickname.toLowerCase().includes(query) ||
        member.job.toLowerCase().includes(query)
      );
    });
  }, [statusFilteredSignups, selectedJob, searchQuery]);

  const hasActiveFilter =
    statusFilter !== 'all' || selectedJob !== '' || searchQuery.trim().length > 0;

  async function handleSelectMember(signupId: string) {
    if (isSaving) return;
    setIsSaving(true);
    setErrorMessage(null);

    try {
      await upsertGuildLineupPartySlot({
        partyId: party.id,
        slotNumber,
        signupId,
      });
      await onSaved();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal menyimpan anggota ke party raid. Silakan coba lagi.';
      setErrorMessage(message);
      setIsSaving(false);
    }
  }

  async function handleClearCurrentSlot() {
    if (!currentSlot || isSaving) return;
    setIsSaving(true);
    setErrorMessage(null);

    try {
      await clearGuildLineupPartySlot(currentSlot.slot_key);
      await onSaved();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal mengosongkan slot party raid. Silakan coba lagi.';
      setErrorMessage(message);
      setIsSaving(false);
    }
  }

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-0 sm:p-4"
      onClick={() => {
        if (!isSaving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl flex flex-col max-h-[88vh] overflow-hidden"
      >
        <div className="px-5 pt-5 pb-4 border-b border-slate-200 space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 id={titleId} className="text-lg font-bold text-slate-900">
                Pilih Anggota Party
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5 truncate">
                {getCategoryLabel(party.category)} · {party.name} ·{' '}
                {formatPartySlotLabel(slotNumber, party.party_count)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              aria-label="Tutup"
              className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-50"
            >
              <X aria-hidden="true" className="w-5 h-5" />
            </button>
          </div>

          <div className="relative">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              disabled={isSaving}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nick atau job anggota..."
              aria-label="Cari nick atau job anggota"
              className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
            />
          </div>

          <div className="space-y-2">
            <div
              role="group"
              aria-label="Filter status anggota"
              className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/80"
            >
              <button
                type="button"
                disabled={isSaving}
                aria-pressed={statusFilter === 'unassigned'}
                aria-label="Belum ada party"
                onClick={() => handleChangeStatusFilter('unassigned')}
                className={`min-h-[38px] px-1.5 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
                  statusFilter === 'unassigned'
                    ? 'bg-[#3730A3] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CheckCircle2
                  aria-hidden="true"
                  className="hidden sm:inline-block w-3.5 h-3.5 shrink-0"
                />
                <span className="sm:hidden truncate">Belum Party</span>
                <span className="hidden sm:inline truncate">Belum Ada Party</span>
                <span
                  className={`text-[10px] sm:text-[11px] tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                    statusFilter === 'unassigned'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {unassignedCount}
                </span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                aria-pressed={statusFilter === 'leave'}
                aria-label="Anggota izin"
                onClick={() => handleChangeStatusFilter('leave')}
                className={`min-h-[38px] px-1.5 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
                  statusFilter === 'leave'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarOff
                  aria-hidden="true"
                  className="hidden sm:inline-block w-3.5 h-3.5 shrink-0"
                />
                <span className="truncate">Izin</span>
                <span
                  className={`text-[10px] sm:text-[11px] tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                    statusFilter === 'leave'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {leaveCount}
                </span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                aria-pressed={statusFilter === 'all'}
                aria-label="Semua member"
                onClick={() => handleChangeStatusFilter('all')}
                className={`min-h-[38px] px-1.5 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center justify-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
                  statusFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users
                  aria-hidden="true"
                  className="hidden sm:inline-block w-3.5 h-3.5 shrink-0"
                />
                <span className="sm:hidden truncate">Semua</span>
                <span className="hidden sm:inline truncate">Semua Member</span>
                <span
                  className={`text-[10px] sm:text-[11px] tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                    statusFilter === 'all'
                      ? 'bg-slate-100 text-slate-700'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {signups.length}
                </span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Briefcase
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <label htmlFor={jobFilterId} className="sr-only">
                  Filter berdasarkan job
                </label>
                <select
                  id={jobFilterId}
                  value={selectedJob}
                  disabled={isSaving || signups.length === 0}
                  onChange={(e) => setSelectedJob(e.target.value)}
                  className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-medium text-slate-800 hover:border-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60"
                >
                  <option value="">
                    Semua Job ({statusFilteredSignups.length})
                  </option>
                  {jobFilterOptions.map((option) => (
                    <option key={option.name} value={option.name}>
                      {option.name} ({option.count})
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleResetFilters}
                  title="Reset semua filter"
                  className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors inline-flex items-center gap-1 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60"
                >
                  <RotateCcw aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mx-5 mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5 shrink-0"
          >
            <AlertCircle aria-hidden="true" className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
          {signups.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              Belum ada anggota di Daftar Anggota. Silakan daftar terlebih dahulu di tab List
              Anggota.
            </div>
          ) : filteredSignups.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500 space-y-3">
              <p>
                {statusFilter === 'unassigned' && !selectedJob && !searchQuery.trim()
                  ? `Semua member sudah masuk party di kategori ${getCategoryLabel(party.category)}.`
                  : statusFilter === 'leave' && !selectedJob && !searchQuery.trim()
                    ? 'Tidak ada member yang sedang izin.'
                    : 'Tidak ada member yang cocok dengan filter atau pencarian.'}
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                >
                  Tampilkan Semua Member
                </button>
              )}
            </div>
          ) : (
            filteredSignups.map((member) => {
              const jobMeta = getJobByName(member.job);
              const memberLeave = leaveBySignupId?.get(member.id);
              const memberSlots = assignmentsBySignupId.get(member.id) ?? [];
              const isCurrentSlotMember = currentSlot?.signup_id === member.id;

              const sameCategorySlot = memberSlots.find((s) => {
                const slotParty = partyMap.get(s.party_id);
                return (
                  slotParty?.category === party.category && s.slot_key !== currentSlot?.slot_key
                );
              });
              const otherCategorySlots = memberSlots.filter((s) => {
                const slotParty = partyMap.get(s.party_id);
                return slotParty && slotParty.category !== party.category;
              });
              const sameCategoryParty = sameCategorySlot
                ? partyMap.get(sameCategorySlot.party_id)
                : undefined;
              const isBlocked = Boolean(sameCategorySlot);

              return (
                <button
                  key={member.id}
                  type="button"
                  disabled={isSaving || isBlocked}
                  onClick={() => handleSelectMember(member.id)}
                  className={`w-full px-5 py-3 min-h-[56px] text-left flex items-center justify-between gap-3 transition-colors focus-visible:outline-none focus-visible:bg-slate-100 ${
                    isCurrentSlotMember
                      ? 'bg-indigo-50/70'
                      : isBlocked
                        ? 'bg-slate-50 opacity-55 cursor-not-allowed'
                        : 'bg-white hover:bg-slate-50 active:bg-slate-100'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="text-sm sm:text-base font-semibold text-slate-900 break-words">
                        {member.nickname}
                      </span>
                      {memberLeave && (
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-900 shrink-0">
                          Izin
                        </span>
                      )}
                      {isCurrentSlotMember && (
                        <span className="text-xs font-semibold text-[#3730A3] shrink-0">
                          (Terpilih)
                        </span>
                      )}
                    </div>
                    {memberLeave && (
                      <p className="mt-0.5 text-xs text-amber-800 break-words">
                        Izin: {memberLeave.message}
                      </p>
                    )}
                    {(sameCategorySlot || otherCategorySlots.length > 0) && (
                      <div className="mt-0.5 text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {sameCategorySlot && sameCategoryParty && (
                          <span className="text-amber-700 font-medium">
                            Sudah di {sameCategoryParty.name} (
                            {formatPartySlotLabel(
                              sameCategorySlot.slot_number,
                              sameCategoryParty.party_count,
                            )}
                            )
                          </span>
                        )}
                        {!sameCategorySlot && otherCategorySlots.length > 0 && (
                          <span className="inline-flex flex-wrap items-center gap-1.5">
                            <span>Terisi di:</span>
                            {otherCategorySlots.map((s) => {
                              const slotParty = partyMap.get(s.party_id);
                              if (!slotParty) return null;
                              const catConfig = getCategoryConfig(slotParty.category);
                              return (
                                <span
                                  key={s.slot_key}
                                  className="inline-flex items-center gap-1 font-medium text-slate-700"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: catConfig.color }}
                                  />
                                  <span>
                                    {catConfig.label} ({slotParty.name})
                                  </span>
                                </span>
                              );
                            })}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <span
                    style={{
                      backgroundColor: jobMeta.color,
                      color: jobMeta.textColor,
                    }}
                    className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap"
                  >
                    {jobMeta.name}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          {currentSlot ? (
            <button
              type="button"
              onClick={handleClearCurrentSlot}
              disabled={isSaving}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-red-200 bg-white text-sm font-semibold text-red-700 hover:bg-red-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-60"
            >
              Kosongkan Slot
            </button>
          ) : (
            <span className="text-xs text-slate-500">
              {isSaving ? 'Menyimpan...' : 'Sumber data: Daftar Anggota'}
            </span>
          )}

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60 inline-flex items-center gap-2"
          >
            {isSaving && <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />}
            <span>Tutup</span>
          </button>
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
