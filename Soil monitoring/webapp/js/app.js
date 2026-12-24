/* SoilSense — application shell, router, actions, forms and live telemetry UI */
(function () {
  'use strict';
  const U = SM.util;
  const I = SM.ui.icon;
  const store = SM.store;
  const field = SM.ui.field;
  const options = SM.ui.options;
  const modal = SM.ui.modal;
  const toast = SM.ui.toast;

  const ADMIN_NAV = [
    { key: 'overview', label: 'Overview', icon: 'grid', view: 'overview' },
    { key: 'farmers', label: 'Farmers', icon: 'users', view: 'farmers' },
    { key: 'sites', label: 'Farm sites', icon: 'map', view: 'sites' },
    { key: 'crops', label: 'Crops', icon: 'leaf', view: 'crops' },
    { key: 'yield-stock', label: 'Yield & stock', icon: 'package', view: 'yieldStock' },
    { key: 'monitoring', label: 'Monitoring', icon: 'activity', view: 'monitoring', alertBadge: true },
    { key: 'feedback', label: 'Feedback & support', icon: 'message', view: 'feedback' },
    { key: 'reports', label: 'Reports', icon: 'file', view: 'reports' }
  ];
  const FARMER_NAV = [
    { key: 'dashboard', label: 'My farm', icon: 'home', view: 'dashboard', alertBadge: true },
    { key: 'crops', label: 'Crop monitoring', icon: 'leaf', view: 'crops' },
    { key: 'yield', label: 'Yield & harvest', icon: 'trending-up', view: 'yield' },
    { key: 'feedback', label: 'Feedback & support', icon: 'message', view: 'feedback' }
  ];

  SM.uiState = {
    farmerSearch: '', farmerStatus: 'all', yieldTab: 'yield', monitoringZone: null,
    feedbackTab: 'feedback', feedbackStatus: 'all', supportStatus: 'all', reportKey: 'crop'
  };

  const $app = () => document.getElementById('app');
  let pendingFocus = null;
  let connOk = true;          // backend reachability indicator (server mode)
  let lastSignature = '';     // structural signature captured by the last full render
  let pollBusy = false;
  let booted = false;

  function setConnection(ok) {
    const next = !!ok;
    if (connOk === next) return;
    connOk = next;
    const pill = document.querySelector('.live-pill');
    if (pill) {
      pill.classList.toggle('is-offline', !connOk);
      const label = pill.querySelector('.live-label');
      if (label) label.textContent = connOk ? 'Live' : 'Reconnecting';
    }
  }

  function modalOpen() {
    const root = document.getElementById('modal-root');
    return !!(root && root.innerHTML.trim());
  }

  function isTyping() {
    const a = document.activeElement;
    if (!a || !a.tagName) return false;
    const tag = a.tagName;
    if (tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') return false;
    const type = String(a.type || '').toLowerCase();
    return !['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'color'].includes(type);
  }

  const canFullRender = () => !modalOpen() && !isTyping();

  // Signature of everything the server can change that patchLive() does not cover:
  // accounts, records, crop plans, inventory, alerts, device status and pump events.
  // Live telemetry (moisture, temperature, humidity, tank, pump state) is deliberately
  // excluded so routine telemetry ticks never redraw the page or interrupt typing.
  function structuralSignature(user) {
    if (!user) return '';
    const s = store.state;
    const parts = [
      user.user_id, user.name, user.email, user.phone, user.status, user.preferred_contact,
      s.sites.map((x) => [x.site_id, x.site_name, x.location, x.farmer_id, x.total_area, x.cultivated_area, x.area_unit, x.soil_type, x.irrigation_method, x.water_source]),
      s.zones.map((z) => [z.zone_id, z.site_id, z.zone_name, z.area, z.area_unit, z.soil_type, z.irrigation_method, z.status, z.manual_allowed]),
      s.cropPlans.map((p) => [p.crop_plan_id, p.zone_id, p.site_id, p.crop_name, p.variety, p.planting_date, p.growth_stage, p.expected_harvest_date, p.moisture_min, p.moisture_max, p.schedule, p.care_instructions, p.archived]),
      s.inventory.map((i) => [i.item_id, i.site_id, i.item_name, i.category, i.unit, i.quantity, i.reorder_level, i.supplier, i.purchase_date, i.expiry_date]),
      s.stockMoves.map((m) => m.move_id),
      s.yields.map((y) => [y.yield_id, y.crop_plan_id, y.harvest_date, y.quantity, y.unit, y.yield_per_area, y.record_type, y.estimate_source, y.model_version, y.notes]),
      s.feedback.map((f) => [f.feedback_id, f.status, f.response]),
      s.support.map((r) => [r.request_id, r.status, r.assigned_admin_id, r.resolution_notes, r.resolved_at]),
      s.observations.map((o) => [o.obs_id, o.stage, o.note, o.photo ? 1 : 0]),
      s.alerts.map((a) => [a.alert_id, a.resolved_at ? 1 : 0]),
      s.events.map((ev) => ev.event_id),
      s.devices.map((d) => [d.device_id, d.status, d.mode, d.calibration && d.calibration.version, d.calibration && d.calibration.calibrated_at])
    ];
    if (user.role === 'admin') parts.push(s.users.map((u) => [u.user_id, u.name, u.email, u.phone, u.role, u.status, u.preferred_contact, u.created_at]));
    return JSON.stringify(parts);
  }

  function parseHash() {
    const raw = (location.hash || '').replace(/^#\/?/, '');
    const parts = raw.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    const role = parts[0];
    const key = parts[1];
    const nav = role === 'admin' ? ADMIN_NAV : role === 'farmer' ? FARMER_NAV : null;
    if (!nav || !nav.some((n) => n.key === key)) return null;
    return { role, key };
  }

  function defaultHash(user) {
    return user.role === 'admin' ? '#/admin/overview' : '#/farmer/dashboard';
  }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  const me = () => store.currentUser();

  // =========================================================
  // Login screen
  // =========================================================
  function renderLogin() {
    $app().innerHTML = `
      <div class="auth">
        <section class="auth-hero">
          <div class="brand brand-light">
            <span class="brand-mark">${I('logo', 24)}</span>
            <span class="brand-text"><strong>SoilSense</strong><em>Smart Irrigation Monitoring</em></span>
          </div>
          <div class="auth-copy">
            <span class="eyebrow">IoT · Raspberry Pi · Role-based farm management</span>
            <h1>Smarter water.<br>Healthier harvests.</h1>
            <p>Monitor soil moisture across every zone, automate irrigation with crop-specific thresholds, and keep farm records in one place.</p>
          </div>
          <ul class="auth-features">
            <li><span>${I('droplet', 17)}</span><div><strong>Live field telemetry</strong><em>Soil moisture, temperature, humidity and tank level for every zone.</em></div></li>
            <li><span>${I('power', 17)}</span><div><strong>Safe automatic irrigation</strong><em>Hysteresis thresholds, low-water cutoff, maximum runtime and cooldown.</em></div></li>
            <li><span>${I('leaf', 17)}</span><div><strong>Admin &amp; farmer portals</strong><em>Crop plans, yield, inventory, alerts, observations and feedback.</em></div></li>
          </ul>
          <p class="auth-foot">Prototype platform · Raspberry Pi 4/5 + ADS1115 + capacitive sensors · ${store.serverMode ? 'Node.js REST API + SQLite backend' : 'Client-side demo'}</p>
        </section>

        <section class="auth-panel">
          <div class="login-card">
            <div class="login-head">
              <span class="login-badge">${I('lock', 14)} Secure role-based access</span>
              <h2>Sign in to your portal</h2>
              <p class="muted">Use your administrator or farmer account. You will be taken to the right portal automatically.</p>
            </div>
            <form class="form-stack" data-form="login">
              <div class="form-error-slot"></div>
              <label class="field"><span class="field-label">Email address</span>
                <span class="input-icon">${I('mail', 16)}<input class="input" type="email" name="email" id="login-email" placeholder="you@soilmonitor.local" autocomplete="username" required></span>
              </label>
              <label class="field"><span class="field-label">Password</span>
                <span class="input-icon">${I('lock', 16)}<input class="input" type="password" name="password" id="login-password" placeholder="Enter your password" autocomplete="current-password" required><button type="button" class="icon-btn input-trail" data-action="toggle-password" aria-label="Show or hide password">${I('eye', 16)}</button></span>
              </label>
              <button class="btn btn-primary btn-block btn-lg" type="submit">Sign in ${I('chevron-right', 16)}</button>
            </form>

            <div class="demo-accounts">
              <div class="demo-title">Demo accounts <span>click a row to fill credentials</span></div>
              <button type="button" class="demo-account" data-action="demo-fill" data-email="admin@soilmonitor.local" data-pass="admin123">
                <span class="demo-role demo-role-admin">Admin</span>
                <span class="demo-cred"><strong>admin@soilmonitor.local</strong><em>admin123</em></span>
                ${I('chevron-right', 15)}
              </button>
              <button type="button" class="demo-account" data-action="demo-fill" data-email="farmer@soilmonitor.local" data-pass="farmer123">
                <span class="demo-role demo-role-farmer">Farmer</span>
                <span class="demo-cred"><strong>farmer@soilmonitor.local</strong><em>farmer123</em></span>
                ${I('chevron-right', 15)}
              </button>
              <p class="demo-note">More farmer logins: <strong>lakshmi@soilmonitor.local</strong> and <strong>murugan@soilmonitor.local</strong> — password <em>farmer123</em>. The account <em>anitha@soilmonitor.local</em> is inactive to demonstrate blocked access.</p>
            </div>
            <p class="login-foot">${I('info', 13)} <span>${store.serverMode ? 'Connected to the SoilSense backend. Data is stored in SQLite on the server and shared by every account.' : 'Demo runs entirely in your browser. Data is stored in <code>localStorage</code> and resets from the sidebar.'}</span></p>
          </div>
        </section>
      </div>`;
  }

  // =========================================================
  // App shell
  // =========================================================
  function render() {
    const user = me();
    if (!user) {
      lastSignature = '';
      if (location.hash && location.hash !== '#/login') history.replaceState(null, '', '#/login');
      renderLogin();
      return;
    }
    const route = parseHash();
    if (!route || route.role !== user.role) {
      const target = defaultHash(user);
      if (location.hash !== target) { location.hash = target; return; }
    }
    const current = route && route.role === user.role ? route : { role: user.role, key: user.role === 'admin' ? 'overview' : 'dashboard' };
    const nav = user.role === 'admin' ? ADMIN_NAV : FARMER_NAV;
    const navItem = nav.find((n) => n.key === current.key) || nav[0];
    const views = user.role === 'admin' ? SM.views.admin : SM.views.farmer;
    const fn = views[navItem.view];
    const page = fn();
    const alertCount = store.activeAlertsFor(user).length;

    const navHtml = nav.map((n) => `<a class="nav-item ${n.key === navItem.key ? 'active' : ''}" href="#/${user.role}/${n.key}">
        ${I(n.icon, 18)}<span class="nav-label">${U.esc(n.label)}</span>
        ${n.alertBadge ? `<span class="nav-badge" data-live="alert-count" style="${alertCount ? '' : 'display:none'}">${alertCount}</span>` : ''}
      </a>`).join('');

    const roleLabel = user.role === 'admin' ? 'Administrator' : 'Farmer';
    const alertLink = user.role === 'admin' ? '#/admin/monitoring' : '#/farmer/dashboard';

    $app().innerHTML = `
      <div class="app-shell">
        <aside class="sidebar" id="sidebar">
          <div class="brand">
            <span class="brand-mark">${I('logo', 24)}</span>
            <span class="brand-text"><strong>SoilSense</strong><em>Smart Irrigation Monitoring</em></span>
          </div>
          <div class="nav-section">
            <span class="nav-heading">${user.role === 'admin' ? 'Administration' : 'Farmer portal'}</span>
            <nav class="nav" aria-label="Main navigation">${navHtml}</nav>
          </div>
          <div class="side-foot">
            <div class="side-live">
              <span class="pulse-dot"></span>
              <div><strong>${store.serverMode ? 'Server telemetry' : 'Demo telemetry'}</strong><span>${store.serverMode ? 'Backend simulation · updates every 4 s' : 'Simulated live · updates every 4 s'}</span></div>
            </div>
            ${!store.serverMode || user.role === 'admin' ? `<button type="button" class="side-reset" data-action="reset-demo">${I('refresh', 14)} Reset demo data</button>` : ''}
            <div class="side-user">${SM.ui.avatar(user.name, 'sm')}<div><strong>${U.esc(user.name)}</strong><span>${U.esc(user.email)}</span></div></div>
          </div>
        </aside>
        <div class="sidebar-scrim" data-action="close-sidebar"></div>

        <div class="main">
          <header class="topbar">
            <div class="topbar-left">
              <button class="icon-btn menu-btn" type="button" data-action="toggle-sidebar" aria-label="Open navigation">${I('menu', 20)}</button>
              <div class="topbar-title"><span class="top-role">${roleLabel}</span><span class="top-sep">/</span><span class="top-page">${U.esc(navItem.label)}</span></div>
            </div>
            <div class="topbar-right">
              <span class="live-pill${connOk ? '' : ' is-offline'}" title="${store.serverMode ? 'Connected to the SoilSense server · syncs every 4 seconds' : 'Demo telemetry updates every 4 seconds'}"><span class="pulse-dot"></span><span class="live-label">${connOk ? 'Live' : 'Reconnecting'}</span></span>
              <a class="top-alert ${alertCount ? 'has-alerts' : ''}" href="${alertLink}" title="Active alerts" aria-label="${alertCount} active alerts">${I('bell', 18)}<span class="top-alert-count" data-live="alert-count" style="${alertCount ? '' : 'display:none'}">${alertCount}</span></a>
              <div class="user-chip">${SM.ui.avatar(user.name, 'sm')}<div class="user-chip-text"><strong>${U.esc(user.name)}</strong><span>${roleLabel}</span></div></div>
              <button class="icon-btn" type="button" data-action="logout" title="Sign out" aria-label="Sign out">${I('logout', 18)}</button>
            </div>
          </header>
          <main class="content" id="content">${page.html}</main>
        </div>
      </div>`;

    if (typeof page.after === 'function') {
      try { page.after(); } catch (err) { console.error('Chart init failed', err); }
    }
    if (pendingFocus) {
      const el = document.getElementById(pendingFocus);
      pendingFocus = null;
      if (el) {
        el.focus();
        if (el.setSelectionRange) { try { el.setSelectionRange(el.value.length, el.value.length); } catch (err) { /* noop */ } }
      }
    }
    lastSignature = structuralSignature(user);
  }

  // =========================================================
  // Live DOM patching (no re-render, keeps focus & modals intact)
  // =========================================================
  function tankColor(level) {
    return level <= 15 ? '#C6473B' : level <= 35 ? '#D98E04' : '#3B82C4';
  }

  function patchLive() {
    const user = me();
    if (!user) return;
    const state = store.state;
    const alertCount = store.activeAlertsFor(user).length;
    document.querySelectorAll('[data-live="alert-count"]').forEach((el) => {
      el.textContent = String(alertCount);
      if (el.classList.contains('nav-badge') || el.classList.contains('top-alert-count')) el.style.display = alertCount ? '' : 'none';
      const alertLink = el.closest ? el.closest('.top-alert') : null;
      if (alertLink) alertLink.classList.toggle('has-alerts', alertCount > 0);
    });
    document.querySelectorAll('[data-live]').forEach((el) => {
      const type = el.dataset.live;
      if (type === 'alert-count') return;
      if (type === 'device-status') {
        const id = el.dataset.device;
        const d = state.devices.find((x) => x.device_id === id);
        if (d) el.innerHTML = SM.ui.statusBadge(d.status, d.status === 'online' ? 'Online' : 'Offline');
        return;
      }
      const zoneId = el.dataset.zone;
      if (!zoneId) return;
      const ctx = store.zoneContext(zoneId);
      if (!ctx) return;
      const dev = ctx.dev;
      const meta = store.moistureStatus(dev, ctx.plan);
      switch (type) {
        case 'moisture':
          if (dev) el.textContent = `${Math.round(dev.moisture)}%`;
          break;
        case 'moisture-bar':
          if (dev) { el.style.width = `${U.clamp(dev.moisture, 0, 100)}%`; el.style.background = meta.color; }
          break;
        case 'ring': {
          const pct = U.clamp(dev ? dev.moisture : 0, 0, 100);
          el.style.setProperty('--pct', String(pct));
          el.style.setProperty('--ring-color', meta.color);
          const num = el.querySelector('.ring-num');
          if (num) num.textContent = String(Math.round(pct));
          break;
        }
        case 'status':
          el.innerHTML = SM.ui.badge(meta.label, meta.tone);
          break;
        case 'pump':
          el.innerHTML = SM.ui.pumpBadge(dev);
          break;
        case 'pump-strong':
          el.textContent = dev ? (dev.pump_on ? 'Running' : 'Off') : '—';
          break;
        case 'pump-btn-label':
          el.textContent = dev && dev.pump_on ? 'Stop pump' : 'Start pump';
          break;
        case 'tank':
          if (dev) el.textContent = `${Math.round(dev.tank_level)}%`;
          break;
        case 'tank-bar':
          if (dev) { el.style.width = `${U.clamp(dev.tank_level, 0, 100)}%`; el.style.background = tankColor(dev.tank_level); }
          break;
        case 'temp':
          if (dev) el.textContent = `${dev.temperature.toFixed(1)} °C`;
          break;
        case 'humidity':
          if (dev) el.textContent = `${dev.humidity.toFixed(0)}%${el.closest('.fz-env') ? ' RH' : ''}`;
          break;
        case 'updated':
          if (dev) el.textContent = U.timeAgo(dev.last_seen);
          break;
        case 'moist-dot':
          if (dev) { el.style.left = `${U.clamp(dev.moisture, 0, 100)}%`; el.style.background = meta.color; }
          break;
        default:
          break;
      }
    });
  }

  // =========================================================
  // Click actions
  // =========================================================
  // =========================================================
  // Server-mode helpers: mutations, polling, lost sessions
  // =========================================================
  function closeModal() {
    modal.close();
    // If server data changed while a dialog was open, refresh now that it is safe to redraw.
    if (store.serverMode && me() && canFullRender() && structuralSignature(me()) !== lastSignature) render();
  }

  function handleSessionLost(message) {
    if (!store.serverMode) return;
    const wasSignedIn = !!store._serverUser;
    store.applyServer(undefined, undefined, null);
    if (!wasSignedIn && !modalOpen() && document.querySelector('form[data-form="login"]')) return;
    lastSignature = '';
    modal.close();
    if (location.hash !== '#/login') history.replaceState(null, '', '#/login');
    renderLogin();
    const msg = message || 'Your session has ended. Please sign in again.';
    const slot = document.querySelector('form[data-form="login"] .form-error-slot');
    if (slot && !/^please sign in to continue\.?$/i.test(msg)) {
      slot.innerHTML = `<div class="form-error">${I('alert', 15)}<span>${U.esc(msg)}</span></div>`;
    }
    toast(msg, 'error');
  }

  // Run a server-mode mutation. Toasts the server's message, applies the returned state,
  // re-renders, and handles lost sessions or business-rule rejections.
  async function serverAction(fn, opts = {}) {
    try {
      const res = await fn();
      setConnection(true);
      if (opts.closeModal) closeModal();
      if (res && res.message) toast(res.message, res.tone || 'success');
      if (typeof opts.after === 'function') opts.after(res);
      else render();
      return res;
    } catch (err) {
      if (err && err.network) setConnection(false);
      if (err && (err.status === 401 || (err.status === 403 && err.code === 'inactive'))) {
        handleSessionLost(err.message);
        return null;
      }
      if (err && err.status) setConnection(true);
      if (opts.rethrow) throw err;
      toast((err && err.message) || 'Action failed.', 'error');
      if (!modalOpen()) render(); else patchLive();
      return null;
    }
  }

  function handleAction(action, el) {
    const user = me();
    switch (action) {
      case 'close-modal': closeModal(); return;
      case 'confirm-ok': modal.runConfirm(); return;
      case 'toggle-sidebar': { const sb = document.getElementById('sidebar'); const sc = document.querySelector('.sidebar-scrim'); if (sb) sb.classList.add('open'); if (sc) sc.classList.add('show'); return; }
      case 'close-sidebar': { const sb = document.getElementById('sidebar'); const sc = document.querySelector('.sidebar-scrim'); if (sb) sb.classList.remove('open'); if (sc) sc.classList.remove('show'); return; }
      case 'toggle-password': {
        const input = document.getElementById('login-password');
        if (input) input.type = input.type === 'password' ? 'text' : 'password';
        return;
      }
      case 'demo-fill': {
        const email = document.getElementById('login-email');
        const pass = document.getElementById('login-password');
        if (email) email.value = el.dataset.email || '';
        if (pass) pass.value = el.dataset.pass || '';
        if (pass) pass.focus();
        return;
      }
      case 'logout':
        logout();
        return;
      case 'reset-demo':
        modal.confirm({
          title: 'Reset demo data?',
          message: store.serverMode
            ? 'This restores the seeded demo dataset on the server for every user. Any changes you made will be lost.'
            : 'This restores all seeded farmers, sites, crops, readings, inventory, feedback and alerts. Any changes you made in this browser will be lost.',
          confirmLabel: 'Reset data', danger: true,
          onConfirm: () => {
            if (store.serverMode) {
              serverAction(() => SM.api.request('POST', '/reset'), {
                after: () => {
                  const u = me();
                  if (u) { if (location.hash !== defaultHash(u)) location.hash = defaultHash(u); else render(); }
                  else renderLogin();
                }
              });
              return;
            }
            const u = me();
            store.reset();
            toast('Demo data has been reset.', 'success');
            if (u) { if (location.hash !== defaultHash(u)) location.hash = defaultHash(u); else render(); }
            else renderLogin();
          }
        });
        return;
      case 'logout-not-used': return;
      default: break;
    }

    if (!user) return;

    switch (action) {
      case 'open-farmer-form': openFarmerForm(el.dataset.id || null); break;
      case 'toggle-farmer': toggleFarmer(el.dataset.id); break;
      case 'open-site-form': openSiteForm(el.dataset.id || null); break;
      case 'open-zone-form': openZoneForm(el.dataset.id || null, el.dataset.site || null); break;
      case 'open-crop-form': openCropForm(el.dataset.id || null); break;
      case 'open-yield-form': openYieldForm(el.dataset.id || null); break;
      case 'open-item-form': openItemForm(el.dataset.id || null); break;
      case 'open-stock-form': openStockForm(el.dataset.id, el.dataset.type === 'out' ? 'out' : 'in'); break;
      case 'open-feedback-form': openFeedbackForm(el.dataset.id); break;
      case 'open-support-form': openSupportForm(el.dataset.id); break;
      case 'open-obs-form': openObservationForm(el.dataset.zone); break;
      case 'open-stage-form': openStageForm(el.dataset.zone); break;
      case 'open-harvest-form': openHarvestForm(); break;
      case 'set-ui': SM.uiState[el.dataset.key] = el.dataset.value; render(); break;
      case 'select-monitoring-zone': SM.uiState.monitoringZone = el.dataset.zone; render(); break;
      case 'resolve-alert':
        if (store.serverMode) serverAction(() => SM.api.request('POST', `/alerts/${encodeURIComponent(el.dataset.id)}/resolve`));
        else if (store.resolveAlert(el.dataset.id)) { toast('Alert marked as resolved.'); render(); }
        break;
      case 'demo-dry':
      case 'demo-wet':
        if (store.serverMode) serverAction(() => SM.api.request('POST', `/zones/${encodeURIComponent(el.dataset.zone)}/demo`, { mode: action === 'demo-dry' ? 'dry' : 'wet' }));
        else demoAdjust(el.dataset.zone, action === 'demo-dry' ? 'dry' : 'wet');
        break;
      case 'toggle-pump':
        if (store.serverMode) serverAction(() => SM.api.request('POST', `/zones/${encodeURIComponent(el.dataset.zone)}/pump`, {}));
        else togglePump(el.dataset.zone);
        break;
      case 'reconnect-device':
        if (store.serverMode) serverAction(() => SM.api.request('POST', `/devices/${encodeURIComponent(el.dataset.device)}/reconnect`));
        else reconnectDevice(el.dataset.device);
        break;
      case 'select-report': SM.uiState.reportKey = el.dataset.key; render(); break;
      case 'download-report': downloadReport(el.dataset.key); break;
      default: break;
    }
  }

  function toggleFarmer(userId) {
    const u = store.user(userId);
    if (!u) return;
    const activating = u.status !== 'active';
    const nextStatus = activating ? 'active' : 'inactive';
    modal.confirm({
      title: activating ? `Activate ${u.name}?` : `Deactivate ${u.name}?`,
      message: activating
        ? 'The farmer will be able to sign in and view assigned sites again.'
        : 'The farmer will be blocked from signing in. Their data and site assignments are kept and can be restored by activating the account again.',
      confirmLabel: activating ? 'Activate account' : 'Deactivate account',
      danger: !activating,
      onConfirm: () => {
        if (store.serverMode) {
          serverAction(() => SM.api.request('POST', `/farmers/${encodeURIComponent(u.user_id)}/status`, { status: nextStatus }));
          return;
        }
        try {
          const res = SM.domain.setFarmerStatus(u.user_id, nextStatus);
          store.save();
          toast(res.message);
          render();
        } catch (err) {
          toast(err.message || 'Could not update the farmer account.', 'error');
          render();
        }
      }
    });
  }

  function demoAdjust(zoneId, mode) {
    try {
      const res = SM.domain.demoAdjust(zoneId, mode);
      store.save();
      toast(res.message, res.tone || 'info');
    } catch (err) {
      toast(err.message || 'Demo control is unavailable.', 'error');
    }
    render();
  }

  function togglePump(zoneId) {
    let res;
    try {
      res = SM.domain.togglePump(zoneId, me());
    } catch (err) {
      toast(err.message || 'Pump command failed.', 'error');
      render();
      return;
    }
    store.save();
    if (!res.ok) toast(res.error || 'Pump command was rejected.', 'error');
    else toast(res.message);
    render();
  }

  function reconnectDevice(deviceId) {
    try {
      const res = SM.domain.reconnectDevice(deviceId);
      store.save();
      toast(res.message);
      render();
    } catch (err) {
      toast(err.message || 'Reconnect failed.', 'error');
    }
  }

  function downloadReport(key) {
    const defs = SM.views.admin.buildReports();
    const def = defs.find((d) => d.key === key);
    if (!def) return;
    const csv = U.toCSV(def.headers, def.rows);
    const stamp = U.dateInputValue(new Date());
    U.downloadFile(`${def.filename}-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
    toast(`Downloaded ${def.title} (${def.rows.length} rows).`);
  }

  // =========================================================
  // Modal forms — admin
  // =========================================================
  const AREA_UNITS = ['acre', 'hectare', 'sq m'];
  const SOIL_TYPES = ['Red loam', 'Black cotton soil', 'Sandy loam', 'Clay loam', 'Alluvial soil', 'Laterite', 'Other'];
  const IRRIGATION_METHODS = ['Drip', 'Sprinkler', 'Flood', 'Furrow', 'Rain-fed'];
  const STAGES = ['Seedling', 'Vegetative', 'Flowering', 'Fruiting', 'Maturity'];
  const INVENTORY_CATEGORIES = ['Seeds', 'Fertilizer', 'Pesticide', 'Irrigation spare', 'Other'];
  const INVENTORY_UNITS = ['kg', 'g', 'litre', 'ml', 'packet', 'bag', 'roll', 'kit', 'setts', 'pieces', 'unit'];

  const e = U.esc;
  const cancelBtn = `<button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>`;
  const actionsRow = (label, iconName = 'check') => `<div class="form-actions field-full">${cancelBtn}<button type="submit" class="btn btn-primary">${I(iconName, 15)} ${e(label)}</button></div>`;

  function openFarmerForm(id) {
    const s = store.state;
    const u = id ? store.user(id) : null;
    const assigned = new Set(u ? s.sites.filter((x) => x.farmer_id === u.user_id).map((x) => x.site_id) : []);
    const siteChecks = s.sites.map((site) => `<label class="check-row"><input type="checkbox" name="site_ids" value="${site.site_id}" ${assigned.has(site.site_id) ? 'checked' : ''}><span><strong>${e(site.site_name)}</strong><em>${e(site.location)} · ${e(site.total_area)} ${e(site.area_unit)}</em></span></label>`).join('');
    const body = `<form class="form-grid" data-form="farmer-form">
      <input type="hidden" name="user_id" value="${u ? u.user_id : ''}">
      ${field('Full name *', `<input class="input" name="name" required value="${e(u ? u.name : '')}" placeholder="e.g. Ravi Kumar">`)}
      ${field('Email *', `<input class="input" type="email" name="email" required value="${e(u ? u.email : '')}" placeholder="farmer@example.com">`)}
      ${field('Phone *', `<input class="input" name="phone" required value="${e(u ? u.phone : '')}" placeholder="+91 98765 43210">`)}
      ${field('Preferred contact', `<select class="input" name="preferred_contact">${options(['SMS', 'WhatsApp', 'Email', 'Phone'], u ? u.preferred_contact : 'SMS')}</select>`)}
      ${field('Account status', `<select class="input" name="status">${options([{ value: 'active', label: 'Active — can sign in' }, { value: 'inactive', label: 'Inactive — sign-in blocked' }], u ? u.status : 'active')}</select>`)}
      ${field(u ? 'Reset password' : 'Password *', `<input class="input" name="password" type="text" ${u ? '' : 'required'} placeholder="${u ? 'Leave blank to keep the current password' : 'Set a login password (min 6 characters)'}" autocomplete="off">`, { hint: u ? 'Only fill this to set a new password.' : 'Share the password with the farmer through a secure channel.' })}
      <div class="field field-full"><span class="field-label">Assigned farm sites</span>${s.sites.length ? `<div class="check-list">${siteChecks}</div>` : `<span class="muted small">No farm sites exist yet. Create a site, then assign it here or from the site form.</span>`}</div>
      ${actionsRow(u ? 'Save changes' : 'Create farmer')}
    </form>`;
    modal.open({ title: u ? 'Edit farmer' : 'Add farmer', subtitle: u ? 'Update account details, access and site assignments.' : 'Create a farmer account and assign farm sites.', size: 'wide', body });
  }

  function openSiteForm(id) {
    const s = store.state;
    const site = id ? store.site(id) : null;
    const farmers = store.farmers();
    const optionsHtml = options([{ value: '', label: 'Unassigned' }, ...farmers.map((f) => ({ value: f.user_id, label: `${f.name}${f.status !== 'active' ? ' (inactive)' : ''}` }))], site ? (site.farmer_id || '') : '');
    const body = `<form class="form-grid" data-form="site-form">
      <input type="hidden" name="site_id" value="${site ? site.site_id : ''}">
      ${field('Farm site name *', `<input class="input" name="site_name" required value="${e(site ? site.site_name : '')}" placeholder="e.g. Green Valley Farm">`)}
      ${field('Farmer / owner', `<select class="input" name="farmer_id">${optionsHtml}</select>`)}
      <div class="field field-full">${field('Location / address *', `<input class="input" name="location" required value="${e(site ? site.location : '')}" placeholder="Village, district, state">`)}</div>
      ${field('Total land area *', `<input class="input" type="number" name="total_area" min="0.01" step="0.01" required value="${site ? site.total_area : ''}" placeholder="e.g. 5.2">`)}
      ${field('Cultivated area *', `<input class="input" type="number" name="cultivated_area" min="0" step="0.01" required value="${site ? site.cultivated_area : ''}" placeholder="e.g. 4.0">`)}
      ${field('Area unit', `<select class="input" name="area_unit">${options(AREA_UNITS, site ? site.area_unit : 'acre')}</select>`)}
      ${field('Soil type', `<select class="input" name="soil_type">${options(SOIL_TYPES, site ? site.soil_type : 'Red loam')}</select>`)}
      ${field('Irrigation method', `<select class="input" name="irrigation_method">${options(IRRIGATION_METHODS, site ? site.irrigation_method : 'Drip')}</select>`)}
      ${field('Water source', `<input class="input" name="water_source" value="${e(site ? site.water_source : '')}" placeholder="Borewell, open well, canal…">`)}
      ${actionsRow(site ? 'Save changes' : 'Create farm site')}
    </form>`;
    modal.open({ title: site ? 'Edit farm site' : 'Add farm site', subtitle: 'Land record, ownership and irrigation setup.', size: 'wide', body });
  }

  function openZoneForm(id, sitePreset) {
    const s = store.state;
    const zone = id ? store.zone(id) : null;
    const preset = sitePreset || (s.sites[0] ? s.sites[0].site_id : '');
    const siteField = zone
      ? `<input type="hidden" name="site_id" value="${zone.site_id}">${field('Farm site', `<input class="input" value="${e(store.siteName(zone.site_id))}" disabled>`)}`
      : field('Farm site *', `<select class="input" name="site_id" required>${options(s.sites.map((x) => ({ value: x.site_id, label: `${x.site_name} · ${x.location}` })), preset)}</select>`);
    const body = `<form class="form-grid" data-form="zone-form">
      <input type="hidden" name="zone_id" value="${zone ? zone.zone_id : ''}">
      ${siteField}
      ${field('Zone name *', `<input class="input" name="zone_name" required value="${e(zone ? zone.zone_name : '')}" placeholder="e.g. North Block">`)}
      ${field('Zone area *', `<input class="input" type="number" name="area" min="0.01" step="0.01" required value="${zone ? zone.area : ''}" placeholder="e.g. 1.5">`)}
      ${field('Area unit', `<select class="input" name="area_unit">${options(AREA_UNITS, zone ? zone.area_unit : 'acre')}</select>`)}
      ${field('Soil type', `<select class="input" name="soil_type">${options(SOIL_TYPES, zone ? zone.soil_type : 'Red loam')}</select>`)}
      ${field('Irrigation method', `<select class="input" name="irrigation_method">${options(IRRIGATION_METHODS, zone ? zone.irrigation_method : 'Drip')}</select>`)}
      ${field('Zone status', `<select class="input" name="status">${options([{ value: 'active', label: 'Active' }, { value: 'fallow', label: 'Fallow' }], zone ? zone.status : 'active')}</select>`)}
      <div class="field field-full"><label class="check-row check-row-single"><input type="checkbox" name="manual_allowed" ${zone && zone.manual_allowed ? 'checked' : ''}><span><strong>Allow farmer manual pump control</strong><em>When enabled, the farmer can start or stop the pump from their dashboard.</em></span></label></div>
      ${zone ? '' : `<p class="field-hint field-full">${I('info', 13)} A new online Raspberry Pi device will be provisioned automatically for this zone.</p>`}
      ${actionsRow(zone ? 'Save zone' : 'Create zone')}
    </form>`;
    modal.open({ title: zone ? 'Edit zone' : 'Add monitoring zone', subtitle: 'Each zone has its own crop plan, device and moisture thresholds.', size: 'wide', body });
  }

  function openCropForm(id) {
    const s = store.state;
    const plan = id ? store.plan(id) : null;
    const zones = s.zones.filter((z) => {
      if (z.status !== 'active') return false;
      const existing = store.activePlanForZone(z.zone_id);
      return !existing || (plan && existing.crop_plan_id === plan.crop_plan_id);
    });
    if (!zones.length) {
      modal.open({
        title: 'Add crop plan',
        size: 'sm',
        body: `<p class="confirm-text">Every active zone already has a crop plan. Add a new zone or edit an existing crop plan instead.</p><div class="form-actions">${cancelBtn}</div>`
      });
      return;
    }
    const today = U.dateInputValue(new Date());
    const in90 = U.dateInputValue(Date.now() + 90 * 86400000);
    const p = plan || { zone_id: zones[0].zone_id, crop_name: '', variety: '', planting_date: today, growth_stage: 'Seedling', expected_harvest_date: in90, moisture_min: 35, moisture_max: 55, schedule: '', care_instructions: '' };
    const body = `<form class="form-grid" data-form="crop-form">
      <input type="hidden" name="crop_plan_id" value="${plan ? plan.crop_plan_id : ''}">
      ${field('Zone *', `<select class="input" name="zone_id" required>${options(zones.map((z) => ({ value: z.zone_id, label: `${z.zone_name} · ${store.siteName(z.site_id)}` })), p.zone_id)}</select>`)}
      ${field('Crop name *', `<input class="input" name="crop_name" required value="${e(p.crop_name)}" placeholder="e.g. Tomato">`)}
      ${field('Variety', `<input class="input" name="variety" value="${e(p.variety)}" placeholder="e.g. Shivam Hybrid">`)}
      ${field('Growth stage', `<select class="input" name="growth_stage">${options(STAGES, p.growth_stage)}</select>`)}
      ${field('Planting date *', `<input class="input" type="date" name="planting_date" required value="${U.dateInputValue(p.planting_date)}">`)}
      ${field('Expected harvest date *', `<input class="input" type="date" name="expected_harvest_date" required value="${U.dateInputValue(p.expected_harvest_date)}">`)}
      ${field('Moisture minimum (%) *', `<input class="input" type="number" name="moisture_min" min="0" max="100" step="1" required value="${p.moisture_min}">`, { hint: 'Irrigation starts at or below this value.' })}
      ${field('Moisture maximum (%) *', `<input class="input" type="number" name="moisture_max" min="0" max="100" step="1" required value="${p.moisture_max}">`, { hint: 'Irrigation stops at or above this value.' })}
      ${field('Irrigation schedule / windows', `<input class="input" name="schedule" value="${e(p.schedule)}" placeholder="e.g. 06:00–06:45 & 17:30–18:15">`)}
      <div class="field field-full">${field('Approved care advice &amp; recommendations', `<textarea class="input textarea" name="care_instructions" rows="3" placeholder="Visible to the farmer in their crop monitoring page">${e(p.care_instructions)}</textarea>`)}</div>
      <p class="field-hint field-full">${I('info', 13)} Use verified agronomic guidance for thresholds. Example ranges (35–55%) must be calibrated per crop, soil and local conditions.</p>
      ${actionsRow(plan ? 'Save crop plan' : 'Add crop plan')}
    </form>`;
    modal.open({ title: plan ? `Edit crop plan — ${plan.crop_name}` : 'Add crop plan', subtitle: 'Configure crop-specific moisture thresholds and care guidance.', size: 'wide', body });
  }

  function openYieldForm(id) {
    const s = store.state;
    const rec = id ? s.yields.find((y) => y.yield_id === id) : null;
    const allPlans = s.cropPlans.slice().sort((a, b) => Number(a.archived) - Number(b.archived) || String(a.crop_name).localeCompare(String(b.crop_name)));
    if (!allPlans.length) {
      modal.open({ title: 'Add yield record', size: 'sm', body: `<p class="confirm-text">Add a crop plan before recording a yield estimate or harvest.</p><div class="form-actions">${cancelBtn}</div>` });
      return;
    }
    const p = rec || { crop_plan_id: allPlans[0].crop_plan_id, record_type: 'estimated', quantity: '', unit: 'kg', harvest_date: U.dateInputValue(new Date()), estimate_source: '', notes: '' };
    const planOpts = allPlans.map((pl) => {
      const z = store.zone(pl.zone_id);
      return { value: pl.crop_plan_id, label: `${pl.crop_name} · ${z ? z.zone_name : ''} (${store.siteName(pl.site_id)})${pl.archived ? ' — previous season' : ''}` };
    });
    const body = `<form class="form-grid" data-form="yield-form">
      <input type="hidden" name="yield_id" value="${rec ? rec.yield_id : ''}">
      <div class="field field-full">${field('Crop plan *', `<select class="input" name="crop_plan_id" required>${options(planOpts, p.crop_plan_id)}</select>`)}</div>
      ${field('Record type *', `<select class="input" name="record_type">${options([{ value: 'estimated', label: 'Estimated yield (forecast)' }, { value: 'actual', label: 'Actual harvest (weighed)' }], p.record_type)}</select>`)}
      ${field('Quantity *', `<input class="input" type="number" name="quantity" min="0.01" step="0.01" required value="${p.quantity}">`)}
      ${field('Unit', `<select class="input" name="unit">${options([{ value: 'kg', label: 'kg' }, { value: 'quintal', label: 'quintal (100 kg)' }, { value: 'tonne', label: 'tonne (1000 kg)' }], p.unit)}</select>`)}
      ${field('Harvest / expected date *', `<input class="input" type="date" name="harvest_date" required value="${U.dateInputValue(p.harvest_date)}">`)}
      <div class="field field-full">${field('Estimate source (required for estimates)', `<input class="input" name="estimate_source" value="${e(p.estimate_source || '')}" placeholder="e.g. Three-season farm average, agronomic baseline">`)}</div>
      <div class="field field-full">${field('Notes', `<textarea class="input textarea" name="notes" rows="2" placeholder="Optional context, measurement method or remarks">${e(p.notes || '')}</textarea>`)}</div>
      <p class="field-hint field-full">${I('info', 13)} Estimates are labelled as estimates and keep their source and date. Yield per area is calculated automatically from the zone area.</p>
      ${actionsRow(rec ? 'Save yield record' : 'Add yield record')}
    </form>`;
    modal.open({ title: rec ? 'Edit yield record' : 'Add yield record', subtitle: 'Record an estimate or an actual harvest with its source details.', size: 'wide', body });
  }

  function openItemForm(id) {
    const s = store.state;
    const it = id ? store.item(id) : null;
    if (!s.sites.length) {
      modal.open({ title: 'Add inventory item', size: 'sm', body: `<p class="confirm-text">Create a farm site before adding inventory.</p><div class="form-actions">${cancelBtn}</div>` });
      return;
    }
    const siteOpts = s.sites.map((x) => ({ value: x.site_id, label: x.site_name }));
    const p = it || { site_id: s.sites[0].site_id, item_name: '', category: 'Seeds', quantity: '', unit: 'kg', reorder_level: '', supplier: '', purchase_date: U.dateInputValue(new Date()), expiry_date: '' };
    const body = `<form class="form-grid" data-form="item-form">
      <input type="hidden" name="item_id" value="${it ? it.item_id : ''}">
      ${field('Item name *', `<input class="input" name="item_name" required value="${e(p.item_name)}" placeholder="e.g. Urea (46% N)">`)}
      ${field('Farm site *', `<select class="input" name="site_id" required>${options(siteOpts, p.site_id)}</select>`)}
      ${field('Category', `<select class="input" name="category">${options(INVENTORY_CATEGORIES, p.category)}</select>`)}
      ${field('Current quantity *', `<input class="input" type="number" name="quantity" min="0" step="0.01" required value="${p.quantity}">`)}
      ${field('Unit', `<input class="input" name="unit" list="inv-unit-list" value="${e(p.unit)}" required><datalist id="inv-unit-list">${INVENTORY_UNITS.map((u) => `<option value="${u}"></option>`).join('')}</datalist>`)}
      ${field('Reorder level *', `<input class="input" type="number" name="reorder_level" min="0" step="0.01" required value="${p.reorder_level}">`, { hint: 'A low-stock alert is raised when stock reaches this level.' })}
      ${field('Supplier', `<input class="input" name="supplier" value="${e(p.supplier || '')}" placeholder="Supplier name">`)}
      ${field('Purchase date', `<input class="input" type="date" name="purchase_date" value="${p.purchase_date ? U.dateInputValue(p.purchase_date) : ''}">`)}
      ${field('Expiry date', `<input class="input" type="date" name="expiry_date" value="${p.expiry_date ? U.dateInputValue(p.expiry_date) : ''}">`, { optional: true })}
      ${actionsRow(it ? 'Save item' : 'Add inventory item')}
    </form>`;
    modal.open({ title: it ? 'Edit inventory item' : 'Add inventory item', subtitle: 'Stock master record, supplier and reorder level.', size: 'wide', body });
  }

  function openStockForm(itemId, type) {
    const it = store.item(itemId);
    if (!it) { toast('Inventory item not found.', 'error'); return; }
    const isIn = type === 'in';
    const body = `<form class="form-grid" data-form="stock-form">
      <input type="hidden" name="item_id" value="${it.item_id}">
      <input type="hidden" name="type" value="${type}">
      <div class="summary-box field-full"><strong>${e(it.item_name)}</strong><span class="muted small">${e(store.siteName(it.site_id))} · current stock <strong>${U.num(it.quantity, 2)} ${e(it.unit)}</strong> · reorder level ${U.num(it.reorder_level, 2)} ${e(it.unit)}</span></div>
      ${field(`Quantity to ${isIn ? 'add' : 'remove'} (${it.unit}) *`, `<input class="input" type="number" name="quantity" min="0.01" step="0.01" required autofocus placeholder="e.g. 5">`)}
      <div class="field field-full">${field('Note / purpose', `<input class="input" name="note" placeholder="${isIn ? 'e.g. Purchase from supplier' : 'e.g. Top dressing — North Block'}">`)}</div>
      ${actionsRow(isIn ? 'Record stock in' : 'Record stock out', isIn ? 'arrow-down' : 'arrow-up')}
    </form>`;
    modal.open({ title: isIn ? 'Stock in' : 'Stock out', subtitle: isIn ? 'Add received stock to inventory.' : 'Record stock usage or issue.', size: 'sm', body });
  }

  // =========================================================
  // Modal forms — feedback, support, farmer portal
  // =========================================================
  function summaryBox(inner) { return `<div class="summary-box field-full">${inner}</div>`; }

  function openFeedbackForm(id) {
    const fb = store.state.feedback.find((f) => f.feedback_id === id);
    if (!fb) return;
    const farmer = store.farmer(fb.farmer_id);
    const site = store.site(fb.site_id);
    const zone = fb.zone_id ? store.zone(fb.zone_id) : null;
    const body = `<form class="form-grid" data-form="feedback-form">
      <input type="hidden" name="feedback_id" value="${fb.feedback_id}">
      ${summaryBox(`<div class="person-cell">${SM.ui.avatar(farmer ? farmer.name : 'Farmer', 'sm')}<div><strong>${e(farmer ? farmer.name : 'Farmer')}</strong><span class="muted small"> · ${e(site ? site.site_name : '')}${zone ? ' · ' + e(zone.zone_name) : ''}</span><div class="muted small">${U.fmtDateTime(fb.created_at)} · ${e(fb.category)} · ${SM.ui.stars(fb.rating)}</div></div></div><p class="quote-text">${e(fb.message)}</p>`)}
      ${field('Review status', `<select class="input" name="status">${options([{ value: 'open', label: 'Open' }, { value: 'reviewing', label: 'Reviewing' }, { value: 'resolved', label: 'Resolved' }], fb.status)}</select>`)}
      <div class="field field-full">${field('Response to farmer', `<textarea class="input textarea" name="response" rows="4" placeholder="Write a helpful response or note the action taken…">${e(fb.response || '')}</textarea>`, { hint: 'A response is required before marking feedback as resolved.' })}</div>
      ${actionsRow('Save response', 'message')}
    </form>`;
    modal.open({ title: 'Review farmer feedback', subtitle: 'Respond and update the review status.', size: 'wide', body });
  }

  function openSupportForm(id) {
    const r = store.state.support.find((x) => x.request_id === id);
    if (!r) return;
    const farmer = store.farmer(r.farmer_id);
    const site = store.site(r.site_id);
    const zone = r.zone_id ? store.zone(r.zone_id) : null;
    const admins = store.state.users.filter((u) => u.role === 'admin');
    const body = `<form class="form-grid" data-form="support-form">
      <input type="hidden" name="request_id" value="${r.request_id}">
      ${summaryBox(`<strong>${e(r.subject)}</strong><div class="muted small">${e(farmer ? farmer.name : 'Farmer')} · ${e(site ? site.site_name : '')}${zone ? ' · ' + e(zone.zone_name) : ''} · ${U.fmtDateTime(r.created_at)}</div><p class="quote-text">${e(r.description)}</p>`)}
      ${field('Status', `<select class="input" name="status">${options([{ value: 'open', label: 'Open' }, { value: 'in_progress', label: 'In progress' }, { value: 'resolved', label: 'Resolved' }], r.status)}</select>`)}
      ${field('Assign to', `<select class="input" name="assigned_admin_id">${options([{ value: '', label: 'Unassigned' }, ...admins.map((a) => ({ value: a.user_id, label: a.name }))], r.assigned_admin_id || '')}</select>`)}
      <div class="field field-full">${field('Resolution / action notes', `<textarea class="input textarea" name="resolution_notes" rows="4" placeholder="Record the action taken or the plan…">${e(r.resolution_notes || '')}</textarea>`, { hint: 'Notes are required before marking the request resolved.' })}</div>
      ${actionsRow('Save request', 'check')}
    </form>`;
    modal.open({ title: 'Manage support request', subtitle: r.request_id.toUpperCase(), size: 'wide', body });
  }

  function openObservationForm(zoneId) {
    const zone = store.zone(zoneId);
    if (!zone) return;
    const plan = store.activePlanForZone(zoneId);
    const body = `<form class="form-grid" data-form="obs-form">
      <input type="hidden" name="zone_id" value="${zone.zone_id}">
      ${summaryBox(`<strong>${e(plan ? plan.crop_name : 'Crop')} · ${e(zone.zone_name)}</strong><span class="muted small"> · ${e(store.siteName(zone.site_id))}${plan ? ' · ' + e(plan.growth_stage) + ' stage' : ''}</span>`)}
      <div class="field field-full">${field('Observation note *', `<textarea class="input textarea" name="note" rows="4" placeholder="What did you notice today? e.g. leaf colour, wilting, pests, flowering…" required></textarea>`)}</div>
      <div class="field field-full">${field('Photo of the crop', `<input class="input file-input" type="file" name="photo" accept="image/*">`, { optional: true, hint: 'JPG/PNG up to 8 MB. The image is resized and stored only in this browser.' })}</div>
      ${actionsRow('Save observation', 'camera')}
    </form>`;
    modal.open({ title: 'Add crop observation', subtitle: 'Log what you see in the field. The administrator can review it too.', size: 'default', body });
  }

  function openStageForm(zoneId) {
    const plan = store.activePlanForZone(zoneId);
    if (!plan) { toast('No active crop plan for this zone.', 'error'); return; }
    const zone = store.zone(zoneId);
    const body = `<form class="form-grid" data-form="stage-form">
      <input type="hidden" name="zone_id" value="${zoneId}">
      ${summaryBox(`<strong>${e(plan.crop_name)} · ${e(zone ? zone.zone_name : '')}</strong><span class="muted small"> · Current stage: ${e(plan.growth_stage)}</span>`)}
      ${field('New growth stage *', `<select class="input" name="growth_stage" required>${options(STAGES, plan.growth_stage)}</select>`)}
      <div class="field field-full">${field('Note', `<textarea class="input textarea" name="note" rows="3" placeholder="Optional note about the crop stage change…"></textarea>`, { optional: true })}</div>
      ${actionsRow('Update growth stage', 'sprout')}
    </form>`;
    modal.open({ title: 'Update growth stage', subtitle: 'Keep crop progress up to date for better irrigation decisions.', size: 'default', body });
  }

  function openHarvestForm() {
    const user = me();
    const plans = store.farmerZones(user.user_id).map((z) => store.activePlanForZone(z.zone_id)).filter(Boolean);
    if (!plans.length) {
      modal.open({ title: 'Submit harvest record', size: 'sm', body: `<p class="confirm-text">There are no active crops on your zones to record a harvest for.</p><div class="form-actions">${cancelBtn}</div>` });
      return;
    }
    const planOpts = plans.map((p) => ({ value: p.crop_plan_id, label: `${p.crop_name} · ${store.zoneName(p.zone_id)} (${store.siteName(p.site_id)})` }));
    const body = `<form class="form-grid" data-form="harvest-form">
      <div class="field field-full">${field('Crop / zone *', `<select class="input" name="crop_plan_id" required>${options(planOpts, plans[0].crop_plan_id)}</select>`)}</div>
      ${field('Harvested quantity *', `<input class="input" type="number" name="quantity" min="0.01" step="0.01" required placeholder="e.g. 420">`)}
      ${field('Unit', `<select class="input" name="unit">${options([{ value: 'kg', label: 'kg' }, { value: 'quintal', label: 'quintal (100 kg)' }, { value: 'tonne', label: 'tonne (1000 kg)' }], 'kg')}</select>`)}
      ${field('Harvest date *', `<input class="input" type="date" name="harvest_date" required value="${U.dateInputValue(new Date())}">`)}
      ${field('Notes', `<input class="input" name="notes" placeholder="Optional — e.g. weighed at mandi">`)}
      <p class="field-hint field-full">${I('info', 13)} Yield per area is calculated automatically from the zone area. Actual harvests are shown alongside estimates for comparison.</p>
      ${actionsRow('Submit harvest record', 'check')}
    </form>`;
    modal.open({ title: 'Submit harvest record', subtitle: 'Record the actual harvested quantity once it is weighed.', size: 'default', body });
  }

  // =========================================================
  // Form submit handlers
  // =========================================================
  const v = (form, name) => {
    const el = form.elements[name];
    return el && typeof el.value === 'string' ? el.value.trim() : '';
  };

  async function handleForm(type, form) {
    const s = store.state;
    const user = me();

    if (type === 'login') {
      const email = v(form, 'email').toLowerCase();
      const pass = form.elements.password.value;
      const slot = form.querySelector('.form-error-slot');
      const showLoginError = (message) => {
        slot.innerHTML = `<div class="form-error">${I('alert', 15)}<span>${U.esc(message)}</span></div>`;
      };

      if (store.serverMode) {
        if (!SM.api.enabled) { showLoginError('Cannot reach the SoilSense server. Check that it is running and try again.'); return; }
        try {
          slot.innerHTML = '';
          const data = await SM.api.request('POST', '/auth/login', { email, password: pass });
          setConnection(true);
          const account = (data && data.user) || me();
          if (!account) { showLoginError('Sign-in failed. Please try again.'); return; }
          toast(`Welcome back, ${account.name.split(' ')[0]}!`);
          const target = defaultHash(account);
          if (location.hash === target) render();
          else location.hash = target;
        } catch (err) {
          if (err && err.network) setConnection(false);
          showLoginError((err && err.message) || 'Sign-in failed. Please try again.');
          if (form.elements.password) form.elements.password.focus();
        }
        return;
      }

      const account = s.users.find((u) => u.email.toLowerCase() === email && u.password === pass);
      if (!account) {
        showLoginError('Incorrect email or password. Try one of the demo accounts below.');
        return;
      }
      if (account.status !== 'active') {
        showLoginError('This account is inactive. Please contact the administrator to restore access.');
        return;
      }
      store.setSession(account.user_id);
      slot.innerHTML = '';
      toast(`Welcome back, ${account.name.split(' ')[0]}!`);
      const target = defaultHash(account);
      if (location.hash === target) render();
      else location.hash = target;
      return;
    }

    if (!user) return;
    await submitRecordForm(type, form, user);
  }

  // Collect form controls into a plain JSON payload (the same shape the REST API accepts).
  // Checkboxes become booleans, "site_ids" becomes an array, unchecked radios are skipped and
  // file inputs are ignored (observation photos are converted to a data URL before sending).
  function formPayload(form) {
    const payload = {};
    const siteIds = [];
    let hasSiteChecks = false;
    const els = form.elements;
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      if (!el.name || el.disabled) continue;
      const tag = el.tagName;
      if (tag === 'BUTTON' || tag === 'FIELDSET' || tag === 'OUTPUT') continue;
      const type = String(el.type || '').toLowerCase();
      if (el.name === 'site_ids') { hasSiteChecks = true; if (el.checked) siteIds.push(el.value); continue; }
      if (type === 'checkbox') { payload[el.name] = !!el.checked; continue; }
      if (type === 'radio') { if (el.checked) payload[el.name] = el.value; continue; }
      if (type === 'file' || type === 'submit' || type === 'button') continue;
      payload[el.name] = el.value;
    }
    if (hasSiteChecks) payload.site_ids = siteIds;
    return payload;
  }

  // Each editable form maps to one shared domain operation (local demo mode) and one REST
  // endpoint (server mode). `route` builds [method, path] from the payload.
  const FORM_OPS = {
    'farmer-form': {
      fn: 'saveFarmer', modal: true,
      route: (p) => (p.user_id ? ['PUT', `/farmers/${encodeURIComponent(p.user_id)}`] : ['POST', '/farmers'])
    },
    'site-form': {
      fn: 'saveSite', modal: true,
      route: (p) => (p.site_id ? ['PUT', `/sites/${encodeURIComponent(p.site_id)}`] : ['POST', '/sites'])
    },
    'zone-form': {
      fn: 'saveZone', modal: true,
      route: (p) => (p.zone_id ? ['PUT', `/zones/${encodeURIComponent(p.zone_id)}`] : ['POST', '/zones'])
    },
    'crop-form': {
      fn: 'saveCropPlan', modal: true,
      route: (p) => (p.crop_plan_id ? ['PUT', `/crop-plans/${encodeURIComponent(p.crop_plan_id)}`] : ['POST', '/crop-plans'])
    },
    'yield-form': {
      fn: 'saveYield', modal: true,
      route: (p) => (p.yield_id ? ['PUT', `/yields/${encodeURIComponent(p.yield_id)}`] : ['POST', '/yields'])
    },
    'item-form': {
      fn: 'saveItem', modal: true,
      route: (p) => (p.item_id ? ['PUT', `/inventory/${encodeURIComponent(p.item_id)}`] : ['POST', '/inventory'])
    },
    'stock-form': {
      fn: 'recordStock', modal: true,
      route: (p) => ['POST', `/inventory/${encodeURIComponent(p.item_id)}/stock`]
    },
    'feedback-form': {
      fn: 'updateFeedback', modal: true,
      route: (p) => ['PUT', `/feedback/${encodeURIComponent(p.feedback_id)}`]
    },
    'support-form': {
      fn: 'updateSupport', modal: true,
      route: (p) => ['PUT', `/support/${encodeURIComponent(p.request_id)}`]
    },
    'farmer-feedback': {
      fn: 'submitFarmerFeedback', modal: false, role: 'farmer',
      route: () => ['POST', '/farmer/feedback']
    },
    'farmer-support': {
      fn: 'submitFarmerSupport', modal: false, role: 'farmer',
      route: () => ['POST', '/farmer/support']
    },
    'obs-form': {
      fn: 'submitObservation', modal: true, role: 'farmer', photo: true,
      route: () => ['POST', '/farmer/observations']
    },
    'stage-form': {
      fn: 'updateStage', modal: true, role: 'farmer',
      route: () => ['POST', '/farmer/stage']
    },
    'harvest-form': {
      fn: 'submitHarvest', modal: true, role: 'farmer',
      route: () => ['POST', '/farmer/harvests']
    }
  };

  async function submitRecordForm(type, form, user) {
    const op = FORM_OPS[type];
    if (!op) return;
    if (op.role && user.role !== op.role) return;

    const payload = formPayload(form);
    if (op.photo) {
      const file = form.elements.photo && form.elements.photo.files ? form.elements.photo.files[0] : null;
      if (file) payload.photo = await U.fileToDataUrl(file);
    }

    if (store.serverMode) {
      const [method, path] = op.route(payload);
      let res;
      try {
        res = await SM.api.request(method, path, payload);
      } catch (err) {
        if (err && err.network) setConnection(false);
        if (err && (err.status === 401 || (err.status === 403 && err.code === 'inactive'))) {
          handleSessionLost(err.message);
          return;
        }
        if (err && err.status) setConnection(true);
        throw err; // validation errors are shown inside the form by the submit listener
      }
      setConnection(true);
      const fresh = me();
      if (fresh) lastSignature = structuralSignature(fresh);
      if (op.modal) modal.close();
      if (res && res.message) toast(res.message, res.tone || 'success');
      render();
      return;
    }

    // Local demo mode: run the identical validation + mutation rules in the browser.
    const result = SM.domain[op.fn](payload, user);
    if (op.fn === 'saveFarmer' && result.password) result.user.password = result.password;
    if (op.modal) modal.close();
    toast((result && result.message) || 'Saved.');
    store.save();
    render();
  }

  // =========================================================
  // Event wiring & boot
  // =========================================================
  function initEvents() {
    document.addEventListener('click', (ev) => {
      const el = ev.target.closest ? ev.target.closest('[data-action]') : null;
      if (!el) {
        const navA = ev.target.closest ? ev.target.closest('.nav-item') : null;
        if (navA) {
          const sb = document.getElementById('sidebar'); const sc = document.querySelector('.sidebar-scrim');
          if (sb) sb.classList.remove('open'); if (sc) sc.classList.remove('show');
        }
        return;
      }
      const action = el.dataset.action;
      if (action === 'modal-overlay') { if (ev.target === el) closeModal(); return; }
      ev.preventDefault();
      if (el.disabled) return;
      handleAction(action, el);
    });

    document.addEventListener('submit', async (ev) => {
      const form = ev.target.closest ? ev.target.closest('form[data-form]') : null;
      if (!form) return;
      ev.preventDefault();
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        await handleForm(form.dataset.form, form);
      } catch (err) {
        console.warn('Form submission rejected:', (err && err.message) || err);
        SM.ui.showFormError(form, (err && err.message) || 'Something went wrong. Please try again.');
      } finally {
        if (submitBtn && document.body.contains(submitBtn)) submitBtn.disabled = false;
      }
    });

    document.addEventListener('input', (ev) => {
      const el = ev.target.closest ? ev.target.closest('input[data-filter]') : null;
      if (!el) return;
      SM.uiState[el.dataset.filter] = el.value;
      pendingFocus = el.id || null;
      render();
    });

    document.addEventListener('change', (ev) => {
      const el = ev.target.closest ? ev.target.closest('select[data-filter]') : null;
      if (!el) return;
      SM.uiState[el.dataset.filter] = el.value;
      render();
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        const root = document.getElementById('modal-root');
        if (root && root.innerHTML.trim()) closeModal();
      }
    });

    window.addEventListener('hashchange', () => render());
  }

  // Fetch the signed-in session (if any) from the backend when the app loads.
  async function restoreServerSession() {
    try {
      const res = await fetch('/api/bootstrap', { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`Bootstrap failed (${res.status})`);
      const data = await res.json();
      if (data && data.authenticated && data.user && data.state) {
        store.applyServer(data.state, data.rev, data.user);
      }
      setConnection(true);
    } catch (err) {
      setConnection(false);
    }
  }

  // Poll the backend for newer state. Telemetry-only ticks patch live values in place;
  // structural changes (new alerts, records, users, statuses) do a full re-render unless the
  // user is typing or a dialog is open.
  async function syncServer() {
    if (pollBusy) return;
    const user = me();
    if (!user || document.hidden) return;
    pollBusy = true;
    try {
      // api.request() applies any returned snapshot to the store; a 401 is thrown.
      const data = await SM.api.request('GET', `/sync?rev=${encodeURIComponent(store.rev)}`);
      setConnection(true);
      const fresh = me();
      if (!fresh) { handleSessionLost('Please sign in to continue.'); return; }
      if (data && data.unchanged) {
        // Nothing new on the server, but a structural change may still be waiting for a safe
        // moment to redraw (a dialog was open or the user was typing during an earlier tick).
        if (canFullRender() && structuralSignature(fresh) !== lastSignature) render();
        return;
      }
      if (canFullRender() && structuralSignature(fresh) !== lastSignature) render();
      else patchLive();
    } catch (err) {
      if (err && err.network) { setConnection(false); return; }
      if (err && (err.status === 401 || (err.status === 403 && err.code === 'inactive'))) {
        handleSessionLost(err.message);
      }
    } finally {
      pollBusy = false;
    }
  }

  async function logout() {
    if (store.serverMode) {
      try { await SM.api.request('POST', '/auth/logout'); } catch (err) { /* the UI signs out either way */ }
      store.applyServer(undefined, undefined, null);
    } else {
      store.clearSession();
    }
    modal.close();
    lastSignature = '';
    if (location.hash !== '#/login') history.replaceState(null, '', '#/login');
    renderLogin();
  }

  const SPLASH_HTML = `
    <div class="boot-splash" role="status" aria-live="polite">
      <div class="boot-card">
        <span class="boot-logo">${I('logo', 30)}</span>
        <strong>SoilSense</strong>
        <span class="boot-msg"><i class="boot-spinner" aria-hidden="true"></i>Connecting to your farm portal…</span>
      </div>
    </div>`;

  async function boot() {
    if (booted) return;
    booted = true;

    // On http(s) the app first probes for the SoilSense backend. On file:// (or a plain
    // static server without the API) it stays in the original browser-only demo mode.
    let server = false;
    if (/^https?:$/.test(location.protocol)) {
      $app().innerHTML = SPLASH_HTML;
      try { server = await SM.api.detect(); } catch (err) { server = false; }
    }

    if (server) {
      store.serverMode = true;
      store.rev = 0;
      initEvents();
      await restoreServerSession(); // applies a restored session, or leaves the user signed out
    } else {
      store.init();
      initEvents();
    }
    render();

    setInterval(() => {
      if (!me()) return;
      if (store.serverMode) { syncServer(); return; }
      try {
        store.tick();
        patchLive();
      } catch (err) {
        console.error('Telemetry tick failed', err);
      }
    }, 4000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
