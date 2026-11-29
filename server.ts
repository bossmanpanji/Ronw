import 'dotenv/config';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

interface SessionUserPayload {
  id: string;
  nickname: string;
  job: string;
  role: 'admin' | 'anggota';
}

interface AuthSessionPayload {
  token: string;
  user: SessionUserPayload;
}

interface SignedCookieData {
  token: string;
  userId: string;
  iat: number;
}

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = 'ronw_session';
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || randomBytes(32).toString('hex');

const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim() ?? '';
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

let serverSupabaseClient: SupabaseClient | null = null;

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getServerSupabaseClient(): SupabaseClient | null {
  if (!supabaseUrl || !supabaseAnonKey || !isValidHttpUrl(supabaseUrl)) {
    return null;
  }
  if (!serverSupabaseClient) {
    serverSupabaseClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return serverSupabaseClient;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

function signCookiePayload(data: SignedCookieData): string {
  const encoded = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const signature = createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

function verifyCookiePayload(rawCookie: string | undefined): SignedCookieData | null {
  if (!rawCookie) return null;
  const dotIndex = rawCookie.indexOf('.');
  if (dotIndex <= 0) return null;

  const encoded = rawCookie.slice(0, dotIndex);
  const signature = rawCookie.slice(dotIndex + 1);
  if (!encoded || !signature) return null;

  const expected = createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(signature, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<SignedCookieData>;
    if (
      typeof decoded.token !== 'string' ||
      !decoded.token ||
      typeof decoded.userId !== 'string' ||
      !decoded.userId
    ) {
      return null;
    }
    return {
      token: decoded.token,
      userId: decoded.userId,
      iat: typeof decoded.iat === 'number' ? decoded.iat : Date.now(),
    };
  } catch {
    return null;
  }
}

function setSessionCookie(res: Response, data: SignedCookieData): void {
  const signedValue = encodeURIComponent(signCookiePayload(data));
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${signedValue}; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function verifyMutationCsrf(req: Request, res: Response, next: NextFunction): void {
  const requestedWith = req.get('x-requested-with');
  if (!requestedWith) {
    res.status(403).json({
      message: 'Permintaan ditolak. Header keamanan tidak valid.',
    });
    return;
  }

  const originHeader = req.get('origin');
  const expectedHost = (req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (originHeader && expectedHost) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (originHost !== expectedHost) {
        res.status(403).json({
          message: 'Permintaan lintas origin tidak diizinkan.',
        });
        return;
      }
    } catch {
      res.status(403).json({
        message: 'Origin permintaan tidak valid.',
      });
      return;
    }
  }

  next();
}

function parseSupabaseAuthPayload(data: unknown): AuthSessionPayload | null {
  const payload = data as {
    token?: unknown;
    user?: {
      id?: unknown;
      nickname?: unknown;
      job?: unknown;
      role?: unknown;
    };
  } | null;

  if (
    !payload ||
    typeof payload.token !== 'string' ||
    !payload.user ||
    typeof payload.user.id !== 'string' ||
    typeof payload.user.nickname !== 'string' ||
    typeof payload.user.job !== 'string' ||
    (payload.user.role !== 'admin' && payload.user.role !== 'anggota')
  ) {
    return null;
  }

  return {
    token: payload.token,
    user: {
      id: payload.user.id,
      nickname: payload.user.nickname,
      job: payload.user.job,
      role: payload.user.role,
    },
  };
}

function mapAuthError(error: unknown, fallback: string): { status: number; message: string } {
  if (error && typeof error === 'object') {
    const code = 'code' in error ? String((error as { code: unknown }).code) : '';
    const rawOriginal =
      'message' in error ? String((error as { message: unknown }).message) : '';
    const raw = rawOriginal.toLowerCase();

    if (rawOriginal.includes('ERR_INVALID_CREDENTIALS')) {
      return { status: 401, message: 'Nick in game atau kode PIN 6 digit salah.' };
    }
    if (rawOriginal.includes('ERR_PIN_ALREADY_SET')) {
      return {
        status: 409,
        message: 'Akun ini sudah memiliki kode PIN. Silakan masuk menggunakan PIN kamu.',
      };
    }
    if (rawOriginal.includes('ERR_NICK_TAKEN') || code === '23505') {
      return {
        status: 409,
        message: 'Nick tersebut sudah dipakai anggota lain. Gunakan nick yang berbeda.',
      };
    }
    if (rawOriginal.includes('ERR_INVALID_PIN')) {
      return { status: 400, message: 'Kode PIN harus berupa tepat 6 digit angka.' };
    }
    if (rawOriginal.includes('ERR_UNAUTHORIZED')) {
      return {
        status: 401,
        message: 'Sesi login kamu sudah berakhir. Silakan masuk kembali.',
      };
    }
    if (
      code === 'PGRST202' ||
      code === '42883' ||
      raw.includes('could not find the function') ||
      (raw.includes('function') && raw.includes('does not exist'))
    ) {
      return {
        status: 500,
        message:
          'Fungsi login membership belum dibuat di Supabase. Jalankan skrip SQL Membership di Supabase SQL Editor terlebih dahulu.',
      };
    }
    if (raw.includes('failed to fetch') || raw.includes('network') || raw.includes('fetch')) {
      return {
        status: 502,
        message:
          'Tidak dapat terhubung ke server database. Periksa koneksi internet lalu coba lagi.',
      };
    }
  }

  return { status: 500, message: fallback };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/auth/session', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    const cookies = parseCookies(req.headers.cookie);
    const cookieData = verifyCookiePayload(cookies[SESSION_COOKIE_NAME]);
    if (!cookieData) {
      if (cookies[SESSION_COOKIE_NAME]) {
        clearSessionCookie(res);
      }
      res.json({ session: null });
      return;
    }

    const client = getServerSupabaseClient();
    if (!client) {
      res.status(503).json({
        session: null,
        message: 'Konfigurasi Supabase belum lengkap.',
      });
      return;
    }

    try {
      const { data, error } = await client.rpc('guild_list_members', {
        p_token: cookieData.token,
      });

      if (error) {
        const rawOriginal = typeof error.message === 'string' ? error.message : '';
        if (rawOriginal.includes('ERR_UNAUTHORIZED')) {
          clearSessionCookie(res);
        }
        res.json({ session: null });
        return;
      }

      const members = Array.isArray(data)
        ? (data as { id?: unknown; nickname?: unknown; job?: unknown; role?: unknown }[])
        : [];
      const currentMember = members.find((member) => member.id === cookieData.userId);
      if (
        !currentMember ||
        typeof currentMember.id !== 'string' ||
        typeof currentMember.nickname !== 'string' ||
        typeof currentMember.job !== 'string'
      ) {
        clearSessionCookie(res);
        res.json({ session: null });
        return;
      }

      const session: AuthSessionPayload = {
        token: cookieData.token,
        user: {
          id: currentMember.id,
          nickname: currentMember.nickname,
          job: currentMember.job,
          role: currentMember.role === 'admin' ? 'admin' : 'anggota',
        },
      };

      res.json({ session });
    } catch {
      res.json({ session: null });
    }
  });

  app.post('/api/auth/login', verifyMutationCsrf, async (req: Request, res: Response) => {
    const client = getServerSupabaseClient();
    if (!client) {
      res.status(503).json({
        message:
          'Koneksi database belum diatur. Pastikan VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY sudah diisi.',
      });
      return;
    }

    const body = req.body as { nickname?: unknown; pin?: unknown } | undefined;
    const nickname = typeof body?.nickname === 'string' ? body.nickname.trim() : '';
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';

    if (!nickname || !/^\d{6}$/.test(pin)) {
      res.status(400).json({ message: 'Nick in game atau kode PIN 6 digit tidak valid.' });
      return;
    }

    try {
      const { data, error } = await client.rpc('guild_login', {
        p_nickname: nickname,
        p_pin: pin,
      });

      if (error) {
        const rawMsg = typeof error.message === 'string' ? error.message : '';
        if (rawMsg.includes('ERR_PIN_NOT_SET')) {
          res.json({ status: 'needs_pin_setup', nickname });
          return;
        }
        const mapped = mapAuthError(error, 'Gagal masuk. Periksa nick dan PIN kamu.');
        res.status(mapped.status).json({ message: mapped.message });
        return;
      }

      const session = parseSupabaseAuthPayload(data);
      if (!session) {
        res.status(502).json({ message: 'Respons login tidak valid. Silakan coba lagi.' });
        return;
      }

      setSessionCookie(res, {
        token: session.token,
        userId: session.user.id,
        iat: Date.now(),
      });

      res.json({ status: 'authenticated', session });
    } catch {
      res.status(502).json({ message: 'Gagal masuk. Silakan coba lagi.' });
    }
  });

  app.post('/api/auth/claim-pin', verifyMutationCsrf, async (req: Request, res: Response) => {
    const client = getServerSupabaseClient();
    if (!client) {
      res.status(503).json({
        message: 'Konfigurasi Supabase belum lengkap.',
      });
      return;
    }

    const body = req.body as { nickname?: unknown; pin?: unknown } | undefined;
    const nickname = typeof body?.nickname === 'string' ? body.nickname.trim() : '';
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';

    if (!nickname || !/^\d{6}$/.test(pin)) {
      res.status(400).json({ message: 'Nick in game atau kode PIN 6 digit tidak valid.' });
      return;
    }

    try {
      const { data, error } = await client.rpc('guild_claim_pin', {
        p_nickname: nickname,
        p_pin: pin,
      });

      if (error) {
        const mapped = mapAuthError(error, 'Gagal membuat kode PIN. Silakan coba lagi.');
        res.status(mapped.status).json({ message: mapped.message });
        return;
      }

      const session = parseSupabaseAuthPayload(data);
      if (!session) {
        res.status(502).json({ message: 'Respons login tidak valid. Silakan coba lagi.' });
        return;
      }

      setSessionCookie(res, {
        token: session.token,
        userId: session.user.id,
        iat: Date.now(),
      });

      res.json({ session });
    } catch {
      res.status(502).json({ message: 'Gagal membuat kode PIN. Silakan coba lagi.' });
    }
  });

  app.post('/api/auth/register', verifyMutationCsrf, async (req: Request, res: Response) => {
    const client = getServerSupabaseClient();
    if (!client) {
      res.status(503).json({
        message: 'Konfigurasi Supabase belum lengkap.',
      });
      return;
    }

    const body = req.body as { nickname?: unknown; job?: unknown; pin?: unknown } | undefined;
    const nickname = typeof body?.nickname === 'string' ? body.nickname.trim() : '';
    const job = typeof body?.job === 'string' ? body.job.trim() : '';
    const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';

    if (!nickname || !job || !/^\d{6}$/.test(pin)) {
      res.status(400).json({ message: 'Nick, job, dan kode PIN 6 digit wajib diisi.' });
      return;
    }

    try {
      const { data, error } = await client.rpc('guild_register', {
        p_nickname: nickname,
        p_job: job,
        p_pin: pin,
      });

      if (error) {
        const mapped = mapAuthError(error, 'Gagal mendaftar akun baru. Silakan coba lagi.');
        res.status(mapped.status).json({ message: mapped.message });
        return;
      }

      const session = parseSupabaseAuthPayload(data);
      if (!session) {
        res.status(502).json({ message: 'Respons pendaftaran tidak valid. Silakan coba lagi.' });
        return;
      }

      setSessionCookie(res, {
        token: session.token,
        userId: session.user.id,
        iat: Date.now(),
      });

      res.json({ session });
    } catch {
      res.status(502).json({ message: 'Gagal mendaftar akun baru. Silakan coba lagi.' });
    }
  });

  app.post('/api/auth/logout', verifyMutationCsrf, async (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const cookieData = verifyCookiePayload(cookies[SESSION_COOKIE_NAME]);
    const body = req.body as { token?: unknown } | undefined;
    const token =
      cookieData?.token ||
      (typeof body?.token === 'string' && body.token.trim() ? body.token.trim() : '');

    clearSessionCookie(res);

    const client = getServerSupabaseClient();
    if (client && token) {
      try {
        await client.rpc('guild_logout', { p_token: token });
      } catch {
        // Ignore logout RPC errors
      }
    }

    res.json({ ok: true });
  });

  const isProduction = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProduction || !fs.existsSync(distDir)) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RONW Guild Manager server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
