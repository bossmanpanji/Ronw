import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { claimFirstPin, loginWithPin, registerMember } from '../lib/supabase';
import type { AuthSession } from '../types/signup';
import { JobDropdown } from './JobDropdown';
import type { ToastData } from './Toast';

type AuthMode = 'login' | 'register';

interface AuthScreenProps {
  onAuthenticated: (session: AuthSession) => void;
  onNotify: (toast: Omit<ToastData, 'id'>) => void;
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

export function AuthScreen({ onAuthenticated, onNotify }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');

  // Login state
  const [loginNick, setLoginNick] = useState('');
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
    if (!isLoginValid || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (pendingClaimNick) {
        const session = await claimFirstPin(pendingClaimNick, loginPin);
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
        return;
      }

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
    if (!isRegisterValid || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const session = await registerMember({
        nickname: regNick,
        job: regJob,
        pin: regPin,
      });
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
    <section aria-label="Masuk atau Daftar Anggota" className="max-w-lg mx-auto">
      <div className="bg-white/75 backdrop-blur-2xl rounded-2xl border border-white/70 ring-1 ring-slate-900/5 shadow-[0_24px_60px_rgba(15,23,42,0.2)] p-5 sm:p-7 space-y-5">
        <div
          role="tablist"
          aria-label="Mode autentikasi"
          className="grid grid-cols-2 gap-1.5 p-1.5 bg-slate-100/75 backdrop-blur-sm rounded-xl border border-white/70 ring-1 ring-slate-200/60"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            onClick={() => switchMode('login')}
            className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-bold transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
              mode === 'login'
                ? 'bg-[#3730A3] text-white shadow-xs'
                : 'text-slate-700 hover:text-[#3730A3] hover:bg-white/70'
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
            className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-bold transition-colors flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] ${
              mode === 'register'
                ? 'bg-[#3730A3] text-white shadow-xs'
                : 'text-slate-700 hover:text-[#3730A3] hover:bg-white/70'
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
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleLoginSubmit}
              noValidate
              className="space-y-4"
            >
              <div>
                <h2 className="text-lg font-bold text-slate-900">Masuk ke Akun Guild</h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Gunakan Nick In Game dan kode PIN 6 digit kamu.
                </p>
              </div>

              {pendingClaimNick && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-950 space-y-1">
                  <p className="font-bold">Akun lama belum memiliki kode PIN</p>
                  <p>
                    Akun <span className="font-semibold">{pendingClaimNick}</span> belum mengatur
                    PIN. Tekan tombol di bawah untuk menyimpan kode PIN 6 digit tersebut sebagai PIN
                    login akunmu.
                  </p>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-nickname-input"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  Nick In Game
                </label>
                <input
                  id="login-nickname-input"
                  type="text"
                  autoComplete="username"
                  maxLength={32}
                  value={loginNick}
                  disabled={isSubmitting || Boolean(pendingClaimNick)}
                  placeholder="Masukkan nick in game"
                  onChange={(e) => {
                    setLoginNick(e.target.value);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  onBlur={() => setLoginTouched(true)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border bg-white text-base text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60 ${
                    loginTouched && loginNickError
                      ? 'border-red-400'
                      : 'border-slate-300 hover:border-slate-400'
                  }`}
                />
                {loginTouched && loginNickError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                    {loginNickError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="login-pin-input"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  Kode PIN (6 Digit)
                </label>
                <div className="relative">
                  <KeyRound
                    aria-hidden="true"
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="login-pin-input"
                    type={showLoginPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="current-password"
                    maxLength={6}
                    value={loginPin}
                    disabled={isSubmitting}
                    placeholder="••••••"
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setLoginPin(digits);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    onBlur={() => setLoginTouched(true)}
                    className={`w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl border bg-white text-base tracking-[0.25em] text-slate-900 placeholder:text-slate-400 placeholder:tracking-widest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60 ${
                      loginTouched && loginPinError
                        ? 'border-red-400'
                        : 'border-slate-300 hover:border-slate-400'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPin((prev) => !prev)}
                    aria-label={showLoginPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                    className="min-h-[44px] min-w-[44px] absolute right-0 top-1/2 -translate-y-1/2 rounded-xl text-slate-400 hover:text-slate-700 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                  >
                    {showLoginPin ? (
                      <EyeOff aria-hidden="true" className="w-4 h-4" />
                    ) : (
                      <Eye aria-hidden="true" className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {loginTouched && loginPinError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                    {loginPinError}
                  </p>
                )}
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5"
                >
                  <AlertCircle aria-hidden="true" className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={!isLoginValid || isSubmitting}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl text-base font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] active:scale-[0.99] transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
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

                {pendingClaimNick && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setPendingClaimNick(null)}
                    className="w-full min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    Ganti Nickname
                  </button>
                )}
              </div>
            </motion.form>
          ) : (
            <motion.form
              key="register-form"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              onSubmit={handleRegisterSubmit}
              noValidate
              className="space-y-4"
            >
              <div>
                <h2 className="text-lg font-bold text-slate-900">Daftar Member Baru</h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                  Isi nick in game, pilih job, dan buat kode PIN 6 digit. Akun baru otomatis menjadi{' '}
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
                <input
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
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border bg-white text-base text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60 ${
                    regTouched && regNickError
                      ? 'border-red-400'
                      : 'border-slate-300 hover:border-slate-400'
                  }`}
                />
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

              <div>
                <label
                  htmlFor="reg-pin-input"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  Buat Kode PIN (6 Digit Angka)
                </label>
                <div className="relative">
                  <KeyRound
                    aria-hidden="true"
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                  <input
                    id="reg-pin-input"
                    type={showRegPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="new-password"
                    maxLength={6}
                    value={regPin}
                    disabled={isSubmitting}
                    placeholder="••••••"
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setRegPin(digits);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    onBlur={() => setRegTouched(true)}
                    className={`w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl border bg-white text-base tracking-[0.25em] text-slate-900 placeholder:text-slate-400 placeholder:tracking-widest focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] disabled:opacity-60 ${
                      regTouched && regPinError
                        ? 'border-red-400'
                        : 'border-slate-300 hover:border-slate-400'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPin((prev) => !prev)}
                    aria-label={showRegPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                    className="min-h-[44px] min-w-[44px] absolute right-0 top-1/2 -translate-y-1/2 rounded-xl text-slate-400 hover:text-slate-700 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3]"
                  >
                    {showRegPin ? (
                      <EyeOff aria-hidden="true" className="w-4 h-4" />
                    ) : (
                      <Eye aria-hidden="true" className="w-4 h-4" />
                    )}
                  </button>
                </div>
                {regTouched && regPinError && (
                  <p className="mt-1.5 text-xs font-medium text-red-600" role="alert">
                    {regPinError}
                  </p>
                )}
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-900 flex items-start gap-2.5"
                >
                  <AlertCircle aria-hidden="true" className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={!isRegisterValid || isSubmitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl text-base font-semibold text-white bg-[#3730A3] hover:bg-[#312E81] active:scale-[0.99] transition-all flex items-center justify-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3730A3] focus-visible:ring-offset-2 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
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
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
