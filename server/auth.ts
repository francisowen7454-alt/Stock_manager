import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { db } from './db';

const CODE_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const SESSION_COOKIE_NAME = 'stock_session';
const DEFAULT_REMEMBER_DAYS = 30;
const SHORT_SESSION_DAYS = 1;

export interface AuthenticatedUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  store_name: string;
  phone: string;
  email_verified: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: AuthenticatedUser;
  authToken?: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const clean = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function normalizePhone(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return `+${digits}`;
}

export function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 9 && digits.length <= 15;
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function maskPhone(phone: string): string {
  const clean = normalizePhone(phone);
  if (clean.length <= 6) return clean;
  return `${clean.slice(0, 4)}****${clean.slice(-3)}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): { valid: boolean; needsRehash: boolean } {
  if (!storedHash) return { valid: false, needsRehash: false };

  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return { valid: false, needsRehash: false };
    const [, salt, hashHex] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(hashHex, 'hex');
    if (derived.length !== storedBuf.length) return { valid: false, needsRehash: false };
    return { valid: crypto.timingSafeEqual(derived, storedBuf), needsRehash: false };
  }

  // Legacy plaintext compatibility with automatic upgrade on successful login
  const inputBuf = Buffer.from(password, 'utf8');
  const storedBuf = Buffer.from(storedHash, 'utf8');
  if (inputBuf.length !== storedBuf.length) return { valid: false, needsRehash: false };
  const matches = crypto.timingSafeEqual(inputBuf, storedBuf);
  return { valid: matches, needsRehash: matches };
}

export function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashVerificationCode(code: string, target: string, purpose: string): string {
  return crypto
    .createHmac('sha256', CODE_SECRET)
    .update(`${purpose}:${target}:${code.trim()}`)
    .digest('hex');
}

export function verifyHashedCode(code: string, target: string, purpose: string, expectedHash: string): boolean {
  const computed = hashVerificationCode(code, target, purpose);
  const a = Buffer.from(computed, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ==========================================
// PERSISTENT SQLITE-BACKED SESSIONS
// Survives page reloads AND server restarts
// ==========================================

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function createPersistentSession(userId: number, remember = true): { token: string; maxAgeSeconds: number } {
  const days = remember ? DEFAULT_REMEMBER_DAYS : SHORT_SESSION_DAYS;
  const maxAgeSeconds = days * 24 * 60 * 60;
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000).toISOString();

  // Prune expired sessions and store the new session hash in SQLite
  db.transaction(() => {
    db.prepare(`DELETE FROM user_sessions WHERE expires_at <= ?`).run(new Date().toISOString());
    db.prepare(`
      INSERT INTO user_sessions (token_hash, user_id, expires_at, created_at, last_seen_at)
      VALUES (?, ?, ?, datetime('now'), datetime('now'))
    `).run(tokenHash, userId, expiresAt);
  })();

  return { token: rawToken, maxAgeSeconds };
}

export function verifyPersistentSession(rawToken: string): AuthenticatedUser | null {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = hashSessionToken(rawToken.trim());

  const row = db
    .prepare(`
      SELECT
        s.id as session_id,
        s.expires_at,
        u.id,
        u.username,
        u.email,
        u.full_name,
        u.store_name,
        u.phone,
        u.email_verified
      FROM user_sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
      LIMIT 1
    `)
    .get(tokenHash) as (AuthenticatedUser & { session_id: number; expires_at: string }) | undefined;

  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare(`DELETE FROM user_sessions WHERE id = ?`).run(row.session_id);
    return null;
  }

  db.prepare(`UPDATE user_sessions SET last_seen_at = datetime('now') WHERE id = ?`).run(row.session_id);

  return {
    id: row.id,
    username: row.username,
    email: row.email,
    full_name: row.full_name,
    store_name: row.store_name,
    phone: row.phone,
    email_verified: row.email_verified,
  };
}

export function revokePersistentSession(rawToken: string | null | undefined) {
  if (!rawToken || typeof rawToken !== 'string') return;
  const tokenHash = hashSessionToken(rawToken.trim());
  db.prepare(`DELETE FROM user_sessions WHERE token_hash = ?`).run(tokenHash);
}

export function parseSessionCookie(req: Request): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === SESSION_COOKIE_NAME) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return req.secure || forwardedProto === 'https';
}

export function setSessionCookie(req: Request, res: Response, rawToken: string, maxAgeSeconds: number) {
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (isHttps) {
    // Iframe-compatible persistent cookie attributes for HTTPS preview & production
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response) {
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function extractAuthToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, source: 'bearer' };
  }
  const cookieToken = parseSessionCookie(req);
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

function passesCookieCsrfCheck(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  // Custom header set by our SPA client cannot be forged cross-origin without CORS preflight
  if (req.headers['x-requested-with']) {
    return true;
  }
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const { token, source } = extractAuthToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
  }

  if (source === 'cookie' && !passesCookieCsrfCheck(req)) {
    return res.status(403).json({ error: 'Cross-origin mutation blocked. Please reload the app and try again.' });
  }

  const user = verifyPersistentSession(token);
  if (!user) {
    return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }

  req.authUser = user;
  req.authToken = token;
  next();
}
