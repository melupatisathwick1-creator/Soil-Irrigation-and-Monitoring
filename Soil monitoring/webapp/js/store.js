/* SoilSense — client-side data store, domain rules and telemetry simulation.
   Runs in the browser (local demo mode + server mirror mode) and in Node.js (authoritative backend state). */
(function (root) {
  'use strict';
  const SM = root.SM;
  const U = SM.util;
  const STORAGE_KEY = 'soilsense_state_v1';
  const SESSION_KEY = 'soilsense_session_v1';

  const LOW_TANK = 15;
  const COOLDOWN_SEC = 20;
  const MAX_RUNTIME_SEC = 1800;
  const HISTORY_MIN_SEC = 60;
  const KEEP_HOURS = 48;

  const store = {
    state: null,
    serverMode: false,   // true when the app is served by the SoilSense backend
    _serverUser: null,   // session user in server mode (cookie session lives on the server)
    rev: 0,              // server state revision (increments on every server-side change)

    init() {
      if (this.serverMode) {
        if (this.state) this._ensureShape();
        return this.state;
      }
      let loaded = null;
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) loaded = JSON.parse(raw);
      } catch (err) {
        console.warn('State could not be read, reseeding.', err);
      }
      if (!loaded || loaded.version !== SM.SEED_VERSION) {
        this.reset(true);
      } else {
        this.state = loaded;
      }
      this._ensureShape();
      return this.state;
    },

    _ensureShape() {
      const s = this.state;
      ['users', 'sites', 'zones', 'cropPlans', 'devices', 'readings', 'events', 'inventory', 'stockMoves', 'yields', 'feedback', 'support', 'alerts', 'observations']
        .forEach((k) => { if (!Array.isArray(s[k])) s[k] = []; });
    },

    reset(silent) {
      this.state = SM.buildSeedState();
      this.save();
      if (!silent) console.info('SoilSense demo data reset.');
    },

    save() {
      if (this.serverMode) return true; // the backend persists state to SQLite
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
        return true;
      } catch (err) {
        console.warn('Could not save state (storage may be full).', err);
        return false;
      }
    },

    // ---- server mirror mode ----
    applyServer(state, rev, user) {
      if (state) this.state = state;
      if (typeof rev === 'number') this.rev = rev;
      if (user !== undefined) this._serverUser = user;
      if (this.state) this._ensureShape();
      return this.state;
    },

    // ---- session ----
    getSession() {
      if (this.serverMode) return this._serverUser ? { userId: this._serverUser.user_id } : null;
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && parsed.userId ? parsed : null;
      } catch (err) { return null; }
    },
    setSession(userId) {
      if (this.serverMode) return; // cookie session is created by POST /api/auth/login
      try { localStorage.setItem(SESSION_KEY, JSON.stringify({ userId, at: new Date().toISOString() })); } catch (err) { /* ignore */ }
    },
    clearSession() {
      if (this.serverMode) { this._serverUser = null; return; }
      try { localStorage.removeItem(SESSION_KEY); } catch (err) { /* ignore */ }
    },
    currentUser() {
      const sess = this.getSession();
      if (!sess) return null;
      const user = this.user(sess.userId);
      if (!user || user.status !== 'active') return null;
      return user;
    },

    // ---- lookups ----
    user(id) { return this.state.users.find((u) => u.user_id === id) || null; },
    farmer(id) { const u = this.user(id); return u && u.role === 'farmer' ? u : null; },
    farmers() { return this.state.users.filter((u) => u.role === 'farmer'); },
    site(id) { return this.state.sites.find((s) => s.site_id === id) || null; },
    zone(id) { return this.state.zones.find((z) => z.zone_id === id) || null; },
    plan(id) { return this.state.cropPlans.find((p) => p.crop_plan_id === id) || null; },
    item(id) { return this.state.inventory.find((i) => i.item_id === id) || null; },
    deviceByZone(zoneId) { return this.state.devices.find((d) => d.zone_id === zoneId) || null; },
    siteZones(siteId) { return this.state.zones.filter((z) => z.site_id === siteId); },
    farmerSites(userId) { return this.state.sites.filter((s) => s.farmer_id === userId); },
    farmerZones(userId) {
      const ids = new Set(this.farmerSites(userId).map((s) => s.site_id));
      return this.state.zones.filter((z) => ids.has(z.site_id));
    },
    siteName(id) { const s = this.site(id); return s ? s.site_name : 'Unknown site'; },
    zoneName(id) { const z = this.zone(id); return z ? z.zone_name : 'Unknown zone'; },
    activePlanForZone(zoneId) {
      return this.state.cropPlans.find((p) => p.zone_id === zoneId && !p.archived) || null;
    },
    planForZone(zoneId, includeArchived) {
      const plans = this.state.cropPlans.filter((p) => p.zone_id === zoneId && (includeArchived || !p.archived));
      return plans.sort((a, b) => new Date(b.planting_date) - new Date(a.planting_date))[0] || null;
    },
    activePlans() { return this.state.cropPlans.filter((p) => !p.archived); },
    archivedPlans() { return this.state.cropPlans.filter((p) => p.archived); },
    zoneContext(zoneId) {
      const zone = this.zone(zoneId);
      if (!zone) return null;
      const site = this.site(zone.site_id);
      const dev = this.deviceByZone(zoneId);
      const plan = this.activePlanForZone(zoneId);
      return { zone, site, dev, plan };
    },
    activeAlertsFor(user) {
      const active = this.state.alerts.filter((a) => !a.resolved_at);
      if (!user || user.role === 'admin') return active;
      const siteIds = new Set(this.farmerSites(user.user_id).map((s) => s.site_id));
      return active.filter((a) => siteIds.has(a.site_id));
    },
    readingsForZone(zoneId, sinceMs) {
      const dev = this.deviceByZone(zoneId);
      if (!dev) return [];
      const cutoff = sinceMs || 0;
      return this.state.readings
        .filter((r) => r.device_id === dev.device_id && new Date(r.recorded_at).getTime() >= cutoff)
        .sort((a, b) => new Date(a.recorded_at) - new Date(b.recorded_at));
    },
    eventsForZones(zoneIds, limit) {
      const set = new Set(zoneIds);
      const list = this.state.events
        .filter((e) => set.has(e.zone_id))
        .sort((a, b) => new Date(b.start_time) - new Date(a.start_time));
      return limit ? list.slice(0, limit) : list;
    },
    nextId(prefix, list, key) {
      let max = 0;
      list.forEach((item) => {
        const m = String(item[key] || '').match(/(\d+)$/);
        if (m) max = Math.max(max, parseInt(m[1], 10));
      });
      return `${prefix}-${String(max + 1).padStart(2, '0')}`;
    },
    nextFarmerId() {
      let max = 0;
      this.farmers().forEach((u) => {
        const m = String(u.user_id).match(/^u-f(\d+)$/);
        if (m) max = Math.max(max, parseInt(m[1], 10));
      });
      return `u-f${max + 1}`;
    },

    // ---- status helpers ----
    moistureStatus(dev, plan) {
      if (!dev) return { label: 'No device', tone: 'slate', color: '#7C8B83' };
      if (dev.status !== 'online') return { label: 'Offline', tone: 'slate', color: '#7C8B83' };
      if (!plan) return { label: 'No crop plan', tone: 'slate', color: '#7C8B83' };
      if (dev.pump_on) return { label: 'Irrigating', tone: 'blue', color: '#3B82C4' };
      if (dev.moisture < plan.moisture_min) return { label: 'Dry', tone: 'red', color: '#C6473B' };
      if (dev.moisture > plan.moisture_max) return { label: 'Too wet', tone: 'amber', color: '#D98E04' };
      return { label: 'Optimal', tone: 'green', color: '#2F7D57' };
    },

    updateRawVoltage(dev) {
      const cal = dev.calibration || { dry_raw: 25000, wet_raw: 12200 };
      const raw = Math.round(cal.wet_raw + (cal.dry_raw - cal.wet_raw) * (1 - U.clamp(dev.moisture, 0, 100) / 100));
      dev.raw_adc = raw;
      dev.voltage = U.round(raw / 32768 * 4.096, 3);
      return raw;
    },

    computeYieldPerArea(plan, quantity) {
      if (!plan) return null;
      const zone = this.zone(plan.zone_id);
      if (!zone || !zone.area) return null;
      return U.round(Number(quantity) / zone.area, 1);
    },

    // ---- alerts ----
    addAlert(data) {
      const { site_id, zone_id = null, device_id = null, alert_type, message, severity = 'medium' } = data;
      const duplicate = this.state.alerts.some((a) => {
        if (a.resolved_at) return false;
        if (a.alert_type !== alert_type) return false;
        if (alert_type === 'low_stock') return a.message === message;
        if (device_id) return a.device_id === device_id;
        return a.site_id === site_id && (a.zone_id || null) === zone_id;
      });
      if (duplicate) return null;
      const alert = {
        alert_id: this.nextId('al', this.state.alerts, 'alert_id'),
        site_id, zone_id, device_id, alert_type, message, severity,
        created_at: new Date().toISOString(),
        resolved_at: null
      };
      this.state.alerts.unshift(alert);
      return alert;
    },

    resolveAlert(alertId) {
      const a = this.state.alerts.find((x) => x.alert_id === alertId);
      if (!a || a.resolved_at) return false;
      a.resolved_at = new Date().toISOString();
      this.save();
      return true;
    },

    // ---- pump control ----
    startPump(dev, trigger) {
      if (!dev) return { ok: false, error: 'No device found for this zone.' };
      if (dev.status !== 'online') return { ok: false, error: 'Device is offline. Pump command cannot be delivered.' };
      if (dev.pump_on) return { ok: true };
      if (dev.tank_level <= LOW_TANK) {
        this.addAlert({
          site_id: dev.site_id, zone_id: dev.zone_id, device_id: dev.device_id,
          alert_type: 'low_tank', severity: 'critical',
          message: `Tank level at ${this.siteName(dev.site_id)} is critically low (${dev.tank_level.toFixed(0)}%). Pump start blocked to prevent dry running.`
        });
        this.save();
        return { ok: false, error: `Tank level is too low (${dev.tank_level.toFixed(0)}%). Pump start blocked.` };
      }
      const nowIso = new Date().toISOString();
      const ev = {
        event_id: this.nextId('ev', this.state.events, 'event_id'),
        site_id: dev.site_id, zone_id: dev.zone_id, device_id: dev.device_id,
        start_time: nowIso, end_time: null, duration_seconds: 0,
        trigger_type: trigger, result: 'running', stop_reason: null
      };
      this.state.events.unshift(ev);
      dev.pump_on = true;
      dev.pump_started_at = nowIso;
      dev.pump_event_id = ev.event_id;
      dev.pump_trigger = trigger;
      this.save();
      return { ok: true, event: ev };
    },

    stopPump(dev, reason) {
      if (!dev || !dev.pump_on) return { ok: true };
      const now = new Date();
      const nowIso = now.toISOString();
      const ev = this.state.events.find((e) => e.event_id === dev.pump_event_id);
      if (ev) {
        ev.end_time = nowIso;
        ev.duration_seconds = Math.max(1, Math.round((now - new Date(ev.start_time)) / 1000));
        ev.result = reason === 'low_water' ? 'safety_stop' : 'completed';
        ev.stop_reason = reason || 'manual';
      }
      dev.pump_on = false;
      dev.last_stop_at = nowIso;
      dev.pump_started_at = null;
      dev.pump_event_id = null;
      dev.pump_trigger = null;
      this.save();
      return { ok: true };
    },

    pushReading(dev, whenIso) {
      const when = whenIso || new Date().toISOString();
      this.updateRawVoltage(dev);
      const record = {
        reading_id: U.uid('rd'),
        device_id: dev.device_id, site_id: dev.site_id, zone_id: dev.zone_id,
        moisture: U.round(dev.moisture, 1),
        raw_adc: dev.raw_adc, voltage: dev.voltage,
        temperature: U.round(dev.temperature, 1),
        humidity: U.round(dev.humidity, 1),
        tank_level: U.round(dev.tank_level, 1),
        calibration_version: (dev.calibration && dev.calibration.version) || 'cal-v1',
        recorded_at: when
      };
      this.state.readings.push(record);
      const cutoff = new Date(when).getTime() - KEEP_HOURS * 3600000;
      this.state.readings = this.state.readings.filter((r) => new Date(r.recorded_at).getTime() >= cutoff);
      return record;
    },

    // ---- telemetry simulation ----
    tick() {
      const s = this.state;
      if (!s) return false;
      const now = new Date();
      const nowMs = now.getTime();
      const nowIso = now.toISOString();
      let changed = false;

      s.devices.forEach((dev) => {
        if (dev.status !== 'online') return;
        changed = true;
        const plan = this.activePlanForZone(dev.zone_id);

        if (dev.pump_on) {
          const runtimeSec = dev.pump_started_at ? (nowMs - new Date(dev.pump_started_at).getTime()) / 1000 : 0;
          if (dev.tank_level <= LOW_TANK) {
            this.stopPump(dev, 'low_water');
            this.addAlert({
              site_id: dev.site_id, zone_id: dev.zone_id, device_id: dev.device_id,
              alert_type: 'low_tank', severity: 'critical',
              message: `Tank level at ${this.zoneName(dev.zone_id)} is critically low (${dev.tank_level.toFixed(0)}%). Pump stopped to prevent dry running.`
            });
          } else if (runtimeSec > MAX_RUNTIME_SEC) {
            this.stopPump(dev, 'max_runtime');
            this.addAlert({
              site_id: dev.site_id, zone_id: dev.zone_id, device_id: dev.device_id,
              alert_type: 'device_fault', severity: 'medium',
              message: `Pump at ${this.zoneName(dev.zone_id)} stopped after reaching the maximum runtime limit (30 min).`
            });
          } else {
            dev.moisture = U.round(U.clamp(dev.moisture + 1.3 + Math.random() * 0.5, 0, 95), 1);
            s.devices.forEach((d) => {
              if (d.site_id === dev.site_id && d.status === 'online') {
                d.tank_level = U.round(U.clamp(d.tank_level - 0.14, 0, 100), 2);
              }
            });
            if (plan && dev.moisture >= plan.moisture_max) {
              dev.moisture = U.round(Math.min(dev.moisture, plan.moisture_max + 0.6), 1);
              this.stopPump(dev, 'upper_threshold');
            }
          }
        } else {
          dev.moisture = U.round(U.clamp(dev.moisture - (0.22 + Math.random() * 0.2), 5, 95), 1);
        }

        dev.temperature = U.round(U.clamp(dev.temperature + (Math.random() - 0.5) * 0.24, 18, 40), 1);
        dev.humidity = U.round(U.clamp(dev.humidity + (Math.random() - 0.5) * 0.8, 30, 95), 1);
        dev.last_seen = nowIso;
        this.updateRawVoltage(dev);

        if (plan) {
          if (!dev.pump_on && dev.moisture <= plan.moisture_min) {
            const cooldownOk = !dev.last_stop_at || (nowMs - new Date(dev.last_stop_at).getTime()) / 1000 >= COOLDOWN_SEC;
            if (dev.mode === 'auto' && cooldownOk && dev.tank_level > LOW_TANK) {
              this.startPump(dev, 'auto');
            }
          }
          if (dev.moisture < plan.moisture_min && !dev.pump_on) {
            this.addAlert({
              site_id: dev.site_id, zone_id: dev.zone_id, device_id: dev.device_id,
              alert_type: 'low_moisture', severity: 'high',
              message: `Soil moisture at ${this.zoneName(dev.zone_id)} (${dev.moisture.toFixed(0)}%) is below the configured minimum (${plan.moisture_min}%) for ${plan.crop_name}.`
            });
          }
          if (dev.moisture > plan.moisture_min + 2) {
            s.alerts.forEach((a) => {
              if (!a.resolved_at && a.alert_type === 'low_moisture' && a.zone_id === dev.zone_id) a.resolved_at = nowIso;
            });
          }
          if (dev.tank_level <= 20) {
            this.addAlert({
              site_id: dev.site_id, zone_id: dev.zone_id, device_id: dev.device_id,
              alert_type: 'low_tank', severity: dev.tank_level <= LOW_TANK ? 'critical' : 'medium',
              message: `Tank level at ${this.siteName(dev.site_id)} is low (${dev.tank_level.toFixed(0)}%).`
            });
          }
        }

        const lastHist = dev.last_history_at ? new Date(dev.last_history_at).getTime() : 0;
        if (nowMs - lastHist >= HISTORY_MIN_SEC * 1000) {
          this.pushReading(dev, nowIso);
          dev.last_history_at = nowIso;
        }
      });

      if (changed) this.save();
      return changed;
    },

    reconnectDevice(dev) {
      if (!dev) return false;
      const nowIso = new Date().toISOString();
      dev.status = 'online';
      dev.last_seen = nowIso;
      this.updateRawVoltage(dev);
      this.state.alerts.forEach((a) => {
        if (!a.resolved_at && a.alert_type === 'device_offline' && a.device_id === dev.device_id) a.resolved_at = nowIso;
      });
      this.pushReading(dev, nowIso);
      dev.last_history_at = nowIso;
      this.save();
      return true;
    }
  };

  SM.store = store;
})(typeof window !== 'undefined' ? window : globalThis);
