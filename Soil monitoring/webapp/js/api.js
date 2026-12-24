/* SoilSense — backend API client + server-mode detection.
   When index.html is served by server/server.js, the app runs in full-stack mode:
   authentication uses an HttpOnly session cookie and all mutations go through the REST API.
   On file:// or a plain static server, detect() returns false and the app stays in local demo mode. */
(function () {
  'use strict';
  const store = SM.store;

  const api = {
    enabled: false,

    // Probe the same-origin backend. Returns true only for the SoilSense API.
    async detect() {
      if (!/^https?:$/.test(location.protocol)) return false;
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), 3500) : null;
      try {
        const res = await fetch('/api/health', {
          method: 'GET', credentials: 'same-origin', cache: 'no-store',
          headers: { Accept: 'application/json' }, signal: ctrl ? ctrl.signal : undefined
        });
        if (!res.ok) return false;
        const data = await res.json();
        if (data && data.service === 'soilsense') { this.enabled = true; return true; }
      } catch (err) { /* static server or no backend */ }
      finally { if (timer) clearTimeout(timer); }
      return false;
    },

    // Send a JSON request to /api + path. Applies any returned state snapshot to the store.
    async request(method, path, body) {
      const headers = { Accept: 'application/json' };
      if (method !== 'GET') headers['X-Requested-With'] = 'soilsense';
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetch('/api' + path, {
          method, headers, credentials: 'same-origin', cache: 'no-store',
          body: body !== undefined ? JSON.stringify(body) : undefined
        });
      } catch (err) {
        const offline = new Error('Cannot reach the SoilSense server. Check that it is running and try again.');
        offline.status = 0; offline.network = true;
        throw offline;
      }
      let data = null;
      try { data = await res.json(); } catch (err) { data = null; }
      if (data && data.state && typeof data.rev === 'number') {
        store.applyServer(data.state, data.rev, data.user);
      }
      if (!res.ok) {
        const error = new Error((data && data.error) || `Request failed (${res.status}).`);
        error.status = res.status;
        error.code = data && data.code;
        throw error;
      }
      return data || {};
    }
  };

  SM.api = api;
})();
