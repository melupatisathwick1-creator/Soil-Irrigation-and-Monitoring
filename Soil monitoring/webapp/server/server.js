#!/usr/bin/env node
/* SoilSense backend — zero-dependency Node.js (>= 22.5) HTTP API + SQLite persistence.
 *
 *   Start:  node server/server.js            (or: npm start, from the webapp folder)
 *   Reset:  node server/server.js --reset    (restore the demo seed in the database)
 *   Open:   node server/server.js --open     (start and open the portal in the default browser)
 *
 * Environment variables:
 *   PORT (default 3000) · HOST (default 127.0.0.1) · SOILSENSE_DB (SQLite file path)
 *   SOILSENSE_TICK_MS (telemetry simulation interval, default 4000)
 *   SOILSENSE_COOKIE_SECURE=1 (force Secure cookies when serving over HTTPS via a proxy)
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { exec } = require('node:child_process');

const WEB_ROOT = path.resolve(__dirname, '..');

// The frontend modules are UMD-style and also load in Node: reuse the same utilities, seed,
// domain rules and telemetry simulation on the server so validation is identical in both modes.
['utils.js', 'seed.js', 'store.js', 'domain.js'].forEach((file) => require(path.join(WEB_ROOT, 'js', file)));
const SM = globalThis.SM;
const store = SM.store;
store.save = () => true; // this server persists state explicitly to SQLite

const dbm = require('./db');

const PORT = Number(process.env.PORT || process.env.SOILSENSE_PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const DB_FILE = process.env.SOILSENSE_DB
  ? path.resolve(process.env.SOILSENSE_DB)
  : path.join(__dirname, 'data', 'soilsense.db');
const TICK_MS = Math.max(1000, Number(process.env.SOILSENSE_TICK_MS) || 4000);
const COOKIE_NAME = 'soilsense_sid';
const FORCE_SECURE_COOKIES = process.env.SOILSENSE_COOKIE_SECURE === '1';
const FLAGS = new Set(process.argv.slice(2));
const RESET_ONLY = FLAGS.has('--reset');
const OPEN_BROWSER = FLAGS.has('--open');
const BODY_LIMIT = 8 * 1024 * 1024;
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

// =========================================================
// Database + authoritative state
// =========================================================
const db = dbm.openDatabase(DB_FILE);
let state = null;
let rev = 0;

function reloadStateFromDb() {
  const row = db.prepare('SELECT rev, data FROM app_state WHERE id = 1').get();
  if (!row) return false;
  try {
    state = JSON.parse(row.data);
    rev = row.rev;
    store.state = state;
    store._ensureShape();
    state.users = dbm.listUsers(db);
    return true;
  } catch (err) {
    console.error('Could not reload state from database:', err.message);
    return false;
  }
}

// Replace the whole dataset with the demo seed (first boot, UI reset, CLI --reset).
// Seed accounts are upserted into the users table with fresh scrypt hashes.
function persistSeed(seedState) {
  const rawUsers = (seedState.users || []).map((u) => ({ ...u }));
  seedState.users = rawUsers.map(({ password, ...safe }) => safe);
  const nextRev = rev + 1;
  const now = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    rawUsers.forEach((u) => dbm.upsertSeedUser(db, u, u.password));
    if (rawUsers.length) {
      const marks = rawUsers.map(() => '?').join(',');
      db.prepare(`DELETE FROM users WHERE user_id NOT IN (${marks})`).run(...rawUsers.map((u) => u.user_id));
      db.prepare(`DELETE FROM sessions WHERE user_id NOT IN (${marks})`).run(...rawUsers.map((u) => u.user_id));
    }
    db.prepare(`INSERT INTO app_state (id, rev, data, updated_at) VALUES (1, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET rev = excluded.rev, data = excluded.data, updated_at = excluded.updated_at`)
      .run(nextRev, JSON.stringify(seedState), now);
    dbm.setMeta(db, 'seed_version', SM.SEED_VERSION);
    db.exec('COMMIT');
    rev = nextRev;
    state = seedState;
    store.state = state;
    state.users = dbm.listUsers(db);
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e2) { /* ignore */ }
    throw err;
  }
}

function initialiseDatabase() {
  const row = db.prepare('SELECT rev, data FROM app_state WHERE id = 1').get();
  const seedVersion = dbm.getMeta(db, 'seed_version');
  const userCount = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (!row || String(seedVersion) !== String(SM.SEED_VERSION) || !userCount) {
    persistSeed(SM.buildSeedState());
    return true;
  }
  try {
    state = JSON.parse(row.data);
    rev = row.rev;
    store.state = state;
    store._ensureShape();
    state.users = dbm.listUsers(db);
    return false;
  } catch (err) {
    console.warn('Stored state was unreadable — reseeding demo data.');
    persistSeed(SM.buildSeedState());
    return true;
  }
}

function writeState() {
  const nextRev = rev + 1;
  const now = new Date().toISOString();
  db.prepare('UPDATE app_state SET rev = ?, data = ?, updated_at = ? WHERE id = 1').run(nextRev, JSON.stringify(state), now);
  rev = nextRev;
}

// Run a domain mutation + state write inside one SQLite transaction.
// Validation errors (with a 4xx status) roll back any partial change and reload clean memory state.
function runMutation(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    let result;
    try {
      result = fn();
    } catch (err) {
      if (err && !err.status) err.status = 400; // plain domain validation errors are client errors
      throw err;
    }
    writeState();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e2) { /* ignore */ }
    reloadStateFromDb();
    throw err;
  }
}

if (RESET_ONLY) {
  try {
    const row = db.prepare('SELECT rev FROM app_state WHERE id = 1').get();
    if (row) rev = row.rev;
    db.exec('DELETE FROM sessions');
    persistSeed(SM.buildSeedState());
    console.log(`SoilSense database reset to the demo seed (rev ${rev}).`);
    console.log(`Database: ${DB_FILE}`);
    db.close();
    process.exit(0);
  } catch (err) {
    console.error('Reset failed:', err.message);
    process.exit(1);
  }
}

const seededNow = initialiseDatabase();

// =========================================================
// Users, scoping, auth helpers
// =========================================================
function freshUser(user) {
  const row = dbm.findUserById(db, user.user_id);
  return row ? dbm.publicUser(row) : null;
}

// Farmers only ever receive records that belong to their assigned sites.
function scopedState(user) {
  const s = state;
  if (user.role === 'admin') return s;
  const me = freshUser(user) || user;
  const siteIds = new Set(s.sites.filter((x) => x.farmer_id === me.user_id).map((x) => x.site_id));
  const zones = s.zones.filter((z) => siteIds.has(z.site_id));
  const zoneIds = new Set(zones.map((z) => z.zone_id));
  const plans = s.cropPlans.filter((p) => siteIds.has(p.site_id));
  const planIds = new Set(plans.map((p) => p.crop_plan_id));
  const devices = s.devices.filter((d) => zoneIds.has(d.zone_id));
  const deviceIds = new Set(devices.map((d) => d.device_id));
  const inventory = s.inventory.filter((i) => siteIds.has(i.site_id));
  const itemIds = new Set(inventory.map((i) => i.item_id));
  return {
    version: s.version,
    users: [me],
    sites: s.sites.filter((x) => siteIds.has(x.site_id)),
    zones,
    cropPlans: plans,
    devices,
    readings: s.readings.filter((r) => deviceIds.has(r.device_id)),
    events: s.events.filter((ev) => zoneIds.has(ev.zone_id)),
    inventory,
    stockMoves: s.stockMoves.filter((m) => itemIds.has(m.item_id)),
    yields: s.yields.filter((y) => planIds.has(y.crop_plan_id)),
    feedback: s.feedback.filter((f) => f.farmer_id === me.user_id),
    support: s.support.filter((r) => r.farmer_id === me.user_id),
    alerts: s.alerts.filter((a) => siteIds.has(a.site_id)),
    observations: s.observations.filter((o) => zoneIds.has(o.zone_id)),
    meta: s.meta
  };
}

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i < 0) return;
    const key = part.slice(0, i).trim();
    const raw = part.slice(i + 1).trim();
    if (!key) return;
    try { out[key] = decodeURIComponent(raw); } catch (err) { out[key] = raw; }
  });
  return out;
}

const sessionTokenFrom = (req) => parseCookies(req.headers.cookie || '')[COOKIE_NAME] || '';
const secureCookies = (req) => FORCE_SECURE_COOKIES || req.headers['x-forwarded-proto'] === 'https';
const sessionCookie = (req, token, maxAgeSec) =>
  `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${secureCookies(req) ? '; Secure' : ''}`;

function getAuth(req) {
  const token = sessionTokenFrom(req);
  if (!token) return { user: null };
  const session = dbm.findSession(db, token);
  if (!session) return { user: null, expired: true };
  if (session.userRow.status !== 'active') {
    dbm.deleteSession(db, session.tokenHash);
    return { user: null, inactive: true };
  }
  return { user: dbm.publicUser(session.userRow), session };
}

// =========================================================
// HTTP helpers
// =========================================================
const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin'
};

function sendJson(res, status, payload, extraHeaders) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
    ...BASE_HEADERS,
    ...(extraHeaders || {})
  });
  res.end(body);
}

function sendError(res, status, message, code) {
  const payload = { error: message };
  if (code) payload.code = code;
  sendJson(res, status, payload);
}

function sendState(res, user, extra, status) {
  const fresh = freshUser(user) || user;
  sendJson(res, status || 200, { ok: true, rev, user: fresh, state: scopedState(fresh), ...(extra || {}) });
}

function readJsonBody(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', (chunk) => {
      if (tooLarge) return;
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        chunks.length = 0;
        const err = new Error('Request body is too large.');
        err.status = 413;
        reject(err);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return;
      if (!chunks.length) return resolve({});
      let data;
      try {
        data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch (err) {
        const bad = new Error('Request body must be valid JSON.');
        bad.status = 400;
        return reject(bad);
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        const bad = new Error('Request body must be a JSON object.');
        bad.status = 400;
        return reject(bad);
      }
      resolve(data);
    });
    req.on('error', (err) => reject(err));
  });
}

function handleError(res, err) {
  if (res.headersSent) {
    try { res.end(); } catch (e) { /* ignore */ }
    return;
  }
  const status = Number(err && err.status) || 500;
  if (status >= 500) console.error('[api] unexpected error:', (err && err.stack) || err);
  const message = status >= 500 ? 'Internal server error.' : ((err && err.message) || 'Request failed.');
  const payload = { error: message };
  if (err && err.code) payload.code = err.code;
  sendJson(res, status, payload);
}

// =========================================================
// Login throttling (in-memory, per client IP)
// =========================================================
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_FAILURES = 10;
const loginFailures = new Map(); // ip -> { count, first }
let DUMMY_HASH = null;

const clientIp = (req) => (req.socket && req.socket.remoteAddress) || 'unknown';
function isLoginThrottled(req) {
  const rec = loginFailures.get(clientIp(req));
  if (!rec) return false;
  if (Date.now() - rec.first > LOGIN_WINDOW_MS) { loginFailures.delete(clientIp(req)); return false; }
  return rec.count >= LOGIN_MAX_FAILURES;
}
function recordLoginFailure(req) {
  const ip = clientIp(req);
  const rec = loginFailures.get(ip);
  if (!rec || Date.now() - rec.first > LOGIN_WINDOW_MS) loginFailures.set(ip, { count: 1, first: Date.now() });
  else rec.count += 1;
}

// =========================================================
// Public handlers
// =========================================================
function healthHandler(ctx, params, body, req, res) {
  sendJson(res, 200, {
    ok: true, service: 'soilsense', apiVersion: '1.0.0', seedVersion: SM.SEED_VERSION,
    rev, uptimeSeconds: Math.round(process.uptime()), time: new Date().toISOString()
  });
}

function loginHandler(ctx, params, body, req, res) {
  if (isLoginThrottled(req)) {
    return sendError(res, 429, 'Too many failed sign-in attempts. Please wait a few minutes and try again.', 'rate_limited');
  }
  const email = String((body && body.email) || '').trim().toLowerCase();
  const password = typeof (body && body.password) === 'string' ? body.password : '';
  const row = email ? dbm.findUserByEmail(db, email) : null;
  if (!DUMMY_HASH) DUMMY_HASH = dbm.hashPassword('soilsense-timing-equaliser');
  const passwordOk = row ? dbm.verifyPassword(password, row.password_hash) : (dbm.verifyPassword(password, DUMMY_HASH) && false);
  if (!row || !passwordOk) {
    recordLoginFailure(req);
    dbm.logAudit(db, null, 'login_failed', `email=${email.slice(0, 120)} ip=${clientIp(req)}`);
    return sendError(res, 401, 'Incorrect email or password. Try one of the demo accounts below.', 'invalid_credentials');
  }
  if (row.status !== 'active') {
    dbm.logAudit(db, row.user_id, 'login_blocked_inactive', `ip=${clientIp(req)}`);
    return sendError(res, 403, 'This account is inactive. Please contact the administrator to restore access.', 'inactive');
  }
  loginFailures.delete(clientIp(req));
  // Rotate any session already attached to this browser.
  const existing = getAuth(req);
  if (existing && existing.session) dbm.deleteSession(db, existing.session.tokenHash);
  const { token, expiresAt } = dbm.createSession(db, row.user_id);
  const user = dbm.publicUser(row);
  dbm.logAudit(db, row.user_id, 'login', `role=${row.role} ip=${clientIp(req)}`);
  sendJson(res, 200, {
    ok: true, rev, user, state: scopedState(user), expiresAt
  }, { 'Set-Cookie': sessionCookie(req, token, Math.floor(dbm.SESSION_TTL_MS / 1000)) });
}

function logoutHandler(ctx, params, body, req, res) {
  const auth = getAuth(req);
  if (auth && auth.session) {
    dbm.deleteSession(db, auth.session.tokenHash);
    dbm.logAudit(db, auth.session.userRow.user_id, 'logout', '');
  }
  sendJson(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
}

function bootstrapHandler(ctx, params, body, req, res) {
  const auth = getAuth(req);
  if (!auth.user) {
    return sendJson(res, 200, { authenticated: false, rev, seedVersion: SM.SEED_VERSION });
  }
  sendJson(res, 200, {
    authenticated: true, user: auth.user, state: scopedState(auth.user), rev, seedVersion: SM.SEED_VERSION
  });
}

// =========================================================
// Authenticated read handlers
// =========================================================
function meHandler(ctx, params, body, req, res) {
  sendJson(res, 200, { ok: true, rev, user: freshUser(ctx.user) });
}

function syncHandler(ctx, params, body, req, res) {
  const clientRev = Number(req.query.get('rev'));
  if (Number.isFinite(clientRev) && clientRev === rev) {
    return sendJson(res, 200, { ok: true, rev, unchanged: true });
  }
  sendState(res, ctx.user, { unchanged: false, seedVersion: SM.SEED_VERSION });
}

function mySitesHandler(ctx, params, body, req, res) {
  sendJson(res, 200, {
    farmer_id: ctx.user.user_id,
    sites: store.farmerSites(ctx.user.user_id),
    zones: store.farmerZones(ctx.user.user_id)
  });
}

function siteReadingsHandler(ctx, params, body, req, res) {
  const site = store.site(params[0]);
  if (!site) return sendError(res, 404, 'Farm site not found.', 'not_found');
  if (ctx.user.role !== 'admin' && site.farmer_id !== ctx.user.user_id) {
    return sendError(res, 403, 'You can only view readings for your own farm sites.', 'forbidden');
  }
  const hoursRaw = Number(req.query.get('hours'));
  const hours = Math.min(48, Math.max(1, Number.isFinite(hoursRaw) && hoursRaw > 0 ? hoursRaw : 24));
  const since = Date.now() - hours * 3600 * 1000;
  const readings = state.readings
    .filter((r) => r.site_id === site.site_id && new Date(r.recorded_at).getTime() >= since)
    .sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at));
  sendJson(res, 200, { site_id: site.site_id, site_name: site.site_name, hours, count: readings.length, readings });
}

function adminFarmersHandler(ctx, params, body, req, res) {
  const q = String(req.query.get('q') || '').trim().toLowerCase();
  let farmers = dbm.listUsers(db).filter((u) => u.role === 'farmer');
  if (q) farmers = farmers.filter((u) => u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.phone || '').toLowerCase().includes(q));
  sendJson(res, 200, { count: farmers.length, farmers });
}

function adminYieldReportHandler(ctx, params, body, req, res) {
  const rows = state.yields.map((y) => {
    const plan = store.plan(y.crop_plan_id);
    const zone = plan ? store.zone(plan.zone_id) : null;
    const site = zone ? store.site(zone.site_id) : null;
    return {
      yield_id: y.yield_id, site: site ? site.site_name : '', zone: zone ? zone.zone_name : '',
      crop: plan ? plan.crop_name : '', variety: plan ? plan.variety : '',
      record_type: y.record_type, harvest_date: y.harvest_date, quantity: y.quantity, unit: y.unit,
      yield_per_area: y.yield_per_area, estimate_source: y.estimate_source || '', notes: y.notes || ''
    };
  });
  sendJson(res, 200, { generatedAt: new Date().toISOString(), count: rows.length, rows });
}

// =========================================================
// Mutation handlers
// =========================================================
function formHandler(domainName, idField) {
  return (ctx, params, body, req, res) => {
    const payload = idField ? { ...body, [idField]: params[0] } : { ...body };
    const result = runMutation(() => SM.domain[domainName](payload, ctx.user));
    const extra = { message: result.message };
    if (result.tone) extra.tone = result.tone;
    sendState(res, ctx.user, extra);
  };
}

function saveFarmerHandler(isUpdate) {
  return (ctx, params, body, req, res) => {
    const payload = isUpdate ? { ...body, user_id: params[0] } : { ...body };
    const result = runMutation(() => {
      const out = SM.domain.saveFarmer(payload);
      if (isUpdate) dbm.updateUser(db, out.user, out.password || null);
      else dbm.insertUser(db, out.user, out.password);
      state.users = dbm.listUsers(db);
      return out;
    });
    sendState(res, ctx.user, { message: result.message });
  };
}

function farmerStatusHandler(ctx, params, body, req, res) {
  const status = body && body.status === 'active' ? 'active' : 'inactive';
  const result = runMutation(() => {
    const out = SM.domain.setFarmerStatus(params[0], status);
    dbm.updateUserStatus(db, out.user.user_id, out.user.status);
    state.users = dbm.listUsers(db);
    return out;
  });
  sendState(res, ctx.user, { message: result.message });
}

function demoHandler(ctx, params, body, req, res) {
  const mode = body && body.mode === 'wet' ? 'wet' : 'dry';
  const result = runMutation(() => SM.domain.demoAdjust(params[0], mode));
  sendState(res, ctx.user, { message: result.message, tone: result.tone, pump_on: result.pump_on });
}

function pumpHandler(ctx, params, body, req, res) {
  const outcome = runMutation(() => SM.domain.togglePump(params[0], ctx.user));
  if (!outcome || outcome.ok === false) {
    // The rejection may still have changed state (e.g. a low-tank safety alert was raised); it is saved.
    const fresh = freshUser(ctx.user) || ctx.user;
    return sendJson(res, 409, {
      ok: false, error: (outcome && outcome.error) || 'Pump command was rejected.', code: 'pump_blocked',
      rev, user: fresh, state: scopedState(fresh)
    });
  }
  sendState(res, ctx.user, { message: outcome.message, pump_on: outcome.pump_on });
}

function resolveAlertHandler(ctx, params, body, req, res) {
  const result = runMutation(() => SM.domain.resolveAlert(params[0]));
  sendState(res, ctx.user, { message: result.message });
}

function reconnectHandler(ctx, params, body, req, res) {
  const result = runMutation(() => SM.domain.reconnectDevice(params[0]));
  sendState(res, ctx.user, { message: result.message });
}

function resetHandler(ctx, params, body, req, res) {
  persistSeed(SM.buildSeedState());
  dbm.logAudit(db, ctx.user.user_id, 'reset_demo', `rev=${rev}`);
  sendState(res, ctx.user, { message: 'Demo data has been reset.' });
}

// =========================================================
// Route table
// =========================================================
const ROUTES = [
  { method: 'GET', pattern: /^\/api\/health$/, access: 'public', handler: healthHandler },
  { method: 'POST', pattern: /^\/api\/auth\/login$/, access: 'public', handler: loginHandler },
  { method: 'POST', pattern: /^\/api\/auth\/logout$/, access: 'public', handler: logoutHandler },
  { method: 'GET', pattern: /^\/api\/bootstrap$/, access: 'public', handler: bootstrapHandler },

  { method: 'GET', pattern: /^\/api\/auth\/me$/, access: 'any', handler: meHandler },
  { method: 'GET', pattern: /^\/api\/sync$/, access: 'any', handler: syncHandler },
  { method: 'GET', pattern: /^\/api\/farmer\/my-sites$/, access: 'farmer', handler: mySitesHandler },
  { method: 'GET', pattern: /^\/api\/sites\/([^/]+)\/readings$/, access: 'any', handler: siteReadingsHandler },
  { method: 'GET', pattern: /^\/api\/admin\/farmers$/, access: 'admin', handler: adminFarmersHandler },
  { method: 'GET', pattern: /^\/api\/admin\/reports\/yield$/, access: 'admin', handler: adminYieldReportHandler },
  { method: 'POST', pattern: /^\/api\/reset$/, access: 'admin', handler: resetHandler },

  { method: 'POST', pattern: /^\/api\/farmers$/, access: 'admin', handler: saveFarmerHandler(false) },
  { method: 'PUT', pattern: /^\/api\/farmers\/([^/]+)$/, access: 'admin', handler: saveFarmerHandler(true) },
  { method: 'POST', pattern: /^\/api\/farmers\/([^/]+)\/status$/, access: 'admin', handler: farmerStatusHandler },

  { method: 'POST', pattern: /^\/api\/sites$/, access: 'admin', handler: formHandler('saveSite') },
  { method: 'PUT', pattern: /^\/api\/sites\/([^/]+)$/, access: 'admin', handler: formHandler('saveSite', 'site_id') },
  { method: 'POST', pattern: /^\/api\/zones$/, access: 'admin', handler: formHandler('saveZone') },
  { method: 'PUT', pattern: /^\/api\/zones\/([^/]+)$/, access: 'admin', handler: formHandler('saveZone', 'zone_id') },
  { method: 'POST', pattern: /^\/api\/zones\/([^/]+)\/demo$/, access: 'admin', handler: demoHandler },
  { method: 'POST', pattern: /^\/api\/zones\/([^/]+)\/pump$/, access: 'any', handler: pumpHandler },
  { method: 'POST', pattern: /^\/api\/crop-plans$/, access: 'admin', handler: formHandler('saveCropPlan') },
  { method: 'PUT', pattern: /^\/api\/crop-plans\/([^/]+)$/, access: 'admin', handler: formHandler('saveCropPlan', 'crop_plan_id') },
  { method: 'POST', pattern: /^\/api\/yields$/, access: 'admin', handler: formHandler('saveYield') },
  { method: 'PUT', pattern: /^\/api\/yields\/([^/]+)$/, access: 'admin', handler: formHandler('saveYield', 'yield_id') },
  { method: 'POST', pattern: /^\/api\/inventory$/, access: 'admin', handler: formHandler('saveItem') },
  { method: 'PUT', pattern: /^\/api\/inventory\/([^/]+)$/, access: 'admin', handler: formHandler('saveItem', 'item_id') },
  { method: 'POST', pattern: /^\/api\/inventory\/([^/]+)\/stock$/, access: 'admin', handler: formHandler('recordStock', 'item_id') },
  { method: 'PUT', pattern: /^\/api\/feedback\/([^/]+)$/, access: 'admin', handler: formHandler('updateFeedback', 'feedback_id') },
  { method: 'PUT', pattern: /^\/api\/support\/([^/]+)$/, access: 'admin', handler: formHandler('updateSupport', 'request_id') },
  { method: 'POST', pattern: /^\/api\/alerts\/([^/]+)\/resolve$/, access: 'admin', handler: resolveAlertHandler },
  { method: 'POST', pattern: /^\/api\/devices\/([^/]+)\/reconnect$/, access: 'admin', handler: reconnectHandler },

  { method: 'POST', pattern: /^\/api\/farmer\/feedback$/, access: 'farmer', handler: formHandler('submitFarmerFeedback') },
  { method: 'POST', pattern: /^\/api\/farmer\/support$/, access: 'farmer', handler: formHandler('submitFarmerSupport') },
  { method: 'POST', pattern: /^\/api\/farmer\/observations$/, access: 'farmer', handler: formHandler('submitObservation') },
  { method: 'POST', pattern: /^\/api\/farmer\/stage$/, access: 'farmer', handler: formHandler('updateStage') },
  { method: 'POST', pattern: /^\/api\/farmer\/harvests$/, access: 'farmer', handler: formHandler('submitHarvest') }
];

function matchRoute(method, pathname) {
  for (const route of ROUTES) {
    if (route.method !== method) continue;
    const m = route.pattern.exec(pathname);
    if (m) {
      return {
        route,
        params: m.slice(1).map((p) => { try { return decodeURIComponent(p); } catch (err) { return p; } })
      };
    }
  }
  return null;
}

async function handleApi(req, res, url) {
  let pathname = url.pathname;
  if (pathname.length > 5) pathname = pathname.replace(/\/+$/, '');
  if (pathname === '/api') return sendError(res, 404, 'API endpoint not found.', 'not_found');
  const match = matchRoute(req.method, pathname);
  if (!match) return sendError(res, 404, 'API endpoint not found.', 'not_found');
  req.query = url.searchParams;

  // Same-origin + custom-header checks protect cookie-authenticated mutations from CSRF.
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (req.headers['x-requested-with'] !== 'soilsense') {
      return sendError(res, 403, 'Request blocked: missing request verification header.', 'csrf');
    }
    const origin = req.headers.origin;
    if (origin) {
      let originHost = '';
      try { originHost = new URL(origin).host; } catch (err) { originHost = ''; }
      if (originHost !== req.headers.host) return sendError(res, 403, 'Request blocked: cross-origin request.', 'origin');
    }
  }

  let ctx = null;
  if (match.route.access !== 'public') {
    const auth = getAuth(req);
    if (!auth.user) {
      if (auth.inactive) return sendError(res, 401, 'This account is inactive. Please contact the administrator to restore access.', 'inactive');
      return sendError(res, 401, 'Please sign in to continue.', 'unauthenticated');
    }
    if (match.route.access === 'admin' && auth.user.role !== 'admin') {
      return sendError(res, 403, 'Administrator access is required for this action.', 'forbidden');
    }
    if (match.route.access === 'farmer' && auth.user.role !== 'farmer') {
      return sendError(res, 403, 'Farmer access is required for this action.', 'forbidden');
    }
    ctx = { user: auth.user, session: auth.session };
  }

  let body = {};
  if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') body = await readJsonBody(req);
  await match.route.handler(ctx, match.params, body, req, res);
}

// =========================================================
// Static frontend hosting (webapp/), backend folder never served
// =========================================================
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json'
};
const BLOCKED_SEGMENTS = new Set(['server', 'node_modules']);

function sendText(res, status, text) {
  const body = Buffer.from(text, 'utf8');
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Length': body.length, 'Cache-Control': 'no-store', ...BASE_HEADERS });
  res.end(body);
}

function serveStatic(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Method not allowed');
  }
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch (err) { return sendText(res, 400, 'Bad request'); }
  if (pathname.includes('\0') || pathname.includes('\\')) return sendText(res, 400, 'Bad request');
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  const segments = pathname.split('/').filter(Boolean);
  if (segments.some((seg) => seg.startsWith('.') || BLOCKED_SEGMENTS.has(seg.toLowerCase()))) return sendText(res, 404, 'Not found');
  const filePath = path.resolve(WEB_ROOT, '.' + pathname);
  if (filePath !== WEB_ROOT && !filePath.startsWith(WEB_ROOT + path.sep)) return sendText(res, 404, 'Not found');
  let stat;
  try { stat = fs.statSync(filePath); } catch (err) { return sendText(res, 404, 'Not found'); }
  if (!stat.isFile()) return sendText(res, 404, 'Not found');
  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    ...BASE_HEADERS
  };
  if (ext === '.html') headers['Content-Security-Policy'] = CSP;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => { try { res.end(); } catch (err) { /* ignore */ } });
  stream.pipe(res);
}

// =========================================================
// Server, telemetry tick, shutdown
// =========================================================
async function onRequest(req, res) {
  const started = Date.now();
  let url;
  try { url = new URL(req.url, `http://${req.headers.host || 'localhost'}`); }
  catch (err) { return sendText(res, 400, 'Bad request'); }
  const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');
  try {
    if (isApi) await handleApi(req, res, url);
    else serveStatic(req, res, url);
  } catch (err) {
    handleError(res, err);
  } finally {
    if (isApi && req.method !== 'GET') {
      console.log(`[api] ${req.method} ${url.pathname} → ${res.statusCode} (${Date.now() - started} ms)`);
    }
  }
}

// While at least one user is signed in, the server runs the same irrigation/telemetry simulation
// that powers the demo (4 s tick: moisture drift, pump hysteresis, tank drain, alerts, history).
let tickTimer = null;
function startTicker() {
  tickTimer = setInterval(() => {
    try {
      dbm.deleteExpiredSessions(db);
      if (!dbm.hasActiveSessions(db)) return;
      const changed = store.tick();
      if (changed) writeState();
    } catch (err) {
      console.error('Telemetry tick failed:', (err && err.message) || err);
      reloadStateFromDb();
    }
  }, TICK_MS);
}

const server = http.createServer(onRequest);

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`\nPort ${PORT} is already in use. Stop the other program or start on another port:`);
    console.error('  PowerShell:  $env:PORT=3001; node server/server.js');
    console.error('  Command Prompt:  set PORT=3001 && node server/server.js\n');
  } else {
    console.error('Server error:', err);
  }
  process.exit(1);
});

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  try { exec(cmd, () => {}); } catch (err) { /* opening a browser is best-effort */ }
}

function shutdown(signal) {
  console.log(`\nStopping SoilSense server (${signal})…`);
  if (tickTimer) clearInterval(tickTimer);
  const finish = () => {
    try { db.close(); } catch (err) { /* ignore */ }
    process.exit(0);
  };
  server.close(finish);
  setTimeout(finish, 1500).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

server.listen(PORT, HOST, () => {
  const shownHost = HOST === '0.0.0.0' || HOST === '::' ? 'localhost' : HOST;
  const url = `http://${shownHost}:${PORT}`;
  console.log('');
  console.log('  SoilSense — Smart Soil Irrigation Monitoring & Farm Management');
  console.log('  ---------------------------------------------------------------');
  console.log(`  Portal:     ${url}`);
  console.log(`  Health:     ${url}/api/health`);
  console.log(`  Database:   ${DB_FILE}${seededNow ? '  (seeded demo data)' : ''}`);
  console.log(`  Telemetry:  simulated every ${TICK_MS / 1000} s while at least one user is signed in`);
  console.log('  Admin:      admin@soilmonitor.local / admin123');
  console.log('  Farmer:     farmer@soilmonitor.local / farmer123');
  console.log('  Press Ctrl+C to stop.');
  console.log('');
  startTicker();
  if (OPEN_BROWSER) openBrowser(url);
});
