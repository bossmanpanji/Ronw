import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Castle,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  Download,
  GripVertical,
  Loader2,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { getJobByName, hexToRgba } from '../constants/jobs';
import {
  DEFAULT_PARTIES_PER_RAID,
  formatPartySlotLabel,
  getCategoryConfig,
  getCategoryLabel,
  LINEUP_CATEGORIES,
  MAX_PARTIES_PER_RAID,
  MIN_PARTIES_PER_RAID,
  normalizePartyCount,
  SLOTS_PER_TEAM,
  type LineupCategoryId,
} from '../constants/teams';
import { useTouchDrag } from '../hooks/useTouchDrag';
import {
  clearGuildLineupPartySlot,
  createGuildLineupParty,
  deleteGuildLineupParty,
  saveGuildLineupPartyOrder,
  updateGuildLineupParty,
  upsertGuildLineupPartySlot,
} from '../lib/supabase';
import type {
  GuildEventLeave,
  GuildLeagueSignup,
  GuildLineupParty,
  GuildLineupPartySlot,
} from '../types/signup';
import { downloadTeamRosterCsv } from '../utils/csv';
import { reorderList } from '../utils/order';
import { JobIcon } from './JobIcon';
import { MemberPickerModal } from './MemberPickerModal';
import { ModalPortal } from './ModalPortal';
import { PartyScreenshotModal } from './PartyScreenshotModal';
import { PublishLineupModal } from './PublishLineupModal';
import type { ToastData } from './Toast';

interface TeamRosterTabProps {
  isAdmin?: boolean;
  signups: GuildLeagueSignup[];
  parties: GuildLineupParty[];
  partySlots: GuildLineupPartySlot[];
  leaveBySignupId?: Map<string, GuildEventLeave>;
  guildLogoUrl?: string | null;
  isLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void> | void;
  onPartyOrderChanged?: (category: LineupCategoryId, orderedPartyIds: string[]) => void;
  onNotify: (toast: Omit<ToastData, 'id'>) => void;
}

type LineupDragPayload =
  | {
      kind: 'slot';
      partyId: string;
      slotNumber: number;
      slotKey: string;
      signupId: string;
    }
  | {
      kind: 'party';
      partyId: string;
      category: LineupCategoryId;
    };

const CATEGORY_ICONS: Record<LineupCategoryId, typeof Trophy> = {
  'guild-league': Trophy,
  siege: Castle,
  polarity: Zap,
};

const COLLAPSED_RAID_PARTIES_STORAGE_KEY = 'ronw-collapsed-raid-parties-v1';

function loadInitialCollapsedPartyIds(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_RAID_PARTIES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return {};
    const next: Record<string, boolean> = {};
    for (const id of parsed) {
      if (typeof id === 'string' && id) {
        next[id] = true;
      }
    }
    return next;
  } catch {
    return {};
  }
}

function saveCollapsedPartyIds(map: Record<string, boolean>): void {
  try {
    const ids = Object.keys(map).filter((id) => map[id]);
    window.localStorage.setItem(COLLAPSED_RAID_PARTIES_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

function validatePartyName(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return 'Nama party raid wajib diisi.';
  }
  if (trimmed.length < 2) {
    return 'Nama party raid minimal 2 karakter.';
  }
  if (trimmed.length > 32) {
    return 'Nama party raid maksimal 32 karakter.';
  }
  return null;
}

export function TeamRosterTab({
  isAdmin = false,
  signups,
  parties,
  partySlots,
  leaveBySignupId,
  guildLogoUrl,
  isLoading,
  error,
  onRefresh,
  onPartyOrderChanged,
  onNotify,
}: TeamRosterTabProps) {
  const [activeCategory, setActiveCategory] = useState<LineupCategoryId>('guild-league');
  const [searchQuery, setSearchQuery] = useState('');

  const [newPartyName, setNewPartyName] = useState('');
  const [newNameTouched, setNewNameTouched] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const [pickerTarget, setPickerTarget] = useState<{
    party: GuildLineupParty;
    slotNumber: number;
  } | null>(null);

  const [renamingParty, setRenamingParty] = useState<GuildLineupParty | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [editPartyCount, setEditPartyCount] = useState<number>(DEFAULT_PARTIES_PER_RAID);
  const [renameTouched, setRenameTouched] = useState(false);
  const [isRenaming, setIsRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  const [deletingParty, setDeletingParty] = useState<GuildLineupParty | null>(null);
  const [isDeletingParty, setIsDeletingParty] = useState(false);
  const [deletePartyError, setDeletePartyError] = useState<string | null>(null);

  const [clearingSlotKey, setClearingSlotKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [screenshotParty, setScreenshotParty] = useState<GuildLineupParty | null>(null);

  const [activeDrag, setActiveDrag] = useState<LineupDragPayload | null>(null);
  const [dropSlotKey, setDropSlotKey] = useState<string | null>(null);
  const [dropPartyId, setDropPartyId] = useState<string | null>(null);
  const [isSavingDnd, setIsSavingDnd] = useState(false);
  const [collapsedPartyIds, setCollapsedPartyIds] = useState<Record<string, boolean>>(
    loadInitialCollapsedPartyIds,
  );

  function togglePartyCollapsed(partyId: string) {
    setCollapsedPartyIds((prev) => {
      const next = { ...prev };
      if (next[partyId]) {
        delete next[partyId];
      } else {
        next[partyId] = true;
      }
      saveCollapsedPartyIds(next);
      return next;
    });
  }

  function setPartiesCollapsed(targetParties: GuildLineupParty[], collapse: boolean) {
    setCollapsedPartyIds((prev) => {
      const next = { ...prev };
      for (const party of targetParties) {
        if (collapse) {
          next[party.id] = true;
        } else {
          delete next[party.id];
        }
      }
      saveCollapsedPartyIds(next);
      return next;
    });
  }

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const activeCategoryConfig = getCategoryConfig(activeCategory);
  const partyCountOptions = useMemo(
    () =>
      Array.from(
        { length: MAX_PARTIES_PER_RAID - MIN_PARTIES_PER_RAID + 1 },
        (_, idx) => MIN_PARTIES_PER_RAID + idx,
      ),
    [],
  );

  useEffect(() => {
    if (!renamingParty && !deletingParty) return;
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        if (renamingParty && !isRenaming) setRenamingParty(null);
        if (deletingParty && !isDeletingParty) setDeletingParty(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [renamingParty, isRenaming, deletingParty, isDeletingParty]);

  const signupMap = useMemo(() => {
    const map = new Map<string, GuildLeagueSignup>();
    for (const s of signups) {
      map.set(s.id, s);
    }
    return map;
  }, [signups]);

  const partyMap = useMemo(() => {
    const map = new Map<string, GuildLineupParty>();
    for (const p of parties) {
      map.set(p.id, p);
    }
    return map;
  }, [parties]);

  const slotMap = useMemo(() => {
    const map = new Map<string, GuildLineupPartySlot>();
    for (const slot of partySlots) {
      map.set(slot.slot_key, slot);
    }
    return map;
  }, [partySlots]);

  const slotNumbers = useMemo(
    () => Array.from({ length: SLOTS_PER_TEAM }, (_, idx) => idx + 1),
    [],
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<LineupCategoryId, number>();
    for (const cat of LINEUP_CATEGORIES) {
      counts.set(cat.id, 0);
    }
    for (const slot of partySlots) {
      const party = partyMap.get(slot.party_id);
      if (!party) continue;
      const maxSlots = normalizePartyCount(party.party_count) * SLOTS_PER_TEAM;
      if (
        slot.slot_number >= 1 &&
        slot.slot_number <= maxSlots &&
        signupMap.has(slot.signup_id)
      ) {
        counts.set(party.category, (counts.get(party.category) ?? 0) + 1);
      }
    }
    return counts;
  }, [partySlots, partyMap, signupMap]);

  const categoryParties = useMemo(
    () => parties.filter((party) => party.category === activeCategory),
    [parties, activeCategory],
  );

  const totalAssignedCount = useMemo(() => {
    let total = 0;
    for (const slot of partySlots) {
      const party = partyMap.get(slot.party_id);
      if (!party) continue;
      const maxSlots = normalizePartyCount(party.party_count) * SLOTS_PER_TEAM;
      if (slot.slot_number >= 1 && slot.slot_number <= maxSlots && signupMap.has(slot.signup_id)) {
        total += 1;
      }
    }
    return total;
  }, [partySlots, partyMap, signupMap]);

  const searchResults = useMemo(() => {
    if (!trimmedQuery) {
      return {
        matchedParties: [] as GuildLineupParty[],
        matchedSlotCount: 0,
      };
    }

    const matchedParties: GuildLineupParty[] = [];
    let matchedSlotCount = 0;

    for (const party of parties) {
      const totalSlots = normalizePartyCount(party.party_count) * SLOTS_PER_TEAM;
      let partyMatchCount = 0;
      for (let slotNumber = 1; slotNumber <= totalSlots; slotNumber += 1) {
        const slot = slotMap.get(`${party.id}:${slotNumber}`);
        const member = slot ? signupMap.get(slot.signup_id) : undefined;
        if (member && member.nickname.toLowerCase().includes(trimmedQuery)) {
          partyMatchCount += 1;
        }
      }
      if (partyMatchCount > 0 || party.name.toLowerCase().includes(trimmedQuery)) {
        matchedParties.push(party);
        matchedSlotCount += partyMatchCount;
      }
    }

    return { matchedParties, matchedSlotCount };
  }, [trimmedQuery, parties, slotMap, signupMap]);

  const unassignedMatches = useMemo(() => {
    if (!trimmedQuery || searchResults.matchedParties.length > 0) {
      return [];
    }
    return signups.filter((member) => member.nickname.toLowerCase().includes(trimmedQuery));
  }, [trimmedQuery, searchResults.matchedParties.length, signups]);

  const newNameError = validatePartyName(newPartyName);
  const renameValidationError = validatePartyName(renameValue);

  function handleSelectCategory(categoryId: LineupCategoryId) {
    setActiveCategory(categoryId);
    setNewPartyName('');
    setNewNameTouched(false);
    setActionError(null);
  }

  async function handleCreateParty(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    setNewNameTouched(true);

    if (newNameError || isCreating) {
      return;
    }

    setIsCreating(true);
    setActionError(null);
    const cleanName = newPartyName.trim();
    const categoryLabel = getCategoryLabel(activeCategory);

    try {
      await createGuildLineupParty(activeCategory, cleanName, DEFAULT_PARTIES_PER_RAID);
      setNewPartyName('');
      setNewNameTouched(false);
      onNotify({
        type: 'success',
        title: `Party raid ${categoryLabel} ditambahkan`,
        message: cleanName,
      });
      await onRefresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menambahkan party raid baru. Silakan coba lagi.';
      setActionError(msg);
      onNotify({
        type: 'error',
        title: 'Gagal menambah party raid',
        message: msg,
      });
    } finally {
      setIsCreating(false);
    }
  }

  async function handleConfirmRename(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;
    setRenameTouched(true);
    if (!renamingParty || renameValidationError || isRenaming) return;

    setIsRenaming(true);
    setRenameError(null);
    const cleanName = renameValue.trim();
    const chosenCount = normalizePartyCount(editPartyCount);

    try {
      await updateGuildLineupParty(renamingParty, {
        name: cleanName,
        partyCount: chosenCount,
      });
      setRenamingParty(null);
      onNotify({
        type: 'success',
        title: 'Pengaturan party raid diperbarui',
        message: `${cleanName} (${chosenCount} party)`,
      });
      await onRefresh();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal memperbarui pengaturan party raid. Silakan coba lagi.';
      setRenameError(msg);
    } finally {
      setIsRenaming(false);
    }
  }

  async function handleConfirmDeleteParty() {
    if (!isAdmin || !deletingParty || isDeletingParty) return;
    setIsDeletingParty(true);
    setDeletePartyError(null);
    const deletedName = deletingParty.name;

    try {
      await deleteGuildLineupParty(deletingParty.id);
      setDeletingParty(null);
      onNotify({
        type: 'success',
        title: 'Party raid dihapus',
        message: deletedName,
      });
      await onRefresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghapus party raid. Silakan coba lagi.';
      setDeletePartyError(msg);
    } finally {
      setIsDeletingParty(false);
    }
  }

  async function handleClearSlot(slotKey: string) {
    if (!isAdmin || clearingSlotKey) return;
    setClearingSlotKey(slotKey);
    setActionError(null);
    try {
      await clearGuildLineupPartySlot(slotKey);
      await onRefresh();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengosongkan slot party raid. Silakan coba lagi.';
      setActionError(msg);
    } finally {
      setClearingSlotKey(null);
    }
  }

  async function handleDropSlot(
    source: Extract<LineupDragPayload, { kind: 'slot' }>,
    targetParty: GuildLineupParty,
    targetSlotNumber: number,
  ) {
    if (!isAdmin || isSavingDnd) return;
    const targetSlotKey = `${targetParty.id}:${targetSlotNumber}`;
    if (source.slotKey === targetSlotKey) return;

    const sourceParty = partyMap.get(source.partyId);
    if (!sourceParty) return;

    const targetSlot = slotMap.get(targetSlotKey);
    const targetMember = targetSlot ? signupMap.get(targetSlot.signup_id) : undefined;
    const sourceMember = signupMap.get(source.signupId);
    if (!sourceMember) return;

    if (sourceParty.category !== targetParty.category) {
      const duplicateInTarget = partySlots.find((slot) => {
        const p = partyMap.get(slot.party_id);
        return (
          p?.category === targetParty.category &&
          slot.signup_id === source.signupId &&
          slot.slot_key !== targetSlotKey
        );
      });
      if (duplicateInTarget) {
        onNotify({
          type: 'error',
          title: 'Tidak dapat memindah anggota',
          message: `${sourceMember.nickname} sudah terisi di kategori ${getCategoryLabel(targetParty.category)}.`,
        });
        return;
      }

      if (targetMember) {
        const duplicateInSource = partySlots.find((slot) => {
          const p = partyMap.get(slot.party_id);
          return (
            p?.category === sourceParty.category &&
            slot.signup_id === targetMember.id &&
            slot.slot_key !== source.slotKey
          );
        });
        if (duplicateInSource) {
          onNotify({
            type: 'error',
            title: 'Tidak dapat menukar anggota',
            message: `${targetMember.nickname} sudah terisi di kategori ${getCategoryLabel(sourceParty.category)}.`,
          });
          return;
        }
      }
    }

    setIsSavingDnd(true);
    setActionError(null);
    try {
      if (targetMember) {
        await Promise.all([
          upsertGuildLineupPartySlot({
            partyId: targetParty.id,
            slotNumber: targetSlotNumber,
            signupId: source.signupId,
          }),
          upsertGuildLineupPartySlot({
            partyId: sourceParty.id,
            slotNumber: source.slotNumber,
            signupId: targetMember.id,
          }),
        ]);
        onNotify({
          type: 'success',
          title: 'Posisi anggota ditukar',
          message: `${sourceMember.nickname} ↔ ${targetMember.nickname}`,
        });
      } else {
        await clearGuildLineupPartySlot(source.slotKey);
        await upsertGuildLineupPartySlot({
          partyId: targetParty.id,
          slotNumber: targetSlotNumber,
          signupId: source.signupId,
        });
        onNotify({
          type: 'success',
          title: 'Anggota dipindahkan',
          message: `${sourceMember.nickname} → ${targetParty.name} (${formatPartySlotLabel(targetSlotNumber, targetParty.party_count)})`,
        });
      }
      await onRefresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal memindahkan posisi anggota di lineup.';
      setActionError(msg);
      onNotify({
        type: 'error',
        title: 'Gagal memindahkan anggota',
        message: msg,
      });
    } finally {
      setIsSavingDnd(false);
    }
  }

  async function handleReorderParty(
    source: Extract<LineupDragPayload, { kind: 'party' }>,
    targetParty: GuildLineupParty,
  ) {
    if (!isAdmin || isSavingDnd || trimmedQuery) return;
    if (source.partyId === targetParty.id || source.category !== targetParty.category) return;

    const list = parties.filter((p) => p.category === source.category);
    const fromIndex = list.findIndex((p) => p.id === source.partyId);
    const toIndex = list.findIndex((p) => p.id === targetParty.id);
    if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return;

    const reordered = reorderList(list, fromIndex, toIndex);
    const orderedIds = reordered.map((p) => p.id);

    onPartyOrderChanged?.(source.category, orderedIds);
    setIsSavingDnd(true);
    try {
      await saveGuildLineupPartyOrder(source.category, orderedIds);
      onNotify({
        type: 'success',
        title: 'Urutan party raid diperbarui',
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menyimpan urutan party raid.';
      onNotify({
        type: 'error',
        title: 'Gagal menyimpan urutan party',
        message: msg,
      });
      await onRefresh();
    } finally {
      setIsSavingDnd(false);
    }
  }

  const { touchDrag, startTouchDrag } = useTouchDrag<LineupDragPayload>((payload, targetDropId) => {
    if (payload.kind === 'slot') {
      const sepIndex = targetDropId.lastIndexOf(':');
      if (sepIndex <= 0) return;
      const partyId = targetDropId.slice(0, sepIndex);
      const slotNumber = Number(targetDropId.slice(sepIndex + 1));
      const targetParty = partyMap.get(partyId);
      if (targetParty && Number.isFinite(slotNumber)) {
        void handleDropSlot(payload, targetParty, slotNumber);
      }
      return;
    }

    const targetParty = partyMap.get(targetDropId);
    if (targetParty) {
      void handleReorderParty(payload, targetParty);
    }
  });

  function clearDragState() {
    setActiveDrag(null);
    setDropSlotKey(null);
    setDropPartyId(null);
  }

  function parseSlotDragPayload(event: DragEvent): LineupDragPayload | null {
    if (activeDrag) return activeDrag;
    try {
      const raw = event.dataTransfer.getData('application/json');
      if (!raw) return null;
      return JSON.parse(raw) as LineupDragPayload;
    } catch {
      return null;
    }
  }

  function renderSlotItem(
    party: GuildLineupParty,
    globalSlotNumber: number,
    displaySlotNumber: number,
    isCompactMobileGrid = false,
  ) {
    const slotKey = `${party.id}:${globalSlotNumber}`;
    const slot = slotMap.get(slotKey);
    const assignedMember = slot ? signupMap.get(slot.signup_id) : undefined;
    const isClearing = clearingSlotKey === slotKey;
    const canDropSlot = isAdmin && !isSavingDnd;
    const isSlotDropTarget =
      (dropSlotKey === slotKey &&
        activeDrag?.kind === 'slot' &&
        activeDrag.slotKey !== slotKey) ||
      (touchDrag?.overDropId === slotKey &&
        touchDrag.payload.kind === 'slot' &&
        touchDrag.payload.slotKey !== slotKey);

    if (!assignedMember) {
      if (!isAdmin) {
        return (
          <li
            key={globalSlotNumber}
            className={isCompactMobileGrid ? 'px-1.5 sm:px-4 py-1.5 sm:py-2' : 'px-3 sm:px-4 py-2'}
          >
            <div
              className={`w-full rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-slate-400 flex items-center ${
                isCompactMobileGrid
                  ? 'min-h-[38px] sm:min-h-[44px] px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm gap-1.5 sm:gap-2.5'
                  : 'min-h-[44px] px-3 py-2 text-sm gap-2.5'
              }`}
            >
              <span
                className={`font-medium text-slate-400 tabular-nums shrink-0 ${
                  isCompactMobileGrid ? 'text-[11px] sm:text-xs w-3 sm:w-4' : 'text-xs w-4'
                }`}
              >
                {displaySlotNumber}.
              </span>
              {isCompactMobileGrid ? (
                <>
                  <span className="sm:hidden truncate">Kosong</span>
                  <span className="hidden sm:inline truncate">Slot kosong</span>
                </>
              ) : (
                <span className="truncate">Slot kosong</span>
              )}
            </div>
          </li>
        );
      }

      return (
        <li
          key={globalSlotNumber}
          data-dnd-type={canDropSlot ? 'lineup-slot' : undefined}
          data-dnd-id={canDropSlot ? slotKey : undefined}
          onDragOver={(e) => {
            if (!canDropSlot || activeDrag?.kind !== 'slot') return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (dropSlotKey !== slotKey) setDropSlotKey(slotKey);
          }}
          onDragLeave={() => {
            if (dropSlotKey === slotKey) setDropSlotKey(null);
          }}
          onDrop={(e) => {
            const payload = parseSlotDragPayload(e);
            if (!payload || payload.kind !== 'slot') return;
            e.preventDefault();
            e.stopPropagation();
            clearDragState();
            void handleDropSlot(payload, party, globalSlotNumber);
          }}
          className={`${
            isCompactMobileGrid ? 'px-1.5 sm:px-4 py-1.5 sm:py-2' : 'px-3 sm:px-4 py-2'
          } transition-colors ${isSlotDropTarget ? 'bg-indigo-50/80' : ''}`}
        >
          <button
            type="button"
            disabled={Boolean(clearingSlotKey) || isSavingDnd}
            onClick={() => {
              setActionError(null);
              setPickerTarget({ party, slotNumber: globalSlotNumber });
            }}
            className={`w-full rounded-xl border border-dashed transition-colors flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-50 ${
              isCompactMobileGrid
                ? 'min-h-[38px] sm:min-h-[44px] px-2 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm gap-1.5 sm:gap-2'
                : 'min-h-[44px] px-3 py-2 text-sm gap-2'
            } ${
              isSlotDropTarget
                ? 'border-[#3730A3] bg-indigo-50 text-[#3730A3] font-semibold'
                : 'border-slate-300 text-slate-500 hover:text-[#3730A3] hover:border-[#3730A3]/50 hover:bg-indigo-50/40'
            }`}
          >
            <span
              className={`flex items-center min-w-0 ${
                isCompactMobileGrid ? 'gap-1.5 sm:gap-2.5' : 'gap-2.5'
              }`}
            >
              <span
                className={`font-medium text-slate-400 tabular-nums shrink-0 ${
                  isCompactMobileGrid ? 'text-[11px] sm:text-xs w-3 sm:w-4' : 'text-xs w-4'
                }`}
              >
                {displaySlotNumber}.
              </span>
              {isCompactMobileGrid ? (
                <>
                  <span className="sm:hidden truncate">
                    {isSlotDropTarget ? 'Lepas' : 'Pilih'}
                  </span>
                  <span className="hidden sm:inline truncate">
                    {isSlotDropTarget
                      ? 'Lepas untuk pindahkan ke sini'
                      : 'Pilih anggota dari daftar'}
                  </span>
                </>
              ) : (
                <span className="truncate">
                  {isSlotDropTarget
                    ? 'Lepas untuk pindahkan ke sini'
                    : 'Pilih anggota dari daftar'}
                </span>
              )}
            </span>
            <Plus aria-hidden="true" className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          </button>
        </li>
      );
    }

    const jobMeta = getJobByName(assignedMember.job);
    const memberLeave = leaveBySignupId?.get(assignedMember.id);
    const isSearchMatch = Boolean(
      trimmedQuery && assignedMember.nickname.toLowerCase().includes(trimmedQuery),
    );
    const canDragSlot = isAdmin && !isClearing && !isSavingDnd;
    const isSlotDragging =
      (activeDrag?.kind === 'slot' && activeDrag.slotKey === slotKey) ||
      (touchDrag?.payload.kind === 'slot' && touchDrag.payload.slotKey === slotKey);

    const slotInner = (
      <>
        <span
          className={`font-medium text-slate-500 tabular-nums shrink-0 ${
            isCompactMobileGrid
              ? 'text-[10px] sm:text-xs w-3 sm:w-4 pt-0.5 sm:pt-0'
              : 'text-xs w-4 pt-1 sm:pt-0'
          }`}
        >
          {displaySlotNumber}.
        </span>
        <JobIcon
          job={jobMeta}
          sizeClass={isCompactMobileGrid ? 'w-5 h-5 sm:w-8 sm:h-8' : 'w-7 h-7 sm:w-8 sm:h-8'}
          roundedClass={isCompactMobileGrid ? 'rounded-md sm:rounded-lg' : 'rounded-lg'}
          lazy
          className="bg-white/90 border border-white/80 shadow-xs p-0.5 shrink-0"
        />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 min-w-0">
              <span
                className={`min-w-0 ${
                  isCompactMobileGrid
                    ? 'text-xs sm:text-base leading-tight break-words'
                    : 'text-sm sm:text-base break-words'
                } ${isSearchMatch ? 'font-bold text-[#3730A3]' : 'font-semibold text-slate-900'}`}
              >
                {assignedMember.nickname}
              </span>
              {memberLeave && (
                <span
                  className={`inline-flex items-center rounded bg-amber-100 border border-amber-300 font-bold text-amber-900 shrink-0 ${
                    isCompactMobileGrid
                      ? 'px-1 py-0 text-[9px] sm:px-1.5 sm:py-0.5 sm:text-[11px]'
                      : 'px-1.5 py-0.5 text-[11px]'
                  }`}
                >
                  Izin
                </span>
              )}
            </div>
            <span
              style={{
                backgroundColor: jobMeta.color,
                color: jobMeta.textColor,
              }}
              className={`self-start sm:self-auto shrink-0 items-center rounded-md font-semibold whitespace-nowrap ${
                isCompactMobileGrid && isAdmin
                  ? 'hidden sm:inline-flex px-2 py-0.5 text-xs'
                  : isCompactMobileGrid
                    ? 'inline-flex px-1.5 py-0.5 text-[10px] sm:px-2 sm:text-xs'
                    : 'inline-flex px-2 py-0.5 text-xs'
              }`}
            >
              {jobMeta.name}
            </span>
          </div>
          {memberLeave && (
            <p
              className={`text-amber-800 break-words ${
                isCompactMobileGrid ? 'text-[10px] sm:text-xs leading-snug' : 'text-xs'
              }`}
            >
              Izin: {memberLeave.message}
            </p>
          )}
        </div>
      </>
    );

    return (
      <li
        key={globalSlotNumber}
        data-dnd-type={canDropSlot ? 'lineup-slot' : undefined}
        data-dnd-id={canDropSlot ? slotKey : undefined}
        draggable={canDragSlot}
        onDragStart={(e) => {
          if (!canDragSlot) {
            e.preventDefault();
            return;
          }
          e.stopPropagation();
          const payload: LineupDragPayload = {
            kind: 'slot',
            partyId: party.id,
            slotNumber: globalSlotNumber,
            slotKey,
            signupId: assignedMember.id,
          };
          setActiveDrag(payload);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('application/json', JSON.stringify(payload));
        }}
        onDragOver={(e) => {
          if (!canDropSlot || activeDrag?.kind !== 'slot' || activeDrag.slotKey === slotKey) {
            return;
          }
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dropSlotKey !== slotKey) setDropSlotKey(slotKey);
        }}
        onDragLeave={() => {
          if (dropSlotKey === slotKey) setDropSlotKey(null);
        }}
        onDrop={(e) => {
          const payload = parseSlotDragPayload(e);
          if (!payload || payload.kind !== 'slot') return;
          e.preventDefault();
          e.stopPropagation();
          clearDragState();
          void handleDropSlot(payload, party, globalSlotNumber);
        }}
        onDragEnd={clearDragState}
        style={
          isSlotDragging || isSlotDropTarget
            ? undefined
            : {
                backgroundColor: hexToRgba(jobMeta.color, isSearchMatch ? 0.24 : 0.14),
                borderLeft: `4px solid ${jobMeta.color}`,
              }
        }
        className={`${
          isCompactMobileGrid
            ? 'px-2 sm:px-4 py-1.5 sm:py-2 min-h-[54px] sm:min-h-[56px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 sm:gap-1.5'
            : 'px-3 sm:px-4 py-2 min-h-[56px] flex items-center justify-between gap-1.5'
        } transition-colors ${isSlotDragging ? 'opacity-45 bg-slate-100/80' : ''} ${
          isSlotDropTarget ? 'ring-2 ring-inset ring-[#3730A3] bg-indigo-50/80' : ''
        }`}
      >
        {isAdmin ? (
          <>
            <button
              type="button"
              disabled={isClearing || isSavingDnd}
              onClick={() => {
                setActionError(null);
                setPickerTarget({ party, slotNumber: globalSlotNumber });
              }}
              className={`${
                isCompactMobileGrid
                  ? 'w-full sm:w-auto sm:flex-1 sm:order-2 min-w-0 min-h-[34px] sm:min-h-[44px] px-1 sm:px-1.5 py-0.5 sm:py-1.5 gap-1.5 sm:gap-2.5'
                  : 'flex-1 sm:order-2 min-w-0 min-h-[44px] px-1.5 py-1.5 gap-2.5'
              } rounded-xl hover:bg-white/45 text-left flex items-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]`}
            >
              {slotInner}
            </button>

            <div
              className={
                isCompactMobileGrid
                  ? 'flex items-center justify-between gap-1 pl-4 sm:pl-0 sm:contents'
                  : 'contents'
              }
            >
              {isCompactMobileGrid && (
                <span
                  style={{
                    backgroundColor: jobMeta.color,
                    color: jobMeta.textColor,
                  }}
                  className="sm:hidden inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap truncate max-w-[76px]"
                >
                  {jobMeta.name}
                </span>
              )}

              <div className={isCompactMobileGrid ? 'flex items-center gap-0.5 sm:contents' : 'contents'}>
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label={`Seret ${assignedMember.nickname} untuk memindah atau menukar slot`}
                  title="Seret untuk memindah/menukar slot"
                  onTouchStart={(e) => {
                    if (!canDragSlot) return;
                    startTouchDrag(
                      e,
                      {
                        kind: 'slot',
                        partyId: party.id,
                        slotNumber: globalSlotNumber,
                        slotKey,
                        signupId: assignedMember.id,
                      },
                      assignedMember.nickname,
                      'lineup-slot',
                    );
                  }}
                  className={`touch-none cursor-grab active:cursor-grabbing rounded-lg text-slate-500 hover:text-[#3730A3] hover:bg-white/60 shrink-0 sm:order-1 ${
                    isCompactMobileGrid ? 'p-1 sm:-ml-1' : 'p-1 -ml-1'
                  }`}
                >
                  <GripVertical
                    aria-hidden="true"
                    className={isCompactMobileGrid ? 'w-3.5 h-3.5 sm:w-4 sm:h-4' : 'w-4 h-4'}
                  />
                </span>

                <button
                  type="button"
                  disabled={isClearing || isSavingDnd}
                  onClick={() => {
                    void handleClearSlot(slotKey);
                  }}
                  aria-label={`Keluarkan ${assignedMember.nickname} dari ${party.name} ${formatPartySlotLabel(globalSlotNumber, party.party_count)}`}
                  title="Keluarkan dari slot"
                  className={`rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors flex items-center justify-center shrink-0 sm:order-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-50 ${
                    isCompactMobileGrid
                      ? 'min-h-[28px] min-w-[28px] sm:min-h-[44px] sm:min-w-[44px]'
                      : 'min-h-[44px] min-w-[44px]'
                  }`}
                >
                  {isClearing ? (
                    <Loader2
                      aria-hidden="true"
                      className={
                        isCompactMobileGrid
                          ? 'w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin'
                          : 'w-4 h-4 animate-spin'
                      }
                    />
                  ) : (
                    <X
                      aria-hidden="true"
                      className={isCompactMobileGrid ? 'w-3.5 h-3.5 sm:w-4 sm:h-4' : 'w-4 h-4'}
                    />
                  )}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div
            className={`flex-1 min-w-0 flex items-start sm:items-center ${
              isCompactMobileGrid
                ? 'min-h-[38px] sm:min-h-[44px] px-0.5 sm:px-2 py-0.5 sm:py-1.5 gap-1.5 sm:gap-2.5'
                : 'min-h-[44px] px-2 py-1.5 gap-2.5'
            }`}
          >
            {slotInner}
          </div>
        )}
      </li>
    );
  }

  function renderPartyCard(party: GuildLineupParty, showCategoryBadge: boolean) {
    const categoryConfig = getCategoryConfig(party.category);
    const partyCount = normalizePartyCount(party.party_count);
    const totalSlots = partyCount * SLOTS_PER_TEAM;

    let filledCount = 0;
    for (let slotNumber = 1; slotNumber <= totalSlots; slotNumber += 1) {
      const slot = slotMap.get(`${party.id}:${slotNumber}`);
      if (slot && signupMap.has(slot.signup_id)) {
        filledCount += 1;
      }
    }

    const canDragParty = isAdmin && !trimmedQuery && !isSavingDnd && categoryParties.length > 1;
    const isPartyDragging =
      (activeDrag?.kind === 'party' && activeDrag.partyId === party.id) ||
      (touchDrag?.payload.kind === 'party' && touchDrag.payload.partyId === party.id);
    const isPartyDropTarget =
      (dropPartyId === party.id &&
        activeDrag?.kind === 'party' &&
        activeDrag.partyId !== party.id) ||
      (touchDrag?.overDropId === party.id &&
        touchDrag.payload.kind === 'party' &&
        touchDrag.payload.partyId !== party.id);

    const isCollapsed = !trimmedQuery && Boolean(collapsedPartyIds[party.id]);
    const bodyId = `raid-party-body-${party.id}`;

    return (
      <div
        key={party.id}
        data-dnd-type={canDragParty ? 'lineup-party' : undefined}
        data-dnd-id={canDragParty ? party.id : undefined}
        onDragOver={(e) => {
          if (!canDragParty || activeDrag?.kind !== 'party' || activeDrag.partyId === party.id) {
            return;
          }
          if (activeDrag.category !== party.category) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dropPartyId !== party.id) setDropPartyId(party.id);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null) && dropPartyId === party.id) {
            setDropPartyId(null);
          }
        }}
        onDrop={(e) => {
          const payload = parseSlotDragPayload(e);
          if (!payload || payload.kind !== 'party') return;
          e.preventDefault();
          clearDragState();
          void handleReorderParty(payload, party);
        }}
        style={{ borderColor: isPartyDropTarget ? '#3730A3' : categoryConfig.softBorder }}
        className={`bg-white/80 backdrop-blur-md rounded-2xl border shadow-[0_8px_24px_rgb(15,23,42,0.05)] overflow-hidden transition-all ${
          partyCount > 1 ? 'lg:col-span-2' : ''
        } ${isPartyDragging ? 'opacity-50' : ''} ${
          isPartyDropTarget ? 'ring-2 ring-[#3730A3] shadow-lg' : ''
        }`}
      >
        <div
          draggable={canDragParty}
          onDragStart={(e) => {
            if (!canDragParty) {
              e.preventDefault();
              return;
            }
            const payload: LineupDragPayload = {
              kind: 'party',
              partyId: party.id,
              category: party.category,
            };
            setActiveDrag(payload);
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('application/json', JSON.stringify(payload));
          }}
          onDragEnd={clearDragState}
          style={{
            backgroundColor: categoryConfig.softBg,
            borderColor: categoryConfig.softBorder,
          }}
          className={`px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 ${
            isCollapsed ? '' : 'border-b'
          } ${canDragParty ? 'cursor-grab active:cursor-grabbing' : ''}`}
        >
          <div className="min-w-0 flex-1 flex items-center gap-1.5 sm:gap-2">
            {canDragParty && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={`Seret untuk mengurutkan party ${party.name}`}
                title="Seret untuk mengubah urutan party"
                onTouchStart={(e) => {
                  startTouchDrag(
                    e,
                    { kind: 'party', partyId: party.id, category: party.category },
                    party.name,
                    'lineup-party',
                  );
                }}
                className="touch-none p-1 -ml-1.5 rounded-lg text-slate-400 hover:text-[#3730A3] hover:bg-white/70 shrink-0"
              >
                <GripVertical aria-hidden="true" className="w-4 h-4" />
              </span>
            )}
            <button
              type="button"
              onClick={() => togglePartyCollapsed(party.id)}
              aria-expanded={!isCollapsed}
              aria-controls={bodyId}
              title={isCollapsed ? `Tampilkan ${party.name}` : `Sembunyikan ${party.name}`}
              className="min-w-0 flex-1 min-h-[44px] px-1.5 py-1 -my-1 rounded-xl text-left flex items-center justify-between gap-2 hover:bg-white/55 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {showCategoryBadge ? (
                    <span
                      style={{
                        backgroundColor: categoryConfig.color,
                        color: categoryConfig.textColor,
                      }}
                      className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      {categoryConfig.label}
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: categoryConfig.color }}
                    />
                  )}
                  <h3 className="text-base font-bold text-slate-900 break-words min-w-0">
                    {party.name}
                  </h3>
                </div>
                <p className="text-xs font-medium text-slate-600 tabular-nums">
                  {filledCount}/{totalSlots} orang · {partyCount} party
                  {isCollapsed ? ' · Disembunyikan' : ''}
                </p>
              </div>
              <span
                aria-hidden="true"
                className="w-7 h-7 rounded-lg bg-white/70 border border-slate-200/70 text-slate-600 flex items-center justify-center shrink-0"
              >
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    isCollapsed ? '-rotate-90' : 'rotate-0'
                  }`}
                />
              </span>
            </button>
          </div>

          <div
            className="flex items-center gap-1.5 shrink-0"
            onMouseDown={(e) => e.stopPropagation()}
            onDragStart={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setScreenshotParty(party)}
              aria-label={`Screenshot ${party.name}`}
              title="Screenshot landscape untuk dibagikan"
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-300/90 bg-white/90 text-xs font-semibold text-slate-700 hover:text-[#3730A3] hover:border-indigo-200 hover:bg-white transition-colors inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
            >
              <Camera aria-hidden="true" className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Screenshot</span>
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingParty(party);
                    setRenameValue(party.name);
                    setEditPartyCount(partyCount);
                    setRenameTouched(false);
                    setRenameError(null);
                  }}
                  aria-label={`Atur ${party.name}`}
                  title="Ubah nama & jumlah party"
                  className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 hover:text-[#3730A3] hover:bg-white/80 transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                >
                  <Pencil aria-hidden="true" className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeletingParty(party);
                    setDeletePartyError(null);
                  }}
                  aria-label={`Hapus ${party.name}`}
                  title="Hapus party raid"
                  className="min-h-[40px] min-w-[40px] rounded-xl text-slate-600 hover:text-red-600 hover:bg-red-50 transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  <Trash2 aria-hidden="true" className="w-4 h-4" />
                </button>
              </>
            )}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {!isCollapsed && (
            <motion.div
              id={bodyId}
              key="party-body"
              initial={{ opacity: 0, height: 0 }}
              animate={{
                opacity: 1,
                height: 'auto',
                transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
              }}
              exit={{
                opacity: 0,
                height: 0,
                transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
              }}
              className="overflow-hidden"
            >
              {partyCount === 1 ? (
                <ul className="divide-y divide-slate-100">
                  {slotNumbers.map((slotInParty) => renderSlotItem(party, slotInParty, slotInParty))}
                </ul>
              ) : (
                <div className="p-2 sm:p-4 grid grid-cols-2 gap-2 sm:gap-3.5">
                  {Array.from({ length: partyCount }, (_, partyIdx) => {
                    const partyLabelNumber = partyIdx + 1;
                    const startSlot = partyIdx * SLOTS_PER_TEAM;
                    const subPartyFilled = slotNumbers.filter((slotInParty) => {
                      const slot = slotMap.get(`${party.id}:${startSlot + slotInParty}`);
                      return slot && signupMap.has(slot.signup_id);
                    }).length;

                    return (
                      <div
                        key={partyLabelNumber}
                        className="rounded-xl border border-slate-200/80 bg-white/75 overflow-hidden min-w-0"
                      >
                        <div className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 border-b border-slate-200/70 bg-slate-50/80 flex items-center justify-between gap-1.5">
                          <span className="text-[11px] sm:text-xs font-bold text-slate-800 truncate">
                            Party {partyLabelNumber}
                          </span>
                          <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                            {subPartyFilled}/{SLOTS_PER_TEAM}
                            <span className="hidden sm:inline"> orang</span>
                          </span>
                        </div>
                        <ul className="divide-y divide-slate-100">
                          {slotNumbers.map((slotInParty) =>
                            renderSlotItem(party, startSlot + slotInParty, slotInParty, true),
                          )}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <section aria-labelledby="roster-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="roster-heading" className="text-lg sm:text-xl font-bold text-slate-900">
            Lineup
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isAdmin
              ? `Buat party raid pada Guild League, Siege, maupun Polarity, atur jumlah party (1–8 party), dan isi ${SLOTS_PER_TEAM} anggota per party.`
              : `Susunan party raid guild (${SLOTS_PER_TEAM} anggota per party).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsPublishModalOpen(true)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] active:scale-[0.98] text-sm font-bold text-slate-950 shadow-xs transition-all duration-150 inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2"
            >
              <Megaphone aria-hidden="true" className="w-4 h-4" />
              <span>Publikasikan Lineup</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => downloadTeamRosterCsv(parties, partySlots, signups)}
            disabled={isLoading || totalAssignedCount === 0}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.98] transition-all duration-150 inline-flex items-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download aria-hidden="true" className="w-4 h-4" />
            <span>Unduh CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActionError(null);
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

      <div className="space-y-1.5">
        <div className="relative">
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            id="roster-search-input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nick in-game atau nama party raid di semua lineup..."
            aria-label="Cari nick in-game atau nama party raid di lineup"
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
        {trimmedQuery && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-xs text-slate-600 tabular-nums">
              {searchResults.matchedParties.length > 0
                ? `Ditemukan ${searchResults.matchedParties.length} party raid (${searchResults.matchedSlotCount} kecocokan nick)`
                : `Tidak ditemukan "${searchQuery.trim()}" di lineup`}
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-semibold text-[#3730A3] hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] rounded"
            >
              Reset pencarian
            </button>
          </div>
        )}
      </div>

      {!trimmedQuery && (
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Kategori Lineup"
            className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 shadow-[0_8px_24px_rgb(15,23,42,0.05)]"
          >
            {LINEUP_CATEGORIES.map((category) => {
              const isSelected = category.id === activeCategory;
              const filled = categoryCounts.get(category.id) ?? 0;
              const CategoryIcon = CATEGORY_ICONS[category.id];

              return (
                <button
                  key={category.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectCategory(category.id)}
                  style={!isSelected ? { color: '#334155' } : undefined}
                  className={`relative min-h-[64px] sm:min-h-[68px] px-2 sm:px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center justify-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-1 ${
                    isSelected ? 'text-white' : 'hover:bg-slate-50'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="active-lineup-category-bg"
                      initial={false}
                      animate={{ backgroundColor: category.color }}
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-xl shadow-xs"
                    />
                  )}
                  <span className="relative z-10 flex flex-col items-center justify-center gap-1 min-w-0 max-w-full">
                    <CategoryIcon
                      aria-hidden="true"
                      className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 transition-colors"
                      style={!isSelected ? { color: category.color } : undefined}
                    />
                    <span className="flex items-center justify-center gap-1 min-w-0 max-w-full">
                      <span className="truncate">{category.label}</span>
                      <span
                        className={`text-[11px] sm:text-xs font-semibold tabular-nums shrink-0 ${
                          isSelected ? 'text-white/85' : 'text-slate-500'
                        }`}
                      >
                        ({filled})
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {isAdmin && (
            <div className="bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 shadow-[0_8px_24px_rgb(15,23,42,0.05)] p-4 sm:p-5">
              <form onSubmit={handleCreateParty} noValidate className="space-y-2">
                <label
                  htmlFor="new-lineup-party-name-input"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Tambah Party Raid Baru ({activeCategoryConfig.label})
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="new-lineup-party-name-input"
                    type="text"
                    maxLength={32}
                    value={newPartyName}
                    disabled={isCreating}
                    placeholder={activeCategoryConfig.placeholder}
                    aria-invalid={Boolean(newNameTouched && newNameError)}
                    onChange={(e) => {
                      setNewPartyName(e.target.value);
                      if (actionError) setActionError(null);
                    }}
                    onBlur={() => setNewNameTouched(true)}
                    className={`flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl border bg-white text-base text-slate-900 placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:opacity-60 ${
                      newNameTouched && newNameError
                        ? 'border-red-400 focus-visible:border-red-500'
                        : 'border-slate-300 hover:border-slate-400'
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={Boolean(newNameError) || isCreating}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl text-sm sm:text-base font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] active:scale-[0.98] transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                  >
                    {isCreating ? (
                      <>
                        <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                        <span>Menambahkan...</span>
                      </>
                    ) : (
                      <>
                        <Plus aria-hidden="true" className="w-4 h-4" />
                        <span>Tambah Party</span>
                      </>
                    )}
                  </button>
                </div>
                {newNameTouched && newNameError && (
                  <p className="text-xs font-medium text-red-600" role="alert">
                    {newNameError}
                  </p>
                )}
              </form>
            </div>
          )}

          {categoryParties.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              {isAdmin ? (
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <GripVertical aria-hidden="true" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    {isSavingDnd
                      ? 'Menyimpan perubahan drag & drop...'
                      : 'Seret anggota antar slot untuk memindah/menukar, atau seret header party untuk mengubah urutan.'}
                  </span>
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  Ketuk judul party raid untuk memperkecil atau memperluas daftar anggota.
                </p>
              )}

              {categoryParties.length > 1 && (() => {
                const allCollapsed = categoryParties.every((p) => Boolean(collapsedPartyIds[p.id]));
                return (
                  <button
                    type="button"
                    onClick={() => setPartiesCollapsed(categoryParties, !allCollapsed)}
                    className="min-h-[36px] px-3 py-1 rounded-xl border border-slate-200/90 bg-white/80 hover:bg-white text-xs font-semibold text-slate-700 hover:text-[#3730A3] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                  >
                    {allCollapsed ? (
                      <>
                        <ChevronsUpDown aria-hidden="true" className="w-3.5 h-3.5" />
                        <span>Buka Semua</span>
                      </>
                    ) : (
                      <>
                        <ChevronsDownUp aria-hidden="true" className="w-3.5 h-3.5" />
                        <span>Tutup Semua</span>
                      </>
                    )}
                  </button>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {(error || actionError) && (
        <div
          role="alert"
          className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3.5 text-sm font-medium text-red-900 flex items-start gap-2.5"
        >
          <AlertCircle aria-hidden="true" className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
          <span>{actionError ?? error}</span>
        </div>
      )}

      {isLoading && parties.length === 0 ? (
        <div className="bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 px-5 py-12 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
          <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin text-slate-400" />
          <span>Memuat lineup...</span>
        </div>
      ) : trimmedQuery ? (
        searchResults.matchedParties.length === 0 ? (
          <div className="bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 px-5 py-10 text-center text-sm text-slate-500 space-y-3">
            <p>
              Tidak ada anggota atau party raid dengan nama &ldquo;{searchQuery.trim()}&rdquo; di
              lineup.
            </p>
            {unassignedMatches.length > 0 && (
              <div className="max-w-md mx-auto rounded-xl bg-slate-50/80 border border-slate-200 px-4 py-3 text-left space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">
                  Terdaftar di Daftar Anggota namun belum masuk party raid:
                </p>
                <ul className="space-y-1">
                  {unassignedMatches.map((member) => {
                    const jobMeta = getJobByName(member.job);
                    return (
                      <li
                        key={member.id}
                        style={{
                          backgroundColor: hexToRgba(jobMeta.color, 0.12),
                          borderLeft: `3px solid ${jobMeta.color}`,
                        }}
                        className="flex items-center justify-between gap-2 text-xs sm:text-sm rounded-lg px-2.5 py-1.5"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <JobIcon
                            job={jobMeta}
                            sizeClass="w-5 h-5"
                            roundedClass="rounded-md"
                            lazy
                            className="bg-white/90 p-0.5 shrink-0"
                          />
                          <span className="font-semibold text-slate-900 break-words truncate">
                            {member.nickname}
                          </span>
                        </span>
                        <span
                          style={{
                            backgroundColor: jobMeta.color,
                            color: jobMeta.textColor,
                          }}
                          className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap"
                        >
                          {jobMeta.name}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold text-[#3730A3] hover:bg-indigo-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
            >
              Reset pencarian
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {searchResults.matchedParties.map((party) => renderPartyCard(party, true))}
          </div>
        )
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeCategory}
            initial={{ opacity: 0, y: 8 }}
            animate={{
              opacity: 1,
              y: 0,
              transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
            }}
            exit={{
              opacity: 0,
              y: -4,
              transition: { duration: 0.12, ease: [0.4, 0, 1, 1] },
            }}
          >
            {categoryParties.length === 0 ? (
              <div className="bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 px-5 py-12 text-center text-sm text-slate-500">
                {isAdmin
                  ? `Belum ada party raid di kategori ${activeCategoryConfig.label}. Tambahkan nama party raid di atas untuk mulai menyusun ${SLOTS_PER_TEAM} anggota.`
                  : `Belum ada party raid di kategori ${activeCategoryConfig.label} yang disusun oleh Admin.`}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                {categoryParties.map((party) => renderPartyCard(party, false))}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      )}

      {isAdmin && pickerTarget && (
        <MemberPickerModal
          party={pickerTarget.party}
          slotNumber={pickerTarget.slotNumber}
          currentSlot={slotMap.get(`${pickerTarget.party.id}:${pickerTarget.slotNumber}`)}
          signups={signups}
          parties={parties}
          allSlots={partySlots}
          leaveBySignupId={leaveBySignupId}
          onClose={() => setPickerTarget(null)}
          onSaved={async () => {
            setPickerTarget(null);
            await onRefresh();
          }}
        />
      )}

      {isAdmin && renamingParty && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-0 sm:p-4"
            onClick={() => {
              if (!isRenaming) setRenamingParty(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="rename-lineup-party-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-3 mb-4">
                <div>
                  <h3 id="rename-lineup-party-title" className="text-lg font-bold text-slate-900">
                    Pengaturan Party Raid
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Kategori {getCategoryLabel(renamingParty.category)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRenamingParty(null)}
                  disabled={isRenaming}
                  aria-label="Tutup"
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-50"
                >
                  <X aria-hidden="true" className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleConfirmRename} noValidate className="space-y-4">
                <div>
                  <label
                    htmlFor="rename-lineup-party-input"
                    className="block text-sm font-semibold text-slate-800 mb-1.5"
                  >
                    Nama Party Raid
                  </label>
                  <input
                    id="rename-lineup-party-input"
                    type="text"
                    maxLength={32}
                    autoFocus
                    value={renameValue}
                    disabled={isRenaming}
                    onChange={(e) => {
                      setRenameValue(e.target.value);
                      if (renameError) setRenameError(null);
                    }}
                    onBlur={() => setRenameTouched(true)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                  />
                  {renameTouched && renameValidationError && (
                    <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                      {renameValidationError}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-800">
                      Jumlah Party (1–{MAX_PARTIES_PER_RAID})
                    </span>
                    <span className="text-xs font-medium text-slate-500 tabular-nums">
                      {editPartyCount} Party · {editPartyCount * SLOTS_PER_TEAM} slot
                    </span>
                  </div>
                  <div
                    role="radiogroup"
                    aria-label="Ubah jumlah party dalam party raid"
                    className="grid grid-cols-4 gap-1.5"
                  >
                    {partyCountOptions.map((count) => {
                      const isSelected = editPartyCount === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={isRenaming}
                          onClick={() => setEditPartyCount(count)}
                          className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs font-bold tabular-nums border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
                            isSelected
                              ? 'bg-[#3730A3] border-[#3730A3] text-white shadow-xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {count} Party
                        </button>
                      );
                    })}
                  </div>
                  {editPartyCount < normalizePartyCount(renamingParty.party_count) && (
                    <p className="text-xs text-amber-700">
                      Mengurangi jumlah party akan mengosongkan slot di atas Party {editPartyCount}.
                    </p>
                  )}
                </div>

                {renameError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5"
                  >
                    <AlertCircle aria-hidden="true" className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                    <span>{renameError}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setRenamingParty(null)}
                    disabled={isRenaming}
                    className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={Boolean(renameValidationError) || isRenaming}
                    className="min-h-[48px] px-4 py-3 rounded-xl text-sm font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:bg-slate-200 disabled:text-slate-500"
                  >
                    {isRenaming ? (
                      <>
                        <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <span>Simpan</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </ModalPortal>
      )}

      {isAdmin && deletingParty && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-0 sm:p-4"
            onClick={() => {
              if (!isDeletingParty) setDeletingParty(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-lineup-party-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h3 id="delete-lineup-party-title" className="text-lg font-bold text-slate-900">
                  Hapus Party Raid?
                </h3>
                <button
                  type="button"
                  onClick={() => setDeletingParty(null)}
                  disabled={isDeletingParty}
                  aria-label="Tutup"
                  className="min-h-[44px] min-w-[44px] -mr-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-50"
                >
                  <X aria-hidden="true" className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm sm:text-base text-slate-600">
                Party raid{' '}
                <span className="font-semibold text-slate-900 break-words">
                  {deletingParty.name}
                </span>{' '}
                ({getCategoryLabel(deletingParty.category)}) beserta seluruh susunan{' '}
                {normalizePartyCount(deletingParty.party_count)} party (
                {normalizePartyCount(deletingParty.party_count) * SLOTS_PER_TEAM} slot) anggotanya
                akan dihapus dari Lineup.
              </p>

              {deletePartyError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5"
                >
                  <AlertCircle aria-hidden="true" className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  <span>{deletePartyError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setDeletingParty(null)}
                  disabled={isDeletingParty}
                  className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteParty}
                  disabled={isDeletingParty}
                  className="min-h-[48px] px-4 py-3 rounded-xl text-sm font-semibold text-white bg-red-600 hover:bg-red-700 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 disabled:opacity-60"
                >
                  {isDeletingParty ? (
                    <>
                      <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                      <span>Menghapus...</span>
                    </>
                  ) : (
                    <span>Ya, Hapus</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {isAdmin && isPublishModalOpen && (
        <PublishLineupModal
          onClose={() => setIsPublishModalOpen(false)}
          onNotify={onNotify}
        />
      )}

      {screenshotParty && (
        <PartyScreenshotModal
          party={screenshotParty}
          partySlots={partySlots}
          signups={signups}
          leaveBySignupId={leaveBySignupId}
          guildLogoUrl={guildLogoUrl}
          onClose={() => setScreenshotParty(null)}
          onNotify={onNotify}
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
