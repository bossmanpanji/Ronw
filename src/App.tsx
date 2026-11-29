import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogOut, Shield, User, UserPlus, Users } from 'lucide-react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { AuthScreen } from './components/AuthScreen';
import { EventCountdown } from './components/EventCountdown';
import { GuildInfoCard } from './components/GuildInfoCard';
import { JobSummaryCard } from './components/JobSummaryCard';
import { LeaveRequestModal } from './components/LeaveRequestModal';
import { PartyTetapTab } from './components/PartyTetapTab';
import { RegistrationForm } from './components/RegistrationForm';
import { SignupList } from './components/SignupList';
import { TeamRosterTab } from './components/TeamRosterTab';
import { Toast, type ToastData } from './components/Toast';
import { getJobByName } from './constants/jobs';
import {
  cleanupExpiredGuildEventLeaves,
  fetchGuildEventLeaves,
  fetchGuildLeagueFixedParties,
  fetchGuildLeagueFixedPartySlots,
  fetchGuildLeagueRosterTitles,
  fetchGuildLeagueSignups,
  fetchGuildLeagueTeamSlots,
  fetchGuildLogo,
  logoutSession,
} from './lib/supabase';
import type {
  AuthSession,
  AuthUser,
  GuildEventLeave,
  GuildLeagueFixedParty,
  GuildLeagueFixedPartySlot,
  GuildLeagueRosterTitle,
  GuildLeagueSignup,
  GuildLeagueTeamSlot,
} from './types/signup';
import { getActiveGuildEvent } from './utils/guildEvents';

type ActiveTab = 'signup' | 'roster' | 'party';

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('signup');
  const [toast, setToast] = useState<ToastData | null>(null);

  const [signups, setSignups] = useState<GuildLeagueSignup[]>([]);
  const [isSignupsLoading, setIsSignupsLoading] = useState(false);
  const [signupsError, setSignupsError] = useState<string | null>(null);

  const [teamSlots, setTeamSlots] = useState<GuildLeagueTeamSlot[]>([]);
  const [isSlotsLoading, setIsSlotsLoading] = useState(true);
  const [slotsError, setSlotsError] = useState<string | null>(null);

  const [fixedParties, setFixedParties] = useState<GuildLeagueFixedParty[]>([]);
  const [fixedPartySlots, setFixedPartySlots] = useState<GuildLeagueFixedPartySlot[]>([]);
  const [isPartiesLoading, setIsPartiesLoading] = useState(true);
  const [partiesError, setPartiesError] = useState<string | null>(null);

  const [rosterTitles, setRosterTitles] = useState<GuildLeagueRosterTitle[]>([]);
  const [guildLogoUrl, setGuildLogoUrl] = useState<string | null>(() => {
    try {
      const saved = window.localStorage.getItem('javaglitch-guild-logo-v1');
      return saved && saved.startsWith('data:image/') ? saved : null;
    } catch {
      return null;
    }
  });

  const [currentEventKey, setCurrentEventKey] = useState<string>(
    () => getActiveGuildEvent().eventKey,
  );
  const currentEventKeyRef = useRef(currentEventKey);
  currentEventKeyRef.current = currentEventKey;

  const [eventLeaves, setEventLeaves] = useState<GuildEventLeave[]>([]);
  const [isLeaveModalOpen, setIsLeaveModalOpen] = useState(false);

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
    setSignupsError(null);
    setIsLeaveModalOpen(false);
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

  const loadTeamSlots = useCallback(async () => {
    setIsSlotsLoading(true);
    setSlotsError(null);
    try {
      const data = await fetchGuildLeagueTeamSlots();
      setTeamSlots(data);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Gagal memuat Lineup. Silakan coba muat ulang.';
      setSlotsError(message);
    } finally {
      setIsSlotsLoading(false);
    }
  }, []);

  const loadFixedParties = useCallback(async () => {
    setIsPartiesLoading(true);
    setPartiesError(null);
    try {
      const [partiesData, slotsData] = await Promise.all([
        fetchGuildLeagueFixedParties(),
        fetchGuildLeagueFixedPartySlots(),
      ]);
      setFixedParties(partiesData);
      setFixedPartySlots(slotsData);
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

  const loadRosterTitles = useCallback(async () => {
    try {
      const data = await fetchGuildLeagueRosterTitles();
      setRosterTitles(data);
    } catch {
      // Keep existing labels if custom titles fail to load silently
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

  const loadEventLeaves = useCallback(async (eventKey?: string) => {
    const targetKey = eventKey ?? currentEventKeyRef.current;
    try {
      const leaves = await fetchGuildEventLeaves(targetKey);
      setEventLeaves(leaves);
    } catch {
      // Keep existing leave state silently if fetch fails
    }
  }, []);

  const handleEventKeyChange = useCallback(
    (nextEventKey: string) => {
      if (nextEventKey === currentEventKeyRef.current) return;
      currentEventKeyRef.current = nextEventKey;
      setCurrentEventKey(nextEventKey);
      setEventLeaves([]);
      void cleanupExpiredGuildEventLeaves(nextEventKey).then(() =>
        loadEventLeaves(nextEventKey),
      );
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

  const activeEventInfo = useMemo(() => getActiveGuildEvent(), [currentEventKey]);

  const refreshAll = useCallback(
    async (tokenOverride?: string) => {
      await Promise.all([
        loadSignups(tokenOverride),
        loadTeamSlots(),
        loadFixedParties(),
        loadRosterTitles(),
        loadGuildLogo(),
        loadEventLeaves(),
      ]);
    },
    [
      loadSignups,
      loadTeamSlots,
      loadFixedParties,
      loadRosterTitles,
      loadGuildLogo,
      loadEventLeaves,
    ],
  );

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const tabs: { id: ActiveTab; label: string; count?: number; icon: typeof UserPlus }[] = [
    { id: 'signup', label: 'List Anggota', count: signups.length, icon: UserPlus },
    { id: 'roster', label: 'Lineup', icon: Users },
    { id: 'party', label: 'Party Tetap', count: fixedParties.length, icon: Shield },
  ];

  const currentUserJobMeta = session ? getJobByName(session.user.job) : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8">
          <header className="max-w-2xl mx-auto text-center space-y-1.5">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              Pendataan Guild League &amp; Polarity
            </h1>
            <p className="text-sm sm:text-base text-slate-600">
              {session
                ? isAdmin
                  ? 'Kelola daftar anggota, susunan team lineup, dan party tetap guild.'
                  : 'Lihat lineup guild, ajukan izin hadir, dan kelola profil akunmu di Daftar Anggota.'
                : 'Masuk atau daftar sebagai anggota untuk mengakses fitur guild.'}
            </p>
          </header>

          {session && currentUserJobMeta && (
            <section
              aria-label="Akun aktif"
              className="max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-xs px-4 py-3 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {session.user.nickname}
                </span>
                <span
                  style={{
                    backgroundColor: currentUserJobMeta.color,
                    color: currentUserJobMeta.textColor,
                  }}
                  className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0"
                >
                  {currentUserJobMeta.name}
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
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-red-50 hover:border-red-200 hover:text-red-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
              >
                <LogOut aria-hidden="true" className="w-4 h-4" />
                <span>Keluar</span>
              </button>
            </section>
          )}

          <GuildInfoCard
            logoUrl={guildLogoUrl}
            isAdmin={isAdmin}
            onLogoSaved={(nextLogoUrl) => setGuildLogoUrl(nextLogoUrl)}
            onNotify={showToast}
          />

          {!session ? (
            <AuthScreen
              onAuthenticated={(nextSession) => {
                setSession(nextSession);
                void refreshAll(nextSession.token);
              }}
              onNotify={showToast}
            />
          ) : (
            <>
              <EventCountdown
                signups={signups}
                leaves={eventLeaves}
                onOpenLeaveModal={() => setIsLeaveModalOpen(true)}
                onEventKeyChange={handleEventKeyChange}
              />

              <nav aria-label="Menu utama" className="max-w-2xl mx-auto">
                <div
                  role="tablist"
                  className="grid grid-cols-3 gap-1.5 sm:gap-2 p-1.5 sm:p-2 bg-white rounded-2xl border-2 border-slate-200 shadow-sm"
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
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative min-h-[48px] sm:min-h-[52px] px-2 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-base font-bold whitespace-nowrap transition-colors duration-150 flex items-center justify-center gap-1 sm:gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 ${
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
                        <span className="relative z-10 flex items-center justify-center gap-1 sm:gap-2 min-w-0">
                          <Icon aria-hidden="true" className="hidden sm:block w-5 h-5 shrink-0" />
                          <span className="truncate">{tab.label}</span>
                          {tab.count !== undefined && (
                            <span
                              className={`text-[11px] sm:text-sm font-bold tabular-nums shrink-0 ${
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

                      <JobSummaryCard signups={signups} isLoading={isSignupsLoading} />

                      <SignupList
                        currentUser={session.user}
                        sessionToken={session.token}
                        signups={signups}
                        leaveBySignupId={leaveBySignupId}
                        isLoading={isSignupsLoading}
                        error={signupsError}
                        onRefresh={() => refreshAll()}
                        onCurrentUserUpdated={handleCurrentUserUpdated}
                      />
                    </div>
                  ) : activeTab === 'roster' ? (
                    <TeamRosterTab
                      isAdmin={isAdmin}
                      signups={signups}
                      teamSlots={teamSlots}
                      rosterTitles={rosterTitles}
                      leaveBySignupId={leaveBySignupId}
                      isLoading={isSignupsLoading || isSlotsLoading}
                      error={slotsError ?? signupsError}
                      onRefresh={() => refreshAll()}
                      onNotify={showToast}
                    />
                  ) : (
                    <PartyTetapTab
                      isAdmin={isAdmin}
                      signups={signups}
                      parties={fixedParties}
                      partySlots={fixedPartySlots}
                      leaveBySignupId={leaveBySignupId}
                      isLoading={isSignupsLoading || isPartiesLoading}
                      error={partiesError ?? signupsError}
                      onRefresh={() => refreshAll()}
                      onNotify={showToast}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </>
          )}
        </main>

        {session && isLeaveModalOpen && (
          <LeaveRequestModal
            eventKey={currentEventKey}
            eventName={activeEventInfo.event.name}
            eventDateLabel={activeEventInfo.dateLabelWib}
            isAdmin={isAdmin}
            currentUser={session.user}
            signups={signups}
            leaveBySignupId={leaveBySignupId}
            onClose={() => setIsLeaveModalOpen(false)}
            onSaved={() => loadEventLeaves(currentEventKey)}
            onNotify={showToast}
          />
        )}

        <Toast toast={toast} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
}
