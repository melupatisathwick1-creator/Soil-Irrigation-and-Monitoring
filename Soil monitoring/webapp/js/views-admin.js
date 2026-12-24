/* SoilSense — administrator portal views */
(function () {
  'use strict';
  const U = SM.util;
  const I = SM.ui.icon;
  const PALETTE = ['#2F7D57', '#D98E04', '#3B82C4', '#9B5DE5', '#E0654F', '#2A9D8F', '#7A8F3A', '#C0703A'];
  const STAGES = ['Seedling', 'Vegetative', 'Flowering', 'Fruiting', 'Maturity'];
  const AREA_UNITS = ['acre', 'hectare', 'sq m'];
  const SOIL_TYPES = ['Red loam', 'Black cotton soil', 'Sandy loam', 'Clay loam', 'Alluvial soil', 'Laterite', 'Other'];
  const IRRIGATION_METHODS = ['Drip', 'Sprinkler', 'Flood', 'Furrow', 'Rain-fed'];
  const INVENTORY_CATEGORIES = ['Seeds', 'Fertilizer', 'Pesticide', 'Irrigation spare', 'Other'];
  const UNITS = ['kg', 'g', 'litre', 'ml', 'packet', 'bag', 'roll', 'kit', 'setts', 'pieces', 'unit'];
  const FEEDBACK_CATEGORIES = ['Crop health', 'Irrigation', 'Water availability', 'Monitoring accuracy', 'Service experience', 'Other'];

  const S = () => SM.store.state;
  const UI = () => SM.uiState;

  const badge = SM.ui.badge;
  const avatar = SM.ui.avatar;
  const icon = I;

  function pageHead(title, sub, actions = '') {
    return `<div class="page-head"><div><h1>${U.esc(title)}</h1><p>${U.esc(sub)}</p></div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</div>`;
  }

  function kpi(iconName, tone, label, value, sub) {
    return `<div class="kpi card"><div class="kpi-ico kpi-${tone}">${I(iconName, 20)}</div><div class="kpi-meta"><span class="kpi-label">${U.esc(label)}</span><span class="kpi-value">${U.esc(String(value))}</span><span class="kpi-sub">${U.esc(String(sub || ''))}</span></div></div>`;
  }

  function moistureCell(zoneId, dev, meta, opts = {}) {
    if (!dev) return '<span class="muted">No device</span>';
    const showBar = opts.bar !== false;
    return `<div class="moisture-cell"><span class="moisture-num" data-live="moisture" data-zone="${zoneId}">${Math.round(dev.moisture)}%</span>${showBar ? `<span class="bar bar-sm"><span class="bar-fill" data-live="moisture-bar" data-zone="${zoneId}" style="width:${U.clamp(dev.moisture, 0, 100)}%;background:${meta.color}"></span></span>` : ''}</div>`;
  }

  function alertRow(a, opts = {}) {
    const site = SM.store.site(a.site_id);
    const zone = a.zone_id ? SM.store.zone(a.zone_id) : null;
    const tone = SM.ui.severityTone(a.severity);
    const resolved = !!a.resolved_at;
    return `<div class="alert-row ${resolved ? 'is-resolved' : ''}">
      <span class="sev-dot sev-${tone}"></span>
      <div class="alert-main">
        <p>${U.esc(a.message)}</p>
        <div class="alert-meta">${badge(a.severity, tone)}<span>${U.esc(site ? site.site_name : 'Farm')}${zone ? ' · ' + U.esc(zone.zone_name) : ''}</span><span>·</span><span>${U.timeAgo(a.created_at)}</span>${resolved ? `<span>·</span><span>Resolved ${U.timeAgo(a.resolved_at)}</span>` : ''}</div>
      </div>
      ${opts.resolve && !resolved ? `<button class="btn btn-sm btn-secondary" type="button" data-action="resolve-alert" data-id="${a.alert_id}">${I('check', 14)} Resolve</button>` : ''}
    </div>`;
  }

  function eventRow(e) {
    const zone = SM.store.zone(e.zone_id);
    const dur = e.duration_seconds ? U.fmtDuration(e.duration_seconds) : 'running';
    return `<div class="event-row">
      <span class="event-ico">${I(e.trigger_type === 'manual' ? 'power' : 'refresh', 15)}</span>
      <div class="event-main"><p><strong>${U.esc(zone ? zone.zone_name : e.zone_id)}</strong> <span class="muted">· ${e.trigger_type === 'manual' ? 'Manual' : 'Auto'} irrigation</span></p><span class="muted small">${U.fmtDateTime(e.start_time)} · ${U.esc(dur)}${e.stop_reason ? ' · ' + U.esc(U.titleCase(e.stop_reason)) : ''}</span></div>
      ${SM.ui.badge(e.result === 'running' ? 'Running' : (e.result === 'safety_stop' ? 'Safety stop' : 'Completed'), e.result === 'running' ? 'blue' : (e.result === 'safety_stop' ? 'red' : 'green'))}
    </div>`;
  }

  // =========================================================
  // 1. Overview
  // =========================================================
  function overview() {
    const s = S();
    const farmers = s.users.filter((u) => u.role === 'farmer');
    const activeFarmers = farmers.filter((u) => u.status === 'active').length;
    const zones = s.zones;
    const onlineDevices = s.devices.filter((d) => d.status === 'online').length;
    const activeAlerts = s.alerts.filter((a) => !a.resolved_at);
    const highAlerts = activeAlerts.filter((a) => a.severity === 'high' || a.severity === 'critical').length;
    const runningPumps = s.devices.filter((d) => d.pump_on).length;

    const rows = zones.map((z) => {
      const ctx = SM.store.zoneContext(z.zone_id);
      const site = ctx.site, dev = ctx.dev, plan = ctx.plan;
      const farmer = site ? SM.store.farmer(site.farmer_id) : null;
      const meta = SM.store.moistureStatus(dev, plan);
      return `<tr>
        <td><div class="cell-title">${U.esc(plan ? plan.crop_name : '—')}</div><div class="muted small">${U.esc(z.zone_name)} · ${U.esc(site ? site.site_name : '')}</div></td>
        <td>${U.esc(farmer ? farmer.name : 'Unassigned')}</td>
        <td>${moistureCell(z.zone_id, dev, meta)}</td>
        <td><span data-live="status" data-zone="${z.zone_id}">${badge(meta.label, meta.tone)}</span></td>
        <td><span data-live="pump" data-zone="${z.zone_id}">${SM.ui.pumpBadge(dev)}</span></td>
        <td><span data-live="tank" data-zone="${z.zone_id}">${dev ? Math.round(dev.tank_level) + '%' : '—'}</span></td>
        <td class="muted small"><span data-live="updated" data-zone="${z.zone_id}">${dev ? U.timeAgo(dev.last_seen) : '—'}</span></td>
      </tr>`;
    }).join('');

    const activeList = activeAlerts.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const recentEvents = s.events.slice().sort((a, b) => new Date(b.start_time) - new Date(a.start_time)).slice(0, 5);

    const html = `
      ${pageHead(`${U.greeting()}, ${U.esc(SM.store.currentUser().name.split(' ')[0])}`, 'Here is what is happening across your farms right now.', `
        <a class="btn btn-secondary" href="#/admin/monitoring">${I('activity', 16)} Live monitoring</a>
        <button class="btn btn-primary" type="button" data-action="open-farmer-form">${I('plus', 16)} Add farmer</button>`)}
      <div class="kpi-grid">
        ${kpi('users', 'green', 'Farmers', farmers.length, `${activeFarmers} active · ${farmers.length - activeFarmers} inactive`)}
        ${kpi('map', 'blue', 'Farm sites', s.sites.length, `${zones.length} zones · ${s.sites.reduce((a, x) => a + SM.store.siteZones(x.site_id).length, 0)} monitored`)}
        ${kpi('wifi', 'teal', 'Devices online', `${onlineDevices}/${s.devices.length}`, runningPumps ? `${runningPumps} pump${runningPumps > 1 ? 's' : ''} running now` : 'No pumps running')}
        ${kpi('bell', highAlerts ? 'amber' : 'green', 'Active alerts', activeAlerts.length, `${highAlerts} high priority`)}
      </div>

      <div class="grid-2 chart-row">
        <section class="card chart-card">
          <div class="card-head"><div><h3>Soil moisture trend</h3><p>Live calibrated readings across all zones · last 12 hours</p></div><span class="pill pill-soft">${I('activity', 13)} Live</span></div>
          <div id="ov-moisture-chart" class="chart-box"></div>
        </section>
        <section class="card chart-card">
          <div class="card-head"><div><h3>Yield: estimate vs actual</h3><p>Completed seasons across all farms (kg)</p></div><a class="link-btn" href="#/admin/yield-stock">View records ${I('chevron-right', 14)}</a></div>
          <div id="ov-yield-chart" class="chart-box"></div>
        </section>
      </div>

      <div class="grid-2 grid-wide-left">
        <section class="card">
          <div class="card-head"><div><h3>Zone status</h3><p>Thresholds are crop-specific and update with live telemetry</p></div><a class="link-btn" href="#/admin/monitoring">Open monitor ${I('chevron-right', 14)}</a></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Zone / crop</th><th>Farmer</th><th>Moisture</th><th>Status</th><th>Pump</th><th>Tank</th><th>Updated</th></tr></thead>
            <tbody>${rows || `<tr><td colspan="7">${SM.ui.emptyState('map', 'No zones yet', 'Create a farm site and add zones to start monitoring.')}</td></tr>`}</tbody>
          </table></div>
        </section>
        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Active alerts</h3><p>${activeAlerts.length} open · newest first</p></div><a class="link-btn" href="#/admin/monitoring">All alerts ${I('chevron-right', 14)}</a></div>
            <div class="list">${activeList.slice(0, 3).map((a) => alertRow(a, { resolve: true })).join('') || '<div class="mini-empty">All clear — no active alerts.</div>'}</div>
          </section>
          <section class="card">
            <div class="card-head"><div><h3>Recent irrigation</h3><p>Latest pump runs</p></div></div>
            <div class="list">${recentEvents.map(eventRow).join('') || '<div class="mini-empty">No irrigation events recorded.</div>'}</div>
          </section>
        </div>
      </div>`;

    const after = () => {
      const since = Date.now() - 12 * 3600 * 1000;
      const series = [];
      const seen = {};
      zones.forEach((z, idx) => {
        const dev = SM.store.deviceByZone(z.zone_id);
        if (!dev || dev.status !== 'online') return;
        const pts = SM.store.readingsForZone(z.zone_id, since).map((r) => ({ x: r.recorded_at, y: r.moisture }));
        if (!pts.length) return;
        const key = z.zone_name;
        seen[key] = (seen[key] || 0) + 1;
        series.push({ name: seen[key] > 1 ? `${key} (${seen[key]})` : key, color: PALETTE[idx % PALETTE.length], points: pts });
      });
      SM.charts.lineChart(document.getElementById('ov-moisture-chart'), {
        series, yMin: 20, yMax: 75, height: 290, suffix: '%', fill: series.length === 1,
        ariaLabel: 'Soil moisture trend for all zones over the last 12 hours'
      });

      const cats = [], est = [], act = [];
      s.cropPlans.filter((p) => p.archived).forEach((p) => {
        const ys = s.yields.filter((y) => y.crop_plan_id === p.crop_plan_id);
        const e = ys.filter((y) => y.record_type === 'estimated').reduce((a, y) => a + U.toKg(y.quantity, y.unit), 0);
        const a = ys.filter((y) => y.record_type === 'actual').reduce((a2, y) => a2 + U.toKg(y.quantity, y.unit), 0);
        if (e || a) { cats.push(`${p.crop_name} · ${SM.store.zoneName(p.zone_id)}`); est.push(e); act.push(a); }
      });
      SM.charts.groupedBars(document.getElementById('ov-yield-chart'), {
        categories: cats,
        series: [
          { name: 'Estimated', color: '#9CC4AD', values: est },
          { name: 'Actual harvest', color: '#1F4E3D', values: act }
        ],
        height: 290,
        valueFormat: (v) => v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(v),
        ariaLabel: 'Yield estimate versus actual harvest for completed seasons'
      });
    };

    return { key: 'overview', title: 'Admin overview', subtitle: 'Farm portfolio at a glance', html, after };
  }

  // =========================================================
  // 2. Farmers
  // =========================================================
  function farmers() {
    const s = S();
    const ui = UI();
    const q = (ui.farmerSearch || '').trim().toLowerCase();
    const statusFilter = ui.farmerStatus || 'all';
    const list = s.users.filter((u) => u.role === 'farmer');
    const filtered = list.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return `${u.name} ${u.email} ${u.phone}`.toLowerCase().includes(q);
    }).sort((a, b) => a.name.localeCompare(b.name));

    const rows = filtered.map((u) => {
      const sites = s.sites.filter((x) => x.farmer_id === u.user_id);
      const siteChips = sites.length
        ? sites.map((x) => `<span class="chip">${I('map', 12)} ${U.esc(x.site_name)}</span>`).join(' ')
        : '<span class="muted small">No sites assigned</span>';
      return `<tr>
        <td><div class="person-cell">${avatar(u.name)}<div><div class="cell-title">${U.esc(u.name)}</div><div class="muted small">${U.esc(u.email)}</div></div></div></td>
        <td><div>${U.esc(u.phone || '—')}</div><div class="muted small">Prefers ${U.esc(u.preferred_contact || 'Email')}</div></td>
        <td>${siteChips}</td>
        <td>${SM.ui.statusBadge(u.status, u.status === 'active' ? 'Active' : 'Inactive')}</td>
        <td class="muted small">${U.fmtDate(u.created_at)}</td>
        <td class="cell-actions">
          <button class="btn btn-sm btn-secondary" type="button" data-action="open-farmer-form" data-id="${u.user_id}">${I('edit', 14)} Edit</button>
          <button class="btn btn-sm ${u.status === 'active' ? 'btn-ghost-danger' : 'btn-ghost'}" type="button" data-action="toggle-farmer" data-id="${u.user_id}">${u.status === 'active' ? 'Deactivate' : 'Activate'}</button>
        </td>
      </tr>`;
    }).join('');

    const html = `
      ${pageHead('Farmers', 'Create accounts, assign farm sites and control portal access.', `<button class="btn btn-primary" type="button" data-action="open-farmer-form">${I('plus', 16)} Add farmer</button>`)}
      <div class="mini-stats">
        <span class="mini-stat">${I('users', 15)} <strong>${list.length}</strong> farmers</span>
        <span class="mini-stat">${I('check', 15)} <strong>${list.filter((u) => u.status === 'active').length}</strong> active</span>
        <span class="mini-stat">${I('lock', 15)} <strong>${list.filter((u) => u.status !== 'active').length}</strong> inactive</span>
      </div>
      <section class="card">
        <div class="toolbar">
          <div class="search-box">${I('search', 16)}<input id="farmer-search" class="input" data-filter="farmerSearch" placeholder="Search name, email or phone…" value="${U.esc(ui.farmerSearch || '')}" autocomplete="off"></div>
          <select class="input select-narrow" data-filter="farmerStatus" aria-label="Filter by status">${SM.ui.options([{ value: 'all', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }], statusFilter)}</select>
        </div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Farmer</th><th>Contact</th><th>Assigned sites</th><th>Status</th><th>Joined</th><th></th></tr></thead>
          <tbody>${rows || `<tr><td colspan="6">${SM.ui.emptyState('users', 'No farmers found', q ? 'Try a different search term.' : 'Add your first farmer account to get started.')}</td></tr>`}</tbody>
        </table></div>
      </section>`;

    return { key: 'farmers', title: 'Farmers', subtitle: 'Farmer accounts & access', html };
  }

  // =========================================================
  // 3. Farm sites & zones
  // =========================================================
  function sitesPage() {
    const s = S();
    const cards = s.sites.map((site) => {
      const farmer = SM.store.farmer(site.farmer_id);
      const zones = SM.store.siteZones(site.site_id);
      const zoneRows = zones.map((z) => {
        const ctx = SM.store.zoneContext(z.zone_id);
        const meta = SM.store.moistureStatus(ctx.dev, ctx.plan);
        return `<div class="zone-row">
          <div class="zone-id"><span class="dot" style="background:${meta.color}"></span><div><strong>${U.esc(z.zone_name)}</strong><span class="muted small"> · ${U.num(z.area, 2)} ${U.esc(z.area_unit)}</span></div></div>
          <div class="zone-crop">${ctx.plan ? `<strong>${U.esc(ctx.plan.crop_name)}</strong><span class="muted small"> · ${U.esc(ctx.plan.growth_stage)}</span>` : '<span class="muted small">No crop plan</span>'}</div>
          <div class="zone-live">${ctx.dev ? `<span class="moisture-num" data-live="moisture" data-zone="${z.zone_id}">${Math.round(ctx.dev.moisture)}%</span><span data-live="status" data-zone="${z.zone_id}">${badge(meta.label, meta.tone)}</span>` : '<span class="muted small">No device</span>'}</div>
          <div class="zone-dev"><span data-live="device-status" data-device="${ctx.dev ? ctx.dev.device_id : ''}">${ctx.dev ? SM.ui.statusBadge(ctx.dev.status, ctx.dev.status === 'online' ? 'Online' : 'Offline') : ''}</span><span data-live="pump" data-zone="${z.zone_id}">${SM.ui.pumpBadge(ctx.dev)}</span></div>
          <button class="btn btn-sm btn-secondary" type="button" data-action="open-zone-form" data-id="${z.zone_id}">${I('edit', 13)} Edit</button>
        </div>`;
      }).join('');

      const z = zones.find((x) => x.manual_allowed);
      return `<section class="card site-card">
        <div class="site-head">
          <div class="site-title"><div class="site-ico">${I('map', 20)}</div><div><h3>${U.esc(site.site_name)}</h3><p>${I('map', 13)} ${U.esc(site.location)}</p></div></div>
          <div class="site-actions">
            <button class="btn btn-sm btn-secondary" type="button" data-action="open-site-form" data-id="${site.site_id}">${I('edit', 14)} Edit site</button>
            <button class="btn btn-sm btn-primary" type="button" data-action="open-zone-form" data-site="${site.site_id}">${I('plus', 14)} Add zone</button>
          </div>
        </div>
        <div class="site-facts">
          <div class="fact"><span>Farmer</span><strong>${U.esc(farmer ? farmer.name : 'Unassigned')}</strong></div>
          <div class="fact"><span>Land area</span><strong>${U.num(site.total_area, 2)} ${U.esc(site.area_unit)} <em>total</em></strong><em>${U.num(site.cultivated_area, 2)} ${U.esc(site.area_unit)} cultivated</em></div>
          <div class="fact"><span>Soil type</span><strong>${U.esc(site.soil_type)}</strong></div>
          <div class="fact"><span>Irrigation</span><strong>${U.esc(site.irrigation_method)}</strong></div>
          <div class="fact"><span>Water source</span><strong>${U.esc(site.water_source)}</strong></div>
          <div class="fact"><span>Zones</span><strong>${zones.length} zone${zones.length === 1 ? '' : 's'}</strong><em>${z ? 'Manual control enabled on at least one zone' : 'Auto mode only'}</em></div>
        </div>
        <div class="zone-list">
          <div class="zone-list-head"><span>Zone</span><span>Crop plan</span><span>Moisture / status</span><span>Device / pump</span><span></span></div>
          ${zoneRows || '<div class="mini-empty">No zones in this site yet. Add a zone to start monitoring.</div>'}
        </div>
      </section>`;
    }).join('');

    const totalZones = s.zones.length;
    const online = s.devices.filter((d) => d.status === 'online').length;
    const html = `
      ${pageHead('Farm sites & zones', 'Land records, irrigation zones and device assignment.', `<button class="btn btn-primary" type="button" data-action="open-site-form">${I('plus', 16)} Add farm site</button>`)}
      <div class="mini-stats">
        <span class="mini-stat">${I('map', 15)} <strong>${s.sites.length}</strong> sites</span>
        <span class="mini-stat">${I('grid', 15)} <strong>${totalZones}</strong> zones</span>
        <span class="mini-stat">${I('wifi', 15)} <strong>${online}/${s.devices.length}</strong> devices online</span>
      </div>
      <div class="site-grid">${cards || SM.ui.emptyState('map', 'No farm sites yet', 'Register a farm site to assign land area, zones and devices.')}</div>`;

    return { key: 'sites', title: 'Farm sites', subtitle: 'Sites, zones & devices', html };
  }

  // =========================================================
  // 4. Crops
  // =========================================================
  function crops() {
    const s = S();
    const plans = SM.store.activePlans();
    const now = Date.now();

    const cards = plans.map((plan) => {
      const zone = SM.store.zone(plan.zone_id);
      const site = zone ? SM.store.site(zone.site_id) : null;
      const dev = zone ? SM.store.deviceByZone(zone.zone_id) : null;
      const meta = SM.store.moistureStatus(dev, plan);
      const stageIdx = Math.max(0, STAGES.indexOf(plan.growth_stage));
      const pStart = new Date(plan.planting_date).getTime();
      const pEnd = new Date(plan.expected_harvest_date).getTime();
      const progress = pEnd > pStart ? U.clamp(Math.round(((now - pStart) / (pEnd - pStart)) * 100), 0, 100) : 0;
      const stageChips = STAGES.map((st, i) => `<span class="stage-chip ${i < stageIdx ? 'done' : i === stageIdx ? 'current' : ''}">${i < stageIdx ? I('check', 11) : ''}${U.esc(st)}</span>`).join('');
      const care = plan.care_instructions ? `<div class="care-note"><span class="care-label">${I('leaf', 13)} Approved care advice</span><p>${U.esc(plan.care_instructions)}</p></div>` : '';
      return `<article class="card crop-card">
        <div class="crop-head">
          <div class="crop-title"><div class="crop-ico">${I('leaf', 20)}</div><div><h3>${U.esc(plan.crop_name)} <span class="variety">· ${U.esc(plan.variety || '—')}</span></h3><p class="muted small">${U.esc(zone ? zone.zone_name : 'Unknown zone')} · ${U.esc(site ? site.site_name : '')} · ${U.num(zone ? zone.area : 0, 2)} ${U.esc(zone ? zone.area_unit : '')}</p></div></div>
          <button class="btn btn-sm btn-secondary" type="button" data-action="open-crop-form" data-id="${plan.crop_plan_id}">${I('edit', 14)} Edit</button>
        </div>
        <div class="stage-row">${stageChips}</div>
        <div class="crop-dates">
          <div><span class="muted small">Planted</span><strong>${U.fmtDate(plan.planting_date)}</strong></div>
          <div><span class="muted small">Expected harvest</span><strong>${U.fmtDate(plan.expected_harvest_date)}</strong></div>
          <div><span class="muted small">Season progress</span><strong>${progress}%</strong></div>
        </div>
        <div class="season-bar"><span style="width:${progress}%"></span></div>
        <div class="crop-moist">
          <div class="crop-moist-head"><span class="muted small">Soil moisture window</span><strong>Target ${plan.moisture_min}–${plan.moisture_max}%</strong></div>
          <div class="moist-track">
            <span class="moist-window" style="left:${U.clamp(plan.moisture_min, 0, 100)}%;width:${U.clamp(plan.moisture_max - plan.moisture_min, 0, 100)}%"></span>
            ${dev ? `<span class="moist-dot" data-live="moist-dot" data-zone="${zone.zone_id}" style="left:${U.clamp(dev.moisture, 0, 100)}%;background:${meta.color}"></span>` : ''}
          </div>
          <div class="moist-scale"><span>0%</span><span>Current <strong data-live="moisture" data-zone="${zone ? zone.zone_id : ''}">${dev ? Math.round(dev.moisture) + '%' : '—'}</strong> · <span data-live="status" data-zone="${zone ? zone.zone_id : ''}">${badge(meta.label, meta.tone)}</span></span><span>100%</span></div>
        </div>
        <div class="crop-sched"><span class="muted small">${I('clock', 13)} Irrigation window</span><span>${U.esc(plan.schedule || 'Not configured')}</span></div>
        ${care}
      </article>`;
    }).join('');

    const history = SM.store.archivedPlans().sort((a, b) => new Date(b.expected_harvest_date) - new Date(a.expected_harvest_date)).map((p) => {
      const zone = SM.store.zone(p.zone_id);
      const actual = s.yields.find((y) => y.crop_plan_id === p.crop_plan_id && y.record_type === 'actual');
      const est = s.yields.find((y) => y.crop_plan_id === p.crop_plan_id && y.record_type === 'estimated');
      return `<tr>
        <td><div class="cell-title">${U.esc(p.crop_name)}</div><div class="muted small">${U.esc(p.variety || '')}</div></td>
        <td>${U.esc(zone ? zone.zone_name : '—')}<div class="muted small">${U.esc(zone ? SM.store.siteName(zone.site_id) : '')}</div></td>
        <td>${U.fmtDate(p.planting_date)} – ${U.fmtDate(p.expected_harvest_date)}</td>
        <td>${est ? `${U.num(est.quantity, 1)} ${U.esc(est.unit)}` : '—'}</td>
        <td>${actual ? `${U.num(actual.quantity, 1)} ${U.esc(actual.unit)}` : '—'}</td>
      </tr>`;
    }).join('');

    const html = `
      ${pageHead('Crop management', 'Crop plans, growth stages and crop-specific moisture thresholds.', `<button class="btn btn-primary" type="button" data-action="open-crop-form">${I('plus', 16)} Add crop plan</button>`)}
      <div class="mini-stats">
        <span class="mini-stat">${I('leaf', 15)} <strong>${plans.length}</strong> active crop plans</span>
        <span class="mini-stat">${I('grid', 15)} <strong>${s.zones.length - plans.length}</strong> zones without a crop</span>
        <span class="mini-stat">${I('calendar', 15)} <strong>${SM.store.archivedPlans().length}</strong> previous seasons</span>
      </div>
      ${plans.length ? `<div class="crop-grid">${cards}</div>` : SM.ui.emptyState('leaf', 'No active crop plans', 'Add a crop plan to a zone to configure its moisture thresholds.')}
      <section class="card">
        <div class="card-head"><div><h3>Previous seasons</h3><p>Completed crop plans and recorded yields</p></div></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Crop</th><th>Zone / site</th><th>Season dates</th><th>Estimated</th><th>Actual harvest</th></tr></thead>
          <tbody>${history || `<tr><td colspan="5">${SM.ui.emptyState('calendar', 'No previous seasons', 'Completed crop plans will appear here.')}</td></tr>`}</tbody>
        </table></div>
      </section>`;

    return { key: 'crops', title: 'Crops', subtitle: 'Crop plans & thresholds', html };
  }

  SM.views = SM.views || {};
  SM.views.admin = { overview, farmers, sites: sitesPage, crops };

  // =========================================================
  // 5. Yield & stock
  // =========================================================
  function yieldStock() {
    const s = S();
    const ui = UI();
    const tab = ui.yieldTab || 'yield';
    const activeTabBtn = (v, label, count) => `<button class="tab ${tab === v ? 'active' : ''}" type="button" data-action="set-ui" data-key="yieldTab" data-value="${v}">${I(v === 'yield' ? 'trending-up' : 'package', 15)} ${U.esc(label)}<span class="tab-count">${count}</span></button>`;

    const yields = s.yields.slice().sort((a, b) => new Date(b.harvest_date) - new Date(a.harvest_date));
    const estKg = yields.filter((y) => y.record_type === 'estimated').reduce((a, y) => a + U.toKg(y.quantity, y.unit), 0);
    const actKg = yields.filter((y) => y.record_type === 'actual').reduce((a, y) => a + U.toKg(y.quantity, y.unit), 0);
    const lowItems = s.inventory.filter((i) => Number(i.quantity) <= Number(i.reorder_level));

    let body = '';
    if (tab === 'yield') {
      const rows = yields.map((y) => {
        const plan = SM.store.plan(y.crop_plan_id);
        const zone = plan ? SM.store.zone(plan.zone_id) : null;
        const site = zone ? SM.store.site(zone.site_id) : null;
        const perArea = y.yield_per_area && zone ? `${U.num(y.yield_per_area, 1)} ${U.esc(y.unit)}/${U.esc(zone.area_unit)}` : '—';
        return `<tr>
          <td><div class="cell-title">${U.esc(plan ? plan.crop_name : '—')}</div><div class="muted small">${U.esc(zone ? zone.zone_name : '—')} · ${U.esc(site ? site.site_name : '—')}</div></td>
          <td>${badge(y.record_type === 'estimated' ? 'Estimate' : 'Actual', y.record_type === 'estimated' ? 'amber' : 'green')}</td>
          <td><strong>${U.num(y.quantity, 1)}</strong> ${U.esc(y.unit)}</td>
          <td>${perArea}</td>
          <td>${U.fmtDate(y.harvest_date)}</td>
          <td class="small muted">${y.record_type === 'estimated' ? `${U.esc(y.estimate_source || 'Not specified')}<br>${U.esc(y.model_version || '')}${y.estimate_created_at ? ' · ' + U.fmtDate(y.estimate_created_at) : ''}` : U.esc(y.notes || '—')}</td>
          <td class="cell-actions"><button class="btn btn-sm btn-secondary" type="button" data-action="open-yield-form" data-id="${y.yield_id}">${I('edit', 14)} Edit</button></td>
        </tr>`;
      }).join('');
      body = `<section class="card">
        <div class="card-head"><div><h3>Yield &amp; production records</h3><p>Estimates are clearly labelled and retain their source and date</p></div></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Crop / zone</th><th>Record type</th><th>Quantity</th><th>Yield per area</th><th>Harvest date</th><th>Source / notes</th><th></th></tr></thead>
          <tbody>${rows || `<tr><td colspan="7">${SM.ui.emptyState('trending-up', 'No yield records', 'Add an estimate or actual harvest record.')}</td></tr>`}</tbody>
        </table></div>
      </section>`;
    } else {
      const rows = s.inventory.map((it) => {
        const low = Number(it.quantity) <= Number(it.reorder_level);
        const site = SM.store.site(it.site_id);
        return `<tr class="${low ? 'row-warn' : ''}">
          <td><div class="cell-title">${U.esc(it.item_name)}</div><div class="muted small">${U.esc(it.category)}</div></td>
          <td>${U.esc(site ? site.site_name : '—')}</td>
          <td><strong>${U.num(it.quantity, 2)}</strong> ${U.esc(it.unit)}</td>
          <td>${U.num(it.reorder_level, 2)} ${U.esc(it.unit)}</td>
          <td>${low ? badge('Low stock', 'red', true) : badge('In stock', 'green', true)}</td>
          <td class="small">${U.esc(it.supplier || '—')}<div class="muted">${it.purchase_date ? U.fmtDate(it.purchase_date) : '—'}${it.expiry_date ? ' · exp ' + U.fmtDate(it.expiry_date) : ''}</div></td>
          <td class="cell-actions">
            <button class="btn btn-sm btn-secondary" type="button" data-action="open-stock-form" data-id="${it.item_id}" data-type="in">${I('arrow-down', 13)} In</button>
            <button class="btn btn-sm btn-secondary" type="button" data-action="open-stock-form" data-id="${it.item_id}" data-type="out">${I('arrow-up', 13)} Out</button>
            <button class="btn btn-sm btn-ghost" type="button" data-action="open-item-form" data-id="${it.item_id}">${I('edit', 13)}</button>
          </td>
        </tr>`;
      }).join('');
      const moves = s.stockMoves.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 8);
      const moveRows = moves.map((m) => {
        const it = SM.store.item(m.item_id);
        return `<div class="move-row"><span class="move-ico ${m.type === 'in' ? 'in' : 'out'}">${I(m.type === 'in' ? 'arrow-down' : 'arrow-up', 14)}</span><div class="event-main"><p><strong>${U.esc(it ? it.item_name : 'Item')}</strong> <span class="muted">· ${m.type === 'in' ? '+' : '−'}${U.num(m.quantity, 2)} ${U.esc(it ? it.unit : '')}</span></p><span class="muted small">${U.esc(m.note || 'Stock adjustment')} · ${U.timeAgo(m.created_at)}</span></div></div>`;
      }).join('');
      body = `<section class="card">
          <div class="card-head"><div><h3>Inventory &amp; stock</h3><p>Item quantities, reorder levels and supplier details</p></div></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Item</th><th>Site</th><th>In stock</th><th>Reorder level</th><th>Status</th><th>Supplier / dates</th><th></th></tr></thead>
            <tbody>${rows || `<tr><td colspan="7">${SM.ui.emptyState('package', 'No inventory items', 'Add seeds, fertilizer or irrigation spares.')}</td></tr>`}</tbody>
          </table></div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Recent stock movements</h3><p>Stock-in and stock-out history</p></div></div>
          <div class="list">${moveRows || '<div class="mini-empty">No stock movements recorded yet.</div>'}</div>
        </section>`;
    }

    const html = `
      ${pageHead('Yield & stock', 'Production records, harvest data and input inventory.', tab === 'yield'
        ? `<button class="btn btn-primary" type="button" data-action="open-yield-form">${I('plus', 16)} Add yield record</button>`
        : `<button class="btn btn-primary" type="button" data-action="open-item-form">${I('plus', 16)} Add inventory item</button>`)}
      <div class="kpi-grid">
        ${kpi('trending-up', 'green', 'Estimated production', `${U.num(estKg / 1000, 1)} t`, `${yields.filter((y) => y.record_type === 'estimated').length} estimate records`)}
        ${kpi('check', 'teal', 'Actual harvest', `${U.num(actKg / 1000, 1)} t`, `${yields.filter((y) => y.record_type === 'actual').length} harvest records`)}
        ${kpi('package', 'blue', 'Inventory items', s.inventory.length, `${s.inventory.reduce((a, i) => a + Number(i.quantity), 0) > 0 ? 'Tracked across ' + new Set(s.inventory.map((i) => i.site_id)).size + ' sites' : 'No stock'}`)}
        ${kpi('alert', lowItems.length ? 'amber' : 'green', 'Low stock items', lowItems.length, lowItems.length ? 'At or below reorder level' : 'All items above reorder level')}
      </div>
      <div class="tabs">${activeTabBtn('yield', 'Yield records', s.yields.length)}${activeTabBtn('stock', 'Inventory & stock', s.inventory.length)}</div>
      <div class="stack">${body}</div>`;

    return { key: 'yield-stock', title: 'Yield & stock', subtitle: 'Production and inventory', html };
  }

  // =========================================================
  // 6. Monitoring
  // =========================================================
  function monitoring() {
    const s = S();
    const ui = UI();
    let selectedId = ui.monitoringZone;
    if (!selectedId || !SM.store.zone(selectedId)) {
      const firstOnline = s.devices.find((d) => d.status === 'online');
      selectedId = firstOnline ? firstOnline.zone_id : (s.zones[0] ? s.zones[0].zone_id : null);
      ui.monitoringZone = selectedId;
    }
    const chips = s.zones.map((z) => {
      const ctx = SM.store.zoneContext(z.zone_id);
      const meta = SM.store.moistureStatus(ctx.dev, ctx.plan);
      return `<button type="button" class="zone-chip ${z.zone_id === selectedId ? 'active' : ''}" data-action="select-monitoring-zone" data-zone="${z.zone_id}"><span class="dot" style="background:${meta.color}"></span><span class="zc-name">${U.esc(z.zone_name)}</span><span class="zc-sub">${U.esc(ctx.plan ? ctx.plan.crop_name : 'No crop')}</span></button>`;
    }).join('');

    const ctx = selectedId ? SM.store.zoneContext(selectedId) : null;
    let main = SM.ui.emptyState('activity', 'No zones to monitor', 'Add a farm site and zone first.');
    let after = null;

    if (ctx) {
      const { zone, site, dev, plan } = ctx;
      const meta = SM.store.moistureStatus(dev, plan);
      const farmer = site ? SM.store.farmer(site.farmer_id) : null;
      const online = dev && dev.status === 'online';
      const tankTone = dev ? (dev.tank_level <= 15 ? '#C6473B' : dev.tank_level <= 35 ? '#D98E04' : '#3B82C4') : '#ccc';
      const lastReading = dev ? s.readings.filter((r) => r.device_id === dev.device_id).sort((a, b) => new Date(b.recorded_at) - new Date(a.recorded_at))[0] : null;

      main = `
        <div class="grid-monitor">
          <div class="stack">
            <section class="card monitor-card">
              <div class="card-head">
                <div><h3>${U.esc(zone.zone_name)} <span class="muted">· ${U.esc(site ? site.site_name : '')}</span></h3><p>${plan ? `${U.esc(plan.crop_name)} (${U.esc(plan.variety || '—')}) · target ${plan.moisture_min}–${plan.moisture_max}% · ${U.esc(plan.growth_stage)} stage` : 'No active crop plan for this zone'}${farmer ? ` · Farmer: ${U.esc(farmer.name)}` : ''}</p></div>
                <span data-live="device-status" data-device="${dev ? dev.device_id : ''}">${dev ? SM.ui.statusBadge(dev.status, online ? 'Online' : 'Offline') : ''}</span>
              </div>
              <div class="monitor-body">
                <div class="monitor-gauge">
                  ${SM.ui.ring(zone.zone_id, dev ? dev.moisture : 0, meta.color, 'Soil moisture')}
                  <div class="monitor-status"><span data-live="status" data-zone="${zone.zone_id}">${badge(meta.label, meta.tone)}</span><span class="muted small">${I('clock', 12)} <span data-live="updated" data-zone="${zone.zone_id}">${dev ? U.timeAgo(dev.last_seen) : '—'}</span></span></div>
                </div>
                <div class="metric-grid">
                  <div class="metric"><span class="metric-label">${I('thermometer', 14)} Temperature</span><strong data-live="temp" data-zone="${zone.zone_id}">${dev ? dev.temperature.toFixed(1) + ' °C' : '—'}</strong><em>DHT22 air sensor</em></div>
                  <div class="metric"><span class="metric-label">${I('droplet', 14)} Humidity</span><strong data-live="humidity" data-zone="${zone.zone_id}">${dev ? dev.humidity.toFixed(0) + '%' : '—'}</strong><em>Relative humidity</em></div>
                  <div class="metric"><span class="metric-label">${I('package', 14)} Tank level</span><strong data-live="tank" data-zone="${zone.zone_id}">${dev ? Math.round(dev.tank_level) + '%' : '—'}</strong><span class="bar bar-sm"><span class="bar-fill" data-live="tank-bar" data-zone="${zone.zone_id}" style="width:${dev ? U.clamp(dev.tank_level, 0, 100) : 0}%;background:${tankTone}"></span></span></div>
                  <div class="metric"><span class="metric-label">${I('power', 14)} Pump</span><strong data-live="pump-strong" data-zone="${zone.zone_id}">${dev ? (dev.pump_on ? 'Running' : 'Off') : '—'}</strong><em>Mode: ${dev ? U.esc(dev.mode) : '—'}</em></div>
                  <div class="metric"><span class="metric-label">${I('activity', 14)} Raw ADC / Voltage</span><strong>${lastReading ? U.num(lastReading.raw_adc) : '—'} <span class="muted">/ ${lastReading ? lastReading.voltage + ' V' : '—'}</span></strong><em>ADS1115 A0 · 16-bit</em></div>
                  <div class="metric"><span class="metric-label">${I('sprout', 14)} Thresholds</span><strong>${plan ? `${plan.moisture_min}% – ${plan.moisture_max}%` : '—'}</strong><em>Start ≤ min · stop ≥ max</em></div>
                </div>
              </div>
              <div class="monitor-controls">
                <div class="control-group">
                  <span class="control-label">${I('sliders', 14)} Demo controls</span>
                  <div class="control-btns">
                    <button class="btn btn-sm btn-secondary" type="button" data-action="demo-dry" data-zone="${zone.zone_id}" ${online && plan ? '' : 'disabled'}>${I('thermometer', 14)} Simulate dry soil</button>
                    <button class="btn btn-sm btn-secondary" type="button" data-action="demo-wet" data-zone="${zone.zone_id}" ${online && plan ? '' : 'disabled'}>${I('droplet', 14)} Raise moisture</button>
                    <button class="btn btn-sm btn-primary" type="button" data-action="toggle-pump" data-zone="${zone.zone_id}" ${online && dev ? '' : 'disabled'}>${I('power', 14)} <span data-live="pump-btn-label" data-zone="${zone.zone_id}">${dev && dev.pump_on ? 'Stop pump' : 'Start pump'}</span></button>
                    ${dev && !online ? `<button class="btn btn-sm btn-secondary" type="button" data-action="reconnect-device" data-device="${dev.device_id}">${I('refresh', 14)} Simulate reconnect</button>` : ''}
                  </div>
                </div>
                <p class="control-hint">${I('info', 13)} Demo controls only change simulated telemetry. Auto-irrigation reacts on the next 4-second telemetry tick.</p>
              </div>
            </section>
            <section class="card chart-card">
              <div class="card-head"><div><h3>Moisture history</h3><p>${U.esc(zone.zone_name)} · last 24 hours with configured thresholds</p></div></div>
              <div id="mon-history-chart" class="chart-box"></div>
            </section>
          </div>

          <div class="stack">
            <section class="card">
              <div class="card-head"><div><h3>Active alerts</h3><p>${s.alerts.filter((a) => !a.resolved_at).length} open across all farms</p></div></div>
              <div class="list">${s.alerts.filter((a) => !a.resolved_at).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5).map((a) => alertRow(a, { resolve: true })).join('') || '<div class="mini-empty">All clear — no active alerts.</div>'}</div>
            </section>
            <section class="card">
              <div class="card-head"><div><h3>Device &amp; calibration</h3><p>${dev ? U.esc(dev.device_id) : 'No device assigned'}</p></div></div>
              ${dev ? `<div class="detail-list">
                <div><span>Device type</span><strong>${U.esc(dev.device_type)}</strong></div>
                <div><span>Firmware</span><strong>${U.esc(dev.firmware_version)}</strong></div>
                <div><span>Status / last seen</span><strong>${online ? 'Online' : 'Offline'} · ${U.timeAgo(dev.last_seen)}</strong></div>
                <div><span>Calibration endpoints</span><strong>DRY ${U.num(dev.calibration.dry_raw)} · WET ${U.num(dev.calibration.wet_raw)}</strong></div>
                <div><span>Calibration version</span><strong>${U.esc(dev.calibration.version)} · ${U.fmtDate(dev.calibration.calibrated_at)}</strong></div>
                <div><span>Latest reading</span><strong>${lastReading ? `${lastReading.moisture}% at ${U.fmtDateTime(lastReading.recorded_at)}` : '—'}</strong></div>
                <div><span>Manual control</span><strong>${zone.manual_allowed ? 'Enabled for farmer' : 'Admin only'}</strong></div>
              </div>` : '<div class="mini-empty">Assign a device to this zone.</div>'}
            </section>
          </div>
        </div>

        <section class="card">
          <div class="card-head"><div><h3>Recent irrigation events</h3><p>Latest pump runs across all zones</p></div></div>
          <div class="table-wrap"><table class="table">
            <thead><tr><th>Zone</th><th>Started</th><th>Duration</th><th>Trigger</th><th>Result</th><th>Stop reason</th></tr></thead>
            <tbody>${s.events.slice().sort((a, b) => new Date(b.start_time) - new Date(a.start_time)).slice(0, 10).map((e) => {
              const z = SM.store.zone(e.zone_id);
              return `<tr><td><div class="cell-title">${U.esc(z ? z.zone_name : e.zone_id)}</div><div class="muted small">${U.esc(SM.store.siteName(e.site_id))}</div></td><td>${U.fmtDateTime(e.start_time)}</td><td>${e.duration_seconds ? U.fmtDuration(e.duration_seconds) : '<span class="badge badge-blue">Running</span>'}</td><td>${badge(e.trigger_type === 'manual' ? 'Manual' : 'Auto', e.trigger_type === 'manual' ? 'slate' : 'green')}</td><td>${badge(e.result === 'running' ? 'Running' : e.result === 'safety_stop' ? 'Safety stop' : 'Completed', e.result === 'running' ? 'blue' : e.result === 'safety_stop' ? 'red' : 'green')}</td><td class="muted small">${U.esc(e.stop_reason ? U.titleCase(e.stop_reason) : '—')}</td></tr>`;
            }).join('') || `<tr><td colspan="6">${SM.ui.emptyState('power', 'No irrigation events', 'Pump runs will be logged here.')}</td></tr>`}</tbody>
          </table></div>
        </section>`;

      after = () => {
        const pts = SM.store.readingsForZone(zone.zone_id, Date.now() - 24 * 3600 * 1000).map((r) => ({ x: r.recorded_at, y: r.moisture }));
        const thresholds = plan ? [
          { y: plan.moisture_min, label: `Min ${plan.moisture_min}%`, color: '#C6473B' },
          { y: plan.moisture_max, label: `Max ${plan.moisture_max}%`, color: '#D98E04' }
        ] : [];
        SM.charts.lineChart(document.getElementById('mon-history-chart'), {
          series: [{ name: 'Soil moisture', color: meta.color === '#7C8B83' ? '#2F7D57' : meta.color, points: pts }],
          thresholds, yMin: 15, yMax: 85, height: 300, suffix: '%', fill: true,
          ariaLabel: 'Soil moisture history for the selected zone over the last 24 hours'
        });
      };
    }

    const html = `
      ${pageHead('Live monitoring', 'Live sensor readings, device health and irrigation events.', `<a class="btn btn-secondary" href="#/admin/reports">${I('file', 16)} Reports</a>`)}
      ${s.zones.length ? `<div class="zone-chips">${chips}</div>` : ''}
      <div class="stack">${main}</div>`;
    return { key: 'monitoring', title: 'Monitoring', subtitle: 'Live sensors & irrigation events', html, after };
  }

  // =========================================================
  // 7. Feedback & support
  // =========================================================
  function feedbackPage() {
    const s = S();
    const ui = UI();
    const tab = ui.feedbackTab || 'feedback';
    const fStatus = ui.feedbackStatus || 'all';
    const sStatus = ui.supportStatus || 'all';
    const counts = { openFb: s.feedback.filter((f) => f.status === 'open').length, openSr: s.support.filter((x) => x.status !== 'resolved').length };

    let body = '';
    if (tab === 'feedback') {
      const list = s.feedback
        .filter((f) => fStatus === 'all' || f.status === fStatus)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      const cards = list.map((f) => {
        const farmer = SM.store.farmer(f.farmer_id);
        const site = SM.store.site(f.site_id);
        const zone = f.zone_id ? SM.store.zone(f.zone_id) : null;
        const statusTone = f.status === 'resolved' ? 'green' : f.status === 'reviewing' ? 'amber' : 'red';
        return `<article class="card feedback-card">
          <div class="feedback-head">
            <div class="person-cell">${avatar(farmer ? farmer.name : 'Farmer')}<div><div class="cell-title">${U.esc(farmer ? farmer.name : 'Farmer')}</div><div class="muted small">${U.esc(site ? site.site_name : '—')}${zone ? ' · ' + U.esc(zone.zone_name) : ''} · ${U.timeAgo(f.created_at)}</div></div></div>
            <div class="feedback-tags">${badge(f.category, 'slate')}${SM.ui.statusBadge(f.status, f.status === 'open' ? 'Open' : f.status === 'reviewing' ? 'Reviewing' : 'Resolved')}</div>
          </div>
          <div class="feedback-rating">${SM.ui.stars(f.rating)} <span class="muted small">${f.rating}/5</span></div>
          <p class="feedback-msg">${U.esc(f.message)}</p>
          ${f.response ? `<div class="response-box"><span class="response-label">${I('message', 13)} Administrator response</span><p>${U.esc(f.response)}</p></div>` : ''}
          <div class="card-foot"><span class="muted small">${I('clock', 13)} ${U.fmtDateTime(f.created_at)}</span><button class="btn btn-sm btn-primary" type="button" data-action="open-feedback-form" data-id="${f.feedback_id}">${I('message', 14)} ${f.response ? 'Update response' : 'Respond'}</button></div>
        </article>`;
      }).join('');
      body = `<div class="toolbar toolbar-plain"><span class="muted small">${list.length} feedback record${list.length === 1 ? '' : 's'} · ${counts.openFb} waiting for first response</span><select class="input select-narrow" data-filter="feedbackStatus" aria-label="Filter feedback status">${SM.ui.options([{ value: 'all', label: 'All statuses' }, { value: 'open', label: 'Open' }, { value: 'reviewing', label: 'Reviewing' }, { value: 'resolved', label: 'Resolved' }], fStatus)}</select></div>${cards ? `<div class="feedback-list">${cards}</div>` : SM.ui.emptyState('message', 'No feedback found', 'Try another status filter.')}`;
    } else {
      const list = s.support
        .filter((x) => sStatus === 'all' || x.status === sStatus)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      const cards = list.map((r) => {
        const farmer = SM.store.farmer(r.farmer_id);
        const site = SM.store.site(r.site_id);
        const zone = r.zone_id ? SM.store.zone(r.zone_id) : null;
        const admin = r.assigned_admin_id ? SM.store.user(r.assigned_admin_id) : null;
        return `<article class="card feedback-card">
          <div class="feedback-head">
            <div class="person-cell">${avatar(farmer ? farmer.name : 'Farmer')}<div><div class="cell-title">${U.esc(r.subject)}</div><div class="muted small">${U.esc(farmer ? farmer.name : 'Farmer')} · ${U.esc(site ? site.site_name : '—')}${zone ? ' · ' + U.esc(zone.zone_name) : ''} · ${U.timeAgo(r.created_at)}</div></div></div>
            <div class="feedback-tags">${badge(U.titleCase(r.priority) + ' priority', SM.ui.severityTone(r.priority))}${SM.ui.statusBadge(r.status, r.status === 'open' ? 'Open' : r.status === 'in_progress' ? 'In progress' : 'Resolved')}</div>
          </div>
          <p class="feedback-msg">${U.esc(r.description)}</p>
          ${r.resolution_notes ? `<div class="response-box"><span class="response-label">${I('check', 13)} Resolution notes</span><p>${U.esc(r.resolution_notes)}</p></div>` : ''}
          <div class="card-foot"><span class="muted small">${I('users', 13)} ${admin ? 'Assigned to ' + U.esc(admin.name) : 'Unassigned'}${r.resolved_at ? ' · resolved ' + U.fmtDate(r.resolved_at) : ''}</span><button class="btn btn-sm btn-primary" type="button" data-action="open-support-form" data-id="${r.request_id}">${I('edit', 14)} Manage request</button></div>
        </article>`;
      }).join('');
      body = `<div class="toolbar toolbar-plain"><span class="muted small">${list.length} support request${list.length === 1 ? '' : 's'} · ${counts.openSr} unresolved</span><select class="input select-narrow" data-filter="supportStatus" aria-label="Filter support status">${SM.ui.options([{ value: 'all', label: 'All statuses' }, { value: 'open', label: 'Open' }, { value: 'in_progress', label: 'In progress' }, { value: 'resolved', label: 'Resolved' }], sStatus)}</select></div>${cards ? `<div class="feedback-list">${cards}</div>` : SM.ui.emptyState('message', 'No support requests found', 'Try another status filter.')}`;
    }

    const html = `
      ${pageHead('Feedback & support', 'Review farmer observations, irrigation requests and support tickets.')}
      <div class="tabs">
        <button class="tab ${tab === 'feedback' ? 'active' : ''}" type="button" data-action="set-ui" data-key="feedbackTab" data-value="feedback">${I('message', 15)} Feedback<span class="tab-count">${counts.openFb}</span></button>
        <button class="tab ${tab === 'support' ? 'active' : ''}" type="button" data-action="set-ui" data-key="feedbackTab" data-value="support">${I('bell', 15)} Support requests<span class="tab-count">${counts.openSr}</span></button>
      </div>
      ${body}`;
    return { key: 'feedback', title: 'Feedback & support', subtitle: 'Farmer voice & tickets', html };
  }

  // =========================================================
  // 8. Reports
  // =========================================================
  function buildReports() {
    const s = S();
    const U2 = U;
    const defs = [];

    defs.push({
      key: 'sites', title: 'Farm & area report', icon: 'map', tone: 'green',
      desc: 'Registered sites, land area, soil and irrigation setup.',
      filename: 'farm-area-report',
      headers: ['Site', 'Farmer', 'Location', 'Total area', 'Cultivated area', 'Unit', 'Soil type', 'Irrigation method', 'Water source', 'Zones'],
      rows: s.sites.map((site) => {
        const farmer = SM.store.farmer(site.farmer_id);
        return [site.site_name, farmer ? farmer.name : 'Unassigned', site.location, site.total_area, site.cultivated_area, site.area_unit, site.soil_type, site.irrigation_method, site.water_source, SM.store.siteZones(site.site_id).length];
      })
    });

    defs.push({
      key: 'crop', title: 'Crop status report', icon: 'leaf', tone: 'teal',
      desc: 'Active crops, growth stage, thresholds and schedules.',
      filename: 'crop-status-report',
      headers: ['Site', 'Zone', 'Crop', 'Variety', 'Planting date', 'Growth stage', 'Expected harvest', 'Moisture min %', 'Moisture max %', 'Irrigation schedule'],
      rows: SM.store.activePlans().map((p) => {
        const zone = SM.store.zone(p.zone_id);
        return [SM.store.siteName(p.site_id), zone ? zone.zone_name : '', p.crop_name, p.variety, p.planting_date, p.growth_stage, p.expected_harvest_date, p.moisture_min, p.moisture_max, p.schedule];
      })
    });

    const events = s.events.slice().sort((a, b) => new Date(b.start_time) - new Date(a.start_time));
    defs.push({
      key: 'irrigation', title: 'Irrigation log', icon: 'power', tone: 'blue',
      desc: 'Pump runs with duration, trigger source and stop reason.',
      filename: 'irrigation-log',
      headers: ['Site', 'Zone', 'Start', 'End', 'Duration (min)', 'Trigger', 'Result', 'Stop reason'],
      rows: events.map((e) => {
        const z = SM.store.zone(e.zone_id);
        return [SM.store.siteName(e.site_id), z ? z.zone_name : e.zone_id, U2.fmtDateTime(e.start_time), e.end_time ? U2.fmtDateTime(e.end_time) : 'Running', e.duration_seconds ? U2.round(e.duration_seconds / 60, 1) : '', e.trigger_type, e.result, e.stop_reason || ''];
      })
    });

    defs.push({
      key: 'yield', title: 'Yield & production report', icon: 'trending-up', tone: 'amber',
      desc: 'Estimated and actual yields with yield per area and sources.',
      filename: 'yield-production-report',
      headers: ['Site', 'Zone', 'Crop', 'Variety', 'Record type', 'Quantity', 'Unit', 'Yield per area', 'Area unit', 'Harvest date', 'Estimate source / notes'],
      rows: s.yields.slice().sort((a, b) => new Date(b.harvest_date) - new Date(a.harvest_date)).map((y) => {
        const plan = SM.store.plan(y.crop_plan_id);
        const zone = plan ? SM.store.zone(plan.zone_id) : null;
        return [
          zone ? SM.store.siteName(zone.site_id) : '', zone ? zone.zone_name : '', plan ? plan.crop_name : '', plan ? plan.variety : '',
          y.record_type, y.quantity, y.unit, y.yield_per_area != null ? y.yield_per_area : '', zone ? zone.area_unit : '', y.harvest_date,
          y.record_type === 'estimated' ? `${y.estimate_source || ''} (${y.model_version || ''}, ${y.estimate_created_at ? U2.fmtDate(y.estimate_created_at) : ''})` : (y.notes || '')
        ];
      })
    });

    defs.push({
      key: 'stock', title: 'Inventory & stock report', icon: 'package', tone: 'slate',
      desc: 'Stock levels, reorder status, suppliers and expiry dates.',
      filename: 'inventory-stock-report',
      headers: ['Site', 'Item', 'Category', 'Quantity', 'Unit', 'Reorder level', 'Status', 'Supplier', 'Purchase date', 'Expiry date'],
      rows: s.inventory.map((it) => [SM.store.siteName(it.site_id), it.item_name, it.category, it.quantity, it.unit, it.reorder_level, Number(it.quantity) <= Number(it.reorder_level) ? 'Low stock' : 'In stock', it.supplier || '', it.purchase_date || '', it.expiry_date || ''])
    });

    const since = Date.now() - 24 * 3600 * 1000;
    const recent = s.readings.filter((r) => new Date(r.recorded_at).getTime() >= since).sort((a, b) => new Date(b.recorded_at) - new Date(a.recorded_at));
    defs.push({
      key: 'readings', title: 'Sensor readings (24 h)', icon: 'activity', tone: 'red',
      desc: 'Raw and calibrated telemetry from every device in the last 24 hours.',
      filename: 'sensor-readings-24h',
      headers: ['Recorded at', 'Site', 'Zone', 'Device', 'Moisture %', 'Raw ADC', 'Voltage (V)', 'Temperature °C', 'Humidity %', 'Tank level %'],
      rows: recent.map((r) => {
        const z = SM.store.zone(r.zone_id);
        return [U2.fmtDateTime(r.recorded_at), SM.store.siteName(r.site_id), z ? z.zone_name : r.zone_id, r.device_id, r.moisture, r.raw_adc, r.voltage, r.temperature, r.humidity, r.tank_level];
      })
    });

    return defs;
  }

  function reports() {
    const ui = UI();
    const defs = buildReports();
    const activeKey = ui.reportKey || 'crop';
    const current = defs.find((d) => d.key === activeKey) || defs[1];

    const cards = defs.map((d) => `<button type="button" class="report-card ${d.key === current.key ? 'active' : ''}" data-action="select-report" data-key="${d.key}">
      <span class="report-ico kpi-${d.tone}">${I(d.icon, 19)}</span>
      <span class="report-card-body"><strong>${U.esc(d.title)}</strong><span>${U.esc(d.desc)}</span><em>${d.rows.length} row${d.rows.length === 1 ? '' : 's'} · CSV</em></span>
      ${d.key === current.key ? `<span class="report-check">${I('check', 14)}</span>` : ''}
    </button>`).join('');

    const previewRows = current.rows.slice(0, 8).map((r) => `<tr>${r.map((c) => `<td>${U.esc(c === '' || c === null || c === undefined ? '—' : c)}</td>`).join('')}</tr>`).join('');
    const ths = current.headers.map((h) => `<th>${U.esc(h)}</th>`).join('');

    const html = `
      ${pageHead('Reports', 'Download CSV reports for sites, crops, irrigation, yield, stock and sensors.', `<button class="btn btn-primary" type="button" data-action="download-report" data-key="${current.key}">${I('download', 16)} Download ${U.esc(current.title)}</button>`)}
      <div class="report-grid">${cards}</div>
      <section class="card">
        <div class="card-head">
          <div><h3>${U.esc(current.title)}</h3><p>Showing ${Math.min(8, current.rows.length)} of ${current.rows.length} rows · generated ${U.fmtDateTime(new Date().toISOString())}</p></div>
          <button class="btn btn-secondary btn-sm" type="button" data-action="download-report" data-key="${current.key}">${I('download', 14)} Export CSV</button>
        </div>
        ${current.rows.length
          ? `<div class="table-wrap"><table class="table table-compact"><thead><tr>${ths}</tr></thead><tbody>${previewRows}</tbody></table></div>`
          : SM.ui.emptyState('file', 'Nothing to report yet', 'Data will appear here once records are added.')}
      </section>`;
    return { key: 'reports', title: 'Reports', subtitle: 'Exports & summaries', html };
  }

  Object.assign(SM.views.admin, { yieldStock, monitoring, feedback: feedbackPage, reports, buildReports });
})();
