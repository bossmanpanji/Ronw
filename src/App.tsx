import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Shield, UserPlus, Users } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { AccountStatusCard, type UserLineupPosition } from './components/AccountStatusCard';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import { AuthScreen } from './components/AuthScreen';
import { EditMemberModal } from './components/EditMemberModal';
import { EventCountdown } from './components/EventCountdown';
import { GuildInfoCard } from './components/GuildInfoCard';
import { JobSummaryCard } from './components/JobSummaryCard';
import { LeaveRequestModal } from './components/LeaveRequestModal';
import { MessagesTab, type MessageRealtimeSignal } from './components/MessagesTab';
import { PartyTetapTab } from './components/PartyTetapTab';
import { RegistrationForm } from './components/RegistrationForm';
import { SignupList } from './components/SignupList';
import { TeamRosterTab } from './components/TeamRosterTab';
import { Toast, type ToastData } from './components/Toast';
import {
  getCategoryLabel,
  LINEUP_CATEGORIES,
  type LineupCategoryId,
} from './constants/teams';
import {
  cleanupExpiredGuildEventLeaves,
  deleteGuildEventLeave,
  fetchFixedPartyOrder,
  fetchGuildAnnouncement,
  fetchGuildEventLeaves,
  fetchGuildInbox,
  fetchGuildLeagueFixedParties,
  fetchGuildLeagueFixedPartySlots,
  fetchGuildLeagueSignups,
  fetchGuildLineupParties,
  fetchGuildLineupPartyOrders,
  fetchGuildLineupPartySlots,
  fetchGuildLogo,
  fetchMemberOrder,
  logoutSession,
  restoreAuthSession,
  subscribeToPlayerMessages,
} from './lib/supabase';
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
} from './types/signup';
import {
  getUpcomingGuildEvents,
  MAX_UPCOMING_EVENT_CARDS,
  type ActiveGuildEventState,
} from './utils/guildEvents';
import { isSafeDisplayImageUrl } from './utils/image';
import { sortBySavedOrder } from './utils/order';

type ActiveTab = 'signup' | 'roster' | 'party' | 'messages';

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isRestoringSession, setIsRestoringSession] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('signup');
  const [toast, setToast] = useState<ToastData | null>(null);

  const [signups, setSignups] = useState<GuildLeagueSignup[]>([]);
  const [memberOrder, setMemberOrder] = useState<string[]>([]);
  const [isSignupsLoading, setIsSignupsLoading] = useState(false);
  const [signupsError, setSignupsError] = useState<string | null>(null);

  const [lineupParties, setLineupParties] = useState<GuildLineupParty[]>([]);
  const [lineupPartySlots, setLineupPartySlots] = useState<GuildLineupPartySlot[]>([]);
  const [lineupPartyOrders, setLineupPartyOrders] = useState<Record<string, string[]>>({});
  const [isLineupLoading, setIsLineupLoading] = useState(true);
  const [lineupError, setLineupError] = useState<string | null>(null);

  const [fixedParties, setFixedParties] = useState<GuildLeagueFixedParty[]>([]);
  const [fixedPartySlots, setFixedPartySlots] = useState<GuildLeagueFixedPartySlot[]>([]);
  const [fixedPartyOrder, setFixedPartyOrder] = useState<string[]>([]);
  const [isPartiesLoading, setIsPartiesLoading] = useState(true);
  const [partiesError, setPartiesError] = useState<string | null>(null);

  const [guildLogoUrl, setGuildLogoUrl] = useState<string | null>(() => {
    try {
      const saved = window.localStorage.getItem('javaglitch-guild-logo-v1');
      return isSafeDisplayImageUrl(saved) ? saved : null;
    } catch {
      return null;
    }
  });

  const [selectedEventState, setSelectedEventState] = useState<ActiveGuildEventState>(
    () => getUpcomingGuildEvents(Date.now(), MAX_UPCOMING_EVENT_CARDS)[0],
  );
  const upcomingEventKeysRef = useRef<string[]>(
    getUpcomingGuildEvents(Date.now(), MAX_UPCOMING_EVENT_CARDS).map((item) => item.eventKey),
  );
  const currentEventKey = selectedEventState.eventKey;

  const [announcement, setAnnouncement] = useState<GuildAnnouncement | null>(null);
  const [eventLeaves, setEventLeaves] = useState<GuildEventLeave[]>([]);
  const [leaveModalEventState, setLeaveModalEventState] = useState<ActiveGuildEventState | null>(
    null,
  );
  const [isCancellingLeave, setIsCancellingLeave] = useState(false);
  const [isEditingSelf, setIsEditingSelf] = useState(false);

  const [messageInbox, setMessageInbox] = useState<GuildInboxSummary[]>([]);
  const [isInboxLoading, setIsInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);
  const [selectedChatPartnerId, setSelectedChatPartnerId] = useState<string | null>(null);
  const [realtimeMessageSignal, setRealtimeMessageSignal] =
    useState<MessageRealtimeSignal | null>(null);

  const activeTabRef = useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;
  const lastMainTabRef = useRef<'signup' | 'roster' | 'party'>('signup');
  const tabContentRef = useRef<HTMLDivElement | null>(null);
  const selectedPartnerRef = useRef<string | null>(selectedChatPartnerId);
  selectedPartnerRef.current = selectedChatPartnerId;
  const signupsRef = useRef<GuildLeagueSignup[]>(signups);
  signupsRef.current = signups;

  const isAdmin = session?.user.role === 'admin';

  const showToast = useCallback((nextToast: Omit<ToastData, 'id'>) => {
    setToast({
      id: Date.now(),
      ...nextToast,
    });
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const handleLogout = useCallback(() => {
    const token = session?.token;
    setSession(null);
    setSignups([]);
    setMemberOrder([]);
    setSignupsError(null);
    setLeaveModalEventState(null);
    setIsEditingSelf(false);
    setMessageInbox([]);
    setInboxError(null);
    setSelectedChatPartnerId(null);
    setRealtimeMessageSignal(null);
    setActiveTab('signup');
    if (token) {
      void logoutSession(token);
    }
    showToast({
      type: 'success',
      title: 'Berhasil keluar',
      message: 'Kamu telah keluar dari akun.',
    });
  }, [session?.token, showToast]);

  const handleCurrentUserUpdated = useCallback((nextUser: AuthUser) => {
    setSession((prev) => (prev ? { ...prev, user: nextUser } : prev));
  }, []);

  const loadSignups = useCallback(
    async (tokenOverride?: string) => {
      const activeToken = tokenOverride ?? session?.token;
      if (!activeToken) {
        setSignups([]);
        setIsSignupsLoading(false);
        return;
      }

      setIsSignupsLoading(true);
      setSignupsError(null);
      try {
        const data = await fetchGuildLeagueSignups(activeToken);
        setSignups(data);
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Gagal memuat Daftar Anggota. Silakan coba muat ulang.';
        if (message.includes('Sesi login kamu sudah berakhir')) {
          setSession(null);
          setSignups([]);
          void logoutSession(activeToken);
          showToast({
            type: 'error',
            title: 'Sesi berakhir',
            message,
          });
          return;
        }
        setSignupsError(message);
      } finally {
        setIsSignupsLoading(false);
      }
    },
    [session?.token, showToast],
  );

  const loadMemberOrder = useCallback(async () => {
    try {
      const order = await fetchMemberOrder();
      setMemberOrder(order);
    } catch {
      // Keep existing member order silently if fetch fails
    }
  }, []);

  const loadLineupParties = useCallback(async () => {
    setIsLineupLoading(true);
    setLineupError(null);
    try {
      const [partiesData, slotsData, ordersData] = await Promise.all([
        fetchGuildLineupParties(),
        fetchGuildLineupPartySlots(),
        fetchGuildLineupPartyOrders().catch(() => ({})),
      ]);
      setLineupParties(partiesData);
      setLineupPartySlots(slotsData);
      setLineupPartyOrders(ordersData);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal memuat Lineup. Silakan coba muat ulang.';
      setLineupError(message);
    } finally {
      setIsLineupLoading(false);
    }
  }, []);

  const loadFixedParties = useCallback(async () => {
    setIsPartiesLoading(true);
    setPartiesError(null);
    try {
      const [partiesData, slotsData, orderData] = await Promise.all([
        fetchGuildLeagueFixedParties(),
        fetchGuildLeagueFixedPartySlots(),
        fetchFixedPartyOrder().catch(() => []),
      ]);
      setFixedParties(partiesData);
      setFixedPartySlots(slotsData);
      setFixedPartyOrder(orderData);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal memuat daftar party tetap. Silakan coba muat ulang.';
      setPartiesError(message);
    } finally {
      setIsPartiesLoading(false);
    }
  }, []);

  const loadGuildLogo = useCallback(async () => {
    try {
      const remoteLogo = await fetchGuildLogo();
      if (remoteLogo) {
        setGuildLogoUrl(remoteLogo);
        try {
          window.localStorage.setItem('javaglitch-guild-logo-v1', remoteLogo);
        } catch {
          // Ignore local cache quota issues
        }
      }
    } catch {
      // Keep cached/default logo silently if fetch fails
    }
  }, []);

  const loadEventLeaves = useCallback(async (eventKeys?: string[]) => {
    const targetKeys = eventKeys ?? upcomingEventKeysRef.current;
    try {
      const leaves = await fetchGuildEventLeaves(targetKeys);
      setEventLeaves(leaves);
    } catch {
      // Keep existing leave state silently if fetch fails
    }
  }, []);

  const loadAnnouncement = useCallback(async () => {
    try {
      const remote = await fetchGuildAnnouncement();
      setAnnouncement(remote);
    } catch {
      // Keep existing announcement silently if fetch fails
    }
  }, []);

  const handleActiveEventChange = useCallback(
    (nextSelectedEvent: ActiveGuildEventState, nextUpcomingKeys: string[]) => {
      setSelectedEventState((prev) =>
        prev.eventKey === nextSelectedEvent.eventKey && prev.status === nextSelectedEvent.status
          ? prev
          : nextSelectedEvent,
      );

      const prevSignature = upcomingEventKeysRef.current.join('|');
      const nextSignature = nextUpcomingKeys.join('|');
      if (prevSignature !== nextSignature) {
        upcomingEventKeysRef.current = nextUpcomingKeys;
        void cleanupExpiredGuildEventLeaves(nextUpcomingKeys).then(() =>
          loadEventLeaves(nextUpcomingKeys),
        );
      }
    },
    [loadEventLeaves],
  );

  const leaveBySignupId = useMemo(() => {
    const map = new Map<string, GuildEventLeave>();
    for (const leave of eventLeaves) {
      if (leave.event_key === currentEventKey) {
        map.set(leave.signup_id, leave);
      }
    }
    return map;
  }, [eventLeaves, currentEventKey]);

  const orderedSignups = useMemo(
    () => sortBySavedOrder(signups, memberOrder),
    [signups, memberOrder],
  );

  const orderedLineupParties = useMemo(() => {
    const byCategory = new Map<string, GuildLineupParty[]>();
    for (const party of lineupParties) {
      const list = byCategory.get(party.category) ?? [];
      list.push(party);
      byCategory.set(party.category, list);
    }
    const result: GuildLineupParty[] = [];
    for (const cat of LINEUP_CATEGORIES) {
      const list = byCategory.get(cat.id) ?? [];
      const saved = lineupPartyOrders[cat.id] ?? [];
      result.push(...sortBySavedOrder(list, saved));
    }
    return result;
  }, [lineupParties, lineupPartyOrders]);

  const orderedFixedParties = useMemo(
    () => sortBySavedOrder(fixedParties, fixedPartyOrder),
    [fixedParties, fixedPartyOrder],
  );

  const currentUserLeave = session ? leaveBySignupId.get(session.user.id) : undefined;
  const hasCurrentUserLeave = Boolean(currentUserLeave);

  const leaveModalBySignupId = useMemo(() => {
    if (!leaveModalEventState) return leaveBySignupId;
    const map = new Map<string, GuildEventLeave>();
    for (const leave of eventLeaves) {
      if (leave.event_key === leaveModalEventState.eventKey) {
        map.set(leave.signup_id, leave);
      }
    }
    return map;
  }, [leaveModalEventState, eventLeaves, leaveBySignupId]);

  const userLineupPositions = useMemo<UserLineupPosition[]>(() => {
    if (!session) return [];
    const partyMap = new Map<string, GuildLineupParty>();
    for (const party of lineupParties) {
      partyMap.set(party.id, party);
    }

    const categoryOrder = new Map<string, number>();
    LINEUP_CATEGORIES.forEach((cat, idx) => {
      categoryOrder.set(cat.id, idx);
    });

    const positions: UserLineupPosition[] = [];
    for (const slot of lineupPartySlots) {
      if (slot.signup_id !== session.user.id) continue;
      const party = partyMap.get(slot.party_id);
      if (!party) continue;
      positions.push({
        slotKey: slot.slot_key,
        category: party.category,
        categoryLabel: getCategoryLabel(party.category),
        partyName: party.name,
        partyCount: party.party_count,
        slotNumber: slot.slot_number,
      });
    }

    positions.sort((a, b) => {
      const catDiff = (categoryOrder.get(a.category) ?? 99) - (categoryOrder.get(b.category) ?? 99);
      if (catDiff !== 0) return catDiff;
      const nameDiff = a.partyName.localeCompare(b.partyName);
      if (nameDiff !== 0) return nameDiff;
      return a.slotNumber - b.slotNumber;
    });

    return positions;
  }, [session, lineupParties, lineupPartySlots]);

  const selfMemberRecord = useMemo<GuildLeagueSignup | null>(() => {
    if (!session) return null;
    const found = signups.find((member) => member.id === session.user.id);
    if (found) return found;
    return {
      id: session.user.id,
      nickname: session.user.nickname,
      nickname_key: session.user.nickname.trim().toLowerCase(),
      job: session.user.job,
      field: 'main',
      role: session.user.role,
      created_at: '',
    };
  }, [session, signups]);

  const handleCancelOwnLeave = useCallback(
    async (targetEvent?: ActiveGuildEventState) => {
      if (!session) return;
      const target = targetEvent ?? selectedEventState;
      setIsCancellingLeave(true);
      try {
        await deleteGuildEventLeave(target.eventKey, session.user.id);
        await loadEventLeaves(upcomingEventKeysRef.current);
        showToast({
          type: 'success',
          title: 'Izin hadir dibatalkan',
          message: `Status izin ${session.user.nickname} untuk ${target.event.name} telah dibatalkan.`,
        });
      } catch (error) {
        showToast({
          type: 'error',
          title: 'Gagal membatalkan izin',
          message:
            error instanceof Error
              ? error.message
              : 'Terjadi kesalahan saat membatalkan izin hadir.',
        });
      } finally {
        setIsCancellingLeave(false);
      }
    },
    [session, selectedEventState, loadEventLeaves, showToast],
  );

  const loadMessageInbox = useCallback(
    async (options?: { tokenOverride?: string; silentIfNotSetup?: boolean }) => {
      const activeToken = options?.tokenOverride ?? session?.token;
      if (!activeToken) {
        setMessageInbox([]);
        setInboxError(null);
        setIsInboxLoading(false);
        return;
      }

      setIsInboxLoading(true);
      setInboxError(null);
      try {
        const rows = await fetchGuildInbox(activeToken, {
          silentIfNotSetup: options?.silentIfNotSetup,
        });
        setMessageInbox(rows);
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal memuat daftar pesan. Silakan coba muat ulang.';
        setInboxError(msg);
      } finally {
        setIsInboxLoading(false);
      }
    },
    [session?.token],
  );

  const handleInboxMarkedRead = useCallback((partnerId: string) => {
    setMessageInbox((prev) =>
      prev.map((item) =>
        item.partner_id === partnerId ? { ...item, unread_count: 0 } : item,
      ),
    );
  }, []);

  const handleInboxUpdatedFromSend = useCallback((message: GuildPlayerMessage) => {
    setMessageInbox((prev) => {
      const next = prev.filter((item) => item.partner_id !== message.recipient_id);
      return [
        {
          partner_id: message.recipient_id,
          last_message_id: message.id,
          last_sender_id: message.sender_id,
          last_body: message.body,
          last_created_at: message.created_at,
          unread_count: 0,
        },
        ...next,
      ];
    });
  }, []);

  const totalUnreadMessages = useMemo(
    () => messageInbox.reduce((sum, item) => sum + Math.max(0, item.unread_count), 0),
    [messageInbox],
  );

  useEffect(() => {
    const userId = session?.user.id;
    const token = session?.token;
    if (!userId || !token) return;

    const unsubscribe = subscribeToPlayerMessages(userId, {
      onNewMessage: (payload) => {
        void loadMessageInbox({ tokenOverride: token, silentIfNotSetup: true });
        if (payload.sender_id) {
          setRealtimeMessageSignal({
            type: 'new',
            partnerId: payload.sender_id,
            nonce: Date.now(),
          });

          const isViewingSameThread =
            activeTabRef.current === 'messages' &&
            selectedPartnerRef.current === payload.sender_id;
          if (!isViewingSameThread) {
            const sender = signupsRef.current.find((m) => m.id === payload.sender_id);
            showToast({
              type: 'success',
              title: 'Pesan baru masuk',
              message: sender
                ? `${sender.nickname} mengirim pesan baru untukmu.`
                : 'Kamu menerima pesan baru dari anggota guild.',
            });
          }
        }
      },
      onMessagesRead: (payload) => {
        if (payload.reader_id) {
          setRealtimeMessageSignal({
            type: 'read',
            partnerId: payload.reader_id,
            nonce: Date.now(),
          });
        }
      },
    });

    function handleVisibilityOrFocus() {
      if (document.visibilityState === 'visible') {
        void loadMessageInbox({ tokenOverride: token, silentIfNotSetup: true });
        if (activeTabRef.current === 'messages' && selectedPartnerRef.current) {
          setRealtimeMessageSignal({
            type: 'new',
            partnerId: selectedPartnerRef.current,
            nonce: Date.now(),
          });
        }
      }
    }

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [session?.user.id, session?.token, loadMessageInbox, showToast]);

  const refreshAll = useCallback(
    async (tokenOverride?: string) => {
      await Promise.all([
        loadSignups(tokenOverride),
        loadMemberOrder(),
        loadLineupParties(),
        loadFixedParties(),
        loadGuildLogo(),
        loadEventLeaves(),
        loadAnnouncement(),
        loadMessageInbox({ tokenOverride, silentIfNotSetup: true }),
      ]);
    },
    [
      loadSignups,
      loadMemberOrder,
      loadLineupParties,
      loadFixedParties,
      loadGuildLogo,
      loadEventLeaves,
      loadAnnouncement,
      loadMessageInbox,
    ],
  );

  useEffect(() => {
    let cancelled = false;
    async function restoreSession() {
      try {
        const restored = await restoreAuthSession();
        if (!cancelled && restored) {
          setSession(restored);
        }
      } finally {
        if (!cancelled) {
          setIsRestoringSession(false);
        }
      }
    }
    void restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const tabs: {
    id: 'signup' | 'roster' | 'party';
    label: string;
    count?: number;
    icon: typeof UserPlus;
  }[] = [
    { id: 'signup', label: 'List Anggota', count: orderedSignups.length, icon: UserPlus },
    { id: 'roster', label: 'Lineup', icon: Users },
    { id: 'party', label: 'Party Tetap', count: orderedFixedParties.length, icon: Shield },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-gradient-to-br from-indigo-50/80 via-slate-50 to-purple-50/70 text-slate-900">
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden"
        >
          <div className="absolute -top-28 -left-24 h-96 w-96 rounded-full bg-indigo-300/25 blur-3xl" />
          <div className="absolute top-1/4 -right-24 h-80 w-80 rounded-full bg-violet-300/25 blur-3xl" />
          <div className="absolute -bottom-24 left-1/3 h-96 w-96 rounded-full bg-sky-200/30 blur-3xl" />
        </div>
        <main
          aria-hidden={!session}
          className={`relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8 transition-all duration-300 ${
            !session ? 'blur-[6px] opacity-80 pointer-events-none select-none' : ''
          }`}
        >
          <header className="max-w-2xl mx-auto text-center space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              RONW GUILD MANAGER
            </h1>
            <p className="text-sm sm:text-base text-slate-600">
              {session
                ? isAdmin
                  ? 'Kelola daftar anggota, susunan team lineup, dan party tetap guild.'
                  : 'Lihat lineup guild, ajukan izin hadir, dan kelola profil akunmu di Daftar Anggota.'
                : 'Masuk atau daftar sebagai anggota untuk mengakses fitur guild.'}
            </p>
          </header>

          <GuildInfoCard
            logoUrl={guildLogoUrl}
            isAdmin={isAdmin}
            onLogoSaved={(nextLogoUrl) => setGuildLogoUrl(nextLogoUrl)}
            onNotify={showToast}
          />

          {session && (
            <AnnouncementBanner
              announcement={announcement}
              isAdmin={isAdmin}
              adminNickname={session.user.nickname}
              onAnnouncementChanged={setAnnouncement}
              onNotify={showToast}
            />
          )}

          <EventCountdown
            currentUserId={session?.user.id}
            signups={orderedSignups}
            leaves={eventLeaves}
            isCancellingLeave={isCancellingLeave}
            onOpenLeaveModal={(eventState) => setLeaveModalEventState(eventState)}
            onCancelOwnLeave={(eventState) => void handleCancelOwnLeave(eventState)}
            onActiveEventChange={handleActiveEventChange}
          />

          {session && (
            <AccountStatusCard
              user={session.user}
              lineupPositions={userLineupPositions}
              hasCurrentUserLeave={hasCurrentUserLeave}
              leaveMessage={currentUserLeave?.message ?? null}
              unreadMessagesCount={totalUnreadMessages}
              isMessagesActive={activeTab === 'messages'}
              onOpenMessages={() => {
                if (activeTab === 'messages') {
                  setActiveTab(lastMainTabRef.current);
                  return;
                }
                setActiveTab('messages');
                void loadMessageInbox();
                requestAnimationFrame(() => {
                  tabContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                });
              }}
              onEdit={() => setIsEditingSelf(true)}
              onLogout={handleLogout}
            />
          )}

          <nav aria-label="Menu utama" className="max-w-2xl mx-auto">
            <div
              role="tablist"
              className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 sm:p-2 bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 shadow-[0_8px_28px_rgb(15,23,42,0.06)]"
            >
              {tabs.map((tab) => {
                const isSelected = activeTab === tab.id;
                const Icon = tab.icon;

                return (
                  <motion.button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    whileHover={{ scale: isSelected ? 1 : 1.02 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      lastMainTabRef.current = tab.id;
                      setActiveTab(tab.id);
                    }}
                    className={`relative min-h-[48px] sm:min-h-[52px] px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm md:text-base font-bold whitespace-nowrap transition-colors duration-150 flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 ${
                      isSelected
                        ? 'text-white'
                        : 'text-slate-700 hover:text-[#3730A3] hover:bg-slate-50'
                    }`}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId="active-main-tab-bg"
                        transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-xl bg-[#3730A3] shadow-md shadow-indigo-950/20"
                      />
                    )}
                    <span className="relative z-10 flex items-center justify-center gap-1.5 min-w-0">
                      <Icon aria-hidden="true" className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                      <span className="truncate">{tab.label}</span>
                      {tab.count !== undefined && (
                        <span
                          className={`text-[11px] sm:text-xs font-bold tabular-nums shrink-0 ${
                            isSelected ? 'text-indigo-100' : 'text-slate-500'
                          }`}
                        >
                          ({tab.count})
                        </span>
                      )}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </nav>

          {!session ? (
            <div className="max-w-2xl mx-auto space-y-6">
              <JobSummaryCard signups={[]} isLoading={false} />
            </div>
          ) : (
            <div ref={tabContentRef}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                  }}
                  exit={{
                    opacity: 0,
                    y: -6,
                    transition: { duration: 0.15, ease: [0.4, 0, 1, 1] },
                  }}
                >
                  {activeTab === 'signup' ? (
                    <div className="max-w-2xl mx-auto space-y-8 sm:space-y-10">
                      {isAdmin && (
                        <RegistrationForm
                          sessionToken={session.token}
                          onSuccess={() => refreshAll()}
                          onNotify={showToast}
                        />
                      )}

                      <JobSummaryCard signups={orderedSignups} isLoading={isSignupsLoading} />

                      <SignupList
                        currentUser={session.user}
                        sessionToken={session.token}
                        signups={orderedSignups}
                        leaveBySignupId={leaveBySignupId}
                        isLoading={isSignupsLoading}
                        error={signupsError}
                        onRefresh={() => refreshAll()}
                        onOrderChanged={(orderedIds) => setMemberOrder(orderedIds)}
                        onCurrentUserUpdated={handleCurrentUserUpdated}
                        onStartChat={(member) => {
                          setSelectedChatPartnerId(member.id);
                          setActiveTab('messages');
                          void loadMessageInbox();
                          requestAnimationFrame(() => {
                            tabContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          });
                        }}
                        onNotify={showToast}
                      />
                    </div>
                ) : activeTab === 'roster' ? (
                  <TeamRosterTab
                    isAdmin={isAdmin}
                    signups={orderedSignups}
                    parties={orderedLineupParties}
                    partySlots={lineupPartySlots}
                    leaveBySignupId={leaveBySignupId}
                    guildLogoUrl={guildLogoUrl}
                    isLoading={isSignupsLoading || isLineupLoading}
                    error={lineupError ?? signupsError}
                    onRefresh={() => refreshAll()}
                    onPartyOrderChanged={(category: LineupCategoryId, orderedPartyIds: string[]) =>
                      setLineupPartyOrders((prev) => ({
                        ...prev,
                        [category]: orderedPartyIds,
                      }))
                    }
                    onNotify={showToast}
                  />
                ) : activeTab === 'party' ? (
                  <PartyTetapTab
                    isAdmin={isAdmin}
                    signups={orderedSignups}
                    parties={orderedFixedParties}
                    partySlots={fixedPartySlots}
                    leaveBySignupId={leaveBySignupId}
                    isLoading={isSignupsLoading || isPartiesLoading}
                    error={partiesError ?? signupsError}
                    onRefresh={() => refreshAll()}
                    onPartyOrderChanged={(orderedPartyIds: string[]) =>
                      setFixedPartyOrder(orderedPartyIds)
                    }
                    onNotify={showToast}
                  />
                ) : (
                  <MessagesTab
                    currentUser={session.user}
                    sessionToken={session.token}
                    signups={orderedSignups}
                    inbox={messageInbox}
                    isInboxLoading={isInboxLoading}
                    inboxError={inboxError}
                    selectedPartnerId={selectedChatPartnerId}
                    realtimeSignal={realtimeMessageSignal}
                    onSelectPartner={setSelectedChatPartnerId}
                    onRefreshInbox={() => loadMessageInbox()}
                    onInboxMarkedRead={handleInboxMarkedRead}
                    onInboxUpdatedFromSend={handleInboxUpdatedFromSend}
                    onNotify={showToast}
                  />
                )}
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </main>

        {!session && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              isRestoringSession ? 'Memeriksa sesi akun' : 'Masuk atau Daftar Anggota'
            }
            className="fixed inset-0 z-40 overflow-y-auto bg-slate-900/35 backdrop-blur-md p-4 sm:p-6 flex"
          >
            <div className="m-auto w-full max-w-lg">
              {isRestoringSession ? (
                <div className="max-w-sm mx-auto bg-white/80 backdrop-blur-2xl rounded-2xl border border-white/75 ring-1 ring-slate-900/5 shadow-[0_24px_60px_rgba(15,23,42,0.18)] p-6 flex items-center justify-center gap-3 text-sm font-semibold text-slate-700">
                  <Loader2
                    aria-hidden="true"
                    className="w-5 h-5 animate-spin text-[#3730A3] shrink-0"
                  />
                  <span>Memeriksa sesi login...</span>
                </div>
              ) : (
                <AuthScreen
                  onAuthenticated={(nextSession) => {
                    setSession(nextSession);
                    void refreshAll(nextSession.token);
                  }}
                  onNotify={showToast}
                />
              )}
            </div>
          </div>
        )}

        {session && leaveModalEventState && (
          <LeaveRequestModal
            eventKey={leaveModalEventState.eventKey}
            eventName={leaveModalEventState.event.name}
            eventDateLabel={leaveModalEventState.dateLabelWib}
            isAdmin={isAdmin}
            currentUser={session.user}
            signups={orderedSignups}
            leaveBySignupId={leaveModalBySignupId}
            onClose={() => setLeaveModalEventState(null)}
            onSaved={() => loadEventLeaves(upcomingEventKeysRef.current)}
            onNotify={showToast}
          />
        )}

        {session && isEditingSelf && selfMemberRecord && (
          <EditMemberModal
            sessionToken={session.token}
            isAdmin={isAdmin}
            isSelf={true}
            member={selfMemberRecord}
            onClose={() => setIsEditingSelf(false)}
            onSaved={async (updatedUser) => {
              handleCurrentUserUpdated(updatedUser);
              setIsEditingSelf(false);
              showToast({
                type: 'success',
                title: 'Akun diperbarui',
                message: `Data akun ${updatedUser.nickname} berhasil disimpan.`,
              });
              await refreshAll();
            }}
          />
        )}

        <Toast toast={toast} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
}
