/* SoilSense — shared UI building blocks: icons, badges, modal, toasts */
(function () {
  'use strict';
  const U = SM.util;

  const ICONS = {
    logo: `<path d="M12 2.5c3.4 4.3 5.8 7.4 5.8 10.5a5.8 5.8 0 0 1-11.6 0C6.2 9.9 8.6 6.8 12 2.5z"/><path d="M12 9v9"/><path d="M12 13.5c1.4-1.2 2.8-1.8 4-1.9"/><path d="M12 16c-1.2-1-2.4-1.5-3.4-1.6"/>`,
    grid: `<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>`,
    users: `<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`,
    map: `<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>`,
    leaf: `<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.5 19 2c1 2 2 4.2 2 8 0 5.5-4.8 10-10 10z"/><path d="M2 21c0-3 1.9-5.4 5.1-6C9.5 14.5 12 13 13 12"/>`,
    package: `<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.3 7 12 12 20.7 7"/><line x1="12" y1="22" x2="12" y2="12"/>`,
    activity: `<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>`,
    message: `<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>`,
    file: `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>`,
    home: `<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>`,
    droplet: `<path d="M12 2.7l5.7 5.6a8 8 0 1 1-11.4 0z"/>`,
    bell: `<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>`,
    plus: `<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>`,
    search: `<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>`,
    download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>`,
    edit: `<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/>`,
    check: `<polyline points="20 6 9 17 4 12"/>`,
    x: `<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>`,
    logout: `<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>`,
    menu: `<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>`,
    alert: `<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>`,
    thermometer: `<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>`,
    wifi: `<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>`,
    'wifi-off': `<line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>`,
    power: `<path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/>`,
    camera: `<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>`,
    clock: `<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>`,
    info: `<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>`,
    refresh: `<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>`,
    'chevron-down': `<polyline points="6 9 12 15 18 9"/>`,
    'chevron-right': `<polyline points="9 18 15 12 9 6"/>`,
    'arrow-up': `<line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/>`,
    'arrow-down': `<line x1="12" y1="5" x2="12" y2="19"/><polyline points="19 12 12 19 5 12"/>`,
    'trending-up': `<polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>`,
    star: `<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>`,
    lock: `<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>`,
    calendar: `<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>`,
    filter: `<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>`,
    eye: `<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>`,
    mail: `<path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><polyline points="22 6 12 13 2 6"/>`,
    phone: `<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/>`,
    sprout: `<path d="M7 20h10"/><path d="M12 20v-8"/><path d="M12 12c0-3.5-2.5-5.5-6-5.5 0 3.5 2.5 5.5 6 5.5z"/><path d="M12 9c0-3 2-5 5.5-5 0 3-2 5-5.5 5z"/>`,
    sliders: `<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>`
  };

  const icon = (name, size = 18, cls = '') =>
    `<svg class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  const badge = (text, tone = 'slate', dot = false) =>
    `<span class="badge badge-${tone}">${dot ? '<i class="badge-dot"></i>' : ''}${U.esc(text)}</span>`;

  const toneFor = (value) => {
    const v = String(value || '').toLowerCase();
    if (['active', 'online', 'resolved', 'optimal', 'completed', 'good', 'in'].includes(v)) return 'green';
    if (['inactive', 'offline', 'open', 'dry', 'failed', 'critical', 'out', 'safety_stop'].includes(v)) return 'red';
    if (['pending', 'in_progress', 'reviewing', 'medium', 'warning', 'too wet', 'running', 'estimated'].includes(v)) return 'amber';
    if (['irrigating', 'info', 'high'].includes(v)) return 'blue';
    return 'slate';
  };

  const statusBadge = (value, label) => badge(label || U.titleCase(value), toneFor(value), true);

  const severityTone = (sev) => ({ critical: 'red', high: 'red', medium: 'amber', low: 'blue' }[sev] || 'slate');

  const pumpBadge = (dev) => {
    if (!dev) return badge('No device', 'slate');
    if (dev.status !== 'online') return badge('Offline', 'slate', true);
    return dev.pump_on ? badge('Pump ON', 'blue', true) : badge('Pump OFF', 'slate', true);
  };

  const avatar = (name, size = 'md') => `<span class="avatar avatar-${size}">${U.esc(U.initials(name))}</span>`;

  const ring = (zoneId, value, color, sub) => {
    const pct = U.clamp(Number(value) || 0, 0, 100);
    return `<div class="ring" data-live="ring" data-zone="${U.esc(zoneId)}" style="--pct:${pct};--ring-color:${color}">
      <div class="ring-inner">
        <span class="ring-val"><span class="ring-num">${Math.round(pct)}</span><small>%</small></span>
        ${sub ? `<span class="ring-sub">${U.esc(sub)}</span>` : ''}
      </div>
    </div>`;
  };

  const stars = (rating) => {
    const r = Math.round(Number(rating) || 0);
    return `<span class="stars" aria-label="${r} out of 5">${[1, 2, 3, 4, 5].map((i) => `<span class="star ${i <= r ? 'on' : ''}">★</span>`).join('')}</span>`;
  };

  const emptyState = (iconName, title, text) =>
    `<div class="empty"><div class="empty-ico">${icon(iconName, 22)}</div><h4>${U.esc(title)}</h4><p>${U.esc(text || '')}</p></div>`;

  // ---- toast ----
  function toast(message, type = 'success') {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    const ic = type === 'error' ? 'alert' : type === 'info' ? 'info' : 'check';
    el.innerHTML = `${icon(ic, 16)}<span>${U.esc(message)}</span>`;
    root.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }, 3800);
  }

  // ---- modal ----
  const modal = {
    _confirm: null,
    _lastFocus: null,
    open(opts) {
      const root = document.getElementById('modal-root');
      if (!root) return;
      this._lastFocus = document.activeElement;
      const sizeCls = opts.size === 'wide' ? 'modal-wide' : opts.size === 'sm' ? 'modal-sm' : '';
      root.innerHTML = `<div class="modal-overlay" data-action="modal-overlay">
        <div class="modal ${sizeCls}" role="dialog" aria-modal="true" aria-label="${U.esc(opts.title || 'Dialog')}">
          <div class="modal-head">
            <div><h2>${U.esc(opts.title || '')}</h2>${opts.subtitle ? `<p>${U.esc(opts.subtitle)}</p>` : ''}</div>
            <button class="icon-btn" type="button" data-action="close-modal" aria-label="Close">${icon('x', 18)}</button>
          </div>
          <div class="modal-body">${opts.body || ''}</div>
          ${opts.footer ? `<div class="modal-foot">${opts.footer}</div>` : ''}
        </div>
      </div>`;
      document.body.classList.add('modal-open');
      if (typeof opts.onMount === 'function') opts.onMount(root);
      const first = root.querySelector('input:not([type=hidden]):not([disabled]), select, textarea, button.btn-primary');
      if (first) setTimeout(() => { try { first.focus(); } catch (e) { /* noop */ } }, 30);
    },
    close() {
      const root = document.getElementById('modal-root');
      if (root) root.innerHTML = '';
      document.body.classList.remove('modal-open');
      this._confirm = null;
      if (this._lastFocus && typeof this._lastFocus.focus === 'function') {
        try { this._lastFocus.focus(); } catch (e) { /* noop */ }
      }
    },
    confirm({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, onConfirm }) {
      this._confirm = onConfirm;
      this.open({
        title,
        size: 'sm',
        body: `<p class="confirm-text">${message}</p>`,
        footer: `<button class="btn btn-secondary" type="button" data-action="close-modal">${U.esc(cancelLabel)}</button>
                 <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" type="button" data-action="confirm-ok">${U.esc(confirmLabel)}</button>`
      });
    },
    runConfirm() {
      const fn = this._confirm;
      this.close();
      if (typeof fn === 'function') fn();
    }
  };

  // ---- form helpers ----
  const field = (label, inputHtml, opts = {}) =>
    `<label class="field ${opts.full ? 'field-full' : ''}"><span class="field-label">${U.esc(label)}${opts.optional ? ' <em>optional</em>' : ''}</span>${inputHtml}${opts.hint ? `<span class="field-hint">${U.esc(opts.hint)}</span>` : ''}</label>`;

  const options = (list, selected) => list.map((o) => {
    const val = typeof o === 'object' ? o.value : o;
    const lab = typeof o === 'object' ? o.label : o;
    return `<option value="${U.esc(val)}" ${String(val) === String(selected) ? 'selected' : ''}>${U.esc(lab)}</option>`;
  }).join('');

  const showFormError = (form, message) => {
    let box = form.querySelector('.form-error');
    if (!box) {
      box = document.createElement('div');
      box.className = 'form-error';
      const body = form.querySelector('.modal-body') || form;
      body.insertBefore(box, body.firstChild);
    }
    box.innerHTML = `${icon('alert', 15)}<span>${U.esc(message)}</span>`;
    box.scrollIntoView({ block: 'nearest' });
  };

  SM.ui = { icon, badge, toneFor, statusBadge, severityTone, pumpBadge, avatar, ring, stars, emptyState, toast, modal, field, options, showFormError };
})();
