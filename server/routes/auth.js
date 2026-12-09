import express from 'express';
import {
  clearSessionCookie,
  createSessionToken,
  hashPassword,
  requireAuth,
  setSessionCookie,
  verifyPassword,
} from '../auth.js';

export function createAuthRouter(db) {
  const router = express.Router();

  async function getUserPayload(user) {
    if (!user) return null;
    if (user.role === 'student') {
      const profile = await db.get(
        'SELECT * FROM student_profiles WHERE user_id = $1',
        [user.id]
      );
      return { ...user, profile };
    }
    if (user.role === 'company') {
      const profile = await db.get(
        'SELECT * FROM company_profiles WHERE user_id = $1',
        [user.id]
      );
      return { ...user, profile };
    }
    return user;
  }

  router.get('/me', async (req, res) => {
    if (!req.user) return res.json({ user: null });
    return res.json({ user: await getUserPayload(req.user) });
  });

  router.post('/register/student', async (req, res) => {
    const { name, email, password, university, degree, graduationYear, skills, location } =
      req.body || {};

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ error: 'Name, email, and password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await db.get('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const result = await db.run(
      `INSERT INTO users (email, password_hash, role, name, status)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [normalizedEmail, hashPassword(password), 'student', name.trim(), 'active']
    );

    const userId = result.lastId;
    await db.run(
      `INSERT INTO student_profiles (user_id, university, degree, graduation_year, skills, location)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        userId,
        (university || '').trim(),
        (degree || '').trim(),
        (graduationYear || '').trim(),
        (skills || '').trim(),
        (location || '').trim(),
      ]
    );

    const user = await db.get(
      'SELECT id, email, role, name, status, created_at FROM users WHERE id = $1',
      [userId]
    );
    setSessionCookie(req, res, createSessionToken({ userId: user.id, role: user.role }));
    return res.status(201).json({ user: await getUserPayload(user) });
  });

  router.post('/register/company', async (req, res) => {
    const {
      contactName,
      email,
      password,
      companyName,
      industry,
      website,
      location,
      size,
      description,
    } = req.body || {};

    if (!contactName?.trim() || !companyName?.trim() || !email?.trim() || !password) {
      return res
        .status(400)
        .json({ error: 'Contact name, company name, email, and password are required.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await db.get('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const result = await db.run(
      `INSERT INTO users (email, password_hash, role, name, status)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [normalizedEmail, hashPassword(password), 'company', contactName.trim(), 'active']
    );

    const userId = result.lastId;
    await db.run(
      `INSERT INTO company_profiles (user_id, company_name, industry, website, location, size, description, verified)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 0)`,
      [
        userId,
        companyName.trim(),
        (industry || '').trim(),
        (website || '').trim(),
        (location || '').trim(),
        (size || '').trim(),
        (description || '').trim(),
      ]
    );

    const user = await db.get(
      'SELECT id, email, role, name, status, created_at FROM users WHERE id = $1',
      [userId]
    );
    setSessionCookie(req, res, createSessionToken({ userId: user.id, role: user.role }));
    return res.status(201).json({ user: await getUserPayload(user) });
  });

  router.post('/login', async (req, res) => {
    const { email, password } = req.body || {};
    if (!email?.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await db.get('SELECT * FROM users WHERE email = $1', [normalizedEmail]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (user.status === 'suspended') {
      return res
        .status(403)
        .json({ error: 'Your account has been suspended. Please contact an administrator.' });
    }
    setSessionCookie(req, res, createSessionToken({ userId: user.id, role: user.role }));
    const { password_hash: _, ...safeUser } = user;
    return res.json({ user: await getUserPayload(safeUser) });
  });

  router.post('/logout', requireAuth, (req, res) => {
    clearSessionCookie(req, res);
    return res.json({ ok: true });
  });

  return router;
}
