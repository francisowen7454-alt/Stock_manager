import { Router, Request, Response } from 'express';
import {
  db,
  generateBatchNumber,
  generateProductCode,
  rotateProductCode,
  recordStockMovement,
  calculateBatchExpiry,
  evaluateAndGenerateNotifications
} from './db';
import {
  AuthenticatedRequest,
  clearSessionCookie,
  createPersistentSession,
  extractAuthToken,
  generateSixDigitCode,
  hashPassword,
  hashVerificationCode,
  isValidEmail,
  isValidPhone,
  maskEmail,
  maskPhone,
  normalizeEmail,
  normalizePhone,
  requireAuth,
  revokePersistentSession,
  setSessionCookie,
  verifyHashedCode,
  verifyPassword,
  verifyPersistentSession
} from './auth';
import {
  isEmailProviderConfigured,
  isWhatsAppProviderConfigured,
  sendEmailVerificationCode,
  sendWhatsAppVerificationCode
} from './messaging';

export const apiRouter = Router();

const CODE_EXPIRY_MINUTES = 10;
const MAX_VERIFICATION_ATTEMPTS = 5;

function getStoreSnapshot() {
  let store = db.prepare(`SELECT * FROM store_info ORDER BY id ASC LIMIT 1`).get() as any;
  if (!store) {
    db.prepare(`
      INSERT INTO store_info (store_name, owner_name, phone, location, tin_number)
      VALUES (?, ?, ?, ?, ?)
    `).run('', '', '', '', '');
    store = db.prepare(`SELECT * FROM store_info ORDER BY id ASC LIMIT 1`).get();
  }
  return store;
}

function serializeUser(user: any, store?: any) {
  return {
    id: user.id,
    username: user.username,
    email: user.email || user.username,
    full_name: user.full_name || store?.owner_name || user.store_name || user.username,
    store_name: user.store_name || store?.store_name || 'BF Suma Health Store',
    phone: user.phone || store?.phone || '',
    email_verified: Boolean(user.email_verified)
  };
}

// ==========================================
// PUBLIC HEALTH CHECK & AUTHENTICATION
// ==========================================
apiRouter.get('/health', (_req: Request, res: Response) => {
  try {
    const check = db.prepare(`SELECT 1 as ok`).get() as { ok: number };
    res.json({ status: 'ok', database: check?.ok === 1 ? 'connected' : 'error' });
  } catch (error: any) {
    res.status(500).json({ status: 'error', error: error.message });
  }
});

apiRouter.get('/auth/status', (_req: Request, res: Response) => {
  try {
    const userCount = db.prepare(`SELECT count(*) as cnt FROM users`).get() as { cnt: number };
    const store = db.prepare(`SELECT * FROM store_info ORDER BY id ASC LIMIT 1`).get() as any;
    const primaryUser = db
      .prepare(`SELECT email, username, store_name, phone FROM users ORDER BY id ASC LIMIT 1`)
      .get() as { email?: string; username?: string; store_name?: string; phone?: string } | undefined;
    const isConfigured = userCount.cnt > 0;
    const rawEmail = primaryUser?.email || primaryUser?.username || '';
    res.json({
      isConfigured,
      userCount: userCount.cnt,
      storeName: isConfigured ? (store?.store_name || primaryUser?.store_name || '') : '',
      ownerName: isConfigured ? (store?.owner_name || '') : '',
      phone: isConfigured ? (store?.phone || primaryUser?.phone || '') : '',
      registeredEmailHint: isConfigured && rawEmail.includes('@') ? maskEmail(rawEmail) : '',
      emailConfigured: isEmailProviderConfigured(),
      whatsappConfigured: isWhatsAppProviderConfigured()
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Restore remembered session from HttpOnly cookie or Bearer token
apiRouter.get('/auth/session', (req: Request, res: Response) => {
  try {
    const { token } = extractAuthToken(req);
    if (!token) {
      return res.json({ authenticated: false });
    }
    const user = verifyPersistentSession(token);
    if (!user) {
      clearSessionCookie(req, res);
      return res.json({ authenticated: false });
    }
    const store = getStoreSnapshot();
    res.json({
      authenticated: true,
      token,
      user: serializeUser(user, store),
      store
    });
  } catch (error: any) {
    res.status(500).json({ authenticated: false, error: error.message });
  }
});

// Explicit logout: revoke persisted session in SQLite and clear HttpOnly cookie
apiRouter.post('/auth/logout', (req: Request, res: Response) => {
  try {
    const { token } = extractAuthToken(req);
    revokePersistentSession(token);
    clearSessionCookie(req, res);
    res.json({ success: true, message: 'Signed out successfully.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Step 1 of Email Registration: Send 6-digit verification code to email
apiRouter.post('/auth/register/send-code', async (req: Request, res: Response) => {
  try {
    const { email, store_name } = req.body || {};
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const cleanEmail = normalizeEmail(email);
    const existing = db
      .prepare(`SELECT id FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?`)
      .get(cleanEmail, cleanEmail);

    if (existing) {
      return res.status(400).json({ error: 'An account with this email address is already registered. Please sign in instead.' });
    }

    const code = generateSixDigitCode();
    const codeHash = hashVerificationCode(code, cleanEmail, 'register');
    const expiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60 * 1000).toISOString();

    db.transaction(() => {
      db.prepare(`
        UPDATE verification_codes SET used = 1
        WHERE target = ? AND channel = 'email' AND purpose = 'register' AND used = 0
      `).run(cleanEmail);

      db.prepare(`
        INSERT INTO verification_codes (target, channel, purpose, code_hash, expires_at)
        VALUES (?, 'email', 'register', ?, ?)
      `).run(cleanEmail, codeHash, expiresAt);
    })();

    const delivery = await sendEmailVerificationCode({
      to: cleanEmail,
      code,
      purpose: 'register',
      storeName: typeof store_name === 'string' ? store_name : undefined
    });

    res.json({
      success: true,
      email: cleanEmail,
      maskedTarget: maskEmail(cleanEmail),
      deliveryMode: delivery.deliveryMode,
      previewCode: delivery.previewCode,
      expiresInMinutes: CODE_EXPIRY_MINUTES,
      message:
        delivery.deliveryMode === 'live'
          ? `Verification code sent to ${maskEmail(cleanEmail)}.`
          : `Verification code generated for ${cleanEmail}.`
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to send verification code.' });
  }
});

// Step 2 of Email Registration: Verify code and create owner account
apiRouter.post('/auth/register/verify', (req: Request, res: Response) => {
  try {
    const { store_name, email, phone, password, code } = req.body || {};

    if (!store_name || typeof store_name !== 'string' || !store_name.trim()) {
      return res.status(400).json({ error: 'Store name is required.' });
    }
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      return res.status(400).json({ error: 'A valid email address is required.' });
    }
    if (!phone || typeof phone !== 'string' || !isValidPhone(phone)) {
      return res.status(400).json({ error: 'A valid WhatsApp phone number is required (e.g. +255712345678).' });
    }
    if (!password || typeof password !== 'string' || password.trim().length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
      return res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
    }

    const cleanStoreName = store_name.trim();
    const cleanEmail = normalizeEmail(email);
    const cleanPhone = normalizePhone(phone);
    const cleanCode = code.trim();

    const existing = db
      .prepare(`SELECT id FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?`)
      .get(cleanEmail, cleanEmail);
    if (existing) {
      return res.status(400).json({ error: 'This email address is already registered.' });
    }

    const record = db
      .prepare(`
        SELECT * FROM verification_codes
        WHERE target = ? AND channel = 'email' AND purpose = 'register' AND used = 0
        ORDER BY id DESC LIMIT 1
      `)
      .get(cleanEmail) as any;

    if (!record) {
      return res.status(400).json({ error: 'No active verification code found. Please request a new code.' });
    }

    if (new Date(record.expires_at).getTime() < Date.now()) {
      db.prepare(`UPDATE verification_codes SET used = 1 WHERE id = ?`).run(record.id);
      return res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
    }

    if (record.attempts >= MAX_VERIFICATION_ATTEMPTS) {
      db.prepare(`UPDATE verification_codes SET used = 1 WHERE id = ?`).run(record.id);
      return res.status(429).json({ error: 'Too many invalid attempts. Please request a new verification code.' });
    }

    const matches = verifyHashedCode(cleanCode, cleanEmail, 'register', record.code_hash);
    if (!matches) {
      db.prepare(`UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?`).run(record.id);
      const remaining = Math.max(0, MAX_VERIFICATION_ATTEMPTS - (record.attempts + 1));
      return res.status(400).json({
        error: remaining > 0
          ? `Incorrect verification code. ${remaining} attempt(s) remaining.`
          : 'Too many invalid attempts. Please request a new verification code.'
      });
    }

    const passwordHash = hashPassword(password.trim());

    const created = db.transaction(() => {
      db.prepare(`UPDATE verification_codes SET used = 1 WHERE id = ?`).run(record.id);

      const result = db.prepare(`
        INSERT INTO users (username, email, email_verified, password_hash, full_name, store_name, phone)
        VALUES (?, ?, 1, ?, ?, ?, ?)
      `).run(cleanEmail, cleanEmail, passwordHash, cleanStoreName, cleanStoreName, cleanPhone);

      const currentStore = db.prepare(`SELECT id FROM store_info ORDER BY id ASC LIMIT 1`).get() as any;
      if (currentStore) {
        db.prepare(`
          UPDATE store_info SET
            store_name = ?,
            phone = COALESCE(?, phone),
            updated_at = datetime('now')
          WHERE id = ?
        `).run(cleanStoreName, cleanPhone, currentStore.id);
      } else {
        db.prepare(`
          INSERT INTO store_info (store_name, phone)
          VALUES (?, ?)
        `).run(cleanStoreName, cleanPhone);
      }

      db.prepare(`
        INSERT INTO settings (key, value) VALUES ('store_name', ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `).run(cleanStoreName);

      return db.prepare(`SELECT * FROM users WHERE id = ?`).get(result.lastInsertRowid) as any;
    })();

    const store = getStoreSnapshot();
    const userPayload = serializeUser(created, store);
    const remember = req.body?.remember !== false;
    const { token, maxAgeSeconds } = createPersistentSession(created.id, remember);
    setSessionCookie(req, res, token, maxAgeSeconds);

    res.status(201).json({
      success: true,
      token,
      user: userPayload,
      store,
      message: 'Email verified and store account created successfully.'
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Registration verification failed.' });
  }
});

// Password Sign-In (supports email, WhatsApp phone number, or legacy username)
apiRouter.post('/auth/login', (req: Request, res: Response) => {
  try {
    const { identifier, email, username, password, remember = true } = req.body || {};
    const rawIdentifier = (identifier || email || username || '').trim();

    if (!rawIdentifier || !password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Please enter your email address or WhatsApp number and password.' });
    }

    const totalUsers = db.prepare(`SELECT count(*) as cnt FROM users`).get() as { cnt: number };
    if (totalUsers.cnt === 0) {
      return res.status(404).json({
        error: 'No store account is registered yet. Please switch to Register to create your account first.',
        code: 'NO_ACCOUNT'
      });
    }

    const cleanId = normalizeEmail(rawIdentifier);
    let user = db
      .prepare(`SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1`)
      .get(cleanId, cleanId) as any;

    // Also allow signing in with registered WhatsApp phone number
    if (!user) {
      const inputDigits = rawIdentifier.replace(/\D/g, '');
      if (inputDigits.length >= 9) {
        const allUsers = db.prepare(`SELECT * FROM users WHERE phone IS NOT NULL AND phone != ''`).all() as any[];
        user = allUsers.find((u) => {
          const uDigits = String(u.phone || '').replace(/\D/g, '');
          return uDigits === inputDigits || (uDigits.length >= 9 && uDigits.slice(-9) === inputDigits.slice(-9));
        });
      }
    }

    if (!user) {
      return res.status(401).json({
        error: 'Invalid email address or password. Check your details or sign in using an Email / WhatsApp code.'
      });
    }

    // Support exact password or trimmed password so accidental spaces never lock the owner out
    let check = verifyPassword(password, user.password_hash);
    if (!check.valid && password !== password.trim()) {
      check = verifyPassword(password.trim(), user.password_hash);
    }
    if (!check.valid) {
      return res.status(401).json({
        error: 'Invalid email address or password. Check your details or sign in using an Email / WhatsApp code.'
      });
    }

    // Upgrade legacy plaintext password hash transparently
    if (check.needsRehash) {
      const upgradedHash = hashPassword(password.trim());
      db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(upgradedHash, user.id);
    }

    const store = getStoreSnapshot();
    const userPayload = serializeUser(user, store);
    const { token, maxAgeSeconds } = createPersistentSession(user.id, Boolean(remember));
    setSessionCookie(req, res, token, maxAgeSeconds);

    res.json({
      success: true,
      token,
      user: userPayload,
      store,
      message: 'Sign-in successful. Your session is saved on this device.'
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Login via Email or WhatsApp Code: Step 1 - Send 6-digit code
apiRouter.post('/auth/login/send-code', async (req: Request, res: Response) => {
  try {
    const { channel, target } = req.body || {};

    if (channel !== 'email' && channel !== 'whatsapp') {
      return res.status(400).json({ error: 'Please choose Email or WhatsApp delivery.' });
    }
    if (!target || typeof target !== 'string' || !target.trim()) {
      return res.status(400).json({
        error: channel === 'email' ? 'Please enter your registered email address.' : 'Please enter your registered WhatsApp number.'
      });
    }

    let normalizedTarget = '';
    let user: any = null;

    if (channel === 'email') {
      if (!isValidEmail(target)) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      normalizedTarget = normalizeEmail(target);
      user = db
        .prepare(`SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1`)
        .get(normalizedTarget, normalizedTarget);
      if (!user) {
        return res.status(404).json({ error: 'No registered account found with that email address.' });
      }
    } else {
      if (!isValidPhone(target)) {
        return res.status(400).json({ error: 'Please enter a valid WhatsApp phone number (e.g. +255712345678).' });
      }
      normalizedTarget = normalizePhone(target);
      const targetDigits = normalizedTarget.replace(/\D/g, '');
      const allUsers = db.prepare(`SELECT * FROM users WHERE phone IS NOT NULL AND phone != ''`).all() as any[];
      user = allUsers.find((u) => {
        const uDigits = String(u.phone || '').replace(/\D/g, '');
        return uDigits === targetDigits || (uDigits.length >= 9 && targetDigits.length >= 9 && uDigits.slice(-9) === targetDigits.slice(-9));
      });
      if (!user) {
        return res.status(404).json({ error: 'No registered account found with that WhatsApp number.' });
      }
      normalizedTarget = normalizePhone(user.phone);
    }

    const code = generateSixDigitCode();
    const codeHash = hashVerificationCode(code, normalizedTarget, 'login');
    const expiresAt = new Date(Date.now() + CODE_EXPIRY_MINUTES * 60 * 1000).toISOString();

    db.transaction(() => {
      db.prepare(`
        UPDATE verification_codes SET used = 1
        WHERE target = ? AND channel = ? AND purpose = 'login' AND used = 0
      `).run(normalizedTarget, channel);

      db.prepare(`
        INSERT INTO verification_codes (target, channel, purpose, code_hash, expires_at)
        VALUES (?, ?, 'login', ?, ?)
      `).run(normalizedTarget, channel, codeHash, expiresAt);
    })();

    const delivery =
      channel === 'email'
        ? await sendEmailVerificationCode({
            to: normalizedTarget,
            code,
            purpose: 'login',
            storeName: user.store_name
          })
        : await sendWhatsAppVerificationCode({
            to: normalizedTarget,
            code,
            storeName: user.store_name
          });

    const masked = channel === 'email' ? maskEmail(normalizedTarget) : maskPhone(normalizedTarget);

    res.json({
      success: true,
      channel,
      target: normalizedTarget,
      maskedTarget: masked,
      deliveryMode: delivery.deliveryMode,
      previewCode: delivery.previewCode,
      expiresInMinutes: CODE_EXPIRY_MINUTES,
      message:
        delivery.deliveryMode === 'live'
          ? `Verification code sent via ${channel === 'email' ? 'Email' : 'WhatsApp'} to ${masked}.`
          : `Verification code ready for ${channel === 'email' ? 'Email' : 'WhatsApp'} (${masked}).`
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to send login verification code.' });
  }
});

// Login via Email or WhatsApp Code: Step 2 - Verify code and issue session token
apiRouter.post('/auth/login/verify-code', (req: Request, res: Response) => {
  try {
    const { channel, target, code } = req.body || {};

    if (channel !== 'email' && channel !== 'whatsapp') {
      return res.status(400).json({ error: 'Invalid verification channel.' });
    }
    if (!target || typeof target !== 'string') {
      return res.status(400).json({ error: 'Email or WhatsApp number is required.' });
    }
    if (!code || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
      return res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
    }

    let normalizedTarget = channel === 'email' ? normalizeEmail(target) : normalizePhone(target);
    let user: any = null;

    if (channel === 'email') {
      user = db
        .prepare(`SELECT * FROM users WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1`)
        .get(normalizedTarget, normalizedTarget);
    } else {
      const targetDigits = normalizedTarget.replace(/\D/g, '');
      const allUsers = db.prepare(`SELECT * FROM users WHERE phone IS NOT NULL AND phone != ''`).all() as any[];
      user = allUsers.find((u) => {
        const uDigits = String(u.phone || '').replace(/\D/g, '');
        return uDigits === targetDigits || (uDigits.length >= 9 && targetDigits.length >= 9 && uDigits.slice(-9) === targetDigits.slice(-9));
      });
      if (user) {
        normalizedTarget = normalizePhone(user.phone);
      }
    }

    if (!user) {
      return res.status(401).json({ error: 'Invalid verification details.' });
    }

    const record = db
      .prepare(`
        SELECT * FROM verification_codes
        WHERE target = ? AND channel = ? AND purpose = 'login' AND used = 0
        ORDER BY id DESC LIMIT 1
      `)
      .get(normalizedTarget, channel) as any;

    if (!record) {
      return res.status(400).json({ error: 'No active verification code found. Please request a new code.' });
    }

    if (new Date(record.expires_at).getTime() < Date.now()) {
      db.prepare(`UPDATE verification_codes SET used = 1 WHERE id = ?`).run(record.id);
      return res.status(400).json({ error: 'Verification code has expired. Please request a new code.' });
    }

    if (record.attempts >= MAX_VERIFICATION_ATTEMPTS) {
      db.prepare(`UPDATE verification_codes SET used = 1 WHERE id = ?`).run(record.id);
      return res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
    }

    const matches = verifyHashedCode(code.trim(), normalizedTarget, 'login', record.code_hash);
    if (!matches) {
      db.prepare(`UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?`).run(record.id);
      const remaining = Math.max(0, MAX_VERIFICATION_ATTEMPTS - (record.attempts + 1));
      return res.status(401).json({
        error: remaining > 0
          ? `Incorrect verification code. ${remaining} attempt(s) remaining.`
          : 'Too many invalid attempts. Please request a new code.'
      });
    }

    db.prepare(`UPDATE verification_codes SET used = 1 WHERE id = ?`).run(record.id);

    const store = getStoreSnapshot();
    const userPayload = serializeUser(user, store);
    const remember = req.body?.remember !== false;
    const { token, maxAgeSeconds } = createPersistentSession(user.id, remember);
    setSessionCookie(req, res, token, maxAgeSeconds);

    res.json({
      success: true,
      token,
      user: userPayload,
      store,
      message: `Verified via ${channel === 'email' ? 'Email' : 'WhatsApp'}. Your session is saved on this device.`
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Verification failed.' });
  }
});

// ==========================================
// PROTECTED ROUTES (Require Bearer Session)
// ==========================================
apiRouter.use(requireAuth);

apiRouter.get('/auth/me', (req: AuthenticatedRequest, res: Response) => {
  const store = getStoreSnapshot();
  res.json({
    user: serializeUser(req.authUser, store),
    store
  });
});

// List all registered accounts (never exposes password_hash or pin)
apiRouter.get('/auth/users', (_req: AuthenticatedRequest, res: Response) => {
  try {
    const store = getStoreSnapshot();
    const rows = db
      .prepare(`
        SELECT id, username, email, email_verified, full_name, store_name, phone, created_at
        FROM users
        ORDER BY id ASC
      `)
      .all() as any[];

    res.json({
      users: rows.map((u) => ({
        ...serializeUser(u, store),
        created_at: u.created_at
      }))
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to load registered accounts.' });
  }
});

// Delete a registered account (revokes its sessions and resets store_info if no accounts remain)
apiRouter.delete('/auth/users/:id', (req: AuthenticatedRequest, res: Response) => {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Invalid account ID.' });
    }

    const targetUser = db
      .prepare(`SELECT id, username, email, phone, store_name FROM users WHERE id = ?`)
      .get(targetId) as { id: number; username: string; email?: string; phone?: string; store_name?: string } | undefined;

    if (!targetUser) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const selfDeleted = Boolean(req.authUser && req.authUser.id === targetUser.id);

    const remainingUsers = db.transaction(() => {
      db.prepare(`DELETE FROM user_sessions WHERE user_id = ?`).run(targetUser.id);

      const cleanEmail = targetUser.email ? normalizeEmail(targetUser.email) : normalizeEmail(targetUser.username);
      if (cleanEmail) {
        db.prepare(`DELETE FROM verification_codes WHERE LOWER(target) = ?`).run(cleanEmail);
      }
      if (targetUser.phone) {
        db.prepare(`DELETE FROM verification_codes WHERE target = ?`).run(normalizePhone(targetUser.phone));
      }

      db.prepare(`DELETE FROM users WHERE id = ?`).run(targetUser.id);

      const countRow = db.prepare(`SELECT count(*) as cnt FROM users`).get() as { cnt: number };
      if (countRow.cnt === 0) {
        db.prepare(`
          UPDATE store_info SET
            store_name = '',
            owner_name = '',
            phone = '',
            location = '',
            tin_number = '',
            updated_at = datetime('now')
        `).run();
        db.prepare(`DELETE FROM verification_codes`).run();
        db.prepare(`
          INSERT INTO settings (key, value) VALUES ('store_name', '')
          ON CONFLICT(key) DO UPDATE SET value = ''
        `).run();
      }
      return countRow.cnt;
    })();

    if (selfDeleted || remainingUsers === 0) {
      clearSessionCookie(req, res);
    }

    res.json({
      success: true,
      deletedUserId: targetUser.id,
      selfDeleted: selfDeleted || remainingUsers === 0,
      remainingUsers,
      message:
        selfDeleted || remainingUsers === 0
          ? 'Account deleted. You can now register a new store account.'
          : `Account "${targetUser.email || targetUser.username}" deleted successfully.`
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Failed to delete account.' });
  }
});

// STORE PROFILE ENDPOINTS
apiRouter.get('/store', (_req: Request, res: Response) => {
  try {
    res.json(getStoreSnapshot());
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.put('/store', (req: AuthenticatedRequest, res: Response) => {
  try {
    const { store_name, owner_name, phone, location } = req.body;
    if (!store_name || !store_name.trim()) {
      return res.status(400).json({ error: 'Store name is required.' });
    }

    const cleanPhone = phone && typeof phone === 'string' && phone.trim() ? normalizePhone(phone) : null;
    const current = db.prepare(`SELECT id FROM store_info ORDER BY id ASC LIMIT 1`).get() as any;
    if (current) {
      db.prepare(`
        UPDATE store_info SET
          store_name = ?,
          owner_name = ?,
          phone = ?,
          location = ?,
          updated_at = datetime('now')
        WHERE id = ?
      `).run(
        store_name.trim(),
        owner_name ? owner_name.trim() : null,
        cleanPhone,
        location ? location.trim() : null,
        current.id
      );
    } else {
      db.prepare(`
        INSERT INTO store_info (store_name, owner_name, phone, location)
        VALUES (?, ?, ?, ?)
      `).run(
        store_name.trim(),
        owner_name ? owner_name.trim() : null,
        cleanPhone,
        location ? location.trim() : null
      );
    }

    // Keep authenticated user's store name & WhatsApp phone in sync
    if (req.authUser) {
      db.prepare(`
        UPDATE users SET store_name = ?, phone = COALESCE(?, phone), full_name = COALESCE(?, full_name)
        WHERE id = ?
      `).run(
        store_name.trim(),
        cleanPhone,
        owner_name ? owner_name.trim() : null,
        req.authUser.id
      );
    }

    db.prepare(`
      INSERT INTO settings (key, value) VALUES ('store_name', ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(store_name.trim());

    res.json({ success: true, message: 'Store details saved successfully.' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.post('/admin/clear-all-data', (_req: Request, res: Response) => {
  try {
    db.transaction(() => {
      db.prepare(`DELETE FROM product_batches`).run();
      db.prepare(`DELETE FROM stock_movements`).run();
      db.prepare(`DELETE FROM assets`).run();
      db.prepare(`DELETE FROM notifications`).run();
    })();
    res.json({
      success: true,
      message: 'All stock quantities, office assets, and notifications have been reset to zero. Registered accounts and catalog products have been preserved.'
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// SHARED DATA BUILDERS (Dashboard, Products, Settings, Workspace)
// ==========================================
function getSettingsSnapshot(): Record<string, any> {
  const rows = db.prepare(`SELECT key, value FROM settings`).all() as any[];
  const settings: Record<string, any> = {};

  for (const r of rows) {
    try {
      settings[r.key] = JSON.parse(r.value);
    } catch {
      settings[r.key] = r.value;
    }
  }

  const store = db.prepare(`SELECT store_name FROM store_info ORDER BY id ASC LIMIT 1`).get() as any;
  if (store && store.store_name) {
    settings.store_name = store.store_name;
  }

  return settings;
}

function buildDashboardData() {
  evaluateAndGenerateNotifications();
  const now = new Date();
  const settings = getSettingsSnapshot();
  const currency = typeof settings.currency === 'string' && settings.currency.trim() ? settings.currency.trim() : 'TZS';

  const totalProductsRow = db.prepare(`SELECT count(*) as count FROM products`).get() as { count: number };
  const totalProducts = totalProductsRow.count;

  const totalStockRow = db.prepare(`SELECT COALESCE(SUM(current_quantity), 0) as total FROM product_batches`).get() as { total: number };
  const totalStock = totalStockRow.total;

  const totalAssetsRow = db.prepare(`SELECT COALESCE(SUM(quantity), 0) as total FROM assets`).get() as { total: number };
  const totalAssets = totalAssetsRow.total;

  const productsWithBatches = db.prepare(`
    SELECT p.id, p.product_code, p.name, p.category, p.unit_of_measurement, p.min_stock_level, p.selling_price, p.image_url,
           COALESCE(SUM(b.current_quantity), 0) as total_qty,
           COALESCE(SUM(b.quantity_received), 0) as total_received_qty
    FROM products p
    LEFT JOIN product_batches b ON p.id = b.product_id
    GROUP BY p.id
  `).all() as any[];

  const allBatches = db.prepare(`
    SELECT b.*, p.name as product_name, p.product_code, p.category, p.unit_of_measurement
    FROM product_batches b
    JOIN products p ON b.product_id = p.id
    WHERE b.current_quantity > 0
  `).all() as any[];

  const batchList = allBatches.map(b => {
    const expiry = calculateBatchExpiry(b.has_expiry, b.expiry_month, b.expiry_year, now);
    return {
      ...b,
      expiryStatus: expiry.status,
      daysLeft: expiry.daysLeft,
      expiryLabel: expiry.label,
      diffMonths: expiry.diffMonths
    };
  });

  let expiring3MonthsCount = 0;
  let expiring2MonthsCount = 0;
  let expiring1MonthCount = 0;
  let expiredCount = 0;

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const expiringWithin30DaysBatches: any[] = [];

  for (const b of batchList) {
    if (b.expiryStatus === 'expired') {
      expiredCount++;
    } else if (b.expiryStatus === 'expiring_this_month' || b.expiryStatus === 'expiring_1_month') {
      expiring1MonthCount++;
    } else if (b.expiryStatus === 'expiring_2_months') {
      expiring2MonthsCount++;
    } else if (b.expiryStatus === 'expiring_3_months') {
      expiring3MonthsCount++;
    }

    // Highlight batches expiring within the next 30 days (including current 31-day month) for proactive FEFO management
    if (b.has_expiry === 1 && ((b.daysLeft >= 0 && b.daysLeft <= 30) || b.expiryStatus === 'expiring_this_month')) {
      const expiryFormatted = b.expiry_month ? `${monthNames[b.expiry_month - 1]} ${b.expiry_year}` : 'N/A';
      expiringWithin30DaysBatches.push({
        product_id: b.product_id,
        product_name: b.product_name,
        product_code: b.product_code,
        batch_number: b.batch_number,
        batch_id: b.id,
        expiry_formatted: expiryFormatted,
        expiry_month: b.expiry_month,
        expiry_year: b.expiry_year,
        quantity: b.current_quantity,
        status: b.expiryStatus,
        status_label: b.expiryLabel,
        days_left: b.daysLeft,
        diff_months: b.diffMonths
      });
    }
  }

  expiringWithin30DaysBatches.sort((a, b) => a.days_left - b.days_left);

  const lowStockProducts: any[] = [];
  const productsNearingExpiry: any[] = [];

  // Value & stock aggregation by category
  const categoryValueMap = new Map<string, {
    inventoryValue: number;
    totalUnits: number;
    pricedProductsCount: number;
    totalProductsCount: number;
    batchReceivedUnits: number;
  }>();

  for (const prod of productsWithBatches) {
    const prodBatches = batchList.filter(b => b.product_id === prod.id);
    const saleableBatches = prodBatches.filter(b => b.expiryStatus !== 'expired');
    const saleableStock = saleableBatches.reduce((acc, b) => acc + b.current_quantity, 0);

    prod.saleable_stock = saleableStock;
    if (saleableStock <= prod.min_stock_level) {
      lowStockProducts.push({
        id: prod.id,
        name: prod.name,
        product_code: prod.product_code,
        category: prod.category,
        current_stock: saleableStock,
        min_stock_level: prod.min_stock_level,
        unit: prod.unit_of_measurement,
        status: saleableStock === 0 ? 'Out of Stock' : 'Low Stock'
      });
    }

    const nearBatches = prodBatches
      .filter(b => ['expiring_3_months', 'expiring_2_months', 'expiring_1_month', 'expiring_this_month'].includes(b.expiryStatus))
      .sort((a, b) => a.daysLeft - b.daysLeft);

    if (nearBatches.length > 0) {
      const earliest = nearBatches[0];
      const expiryFormatted = earliest.expiry_month ? `${monthNames[earliest.expiry_month - 1]} ${earliest.expiry_year}` : 'N/A';
      productsNearingExpiry.push({
        product_id: prod.id,
        product_name: prod.name,
        product_code: prod.product_code,
        batch_number: earliest.batch_number,
        batch_id: earliest.id,
        expiry_formatted: expiryFormatted,
        expiry_month: earliest.expiry_month,
        expiry_year: earliest.expiry_year,
        quantity: earliest.current_quantity,
        status: earliest.expiryStatus,
        status_label: earliest.expiryLabel,
        days_left: earliest.daysLeft,
        diff_months: earliest.diffMonths
      });
    }

    const catKey = prod.category || 'Uncategorized';
    const existingCat = categoryValueMap.get(catKey) || {
      inventoryValue: 0,
      totalUnits: 0,
      pricedProductsCount: 0,
      totalProductsCount: 0,
      batchReceivedUnits: 0
    };
    const price = prod.selling_price !== null && Number(prod.selling_price) > 0 ? Number(prod.selling_price) : 0;
    const qty = Number(prod.total_qty) || 0;
    const recQty = Number(prod.total_received_qty) || 0;

    existingCat.totalUnits += qty;
    existingCat.totalProductsCount += 1;
    existingCat.batchReceivedUnits += recQty;
    if (price > 0) {
      existingCat.pricedProductsCount += 1;
      existingCat.inventoryValue += qty * price;
    }
    categoryValueMap.set(catKey, existingCat);
  }

  productsNearingExpiry.sort((a, b) => a.days_left - b.days_left);

  // Stock movement totals per category for turnover analytics
  const movementRows = db.prepare(`
    SELECT category,
      COALESCE(SUM(CASE WHEN direction = 'in' THEN quantity ELSE 0 END), 0) as units_in,
      COALESCE(SUM(CASE WHEN direction = 'out' THEN quantity ELSE 0 END), 0) as units_out
    FROM stock_movements
    GROUP BY category
  `).all() as Array<{ category: string; units_in: number; units_out: number }>;

  const movementMap = new Map<string, { in: number; out: number }>();
  for (const row of movementRows) {
    movementMap.set(row.category, { in: Number(row.units_in) || 0, out: Number(row.units_out) || 0 });
  }

  let totalInventoryValue = 0;
  for (const val of categoryValueMap.values()) {
    totalInventoryValue += val.inventoryValue;
  }

  const allCategoryNames = Array.from(new Set([...categoryValueMap.keys(), ...movementMap.keys()]));

  const valueDistribution = Array.from(categoryValueMap.entries())
    .map(([category, stat]) => ({
      category,
      inventoryValue: Math.round(stat.inventoryValue),
      totalUnits: stat.totalUnits,
      sharePct: totalInventoryValue > 0 ? Math.round((stat.inventoryValue / totalInventoryValue) * 1000) / 10 : 0,
      pricedProductsCount: stat.pricedProductsCount,
      totalProductsCount: stat.totalProductsCount
    }))
    .sort((a, b) => b.inventoryValue - a.inventoryValue || b.totalUnits - a.totalUnits || a.category.localeCompare(b.category));

  let overallUnitsReceived = 0;
  let overallUnitsDispensed = 0;

  const turnoverRates = allCategoryNames
    .map((category) => {
      const catStats = categoryValueMap.get(category);
      const mov = movementMap.get(category) || { in: 0, out: 0 };
      const currentStock = catStats?.totalUnits || 0;
      const batchReceived = catStats?.batchReceivedUnits || 0;
      const unitsReceived = Math.max(mov.in, batchReceived, currentStock);
      const unitsDispensed = Math.max(mov.out, Math.max(0, batchReceived - currentStock));

      overallUnitsReceived += unitsReceived;
      overallUnitsDispensed += unitsDispensed;

      const avgInventory = Math.max(currentStock, (unitsReceived + currentStock) / 2, 1);
      const turnoverRate = unitsDispensed > 0 ? Math.round((unitsDispensed / avgInventory) * 100) / 100 : 0;
      const sellThroughRate =
        unitsReceived > 0 ? Math.min(100, Math.round((unitsDispensed / unitsReceived) * 1000) / 10) : 0;

      return {
        category,
        unitsReceived,
        unitsDispensed,
        currentStock,
        turnoverRate,
        sellThroughRate
      };
    })
    .sort((a, b) => b.turnoverRate - a.turnoverRate || b.unitsDispensed - a.unitsDispensed || a.category.localeCompare(b.category));

  const overallAvgInventory = Math.max(totalStock, (overallUnitsReceived + totalStock) / 2, 1);
  const overallTurnoverRate =
    overallUnitsDispensed > 0 ? Math.round((overallUnitsDispensed / overallAvgInventory) * 100) / 100 : 0;

  const curMonthNum = now.getMonth() + 1;
  const curYearNum = now.getFullYear();
  const categoryBreakdown = db.prepare(`
    SELECT p.category,
      COALESCE(SUM(b.current_quantity), 0) as total_qty,
      COALESCE(SUM(CASE WHEN b.has_expiry = 1 AND (b.expiry_year < ? OR (b.expiry_year = ? AND b.expiry_month < ?)) THEN b.current_quantity ELSE 0 END), 0) as expired_qty
    FROM products p
    LEFT JOIN product_batches b ON p.id = b.product_id
    GROUP BY p.category
  `).all(curYearNum, curYearNum, curMonthNum) as any[];

  const recentNotifications = db.prepare(`
    SELECT n.*, p.name as product_name
    FROM notifications n
    LEFT JOIN products p ON n.product_id = p.id
    WHERE n.type IN ('expired', 'expiry_this_month', 'expiry_1_month', 'expiry_2_months', 'expiry_3_months')
    ORDER BY n.created_at DESC
    LIMIT 6
  `).all();

  const unreadCountRow = db.prepare(`
    SELECT count(*) as count FROM notifications
    WHERE is_read = 0 AND type IN ('expired', 'expiry_this_month', 'expiry_1_month', 'expiry_2_months', 'expiry_3_months')
  `).get() as { count: number };
  const storeRow = db.prepare(`SELECT store_name FROM store_info ORDER BY id ASC LIMIT 1`).get() as any;

  return {
    metrics: {
      totalProducts,
      totalStock,
      totalAssets,
      lowStockCount: lowStockProducts.length,
      expiringWithin30DaysCount: expiringWithin30DaysBatches.length,
      expiringSoonCount: expiring3MonthsCount + expiring2MonthsCount + expiring1MonthCount,
      expiring3MonthsCount,
      expiring2MonthsCount,
      expiring1MonthCount,
      expiredCount,
      unreadNotificationsCount: unreadCountRow.count,
      storeName: storeRow ? storeRow.store_name : 'BF Suma Health Store',
      currency,
      totalInventoryValue: Math.round(totalInventoryValue),
      overallTurnoverRate
    },
    lowStockProducts: lowStockProducts.slice(0, 8),
    expiringWithin30DaysBatches,
    productsNearingExpiry: productsNearingExpiry.slice(0, 8),
    categoryBreakdown,
    valueDistribution,
    turnoverRates,
    recentNotifications
  };
}

function buildProductsList(filters?: {
  search?: string;
  category?: string;
  expiryStatus?: string;
  sortBy?: string;
  sortOrder?: string;
}) {
  const { search, category, expiryStatus, sortBy = 'name', sortOrder = 'asc' } = filters || {};
  const now = new Date();

  const products = db.prepare(`
    SELECT p.*,
      COALESCE(SUM(b.current_quantity), 0) as total_quantity
    FROM products p
    LEFT JOIN product_batches b ON p.id = b.product_id
    GROUP BY p.id
  `).all() as any[];

  const batches = db.prepare(`
    SELECT * FROM product_batches WHERE current_quantity > 0 ORDER BY expiry_year ASC, expiry_month ASC
  `).all() as any[];

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  const enriched = products.map(p => {
    const prodBatches = batches.filter(b => b.product_id === p.id);
    let earliestExpiry: any = null;
    let hasExpiredBatch = false;
    let saleableStock = 0;

    prodBatches.forEach(b => {
      const calc = calculateBatchExpiry(b.has_expiry, b.expiry_month, b.expiry_year, now);
      if (calc.status === 'expired') {
        hasExpiredBatch = true;
      } else {
        saleableStock += b.current_quantity;
      }

      if (b.has_expiry) {
        if (!earliestExpiry || calc.daysLeft < earliestExpiry.daysLeft) {
          earliestExpiry = {
            month: b.expiry_month,
            year: b.expiry_year,
            formatted: `${monthNames[(b.expiry_month || 1) - 1]} ${b.expiry_year}`,
            daysLeft: calc.daysLeft,
            status: calc.status,
            label: calc.label
          };
        }
      }
    });

    let overallExpiryStatus = 'no_expiry';
    if (earliestExpiry) {
      overallExpiryStatus = earliestExpiry.status;
    }

    return {
      ...p,
      saleable_stock: saleableStock,
      batches_count: prodBatches.length,
      expiry_status: overallExpiryStatus,
      next_expiry: earliestExpiry ? earliestExpiry.formatted : 'N/A',
      next_expiry_days_left: earliestExpiry ? earliestExpiry.daysLeft : 9999,
      has_expired_batches: hasExpiredBatch
    };
  });

  let filtered = enriched;
  if (search && typeof search === 'string') {
    const q = search.toLowerCase();
    filtered = filtered.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.product_code.toLowerCase().includes(q) ||
      (p.barcode && String(p.barcode).toLowerCase().includes(q))
    );
  }

  if (category && typeof category === 'string' && category !== 'all') {
    filtered = filtered.filter(p => p.category === category);
  }

  if (expiryStatus && typeof expiryStatus === 'string' && expiryStatus !== 'all') {
    if (expiryStatus === 'expiring_soon') {
      filtered = filtered.filter(p => ['expiring_3_months', 'expiring_2_months', 'expiring_1_month', 'expiring_this_month'].includes(p.expiry_status));
    } else {
      filtered = filtered.filter(p => p.expiry_status === expiryStatus);
    }
  }

  filtered.sort((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];
    if (typeof valA === 'string' && typeof valB === 'string') {
      const cmp = valA.localeCompare(valB, undefined, { sensitivity: 'base', numeric: true });
      return sortOrder === 'desc' ? -cmp : cmp;
    }
    if (valA < valB) return sortOrder === 'desc' ? 1 : -1;
    if (valA > valB) return sortOrder === 'desc' ? -1 : 1;
    return 0;
  });

  return filtered;
}

// Unified single-pass workspace endpoint
apiRouter.get('/workspace', (_req: Request, res: Response) => {
  try {
    const dashboard = buildDashboardData();
    const products = buildProductsList();
    const assets = db.prepare(`SELECT * FROM assets ORDER BY name ASC`).all();
    const notifications = db.prepare(`
      SELECT n.*, p.name as product_name, p.product_code
      FROM notifications n
      LEFT JOIN products p ON n.product_id = p.id
      WHERE n.type IN ('expired', 'expiry_this_month', 'expiry_1_month', 'expiry_2_months', 'expiry_3_months')
      ORDER BY n.is_read ASC, n.created_at DESC
    `).all();
    const unreadCountRow = db.prepare(`
      SELECT count(*) as count FROM notifications
      WHERE is_read = 0 AND type IN ('expired', 'expiry_this_month', 'expiry_1_month', 'expiry_2_months', 'expiry_3_months')
    `).get() as { count: number };
    const store = getStoreSnapshot();
    const settings = getSettingsSnapshot();

    res.json({
      dashboard,
      products,
      assets,
      notifications,
      unreadCount: unreadCountRow.count,
      store,
      settings
    });
  } catch (error: any) {
    console.error('Error fetching workspace snapshot:', error);
    res.status(500).json({ error: error.message || 'Failed to load workspace snapshot' });
  }
});

// ==========================================
// DASHBOARD ENDPOINT
// ==========================================
apiRouter.get('/dashboard', (_req: Request, res: Response) => {
  try {
    res.json(buildDashboardData());
  } catch (error: any) {
    console.error('Error fetching dashboard:', error);
    res.status(500).json({ error: error.message || 'Failed to fetch dashboard data' });
  }
});

// ==========================================
// PRODUCTS MANAGEMENT ENDPOINTS
// ==========================================
apiRouter.get('/products', (req: Request, res: Response) => {
  try {
    const { search, category, expiryStatus, sortBy = 'name', sortOrder = 'asc' } = req.query;
    const filtered = buildProductsList({
      search: typeof search === 'string' ? search : undefined,
      category: typeof category === 'string' ? category : undefined,
      expiryStatus: typeof expiryStatus === 'string' ? expiryStatus : undefined,
      sortBy: typeof sortBy === 'string' ? sortBy : 'name',
      sortOrder: typeof sortOrder === 'string' ? sortOrder : 'asc'
    });

    res.json(filtered);
  } catch (error: any) {
    console.error('Error fetching products:', error);
    res.status(500).json({ error: error.message });
  }
});

// Barcode / Product Code / Batch Number instant lookup
apiRouter.get('/products/lookup', (req: Request, res: Response) => {
  try {
    const rawCode = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    if (!rawCode) {
      return res.status(400).json({ error: 'Scanned code is required.' });
    }

    const upperCode = rawCode.toUpperCase();
    let matchedBy: 'barcode' | 'product_code' | 'batch_number' | null = null;
    let matchedBatchNumber: string | null = null;

    // 1. Exact barcode match (case-insensitive)
    let product = db
      .prepare(`SELECT * FROM products WHERE UPPER(TRIM(COALESCE(barcode, ''))) = ? LIMIT 1`)
      .get(upperCode) as any;
    if (product) {
      matchedBy = 'barcode';
    }

    // 2. Exact platform product code match
    if (!product) {
      product = db
        .prepare(`SELECT * FROM products WHERE UPPER(TRIM(product_code)) = ? LIMIT 1`)
        .get(upperCode) as any;
      if (product) {
        matchedBy = 'product_code';
      }
    }

    // 3. Exact batch number match
    if (!product) {
      const batchRow = db
        .prepare(`SELECT product_id, batch_number FROM product_batches WHERE UPPER(TRIM(batch_number)) = ? LIMIT 1`)
        .get(upperCode) as { product_id: number; batch_number: string } | undefined;
      if (batchRow) {
        product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(batchRow.product_id) as any;
        if (product) {
          matchedBy = 'batch_number';
          matchedBatchNumber = batchRow.batch_number;
        }
      }
    }

    if (!product) {
      return res.json({
        found: false,
        code: rawCode,
        product: null
      });
    }

    const batches = db.prepare(`
      SELECT * FROM product_batches WHERE product_id = ? ORDER BY current_quantity > 0 DESC, expiry_year ASC, expiry_month ASC, id ASC
    `).all(product.id) as any[];

    const now = new Date();
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    const enrichedBatches = batches.map(b => {
      const calc = calculateBatchExpiry(b.has_expiry, b.expiry_month, b.expiry_year, now);
      return {
        ...b,
        expiry_status: calc.status,
        expiry_label: calc.label,
        days_left: calc.daysLeft,
        diff_months: calc.diffMonths,
        formatted_expiry: b.has_expiry && b.expiry_month ? `${monthNames[b.expiry_month - 1]} ${b.expiry_year}` : 'N/A'
      };
    });

    const totalStock = enrichedBatches.reduce((acc, b) => acc + b.current_quantity, 0);
    const saleableStock = enrichedBatches
      .filter(b => b.expiry_status !== 'expired')
      .reduce((acc, b) => acc + b.current_quantity, 0);

    const activeExpiringBatches = enrichedBatches.filter(b => b.current_quantity > 0 && b.has_expiry);
    const earliest = activeExpiringBatches.length > 0
      ? activeExpiringBatches.reduce((min, b) => (b.days_left < min.days_left ? b : min), activeExpiringBatches[0])
      : null;

    res.json({
      found: true,
      code: rawCode,
      matchedBy,
      matchedBatchNumber,
      product: {
        ...product,
        total_quantity: totalStock,
        saleable_stock: saleableStock,
        batches_count: enrichedBatches.filter(b => b.current_quantity > 0).length,
        expiry_status: earliest ? earliest.expiry_status : 'no_expiry',
        next_expiry: earliest ? earliest.formatted_expiry : 'N/A',
        next_expiry_days_left: earliest ? earliest.days_left : 9999,
        has_expired_batches: enrichedBatches.some(b => b.current_quantity > 0 && b.expiry_status === 'expired'),
        batches: enrichedBatches
      }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Link or update a physical barcode on an existing product
apiRouter.patch('/products/:id/barcode', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const rawBarcode = req.body?.barcode;
    const cleanBarcode = typeof rawBarcode === 'string' && rawBarcode.trim() ? rawBarcode.trim() : null;

    const existing = db.prepare(`SELECT id, name FROM products WHERE id = ?`).get(id) as { id: number; name: string } | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    if (cleanBarcode) {
      const conflict = db
        .prepare(`SELECT id, name FROM products WHERE UPPER(TRIM(COALESCE(barcode, ''))) = ? AND id != ? LIMIT 1`)
        .get(cleanBarcode.toUpperCase(), id) as { id: number; name: string } | undefined;
      if (conflict) {
        return res.status(400).json({
          error: `Barcode "${cleanBarcode}" is already linked to "${conflict.name}".`
        });
      }
    }

    db.prepare(`
      UPDATE products
      SET barcode = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(cleanBarcode, id);

    res.json({
      success: true,
      productId: id,
      barcode: cleanBarcode,
      message: cleanBarcode
        ? `Barcode "${cleanBarcode}" linked to ${existing.name}.`
        : `Barcode removed from ${existing.name}.`
    });
  } catch (error: any) {
    if (error.message && error.message.includes('UNIQUE constraint failed: products.barcode')) {
      return res.status(400).json({ error: 'This barcode is already linked to another product.' });
    }
    res.status(500).json({ error: error.message });
  }
});

apiRouter.get('/products/:id', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id) as any;
    if (!product) {
      return res.status(404).json({ error: 'Product not found' });
    }

    const batches = db.prepare(`
      SELECT * FROM product_batches WHERE product_id = ? ORDER BY current_quantity > 0 DESC, expiry_year ASC, expiry_month ASC, id ASC
    `).all(id) as any[];

    const now = new Date();
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    const enrichedBatches = batches.map(b => {
      const calc = calculateBatchExpiry(b.has_expiry, b.expiry_month, b.expiry_year, now);
      return {
        ...b,
        expiry_status: calc.status,
        expiry_label: calc.label,
        days_left: calc.daysLeft,
        diff_months: calc.diffMonths,
        formatted_expiry: b.has_expiry && b.expiry_month ? `${monthNames[b.expiry_month - 1]} ${b.expiry_year}` : 'N/A'
      };
    });

    const totalStock = enrichedBatches.reduce((acc, b) => acc + b.current_quantity, 0);
    const saleableStock = enrichedBatches
      .filter(b => b.expiry_status !== 'expired')
      .reduce((acc, b) => acc + b.current_quantity, 0);

    res.json({
      ...product,
      total_quantity: totalStock,
      saleable_stock: saleableStock,
      batches: enrichedBatches
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// QUICK ADJUST OR DIRECT SET TOTAL STOCK INLINE
apiRouter.post('/products/:id/quick-adjust', (req: Request, res: Response) => {
  try {
    const productId = parseInt(req.params.id, 10);
    const { delta, targetTotal } = req.body || {};

    const hasTargetTotal = targetTotal !== undefined && targetTotal !== null && targetTotal !== '';
    const parsedTarget = hasTargetTotal ? Number(targetTotal) : NaN;
    const parsedDelta = delta !== undefined && delta !== null && delta !== '' ? Number(delta) : NaN;

    if (hasTargetTotal) {
      if (!Number.isFinite(parsedTarget) || parsedTarget < 0 || !Number.isInteger(parsedTarget)) {
        return res.status(400).json({ error: 'Total stock must be a whole number (0 or greater).' });
      }
    } else if (!Number.isFinite(parsedDelta) || parsedDelta === 0 || !Number.isInteger(parsedDelta)) {
      return res.status(400).json({ error: 'Please enter a valid whole number to adjust stock.' });
    }

    const adjustTx = db.transaction(() => {
      const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(productId) as any;
      if (!product) throw new Error('Product not found');

      const currentRow = db.prepare(`
        SELECT COALESCE(SUM(current_quantity), 0) as total FROM product_batches WHERE product_id = ?
      `).get(productId) as { total: number };
      const currentTotal = currentRow.total;

      const diff = hasTargetTotal ? parsedTarget - currentTotal : parsedDelta;

      if (diff === 0) {
        return { newTotal: currentTotal, newProductCode: undefined, diff: 0 };
      }

      if (diff > 0) {
        // Adding stock: Add to existing active batch or create a new auto-batch
        const activeBatch = db.prepare(`
          SELECT * FROM product_batches
          WHERE product_id = ? AND current_quantity > 0
          ORDER BY id DESC LIMIT 1
        `).get(productId) as any;

        if (activeBatch) {
          db.prepare(`
            UPDATE product_batches
            SET current_quantity = current_quantity + ?, updated_at = datetime('now')
            WHERE id = ?
          `).run(diff, activeBatch.id);
        } else {
          const batchNum = generateBatchNumber();
          db.prepare(`
            INSERT INTO product_batches (
              batch_number, product_id, quantity_received, current_quantity,
              expiry_month, expiry_year, has_expiry
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(batchNum, productId, diff, diff, 12, 2027, 1);
        }
      } else {
        // Reducing stock: Deduct diff in FEFO order
        let needed = Math.abs(diff);

        if (currentTotal < needed) {
          throw new Error(`Cannot reduce ${needed} units: only ${currentTotal} units available in stock.`);
        }

        const batches = db.prepare(`
          SELECT * FROM product_batches
          WHERE product_id = ? AND current_quantity > 0
          ORDER BY expiry_year ASC, expiry_month ASC, id ASC
        `).all(productId) as any[];

        for (const b of batches) {
          if (needed <= 0) break;
          const deduct = Math.min(b.current_quantity, needed);
          db.prepare(`
            UPDATE product_batches
            SET current_quantity = current_quantity - ?, updated_at = datetime('now')
            WHERE id = ?
          `).run(deduct, b.id);
          needed -= deduct;
        }
      }

      // Automatically rotate to a brand-new non-sequential product code on every stock increase or decrease
      const newProductCode = rotateProductCode(productId);

      recordStockMovement({
        productId,
        productName: product.name,
        category: product.category,
        direction: diff > 0 ? 'in' : 'out',
        quantity: Math.abs(diff),
        source: hasTargetTotal ? 'exact_stock' : 'quick_adjust'
      });

      // Return updated total stock
      const updatedTotalRow = db.prepare(`
        SELECT COALESCE(SUM(current_quantity), 0) as total FROM product_batches WHERE product_id = ?
      `).get(productId) as { total: number };

      return { newTotal: updatedTotalRow.total, newProductCode, diff };
    });

    const { newTotal, newProductCode, diff } = adjustTx();
    if (diff !== 0) {
      evaluateAndGenerateNotifications();
    }

    res.json({
      success: true,
      productId,
      newTotal,
      newProductCode,
      unchanged: diff === 0,
      message:
        diff === 0
          ? 'Stock unchanged.'
          : hasTargetTotal
            ? `Total stock set to ${newTotal} units.`
            : diff > 0
              ? `Added ${diff} units.`
              : `Reduced ${Math.abs(diff)} units.`
    });
  } catch (error: any) {
    console.error('Error quick adjusting stock:', error);
    res.status(400).json({ error: error.message });
  }
});

// Create product (product code is automatically generated and non-sequential)
apiRouter.post('/products', (req: Request, res: Response) => {
  try {
    const {
      name,
      category,
      barcode = null,
      unit_of_measurement = 'Unit',
      min_stock_level = 10,
      description = null,
      selling_price = null,
      image_url = '',
      initial_quantity = 0,
      has_expiry = 1,
      expiry_month = null,
      expiry_year = null
    } = req.body;

    if (!name || !category) {
      return res.status(400).json({ error: 'Product name and category are required.' });
    }

    const cleanBarcode = typeof barcode === 'string' && barcode.trim() ? barcode.trim() : null;
    if (cleanBarcode) {
      const conflict = db
        .prepare(`SELECT id, name FROM products WHERE UPPER(TRIM(COALESCE(barcode, ''))) = ? LIMIT 1`)
        .get(cleanBarcode.toUpperCase()) as { id: number; name: string } | undefined;
      if (conflict) {
        return res.status(400).json({ error: `Barcode "${cleanBarcode}" is already assigned to "${conflict.name}".` });
      }
    }

    const finalProductCode = generateProductCode();
    const cleanUnit = (typeof unit_of_measurement === 'string' && unit_of_measurement.trim()) ? unit_of_measurement.trim() : 'Unit';

    const insertTx = db.transaction(() => {
      const insertProdStmt = db.prepare(`
        INSERT INTO products (
          product_code, barcode, name, category, unit_of_measurement, min_stock_level,
          description, selling_price, image_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const prodResult = insertProdStmt.run(
        finalProductCode,
        cleanBarcode,
        name.trim(),
        category.trim(),
        cleanUnit,
        Number(min_stock_level) || 10,
        description ? String(description).trim() : null,
        selling_price ? Number(selling_price) : null,
        image_url ? image_url.trim() : null
      );

      const productId = prodResult.lastInsertRowid;
      let generatedBatch: any = null;

      const qty = Number(initial_quantity);
      if (qty > 0) {
        const batchNum = generateBatchNumber();
        const insertBatchStmt = db.prepare(`
          INSERT INTO product_batches (
            batch_number, product_id, quantity_received, current_quantity,
            expiry_month, expiry_year, has_expiry
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `);

        insertBatchStmt.run(
          batchNum,
          productId,
          qty,
          qty,
          has_expiry ? (expiry_month ? Number(expiry_month) : null) : null,
          has_expiry ? (expiry_year ? Number(expiry_year) : null) : null,
          has_expiry ? 1 : 0
        );

        recordStockMovement({
          productId: Number(productId),
          productName: name.trim(),
          category: category.trim(),
          direction: 'in',
          quantity: qty,
          source: 'initial_stock'
        });

        generatedBatch = {
          batch_number: batchNum,
          quantity: qty
        };
      }

      return { productId, productCode: finalProductCode, generatedBatch };
    });

    const result = insertTx();
    evaluateAndGenerateNotifications();

    res.status(201).json({
      success: true,
      id: result.productId,
      product_code: result.productCode,
      generatedBatch: result.generatedBatch,
      message: 'Product created successfully'
    });
  } catch (error: any) {
    if (error.message && error.message.includes('UNIQUE constraint failed: products.product_code')) {
      return res.status(400).json({ error: 'Product with this code already exists.' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Update product (preserves platform-managed product code)
apiRouter.put('/products/:id', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const {
      name,
      category,
      barcode,
      unit_of_measurement,
      min_stock_level,
      description,
      selling_price,
      image_url
    } = req.body;

    if (!name || !category) {
      return res.status(400).json({ error: 'Product name and category are required.' });
    }

    const existing = db.prepare(`SELECT unit_of_measurement, barcode FROM products WHERE id = ?`).get(id) as { unit_of_measurement: string; barcode: string | null } | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const nextBarcode =
      barcode === undefined
        ? existing.barcode
        : (typeof barcode === 'string' && barcode.trim() ? barcode.trim() : null);

    if (nextBarcode) {
      const conflict = db
        .prepare(`SELECT id, name FROM products WHERE UPPER(TRIM(COALESCE(barcode, ''))) = ? AND id != ? LIMIT 1`)
        .get(nextBarcode.toUpperCase(), id) as { id: number; name: string } | undefined;
      if (conflict) {
        return res.status(400).json({ error: `Barcode "${nextBarcode}" is already assigned to "${conflict.name}".` });
      }
    }

    const cleanUnit = (typeof unit_of_measurement === 'string' && unit_of_measurement.trim())
      ? unit_of_measurement.trim()
      : (existing.unit_of_measurement || 'Unit');

    const stmt = db.prepare(`
      UPDATE products SET
        name = ?,
        category = ?,
        barcode = ?,
        unit_of_measurement = ?,
        min_stock_level = ?,
        description = ?,
        selling_price = ?,
        image_url = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run(
      name.trim(),
      category.trim(),
      nextBarcode,
      cleanUnit,
      Number(min_stock_level) || 10,
      description !== undefined ? (description ? String(description).trim() : null) : null,
      selling_price ? Number(selling_price) : null,
      image_url || null,
      id
    );

    evaluateAndGenerateNotifications();
    res.json({ success: true, message: 'Product updated successfully' });
  } catch (error: any) {
    if (error.message && error.message.includes('UNIQUE constraint failed: products.barcode')) {
      return res.status(400).json({ error: 'This barcode is already assigned to another product.' });
    }
    res.status(500).json({ error: error.message });
  }
});

apiRouter.delete('/products/:id', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    db.prepare(`DELETE FROM products WHERE id = ?`).run(id);
    evaluateAndGenerateNotifications();
    res.json({ success: true, message: 'Product deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Add stock batch (rotates product code automatically)
apiRouter.post('/products/:id/batches', (req: Request, res: Response) => {
  try {
    const productId = parseInt(req.params.id, 10);
    const {
      quantity_received,
      has_expiry = 1,
      expiry_month,
      expiry_year
    } = req.body;

    const qty = Number(quantity_received);
    if (!qty || qty <= 0) {
      return res.status(400).json({ error: 'Quantity received must be greater than zero.' });
    }

    const batchNumber = generateBatchNumber();

    const addBatchTx = db.transaction(() => {
      const product = db.prepare(`SELECT id, name, category FROM products WHERE id = ?`).get(productId) as { id: number; name: string; category: string } | undefined;
      if (!product) {
        throw new Error('Product not found.');
      }

      const insertStmt = db.prepare(`
        INSERT INTO product_batches (
          batch_number, product_id, quantity_received, current_quantity,
          expiry_month, expiry_year, has_expiry
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      const result = insertStmt.run(
        batchNumber,
        productId,
        qty,
        qty,
        has_expiry ? Number(expiry_month) : null,
        has_expiry ? Number(expiry_year) : null,
        has_expiry ? 1 : 0
      );

      recordStockMovement({
        productId,
        productName: product.name,
        category: product.category,
        direction: 'in',
        quantity: qty,
        source: 'add_batch'
      });

      const newProductCode = rotateProductCode(productId);
      return { batchId: result.lastInsertRowid, newProductCode };
    });

    const { batchId, newProductCode } = addBatchTx();
    evaluateAndGenerateNotifications();

    res.status(201).json({
      success: true,
      batch_id: batchId,
      batch_number: batchNumber,
      quantity_received: qty,
      newProductCode,
      message: `Stock batch ${batchNumber} added successfully.`
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Reduce stock directly (rotates product code automatically)
apiRouter.post('/products/:id/reduce-stock', (req: Request, res: Response) => {
  try {
    const productId = parseInt(req.params.id, 10);
    const { quantity } = req.body;

    const qtyToDeduct = Number(quantity);
    if (!qtyToDeduct || qtyToDeduct <= 0) {
      return res.status(400).json({ error: 'Deduction quantity must be greater than zero.' });
    }

    const reduceTx = db.transaction(() => {
      const product = db.prepare(`SELECT id, name, category FROM products WHERE id = ?`).get(productId) as { id: number; name: string; category: string } | undefined;
      if (!product) {
        throw new Error('Product not found.');
      }

      const batches = db.prepare(`
        SELECT * FROM product_batches
        WHERE product_id = ? AND current_quantity > 0
        ORDER BY expiry_year ASC, expiry_month ASC, id ASC
      `).all(productId) as any[];

      let remaining = qtyToDeduct;
      for (const b of batches) {
        if (remaining <= 0) break;
        const deduct = Math.min(b.current_quantity, remaining);
        db.prepare(`
          UPDATE product_batches 
          SET current_quantity = current_quantity - ?, updated_at = datetime('now')
          WHERE id = ?
        `).run(deduct, b.id);
        remaining -= deduct;
      }

      if (remaining > 0) {
        throw new Error(`Insufficient stock. Could not deduct remaining ${remaining} units.`);
      }

      recordStockMovement({
        productId,
        productName: product.name,
        category: product.category,
        direction: 'out',
        quantity: qtyToDeduct,
        source: 'reduce_stock'
      });

      return rotateProductCode(productId);
    });

    const newProductCode = reduceTx();
    evaluateAndGenerateNotifications();

    res.json({
      success: true,
      newProductCode,
      message: `Successfully deducted ${qtyToDeduct} units.`
    });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// ==========================================
// ASSETS ENDPOINTS
// ==========================================
apiRouter.get('/assets', (req: Request, res: Response) => {
  try {
    const { search, category, condition, status, location } = req.query;

    let query = `SELECT * FROM assets WHERE 1=1`;
    const params: any[] = [];

    if (search && typeof search === 'string') {
      query += ` AND (name LIKE ? OR manufacturer LIKE ? OR model LIKE ? OR serial_number LIKE ? OR assigned_department LIKE ?)`;
      const term = `%${search}%`;
      params.push(term, term, term, term, term);
    }

    if (category && typeof category === 'string' && category !== 'all') {
      query += ` AND category = ?`;
      params.push(category);
    }

    if (condition && typeof condition === 'string' && condition !== 'all') {
      query += ` AND condition = ?`;
      params.push(condition);
    }

    if (status && typeof status === 'string' && status !== 'all') {
      query += ` AND status = ?`;
      params.push(status);
    }

    if (location && typeof location === 'string' && location !== 'all') {
      query += ` AND assigned_location = ?`;
      params.push(location);
    }

    query += ` ORDER BY name ASC`;

    const assets = db.prepare(query).all(...params);
    res.json(assets);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.post('/assets', (req: Request, res: Response) => {
  try {
    const {
      name,
      category,
      quantity = 1,
      condition = 'Good',
      status = 'Available',
      description = '',
      manufacturer = '',
      model = '',
      serial_number = '',
      assigned_location = '',
      assigned_department = '',
      notes = ''
    } = req.body;

    if (!name || !category || !condition || !status) {
      return res.status(400).json({ error: 'Asset name, category, condition, and status are required.' });
    }

    const stmt = db.prepare(`
      INSERT INTO assets (
        name, category, quantity, condition, status, description,
        manufacturer, model, serial_number, assigned_location, assigned_department, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const result = stmt.run(
      name.trim(),
      category.trim(),
      Number(quantity) || 1,
      condition.trim(),
      status.trim(),
      description ? description.trim() : null,
      manufacturer ? manufacturer.trim() : null,
      model ? model.trim() : null,
      serial_number ? serial_number.trim() : null,
      assigned_location ? assigned_location.trim() : null,
      assigned_department ? assigned_department.trim() : null,
      notes ? notes.trim() : null
    );

    res.status(201).json({
      success: true,
      id: result.lastInsertRowid,
      message: 'Office asset registered successfully'
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.put('/assets/:id', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const {
      name,
      category,
      quantity = 1,
      condition,
      status,
      description,
      manufacturer,
      model,
      serial_number,
      assigned_location,
      assigned_department,
      notes
    } = req.body;

    const stmt = db.prepare(`
      UPDATE assets SET
        name = ?,
        category = ?,
        quantity = ?,
        condition = ?,
        status = ?,
        description = ?,
        manufacturer = ?,
        model = ?,
        serial_number = ?,
        assigned_location = ?,
        assigned_department = ?,
        notes = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run(
      name.trim(),
      category.trim(),
      Number(quantity) || 1,
      condition.trim(),
      status.trim(),
      description || null,
      manufacturer || null,
      model || null,
      serial_number || null,
      assigned_location || null,
      assigned_department || null,
      notes || null,
      id
    );

    res.json({ success: true, message: 'Asset updated successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.patch('/assets/:id/condition-location', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { condition, assigned_location, status, notes } = req.body;

    const stmt = db.prepare(`
      UPDATE assets SET
        condition = COALESCE(?, condition),
        assigned_location = COALESCE(?, assigned_location),
        status = COALESCE(?, status),
        notes = COALESCE(?, notes),
        updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run(condition || null, assigned_location || null, status || null, notes || null, id);
    res.json({ success: true, message: 'Asset condition/location updated' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.delete('/assets/:id', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    db.prepare(`DELETE FROM assets WHERE id = ?`).run(id);
    res.json({ success: true, message: 'Asset deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// NOTIFICATIONS ENDPOINTS (Expiry Alerts Only)
// ==========================================
apiRouter.get('/notifications', (req: Request, res: Response) => {
  try {
    evaluateAndGenerateNotifications();
    const { filter = 'all' } = req.query;

    let query = `
      SELECT n.*, p.name as product_name, p.product_code
      FROM notifications n
      LEFT JOIN products p ON n.product_id = p.id
      WHERE n.type IN ('expired', 'expiry_this_month', 'expiry_1_month', 'expiry_2_months', 'expiry_3_months')
    `;
    const params: any[] = [];

    if (filter === 'unread') {
      query += ` AND n.is_read = 0`;
    } else if (filter === 'expiry') {
      query += ` AND n.type IN ('expiry_3_months', 'expiry_2_months', 'expiry_1_month', 'expiry_this_month')`;
    } else if (filter === 'expired') {
      query += ` AND n.type = 'expired'`;
    }

    query += ` ORDER BY n.is_read ASC, n.created_at DESC`;

    const notifications = db.prepare(query).all(...params);
    const unreadCountRow = db.prepare(`
      SELECT count(*) as count FROM notifications
      WHERE is_read = 0 AND type IN ('expired', 'expiry_this_month', 'expiry_1_month', 'expiry_2_months', 'expiry_3_months')
    `).get() as { count: number };

    res.json({
      notifications,
      unreadCount: unreadCountRow.count
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.patch('/notifications/:id/read', (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id, 10);
    db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ?`).run(id);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.post('/notifications/mark-all-read', (req: Request, res: Response) => {
  try {
    db.prepare(`UPDATE notifications SET is_read = 1`).run();
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// SETTINGS ENDPOINTS
// ==========================================
apiRouter.get('/settings', (req: Request, res: Response) => {
  try {
    const rows = db.prepare(`SELECT key, value FROM settings`).all() as any[];
    const settings: Record<string, any> = {};

    for (const r of rows) {
      try {
        settings[r.key] = JSON.parse(r.value);
      } catch {
        settings[r.key] = r.value;
      }
    }

    const store = db.prepare(`SELECT store_name FROM store_info ORDER BY id ASC LIMIT 1`).get() as any;
    if (store && store.store_name) {
      settings.store_name = store.store_name;
    }

    res.json(settings);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

apiRouter.put('/settings', (req: Request, res: Response) => {
  try {
    const updates = req.body;
    const updateStmt = db.prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `);

    const saveTx = db.transaction(() => {
      for (const [key, val] of Object.entries(updates)) {
        const serialized = typeof val === 'string' ? val : JSON.stringify(val);
        updateStmt.run(key, serialized);
      }
      if (updates.store_name) {
        db.prepare(`UPDATE store_info SET store_name = ?, updated_at = datetime('now') WHERE id = 1`).run(updates.store_name);
      }
    });

    saveTx();
    res.json({ success: true, message: 'Settings saved successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});
