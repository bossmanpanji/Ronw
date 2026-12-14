import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  Shield,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { claimFirstPin, loginWithPin, registerMember } from '../lib/supabase';
import type { AuthSession } from '../types/signup';
import { JobDropdown } from './JobDropdown';
import type { ToastData } from './Toast';

type AuthMode = 'login' | 'register';

const LAST_LOGIN_NICK_STORAGE_KEY = 'ronw-last-login-nick-v1';

interface AuthScreenProps {
  logoUrl?: string | null;
  onAuthenticated: (session: AuthSession) => void;
  onNotify: (toast: Omit<ToastData, 'id'>) => void;
}

function loadLastLoginNick(): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(LAST_LOGIN_NICK_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveLastLoginNick(nickname: string): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = nickname.trim();
    if (trimmed) {
      window.localStorage.setItem(LAST_LOGIN_NICK_STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage quota or private mode issues
  }
}

function clearLastLoginNick(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(LAST_LOGIN_NICK_STORAGE_KEY);
  } catch {
    // Ignore storage issues
  }
}

function validateNickname(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return 'Nick in game wajib diisi.';
  }
  if (trimmed.length < 2) {
    return 'Nick minimal 2 karakter.';
  }
  if (trimmed.length > 24) {
    return 'Nick maksimal 24 karakter.';
  }
  return null;
}

function validatePin(raw: string): string | null {
  if (raw.length === 0) {
    return 'Kode PIN 6 digit wajib diisi.';
  }
  if (!/^\d{6}$/.test(raw)) {
    return 'Kode PIN harus tepat 6 digit angka.';
  }
  return null;
}

interface PinSlotsInputProps {
  id: string;
  label: string;
  value: string;
  showPin: boolean;
  disabled?: boolean;
  autoComplete: 'current-password' | 'new-password';
  hasError?: boolean;
  errorMessage?: string | null;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onChange: (digits: string) => void;
  onToggleShow: () => void;
  onBlur: () => void;
}

function PinSlotsInput({
  id,
  label,
  value,
  showPin,
  disabled = false,
  autoComplete,
  hasError = false,
  errorMessage,
  inputRef,
  onChange,
  onToggleShow,
  onBlur,
}: PinSlotsInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const errorId = useId();
  const activeIndex = Math.min(value.length, 5);
  const isComplete = value.length === 6;

  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label htmlFor={id} className="text-sm font-semibold text-slate-800">
          {label}
        </label>
        <span
          className={`text-xs font-medium tabular-nums inline-flex items-center gap-1 ${
            isComplete ? 'text-emerald-700' : 'text-slate-500'
          }`}
        >
          {isComplete && <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />}
          <span>{value.length}/6 digit</span>
        </span>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <div
            aria-hidden="true"
            className="grid grid-cols-6 gap-1.5 sm:gap-2 pointer-events-none select-none"
          >
            {Array.from({ length: 6 }, (_, index) => {
              const char = value[index] ?? '';
              const isFilled = char.length > 0;
              const isActiveCell = isFocused && !disabled && index === activeIndex;

              return (
                <div
                  key={index}
                  className={`h-12 rounded-xl border flex items-center justify-center font-bold tabular-nums transition-all duration-150 ${
                    hasError
                      ? 'border-red-400 bg-red-50/40 text-red-900'
                      : isActiveCell
                        ? 'border-[#3730A3] bg-indigo-50/40 ring-2 ring-[#3730A3]/20 text-slate-900'
                        : isFilled
                          ? 'border-slate-400 bg-slate-50/60 text-slate-900'
                          : 'border-slate-300 bg-white text-slate-400'
                  } ${disabled ? 'opacity-60 bg-slate-50' : ''}`}
                >
                  {isFilled ? (
                    showPin ? (
                      <span className="text-base sm:text-lg leading-none">{char}</span>
                    ) : (
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-900" />
                    )
                  ) : (
                    <span
                      className={`w-1.5 h-1.5 rounded-full transition-colors ${
                        isActiveCell ? 'bg-[#3730A3]' : 'bg-slate-200'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <input
            ref={inputRef}
            id={id}
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={autoComplete}
            maxLength={6}
            value={value}
            disabled={disabled}
            aria-invalid={hasError}
            aria-describedby={hasError && errorMessage ? errorId : undefined}
            onFocus={() => setIsFocused(true)}
            onBlur={() => {
              setIsFocused(false);
              onBlur();
            }}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
              onChange(digits);
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-text disabled:cursor-not-allowed"
          />
        </div>

        <button
          type="button"
          onClick={onToggleShow}
          disabled={disabled}
          aria-label={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
          title={showPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
          className="h-12 w-12 shrink-0 rounded-xl border border-slate-300 bg-white text-slate-500 hover:text-slate-800 hover:border-slate-400 flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60"
        >
          {showPin ? (
            <EyeOff aria-hidden="true" className="w-4 h-4" />
          ) : (
            <Eye aria-hidden="true" className="w-4 h-4" />
          )}
        </button>
      </div>

      {hasError && errorMessage && (
        <p id={errorId} className="mt-1.5 text-xs font-medium text-red-600" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

export function AuthScreen({ logoUrl, onAuthenticated, onNotify }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [logoLoadError, setLogoLoadError] = useState(false);

  // Login state
  const [loginNick, setLoginNick] = useState(() => loadLastLoginNick());
  const [loginPin, setLoginPin] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);
  const [loginTouched, setLoginTouched] = useState(false);
  const [pendingClaimNick, setPendingClaimNick] = useState<string | null>(null);

  // Register state
  const [regNick, setRegNick] = useState('');
  const [regJob, setRegJob] = useState('');
  const [regPin, setRegPin] = useState('');
  const [showRegPin, setShowRegPin] = useState(false);
  const [regTouched, setRegTouched] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loginNickRef = useRef<HTMLInputElement>(null);
  const loginPinRef = useRef<HTMLInputElement>(null);
  const regNickRef = useRef<HTMLInputElement>(null);
  const regPinRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode === 'login') {
      if (loginNick.trim().length > 0) {
        loginPinRef.current?.focus();
      } else {
        loginNickRef.current?.focus();
      }
    } else {
      regNickRef.current?.focus();
    }
    // Only focus on mode switches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const loginNickError = validateNickname(loginNick);
  const loginPinError = validatePin(loginPin);
  const isLoginValid = !loginNickError && !loginPinError;

  const regNickError = validateNickname(regNick);
  const regJobError = regJob ? null : 'Pilih salah satu job.';
  const regPinError = validatePin(regPin);
  const isRegisterValid = !regNickError && !regJobError && !regPinError;

  function switchMode(nextMode: AuthMode) {
    if (isSubmitting) return;
    setMode(nextMode);
    setErrorMessage(null);
    setPendingClaimNick(null);
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginTouched(true);

    if (!isLoginValid) {
      if (loginNickError) {
        loginNickRef.current?.focus();
      } else if (loginPinError) {
        loginPinRef.current?.focus();
      }
      return;
    }

    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (pendingClaimNick) {
        const session = await claimFirstPin(pendingClaimNick, loginPin);
        saveLastLoginNick(session.user.nickname);
        onNotify({
          type: 'success',
          title: 'PIN aktif & berhasil masuk',
          message: `Selamat datang, ${session.user.nickname}!`,
        });
        onAuthenticated(session);
        return;
      }

      const result = await loginWithPin(loginNick, loginPin);
      if (result.status === 'needs_pin_setup') {
        setPendingClaimNick(result.nickname);
        setIsSubmitting(false);
        requestAnimationFrame(() => {
          loginPinRef.current?.focus();
        });
        return;
      }

      saveLastLoginNick(result.session.user.nickname);
      onNotify({
        type: 'success',
        title: 'Berhasil masuk',
        message: `Selamat datang, ${result.session.user.nickname}!`,
      });
      onAuthenticated(result.session);
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Gagal masuk. Periksa nick dan PIN kamu.';
      setErrorMessage(msg);
      setIsSubmitting(false);
    }
  }

  async function handleRegisterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRegTouched(true);

    if (!isRegisterValid) {
      if (regNickError) {
        regNickRef.current?.focus();
      } else if (!regJobError && regPinError) {
        regPinRef.current?.focus();
      }
      return;
    }

    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const session = await registerMember({
        nickname: regNick,
        job: regJob,
        pin: regPin,
      });
      saveLastLoginNick(session.user.nickname);
      onNotify({
        type: 'success',
        title: 'Pendaftaran berhasil',
        message: `Selamat datang, ${session.user.nickname}!`,
      });
      onAuthenticated(session);
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Gagal mendaftar akun baru. Silakan coba lagi.';
      setErrorMessage(msg);
      setIsSubmitting(false);
    }
  }

  return (
    <section aria-label="Masuk atau Daftar Anggota" className="w-full max-w-4xl mx-auto">
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-[0_24px_60px_rgba(15,23,42,0.22)] overflow-hidden grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] items-stretch">
        {/* Left Guild Context Panel */}
        <div className="relative bg-slate-900 text-white px-6 py-6 sm:px-8 sm:py-8 lg:p-9 flex flex-col justify-between gap-6 overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-20 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-indigo-400/10 blur-3xl"
          />

          <div className="relative space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border border-white/15 overflow-hidden flex items-center justify-center shrink-0">
                {logoUrl && !logoLoadError ? (
                  <img
                    src={logoUrl}
                    alt="Logo Guild RONW"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoLoadError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Shield aria-hidden="true" className="w-6 h-6 text-indigo-300" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-indigo-200/90">Portal Anggota</p>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white text-balance">
                  RONW Guild Manager
                </h1>
              </div>
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              Masuk untuk melihat susunan lineup raid, mengecek party tetap, mengajukan izin event,
              dan berkirim pesan dengan sesama anggota guild.
            </p>
          </div>

          <div className="relative hidden lg:block space-y-4 border-t border-white/10 pt-6">
            <div>
              <p className="text-sm font-semibold text-white">01. Login cepat dengan PIN 6 digit</p>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Sesi login tersimpan otomatis sehingga Anda tidak perlu masuk ulang saat refresh.
              </p>
            </div>
            <div className="border-t border-white/10 pt-3.5">
              <p className="text-sm font-semibold text-white">02. Aktivasi akun lama langsung</p>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Akun yang belum punya PIN akan diminta mengonfirmasi PIN barunya saat login pertama.
              </p>
            </div>
            <div className="border-t border-white/10 pt-3.5">
              <p className="text-sm font-semibold text-white">03. Daftar member baru mandiri</p>
              <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                Cukup isi Nick In Game, pilih Job karakter, lalu buat PIN pribadi 6 digit.
              </p>
            </div>
          </div>

          <p className="relative hidden lg:flex items-center gap-2 text-xs text-slate-400">
            <span>RONW Guild</span>
            <span aria-hidden="true">·</span>
            <span>Roster, Lineup &amp; Koordinasi Event</span>
          </p>
        </div>

        {/* Right Form Panel */}
        <div className="bg-white p-5 sm:p-8 lg:p-9 flex flex-col justify-center">
          <div className="w-full max-w-md mx-auto space-y-6">
            <div
              role="tablist"
              aria-label="Mode autentikasi"
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/80"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LogIn aria-hidden="true" className="w-4 h-4 shrink-0" />
                <span>Masuk</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-semibold transition-all whitespace-nowrap shrink-0 flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserPlus aria-hidden="true" className="w-4 h-4 shrink-0" />
                <span>Daftar Member</span>
              </button>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {mode === 'login' ? (
                <motion.form
                  key="login-form"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleLoginSubmit}
                  noValidate
                  className="space-y-4"
                >
                  {pendingClaimNick ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#3730A3]">
                          Langkah 2 · Aktivasi PIN Akun
                        </span>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => {
                            setPendingClaimNick(null);
                            setErrorMessage(null);
                            requestAnimationFrame(() => loginNickRef.current?.focus());
                          }}
                          className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 focus-visible:outline-none focus-visible:underline"
                        >
                          <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
                          <span>Ganti akun</span>
                        </button>
                      </div>
                      <div>
                        <h2 className="text-xl font-bold text-slate-900 text-balance">
                          Aktifkan PIN untuk {pendingClaimNick}
                        </h2>
                        <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                          Akun lama ini belum memiliki kode PIN. Periksa atau ubah 6 digit PIN di
                          bawah lalu tekan simpan untuk masuk.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <h2 className="text-xl font-bold text-slate-900 text-balance">
                        Selamat datang kembali
                      </h2>
                      <p className="text-sm text-slate-600 mt-1">
                        Masukkan Nick In Game dan kode PIN 6 digit Anda.
                      </p>
                    </div>
                  )}

                  {!pendingClaimNick && (
                    <div>
                      <label
                        htmlFor="login-nickname-input"
                        className="block text-sm font-semibold text-slate-800 mb-1.5"
                      >
                        Nick In Game
                      </label>
                      <div className="relative">
                        <User
                          aria-hidden="true"
                          className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        />
                        <input
                          ref={loginNickRef}
                          id="login-nickname-input"
                          type="text"
                          autoComplete="username"
                          maxLength={32}
                          value={loginNick}
                          disabled={isSubmitting}
                          placeholder="Contoh: ValkyrieID"
                          onChange={(e) => {
                            setLoginNick(e.target.value);
                            if (errorMessage) setErrorMessage(null);
                          }}
                          onBlur={() => setLoginTouched(true)}
                          className={`w-full min-h-[46px] pl-10 pr-11 py-2.5 rounded-xl border bg-white text-base text-slate-900 placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60 ${
                            loginTouched && loginNickError
                              ? 'border-red-400'
                              : 'border-slate-300 hover:border-slate-400'
                          }`}
                        />
                        {loginNick.length > 0 && !isSubmitting && (
                          <button
                            type="button"
                            onClick={() => {
                              setLoginNick('');
                              clearLastLoginNick();
                              setErrorMessage(null);
                              loginNickRef.current?.focus();
                            }}
                            aria-label="Hapus nick"
                            title="Hapus nick"
                            className="min-h-[40px] min-w-[40px] absolute right-1 top-1/2 -translate-y-1/2 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                          >
                            <X aria-hidden="true" className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      {loginTouched && loginNickError && (
                        <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                          {loginNickError}
                        </p>
                      )}
                    </div>
                  )}

                  <PinSlotsInput
                    id="login-pin-input"
                    label={pendingClaimNick ? 'Konfirmasi Kode PIN Baru' : 'Kode PIN (6 Digit)'}
                    value={loginPin}
                    showPin={showLoginPin}
                    disabled={isSubmitting}
                    autoComplete={pendingClaimNick ? 'new-password' : 'current-password'}
                    hasError={Boolean(loginTouched && loginPinError)}
                    errorMessage={loginPinError}
                    inputRef={loginPinRef}
                    onChange={(digits) => {
                      setLoginPin(digits);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    onToggleShow={() => setShowLoginPin((prev) => !prev)}
                    onBlur={() => setLoginTouched(true)}
                  />

                  {errorMessage && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5"
                    >
                      <AlertCircle
                        aria-hidden="true"
                        className="w-5 h-5 text-red-700 shrink-0 mt-0.5"
                      />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <div className="pt-1 space-y-3">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl text-base font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] active:scale-[0.99] transition-all whitespace-nowrap flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:opacity-65 disabled:cursor-not-allowed"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 aria-hidden="true" className="w-5 h-5 animate-spin" />
                          <span>Memproses...</span>
                        </>
                      ) : pendingClaimNick ? (
                        <span>Simpan PIN &amp; Masuk</span>
                      ) : (
                        <span>Masuk</span>
                      )}
                    </button>

                    {!pendingClaimNick && (
                      <p className="text-center text-xs sm:text-sm text-slate-600">
                        Belum terdaftar di guild?{' '}
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => switchMode('register')}
                          className="font-semibold text-[#3730A3] hover:text-[#312E81] hover:underline focus-visible:outline-none focus-visible:underline"
                        >
                          Daftar Member Baru
                        </button>
                      </p>
                    )}
                  </div>
                </motion.form>
              ) : (
                <motion.form
                  key="register-form"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  onSubmit={handleRegisterSubmit}
                  noValidate
                  className="space-y-4"
                >
                  <div>
                    <h2 className="text-xl font-bold text-slate-900 text-balance">
                      Buat Akun Anggota
                    </h2>
                    <p className="text-sm text-slate-600 mt-1">
                      Isi nick in game, pilih job, dan buat PIN 6 digit. Akun baru otomatis berstatus{' '}
                      <span className="font-semibold text-slate-800">Anggota</span>.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-nickname-input"
                      className="block text-sm font-semibold text-slate-800 mb-1.5"
                    >
                      Nick In Game
                    </label>
                    <div className="relative">
                      <User
                        aria-hidden="true"
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      />
                      <input
                        ref={regNickRef}
                        id="reg-nickname-input"
                        type="text"
                        autoComplete="off"
                        maxLength={32}
                        value={regNick}
                        disabled={isSubmitting}
                        placeholder="Contoh: ValkyrieID"
                        onChange={(e) => {
                          setRegNick(e.target.value);
                          if (errorMessage) setErrorMessage(null);
                        }}
                        onBlur={() => setRegTouched(true)}
                        className={`w-full min-h-[46px] pl-10 pr-3.5 py-2.5 rounded-xl border bg-white text-base text-slate-900 placeholder:text-slate-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60 ${
                          regTouched && regNickError
                            ? 'border-red-400'
                            : 'border-slate-300 hover:border-slate-400'
                        }`}
                      />
                    </div>
                    {regTouched && regNickError && (
                      <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                        {regNickError}
                      </p>
                    )}
                  </div>

                  <JobDropdown
                    value={regJob}
                    disabled={isSubmitting}
                    error={regTouched && regJobError ? regJobError : undefined}
                    onChange={(selectedJob) => {
                      setRegJob(selectedJob);
                      setRegTouched(true);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    onBlur={() => setRegTouched(true)}
                  />

                  <PinSlotsInput
                    id="reg-pin-input"
                    label="Buat Kode PIN (6 Digit Angka)"
                    value={regPin}
                    showPin={showRegPin}
                    disabled={isSubmitting}
                    autoComplete="new-password"
                    hasError={Boolean(regTouched && regPinError)}
                    errorMessage={regPinError}
                    inputRef={regPinRef}
                    onChange={(digits) => {
                      setRegPin(digits);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    onToggleShow={() => setShowRegPin((prev) => !prev)}
                    onBlur={() => setRegTouched(true)}
                  />

                  {errorMessage && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5"
                    >
                      <AlertCircle
                        aria-hidden="true"
                        className="w-5 h-5 text-red-700 shrink-0 mt-0.5"
                      />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  <div className="pt-1 space-y-3">
                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl text-base font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] active:scale-[0.99] transition-all whitespace-nowrap flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:opacity-65 disabled:cursor-not-allowed"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 aria-hidden="true" className="w-5 h-5 animate-spin" />
                          <span>Mendaftarkan...</span>
                        </>
                      ) : (
                        <span>Daftar &amp; Masuk</span>
                      )}
                    </button>

                    <p className="text-center text-xs sm:text-sm text-slate-600">
                      Sudah punya akun?{' '}
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => switchMode('login')}
                        className="font-semibold text-[#3730A3] hover:text-[#312E81] hover:underline focus-visible:outline-none focus-visible:underline"
                      >
                        Masuk dengan PIN
                      </button>
                    </p>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
