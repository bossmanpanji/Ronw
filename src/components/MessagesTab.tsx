import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCheck,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
} from 'lucide-react';
import { getJobByName } from '../constants/jobs';
import {
  fetchGuildConversationMessages,
  markGuildConversationRead,
  MAX_PLAYER_MESSAGE_LENGTH,
  sendGuildPlayerMessage,
} from '../lib/supabase';
import type {
  AuthUser,
  GuildInboxSummary,
  GuildLeagueSignup,
  GuildPlayerMessage,
} from '../types/signup';
import { FeatureHelpButton } from './FeatureHelpButton';
import { JobIcon } from './JobIcon';
import type { ToastData } from './Toast';

export interface MessageRealtimeSignal {
  type: 'new' | 'read';
  partnerId?: string;
  nonce: number;
}

interface MessagesTabProps {
  currentUser: AuthUser;
  sessionToken: string;
  signups: GuildLeagueSignup[];
  inbox: GuildInboxSummary[];
  isInboxLoading: boolean;
  inboxError: string | null;
  selectedPartnerId: string | null;
  realtimeSignal: MessageRealtimeSignal | null;
  onSelectPartner: (partnerId: string | null) => void;
  onRefreshInbox: () => Promise<void> | void;
  onInboxMarkedRead: (partnerId: string) => void;
  onInboxUpdatedFromSend: (message: GuildPlayerMessage) => void;
  onNotify: (toast: Omit<ToastData, 'id'>) => void;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  try {
    const now = new Date();
    const sameDay =
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(date) ===
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(now);

    if (sameDay) {
      return new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date);
    }

    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    return '';
  }
}

export function MessagesTab({
  currentUser,
  sessionToken,
  signups,
  inbox,
  isInboxLoading,
  inboxError,
  selectedPartnerId,
  realtimeSignal,
  onSelectPartner,
  onRefreshInbox,
  onInboxMarkedRead,
  onInboxUpdatedFromSend,
  onNotify,
}: MessagesTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [messages, setMessages] = useState<GuildPlayerMessage[]>([]);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);

  const threadEndRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const activePartnerRef = useRef<string | null>(selectedPartnerId);
  activePartnerRef.current = selectedPartnerId;

  const otherMembers = useMemo(
    () => signups.filter((member) => member.id !== currentUser.id),
    [signups, currentUser.id],
  );

  const memberById = useMemo(() => {
    const map = new Map<string, GuildLeagueSignup>();
    for (const member of otherMembers) {
      map.set(member.id, member);
    }
    return map;
  }, [otherMembers]);

  const inboxByPartnerId = useMemo(() => {
    const map = new Map<string, GuildInboxSummary>();
    for (const item of inbox) {
      map.set(item.partner_id, item);
    }
    return map;
  }, [inbox]);

  const selectedPartner = selectedPartnerId ? memberById.get(selectedPartnerId) ?? null : null;

  const { conversationMembers, directoryMembers } = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matchesSearch = (member: GuildLeagueSignup) => {
      if (!query) return true;
      return (
        member.nickname.toLowerCase().includes(query) ||
        member.job.toLowerCase().includes(query)
      );
    };

    const withHistory: { member: GuildLeagueSignup; summary: GuildInboxSummary }[] = [];
    const withoutHistory: GuildLeagueSignup[] = [];

    for (const item of inbox) {
      const member = memberById.get(item.partner_id);
      if (member && matchesSearch(member)) {
        withHistory.push({ member, summary: item });
      }
    }

    withHistory.sort(
      (a, b) =>
        new Date(b.summary.last_created_at).getTime() -
        new Date(a.summary.last_created_at).getTime(),
    );

    for (const member of otherMembers) {
      if (!inboxByPartnerId.has(member.id) && matchesSearch(member)) {
        withoutHistory.push(member);
      }
    }

    return {
      conversationMembers: withHistory,
      directoryMembers: withoutHistory,
    };
  }, [searchQuery, inbox, memberById, otherMembers, inboxByPartnerId]);

  const loadConversation = useCallback(
    async (partnerId: string, options?: { silent?: boolean }) => {
      if (!options?.silent) {
        setIsLoadingMessages(true);
      }
      setMessagesError(null);
      try {
        const rows = await fetchGuildConversationMessages(sessionToken, partnerId);
        if (activePartnerRef.current !== partnerId) return;

        setMessages(rows);

        const hasUnreadIncoming = rows.some(
          (msg) => msg.recipient_id === currentUser.id && !msg.read_at,
        );
        if (hasUnreadIncoming) {
          void markGuildConversationRead(sessionToken, partnerId, currentUser.id)
            .then(() => {
              onInboxMarkedRead(partnerId);
            })
            .catch(() => {
              // Ignore silent mark-read failures
            });
        }
      } catch (error) {
        if (activePartnerRef.current !== partnerId) return;
        const msg =
          error instanceof Error
            ? error.message
            : 'Gagal memuat percakapan. Silakan coba lagi.';
        setMessagesError(msg);
      } finally {
        if (activePartnerRef.current === partnerId && !options?.silent) {
          setIsLoadingMessages(false);
        }
      }
    },
    [sessionToken, currentUser.id, onInboxMarkedRead],
  );

  useEffect(() => {
    if (!selectedPartnerId) {
      setMessages([]);
      setMessagesError(null);
      setIsLoadingMessages(false);
      return;
    }

    void loadConversation(selectedPartnerId);
  }, [selectedPartnerId, loadConversation]);

  useEffect(() => {
    if (!realtimeSignal || !selectedPartnerId) return;

    if (realtimeSignal.type === 'new' && realtimeSignal.partnerId === selectedPartnerId) {
      void loadConversation(selectedPartnerId, { silent: true });
    } else if (
      realtimeSignal.type === 'read' &&
      realtimeSignal.partnerId === selectedPartnerId
    ) {
      const nowIso = new Date().toISOString();
      setMessages((prev) =>
        prev.map((msg) =>
          msg.sender_id === currentUser.id && !msg.read_at
            ? { ...msg, read_at: nowIso }
            : msg,
        ),
      );
    }
  }, [realtimeSignal, selectedPartnerId, currentUser.id, loadConversation]);

  useEffect(() => {
    if (messages.length > 0) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, selectedPartnerId]);

  async function handleSendMessage(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!selectedPartnerId || isSending) return;

    const cleanBody = draft.trim();
    if (!cleanBody) return;
    if (cleanBody.length > MAX_PLAYER_MESSAGE_LENGTH) {
      onNotify({
        type: 'error',
        title: 'Pesan terlalu panjang',
        message: `Panjang pesan maksimal ${MAX_PLAYER_MESSAGE_LENGTH} karakter.`,
      });
      return;
    }

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const optimisticMsg: GuildPlayerMessage = {
      id: tempId,
      sender_id: currentUser.id,
      recipient_id: selectedPartnerId,
      body: cleanBody,
      read_at: null,
      created_at: new Date().toISOString(),
    };

    setIsSending(true);
    setMessagesError(null);
    setDraft('');
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const saved = await sendGuildPlayerMessage(sessionToken, selectedPartnerId, cleanBody);
      setMessages((prev) => {
        const withoutTemp = prev.filter((item) => item.id !== tempId);
        if (withoutTemp.some((item) => item.id === saved.id)) {
          return withoutTemp;
        }
        return [...withoutTemp, saved];
      });
      onInboxUpdatedFromSend(saved);
      composerRef.current?.focus();
    } catch (error) {
      setMessages((prev) => prev.filter((item) => item.id !== tempId));
      setDraft(cleanBody);
      const errMsg =
        error instanceof Error ? error.message : 'Gagal mengirim pesan. Silakan coba lagi.';
      setMessagesError(errMsg);
      onNotify({
        type: 'error',
        title: 'Gagal mengirim pesan',
        message: errMsg,
      });
    } finally {
      setIsSending(false);
    }
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSendMessage();
    }
  }

  const trimmedDraftLength = draft.trim().length;

  return (
    <section aria-label="Pesan antar pemain" className="max-w-4xl mx-auto">
      <div className="bg-white/75 backdrop-blur-md rounded-2xl border border-white/75 ring-1 ring-slate-200/75 shadow-[0_8px_28px_rgb(15,23,42,0.05)] overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-[310px_1fr] min-h-[520px] md:h-[600px]">
          {/* Left Panel: Conversations & Guild Members Directory */}
          <aside
            aria-label="Daftar percakapan dan anggota"
            className={`border-b md:border-b-0 md:border-r border-slate-200/80 flex flex-col min-h-0 ${
              selectedPartner ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="px-4 py-3.5 border-b border-slate-200/70 bg-white/45 space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageSquare aria-hidden="true" className="w-5 h-5 text-[#3730A3] shrink-0" />
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                    Pesan Pemain
                  </h2>
                  <FeatureHelpButton topic="messages" />
                </div>

                <button
                  type="button"
                  disabled={isInboxLoading}
                  onClick={() => void onRefreshInbox()}
                  aria-label="Muat ulang daftar pesan"
                  title="Muat ulang daftar pesan"
                  className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#3730A3] hover:bg-indigo-50/70 transition-colors flex items-center justify-center shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={`w-4 h-4 ${isInboxLoading ? 'animate-spin' : ''}`}
                  />
                </button>
              </div>

              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nick atau job pemain..."
                  aria-label="Cari pemain untuk mengirim pesan"
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                />
              </div>
            </div>

            {inboxError && (
              <div
                role="alert"
                className="m-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs text-amber-950 flex items-start gap-2"
              >
                <AlertCircle aria-hidden="true" className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{inboxError}</span>
              </div>
            )}

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {otherMembers.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-slate-500">
                  Belum ada anggota guild lain untuk diajak mengobrol.
                </div>
              ) : conversationMembers.length === 0 && directoryMembers.length === 0 ? (
                <div className="px-4 py-10 text-center text-sm text-slate-500">
                  Pemain tidak ditemukan.
                </div>
              ) : (
                <>
                  {conversationMembers.length > 0 && (
                    <div>
                      <div className="px-4 py-2 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Percakapan Terbaru
                      </div>
                      <ul className="divide-y divide-slate-100">
                        {conversationMembers.map(({ member, summary }) => {
                          const jobMeta = getJobByName(member.job);
                          const isSelected = member.id === selectedPartnerId;
                          const isMine = summary.last_sender_id === currentUser.id;
                          return (
                            <li key={member.id}>
                              <button
                                type="button"
                                onClick={() => onSelectPartner(member.id)}
                                className={`w-full px-4 py-3 text-left flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:bg-indigo-50 ${
                                  isSelected
                                    ? 'bg-indigo-50/90 border-l-4 border-[#3730A3]'
                                    : 'hover:bg-slate-50/90'
                                }`}
                              >
                                <JobIcon
                                  job={jobMeta}
                                  sizeClass="w-10 h-10"
                                  roundedClass="rounded-full"
                                  lazy
                                  className="bg-slate-100 border border-slate-200 p-0.5 shrink-0"
                                />
                                <div className="min-w-0 flex-1 space-y-0.5">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-bold text-slate-900 truncate">
                                      {member.nickname}
                                    </span>
                                    <span className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums">
                                      {formatMessageTime(summary.last_created_at)}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-2">
                                    <p
                                      className={`text-xs truncate ${
                                        summary.unread_count > 0
                                          ? 'font-semibold text-slate-900'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      {isMine ? `Kamu: ${summary.last_body}` : summary.last_body}
                                    </p>
                                    {summary.unread_count > 0 && (
                                      <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#3730A3] text-white text-[11px] font-bold tabular-nums shrink-0">
                                        {summary.unread_count}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {directoryMembers.length > 0 && (
                    <div>
                      <div className="px-4 py-2 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Anggota Guild ({directoryMembers.length})
                      </div>
                      <ul className="divide-y divide-slate-100">
                        {directoryMembers.map((member) => {
                          const jobMeta = getJobByName(member.job);
                          const isSelected = member.id === selectedPartnerId;
                          return (
                            <li key={member.id}>
                              <button
                                type="button"
                                onClick={() => onSelectPartner(member.id)}
                                className={`w-full px-4 py-2.5 text-left flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:bg-indigo-50 ${
                                  isSelected
                                    ? 'bg-indigo-50/90 border-l-4 border-[#3730A3]'
                                    : 'hover:bg-slate-50/90'
                                }`}
                              >
                                <JobIcon
                                  job={jobMeta}
                                  sizeClass="w-9 h-9"
                                  roundedClass="rounded-full"
                                  lazy
                                  className="bg-slate-100 border border-slate-200 p-0.5 shrink-0"
                                />
                                <div className="min-w-0 flex-1 flex items-center justify-between gap-2">
                                  <span className="text-sm font-semibold text-slate-900 truncate">
                                    {member.nickname}
                                  </span>
                                  <span
                                    style={{
                                      backgroundColor: jobMeta.color,
                                      color: jobMeta.textColor,
                                    }}
                                    className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold shrink-0"
                                  >
                                    {jobMeta.name}
                                  </span>
                                </div>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>

          {/* Right Panel: Conversation Thread */}
          <div
            className={`flex flex-col min-h-0 bg-slate-50/40 ${
              selectedPartner ? 'flex' : 'hidden md:flex'
            }`}
          >
            {selectedPartner ? (
              <>
                <header className="px-4 py-3 border-b border-slate-200/80 bg-white/75 backdrop-blur-sm flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectPartner(null)}
                      aria-label="Kembali ke daftar pesan"
                      className="md:hidden min-h-[40px] min-w-[40px] -ml-1.5 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                    >
                      <ArrowLeft aria-hidden="true" className="w-5 h-5" />
                    </button>

                    <JobIcon
                      job={selectedPartner.job}
                      sizeClass="w-10 h-10"
                      roundedClass="rounded-full"
                      className="bg-slate-100 border border-slate-200 p-0.5 shrink-0"
                    />

                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                        {selectedPartner.nickname}
                      </h3>
                      <span
                        style={{
                          backgroundColor: getJobByName(selectedPartner.job).color,
                          color: getJobByName(selectedPartner.job).textColor,
                        }}
                        className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold"
                      >
                        {getJobByName(selectedPartner.job).name}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isLoadingMessages}
                    onClick={() => void loadConversation(selectedPartner.id)}
                    aria-label="Segarkan percakapan"
                    title="Segarkan percakapan"
                    className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 bg-white text-slate-600 hover:text-[#3730A3] hover:bg-indigo-50/70 transition-colors flex items-center justify-center shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                  >
                    <RefreshCw
                      aria-hidden="true"
                      className={`w-4 h-4 ${isLoadingMessages ? 'animate-spin' : ''}`}
                    />
                  </button>
                </header>

                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
                  {isLoadingMessages && messages.length === 0 ? (
                    <div className="h-full min-h-[260px] flex items-center justify-center gap-2 text-sm text-slate-500">
                      <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin text-slate-400" />
                      <span>Memuat percakapan...</span>
                    </div>
                  ) : messagesError && messages.length === 0 ? (
                    <div className="h-full min-h-[260px] flex flex-col items-center justify-center gap-3 text-center px-4">
                      <AlertCircle aria-hidden="true" className="w-7 h-7 text-amber-600" />
                      <p className="text-sm text-slate-700 max-w-md">{messagesError}</p>
                      <button
                        type="button"
                        onClick={() => void loadConversation(selectedPartner.id)}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Coba lagi
                      </button>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="h-full min-h-[260px] flex flex-col items-center justify-center gap-2 text-center px-4">
                      <MessageSquare aria-hidden="true" className="w-8 h-8 text-slate-300" />
                      <p className="text-sm font-medium text-slate-600">
                        Belum ada pesan dengan {selectedPartner.nickname}.
                      </p>
                      <p className="text-xs text-slate-400">
                        Ketik pesan di bawah untuk memulai percakapan.
                      </p>
                    </div>
                  ) : (
                    <>
                      {messages.map((msg) => {
                        const isMine = msg.sender_id === currentUser.id;
                        const isPending = msg.id.startsWith('temp-');
                        return (
                          <div
                            key={msg.id}
                            className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[82%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 shadow-xs ${
                                isMine
                                  ? 'bg-[#3730A3] text-white rounded-br-sm'
                                  : 'bg-white border border-slate-200/90 text-slate-900 rounded-bl-sm'
                              } ${isPending ? 'opacity-75' : ''}`}
                            >
                              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                {msg.body}
                              </p>
                              <div
                                className={`mt-1 flex items-center justify-end gap-1 text-[10px] tabular-nums ${
                                  isMine ? 'text-indigo-200' : 'text-slate-400'
                                }`}
                              >
                                <span>{formatMessageTime(msg.created_at)}</span>
                                {isMine &&
                                  (isPending ? (
                                    <Loader2 aria-hidden="true" className="w-3 h-3 animate-spin" />
                                  ) : msg.read_at ? (
                                    <CheckCheck
                                      aria-label="Dibaca"
                                      className="w-3.5 h-3.5 text-sky-300"
                                    />
                                  ) : (
                                    <Check aria-label="Terkirim" className="w-3.5 h-3.5" />
                                  ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      <div ref={threadEndRef} />
                    </>
                  )}
                </div>

                {messagesError && messages.length > 0 && (
                  <div
                    role="alert"
                    className="mx-4 mb-2 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-900 flex items-center gap-2"
                  >
                    <AlertCircle aria-hidden="true" className="w-4 h-4 text-red-600 shrink-0" />
                    <span className="flex-1">{messagesError}</span>
                  </div>
                )}

                <form
                  onSubmit={(e) => void handleSendMessage(e)}
                  className="p-3 sm:p-4 border-t border-slate-200/80 bg-white/80 backdrop-blur-sm space-y-1.5 shrink-0"
                >
                  <div className="flex items-end gap-2">
                    <textarea
                      ref={composerRef}
                      rows={1}
                      maxLength={MAX_PLAYER_MESSAGE_LENGTH}
                      value={draft}
                      disabled={isSending}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={handleComposerKeyDown}
                      placeholder={`Tulis pesan untuk ${selectedPartner.nickname}...`}
                      aria-label={`Tulis pesan untuk ${selectedPartner.nickname}`}
                      className="flex-1 min-h-[44px] max-h-32 resize-y px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={isSending || trimmedDraftLength === 0}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#3730A3] hover:bg-[#312E81] text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                      {isSending ? (
                        <Loader2 aria-hidden="true" className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send aria-hidden="true" className="w-4 h-4" />
                      )}
                      <span className="hidden sm:inline">Kirim</span>
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                    <span>Enter untuk kirim · Shift+Enter baris baru</span>
                    {draft.length > 700 && (
                      <span className="tabular-nums">
                        {draft.length}/{MAX_PLAYER_MESSAGE_LENGTH}
                      </span>
                    )}
                  </div>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 gap-3">
                <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-[#3730A3]">
                  <MessageSquare aria-hidden="true" className="w-7 h-7" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <h3 className="text-base font-bold text-slate-900">
                    Kirim Pesan Antar Pemain
                  </h3>
                  <p className="text-sm text-slate-500">
                    Pilih salah satu anggota guild di sebelah kiri untuk mulai berkirim pesan
                    secara langsung.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
