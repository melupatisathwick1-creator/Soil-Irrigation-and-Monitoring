/* SoilSense — SQLite persistence layer (Node.js built-in node:sqlite, no external packages).
   Tables:
     app_state  — the farm/device/telemetry state document + revision counter
     users      — accounts with scrypt password hashes (never plaintext)
     sessions   — server-side login sessions (only SHA-256 hashes of cookie tokens are stored)
     audit_log  — lightweight trail of security-relevant events
     meta       — seed/schema metadata */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const SESSION_TTL_MS = 7 * 24 * 3600 * 1000;

// ---------- password hashing (scrypt) ----------
const SCRYPT_N = 16384, SCRYPT_R = 8, SCRYPT_P = 1, SCRYPT_KEYLEN = 64, SCRYPT_MAXMEM = 64 * 1024 * 1024;

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: SCRYPT_MAXMEM });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  try {
    const parts = String(stored || '').split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
    const N = Number(parts[1]), r = Number(parts[2]), p = Number(parts[3]);
    if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) return false;
    const salt = Buffer.from(parts[4], 'hex');
    const expected = Buffer.from(parts[5], 'hex');
    if (!salt.length || !expected.length) return false;
    const actual = crypto.scryptSync(String(password), salt, expected.length, { N, r, p, maxmem: SCRYPT_MAXMEM });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch (err) {
    return false;
  }
}

const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

// ---------- database ----------
function openDatabase(dbFile) {
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA synchronous = NORMAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      rev INTEGER NOT NULL,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      user_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('admin', 'farmer')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
      preferred_contact TEXT NOT NULL DEFAULT 'SMS',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      at TEXT NOT NULL,
      user_id TEXT,
      action TEXT NOT NULL,
      detail TEXT NOT NULL DEFAULT ''
    );
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  return db;
}

// ---------- users ----------
function publicUser(row) {
  return {
    user_id: row.user_id, name: row.name, email: row.email, phone: row.phone || '',
    role: row.role, status: row.status, preferred_contact: row.preferred_contact || 'SMS',
    created_at: row.created_at
  };
}

function listUsers(db) {
  return db.prepare('SELECT * FROM users ORDER BY created_at ASC, user_id ASC').all().map(publicUser);
}

function findUserByEmail(db, email) {
  return db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE').get(String(email || '').trim()) || null;
}

function findUserById(db, userId) {
  return db.prepare('SELECT * FROM users WHERE user_id = ?').get(String(userId || '')) || null;
}

function insertUser(db, u, password) {
  db.prepare(`INSERT INTO users (user_id, name, email, phone, password_hash, role, status, preferred_contact, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(u.user_id, u.name, u.email, u.phone || '', hashPassword(password), u.role, u.status, u.preferred_contact || 'SMS', u.created_at);
}

function updateUser(db, u, password) {
  if (password) {
    db.prepare(`UPDATE users SET name = ?, email = ?, phone = ?, role = ?, status = ?, preferred_contact = ?, password_hash = ? WHERE user_id = ?`)
      .run(u.name, u.email, u.phone || '', u.role, u.status, u.preferred_contact || 'SMS', hashPassword(password), u.user_id);
  } else {
    db.prepare(`UPDATE users SET name = ?, email = ?, phone = ?, role = ?, status = ?, preferred_contact = ? WHERE user_id = ?`)
      .run(u.name, u.email, u.phone || '', u.role, u.status, u.preferred_contact || 'SMS', u.user_id);
  }
}

// Insert or overwrite an account from the seed dataset (used on first boot and demo reset).
function upsertSeedUser(db, u, password) {
  const existing = findUserById(db, u.user_id);
  if (existing) updateUser(db, u, password); else insertUser(db, u, password);
  db.prepare('UPDATE users SET created_at = ? WHERE user_id = ?').run(u.created_at, u.user_id);
}

function updateUserStatus(db, userId, status) {
  db.prepare('UPDATE users SET status = ? WHERE user_id = ?').run(status, userId);
}

// ---------- sessions ----------
function createSession(db, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256(token);
  const now = Date.now();
  const createdAt = new Date(now).toISOString();
  const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
  db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)')
    .run(tokenHash, userId, createdAt, expiresAt, createdAt);
  return { token, expiresAt };
}

function findSession(db, token) {
  if (!token) return null;
  const tokenHash = sha256(token);
  const row = db.prepare('SELECT token_hash, user_id, created_at, expires_at, last_seen_at FROM sessions WHERE token_hash = ?').get(tokenHash);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  const userRow = findUserById(db, row.user_id);
  if (!userRow) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return { tokenHash, userRow };
}

function deleteSession(db, tokenHash) {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

function deleteExpiredSessions(db) {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
}

function hasActiveSessions(db) {
  return !!db.prepare('SELECT 1 AS present FROM sessions WHERE expires_at > ? LIMIT 1').get(new Date().toISOString());
}

// ---------- meta & audit ----------
function getMeta(db, key) {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
  return row ? row.value : null;
}

function setMeta(db, key, value) {
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

function logAudit(db, userId, action, detail) {
  try {
    db.prepare('INSERT INTO audit_log (at, user_id, action, detail) VALUES (?, ?, ?, ?)').run(new Date().toISOString(), userId || null, action, String(detail || ''));
  } catch (err) { /* auditing must never break a request */ }
}

module.exports = {
  SESSION_TTL_MS, hashPassword, verifyPassword, sha256,
  openDatabase, publicUser, listUsers, findUserByEmail, findUserById,
  insertUser, updateUser, updateUserStatus, upsertSeedUser,
  createSession, findSession, deleteSession, deleteExpiredSessions, hasActiveSessions,
  getMeta, setMeta, logAudit
};
