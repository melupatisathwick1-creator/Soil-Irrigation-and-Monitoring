/* SoilSense — farmer portal views */
(function () {
  'use strict';
  const U = SM.util;
  const I = SM.ui.icon;
  const S = () => SM.store.state;
  const PALETTE = ['#2F7D57', '#D98E04', '#3B82C4', '#9B5DE5', '#E0654F', '#2A9D8F'];
  const STAGES = ['Seedling', 'Vegetative', 'Flowering', 'Fruiting', 'Maturity'];
  const FEEDBACK_CATEGORIES = ['Crop health', 'Irrigation', 'Water availability', 'Monitoring accuracy', 'Service experience', 'Other'];
  const badge = SM.ui.badge;

  function pageHead(title, sub, actions = '') {
    return `<div class="page-head"><div><h1>${U.esc(title)}</h1><p>${U.esc(sub)}</p></div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</div>`;
  }

  function kpi(iconName, tone, label, value, sub) {
    return `<div class="kpi card"><div class="kpi-ico kpi-${tone}">${I(iconName, 20)}</div><div class="kpi-meta"><span class="kpi-label">${U.esc(label)}</span><span class="kpi-value">${U.esc(String(value))}</span><span class="kpi-sub">${U.esc(String(sub || ''))}</span></div></div>`;
  }

  const me = () => SM.store.currentUser();

  function alertRow(a) {
    const site = SM.store.site(a.site_id);
    const zone = a.zone_id ? SM.store.zone(a.zone_id) : null;
    const tone = SM.ui.severityTone(a.severity);
    const resolved = !!a.resolved_at;
    return `<div class="alert-row ${resolved ? 'is-resolved' : ''}">
      <span class="sev-dot sev-${tone}"></span>
      <div class="alert-main"><p>${U.esc(a.message)}</p><div class="alert-meta">${badge(a.severity, tone)}<span>${U.esc(site ? site.site_name : 'Farm')}${zone ? ' · ' + U.esc(zone.zone_name) : ''}</span><span>·</span><span>${U.timeAgo(a.created_at)}</span></div></div>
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

  function zoneCard(ctx) {
    const { zone, site, dev, plan } = ctx;
    const meta = SM.store.moistureStatus(dev, plan);
    const online = dev && dev.status === 'online';
    const tankTone = dev ? (dev.tank_level <= 15 ? '#C6473B' : dev.tank_level <= 35 ? '#D98E04' : '#3B82C4') : '#ccc';
    let control = '';
    if (!dev || !online) {
      control = `<span class="muted small inline-note">${I('wifi-off', 13)} Device offline — showing last known data</span>`;
    } else if (zone.manual_allowed) {
      control = `<button class="btn btn-sm btn-secondary" type="button" data-action="toggle-pump" data-zone="${zone.zone_id}">${I('power', 14)} <span data-live="pump-btn-label" data-zone="${zone.zone_id}">${dev.pump_on ? 'Stop pump' : 'Start pump'}</span></button>`;
    } else {
      control = `<span class="muted small inline-note">${I('lock', 13)} Manual control disabled by administrator</span>`;
    }
    return `<article class="card farm-zone-card ${online ? '' : 'is-offline'}">
      <div class="fz-head">
        <div><h3>${U.esc(zone.zone_name)}</h3><p class="muted small">${U.esc(site.site_name)} · ${U.esc(zone.irrigation_method)} · ${U.num(zone.area, 2)} ${U.esc(zone.area_unit)}</p></div>
        <span data-live="status" data-zone="${zone.zone_id}">${badge(meta.label, meta.tone)}</span>
      </div>
      <div class="fz-body">
        <div class="fz-gauge">${SM.ui.ring(zone.zone_id, dev ? dev.moisture : 0, meta.color, 'Soil moisture')}</div>
        <div class="fz-details">
          <div class="fz-row"><span class="muted small">Crop</span><strong>${plan ? `${U.esc(plan.crop_name)} <em>· ${U.esc(plan.variety || '')}</em>` : 'No crop plan'}</strong></div>
          <div class="fz-row"><span class="muted small">Growth stage</span><strong>${plan ? U.esc(plan.growth_stage) : '—'}</strong></div>
          <div class="fz-row"><span class="muted small">Target moisture</span><strong>${plan ? `${plan.moisture_min}% – ${plan.moisture_max}%` : '—'}</strong></div>
          <div class="fz-env">
            <span>${I('thermometer', 13)} <span data-live="temp" data-zone="${zone.zone_id}">${dev ? dev.temperature.toFixed(1) + ' °C' : '—'}</span></span>
            <span>${I('droplet', 13)} <span data-live="humidity" data-zone="${zone.zone_id}">${dev ? dev.humidity.toFixed(0) + '% RH' : '—'}</span></span>
          </div>
          <div class="fz-tank">
            <div class="fz-tank-head"><span class="muted small">${I('package', 13)} Tank level</span><strong data-live="tank" data-zone="${zone.zone_id}">${dev ? Math.round(dev.tank_level) + '%' : '—'}</strong></div>
            <span class="bar bar-sm"><span class="bar-fill" data-live="tank-bar" data-zone="${zone.zone_id}" style="width:${dev ? U.clamp(dev.tank_level, 0, 100) : 0}%;background:${tankTone}"></span></span>
          </div>
        </div>
      </div>
      <div class="fz-foot">
        <span data-live="pump" data-zone="${zone.zone_id}">${SM.ui.pumpBadge(dev)}</span>
        <span class="muted small fz-updated">${I('clock', 12)} <span data-live="updated" data-zone="${zone.zone_id}">${dev ? U.timeAgo(dev.last_seen) : '—'}</span></span>
        ${control}
      </div>
    </article>`;
  }

  // =========================================================
  // My Farm dashboard
  // =========================================================
  function dashboard() {
    const user = me();
    const s = S();
    const sites = SM.store.farmerSites(user.user_id);
    const zones = SM.store.farmerZones(user.user_id);
    const ctxs = zones.map((z) => SM.store.zoneContext(z.zone_id)).filter(Boolean);
    const online = ctxs.filter((c) => c.dev && c.dev.status === 'online');
    const avgMoist = online.length ? U.round(online.reduce((a, c) => a + c.dev.moisture, 0) / online.length, 0) : 0;
    const alerts = s.alerts.filter((a) => !a.resolved_at).filter((a) => sites.some((x) => x.site_id === a.site_id)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const zoneIds = zones.map((z) => z.zone_id);
    const events = SM.store.eventsForZones(zoneIds);
    const weekAgo = Date.now() - 7 * 86400000;
    const runs7 = events.filter((e) => new Date(e.start_time).getTime() >= weekAgo).length;

    const siteCards = sites.map((site) => {
      const zs = SM.store.siteZones(site.site_id);
      const crops = zs.map((z) => SM.store.activePlanForZone(z.zone_id)).filter(Boolean).map((p) => p.crop_name);
      return `<div class="card site-mini">
        <div class="site-ico">${I('map', 18)}</div>
        <div class="site-mini-body"><strong>${U.esc(site.site_name)}</strong><span class="muted small">${U.esc(site.location)}</span><em>${U.num(site.total_area, 2)} ${U.esc(site.area_unit)} total · ${U.num(site.cultivated_area, 2)} cultivated · ${U.esc(site.soil_type)}</em></div>
        <div class="site-mini-tags">${crops.length ? crops.map((c) => badge(c, 'green')).join('') : badge('No crops', 'slate')}<span class="muted small">${zs.length} zone${zs.length === 1 ? '' : 's'}</span></div>
      </div>`;
    }).join('');

    const html = `
      ${pageHead(`${U.greeting()}, ${U.esc(user.name.split(' ')[0])}`, `${U.fmtDate(new Date())} · Your farm at a glance.`)}
      <div class="kpi-grid">
        ${kpi('map', 'green', 'Assigned sites', sites.length, sites.map((x) => x.site_name).join(', ') || 'Contact administrator to get a site assigned')}
        ${kpi('droplet', 'teal', 'Average soil moisture', `${avgMoist}%`, `${online.length} of ${ctxs.length} sensors online`)}
        ${kpi('bell', alerts.length ? 'amber' : 'green', 'Active alerts', alerts.length, alerts.length ? 'Check the list below' : 'Everything looks good')}
        ${kpi('refresh', 'blue', 'Irrigations (7 days)', runs7, `Across ${zones.length} zone${zones.length === 1 ? '' : 's'}`)}
      </div>

      ${sites.length ? `<div class="site-strip">${siteCards}</div>` : SM.ui.emptyState('map', 'No farm sites assigned', 'Please contact the administrator to link your farm site.')}

      ${ctxs.length ? `<div class="farm-grid">${ctxs.map(zoneCard).join('')}</div>` : ''}

      <div class="grid-2 grid-wide-left">
        <section class="card chart-card">
          <div class="card-head"><div><h3>Soil moisture trend</h3><p>Your zones · last 24 hours</p></div></div>
          <div id="farmer-moisture-chart" class="chart-box"></div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Alerts</h3><p>${alerts.length} active</p></div></div>
          <div class="list">${alerts.slice(0, 5).map(alertRow).join('') || '<div class="mini-empty">All clear — no active alerts for your sites.</div>'}</div>
        </section>
      </div>

      <section class="card">
        <div class="card-head"><div><h3>Recent irrigation activity</h3><p>Latest pump runs on your zones</p></div></div>
        <div class="list">${events.slice(0, 5).map(eventRow).join('') || '<div class="mini-empty">No irrigation events yet.</div>'}</div>
      </section>`;

    const after = () => {
      const since = Date.now() - 24 * 3600 * 1000;
      const series = [];
      const seen = {};
      zones.forEach((z, idx) => {
        const dev = SM.store.deviceByZone(z.zone_id);
        const pts = SM.store.readingsForZone(z.zone_id, since).map((r) => ({ x: r.recorded_at, y: r.moisture }));
        if (!pts.length) return;
        seen[z.zone_name] = (seen[z.zone_name] || 0) + 1;
        series.push({ name: seen[z.zone_name] > 1 ? `${z.zone_name} (${seen[z.zone_name]})` : z.zone_name, color: PALETTE[idx % PALETTE.length], points: pts });
      });
      SM.charts.lineChart(document.getElementById('farmer-moisture-chart'), {
        series, yMin: 15, yMax: 80, height: 290, suffix: '%', fill: series.length === 1,
        ariaLabel: 'Soil moisture trend for your zones over the last 24 hours'
      });
    };

    return { key: 'dashboard', title: 'My farm', subtitle: 'Your farm at a glance', html, after };
  }

  // =========================================================
  // Crop monitoring
  // =========================================================
  function crops() {
    const user = me();
    const s = S();
    const sites = SM.store.farmerSites(user.user_id);
    const siteIds = new Set(sites.map((x) => x.site_id));
    const zones = SM.store.farmerZones(user.user_id);
    const now = Date.now();

    const cards = zones.map((zone) => {
      const plan = SM.store.activePlanForZone(zone.zone_id);
      if (!plan) return '';
      const site = SM.store.site(zone.site_id);
      const dev = SM.store.deviceByZone(zone.zone_id);
      const meta = SM.store.moistureStatus(dev, plan);
      const stageIdx = Math.max(0, STAGES.indexOf(plan.growth_stage));
      const pStart = new Date(plan.planting_date).getTime();
      const pEnd = new Date(plan.expected_harvest_date).getTime();
      const progress = pEnd > pStart ? U.clamp(Math.round(((now - pStart) / (pEnd - pStart)) * 100), 0, 100) : 0;
      const daysLeft = Math.max(0, Math.ceil((pEnd - now) / 86400000));
      const obs = s.observations.filter((o) => o.zone_id === zone.zone_id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 3);
      const steps = STAGES.map((st, i) => `<div class="step ${i < stageIdx ? 'done' : i === stageIdx ? 'current' : ''}"><span class="step-dot">${i < stageIdx ? I('check', 12) : i + 1}</span><span class="step-label">${U.esc(st)}</span></div>`).join('');
      const obsHtml = obs.map((o) => `<div class="obs-item">
          ${o.photo ? `<img class="obs-photo" src="${U.esc(o.photo)}" alt="Crop observation photo">` : ''}
          <div class="obs-main"><div class="obs-meta">${badge(o.type === 'stage' ? 'Stage update' : 'Observation', o.type === 'stage' ? 'green' : 'blue')}<span class="muted small">${U.fmtDateTime(o.created_at)}</span>${o.stage ? `<span class="muted small">· ${U.esc(o.stage)}</span>` : ''}</div><p>${U.esc(o.note || 'Stage updated.')}</p></div>
        </div>`).join('');
      return `<section class="card crop-monitor-card">
        <div class="crop-head">
          <div class="crop-title"><div class="crop-ico">${I('leaf', 20)}</div><div><h3>${U.esc(plan.crop_name)} <span class="variety">· ${U.esc(plan.variety || '—')}</span></h3><p class="muted small">${U.esc(zone.zone_name)} · ${U.esc(site ? site.site_name : '')} · ${U.num(zone.area, 2)} ${U.esc(zone.area_unit)}</p></div></div>
          <div class="crop-actions">
            <button class="btn btn-sm btn-secondary" type="button" data-action="open-stage-form" data-zone="${zone.zone_id}">${I('sprout', 14)} Update growth stage</button>
            <button class="btn btn-sm btn-primary" type="button" data-action="open-obs-form" data-zone="${zone.zone_id}">${I('camera', 14)} Add observation</button>
          </div>
        </div>

        <div class="crop-grid-2">
          <div>
            <div class="mini-title">Growth stage</div>
            <div class="stepper">${steps}</div>
            <div class="season-bar"><span style="width:${progress}%"></span></div>
            <div class="crop-dates">
              <div><span class="muted small">Planted</span><strong>${U.fmtDate(plan.planting_date)}</strong></div>
              <div><span class="muted small">Expected harvest</span><strong>${U.fmtDate(plan.expected_harvest_date)}</strong></div>
              <div><span class="muted small">Time remaining</span><strong>${daysLeft} day${daysLeft === 1 ? '' : 's'}</strong></div>
            </div>
          </div>
          <div>
            <div class="mini-title">Soil moisture &amp; schedule</div>
            <div class="crop-moist">
              <div class="crop-moist-head"><span class="muted small">Configured range</span><strong>${plan.moisture_min}% – ${plan.moisture_max}%</strong></div>
              <div class="moist-track">
                <span class="moist-window" style="left:${U.clamp(plan.moisture_min, 0, 100)}%;width:${U.clamp(plan.moisture_max - plan.moisture_min, 0, 100)}%"></span>
                ${dev ? `<span class="moist-dot" data-live="moist-dot" data-zone="${zone.zone_id}" style="left:${U.clamp(dev.moisture, 0, 100)}%;background:${meta.color}"></span>` : ''}
              </div>
              <div class="moist-scale"><span>0%</span><span>Current <strong data-live="moisture" data-zone="${zone.zone_id}">${dev ? Math.round(dev.moisture) + '%' : '—'}</strong> · <span data-live="status" data-zone="${zone.zone_id}">${badge(meta.label, meta.tone)}</span></span><span>100%</span></div>
            </div>
            <div class="crop-sched"><span class="muted small">${I('clock', 13)} Irrigation window</span><span>${U.esc(plan.schedule || 'Not configured')}</span></div>
            ${plan.care_instructions ? `<div class="care-note"><span class="care-label">${I('leaf', 13)} Approved care advice</span><p>${U.esc(plan.care_instructions)}</p></div>` : ''}
          </div>
        </div>

        <div class="obs-block">
          <div class="mini-title">Field observations ${obs.length ? `<span class="muted small">· latest ${obs.length}</span>` : ''}</div>
          ${obsHtml || '<div class="mini-empty">No observations yet. Add a note or photo about your crop.</div>'}
        </div>
      </section>`;
    }).join('');

    const events = SM.store.eventsForZones(zones.map((z) => z.zone_id)).slice(0, 12);
    const eventRows = events.map((e) => {
      const z = SM.store.zone(e.zone_id);
      const plan = SM.store.planForZone(e.zone_id, true);
      return `<tr>
        <td><div class="cell-title">${U.esc(z ? z.zone_name : e.zone_id)}</div><div class="muted small">${U.esc(plan ? plan.crop_name : '')}</div></td>
        <td>${U.fmtDateTime(e.start_time)}</td>
        <td>${e.duration_seconds ? U.fmtDuration(e.duration_seconds) : badge('Running', 'blue')}</td>
        <td>${badge(e.trigger_type === 'manual' ? 'Manual' : 'Auto', e.trigger_type === 'manual' ? 'slate' : 'green')}</td>
        <td>${badge(e.result === 'running' ? 'Running' : e.result === 'safety_stop' ? 'Safety stop' : 'Completed', e.result === 'running' ? 'blue' : e.result === 'safety_stop' ? 'red' : 'green')}</td>
        <td class="muted small">${U.esc(e.stop_reason ? U.titleCase(e.stop_reason) : '—')}</td>
      </tr>`;
    }).join('');

    const html = `
      ${pageHead('Crop monitoring', 'Crop progress, irrigation history and field observations for your zones.')}
      ${cards ? `<div class="stack">${cards}</div>` : SM.ui.emptyState('leaf', 'No active crops', 'Your zones do not have an active crop plan yet. Please contact the administrator.')}
      <section class="card">
        <div class="card-head"><div><h3>Irrigation history</h3><p>Recent pump runs on your zones</p></div></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Zone / crop</th><th>Started</th><th>Duration</th><th>Trigger</th><th>Result</th><th>Stop reason</th></tr></thead>
          <tbody>${eventRows || `<tr><td colspan="6">${SM.ui.emptyState('power', 'No irrigation events', 'Pump runs on your zones will appear here.')}</td></tr>`}</tbody>
        </table></div>
      </section>`;

    return { key: 'crops', title: 'Crop monitoring', subtitle: 'Crop progress & observations', html };
  }

  // =========================================================
  // Yield & harvest
  // =========================================================
  function yieldHarvest() {
    const user = me();
    const s = S();
    const sites = SM.store.farmerSites(user.user_id);
    const zoneIds = new Set(SM.store.farmerZones(user.user_id).map((z) => z.zone_id));
    const ownPlans = s.cropPlans.filter((p) => zoneIds.has(p.zone_id));
    const planIds = new Set(ownPlans.map((p) => p.crop_plan_id));
    const ownYields = s.yields.filter((y) => planIds.has(y.crop_plan_id)).sort((a, b) => new Date(b.harvest_date) - new Date(a.harvest_date));
    const activePlans = ownPlans.filter((p) => !p.archived);
    const archived = ownPlans.filter((p) => p.archived);
    const actualTotalKg = ownYields.filter((y) => y.record_type === 'actual').reduce((a, y) => a + U.toKg(y.quantity, y.unit), 0);

    const currentList = activePlans.map((plan) => {
      const zone = SM.store.zone(plan.zone_id);
      const site = SM.store.site(plan.site_id);
      const estimates = ownYields.filter((y) => y.crop_plan_id === plan.crop_plan_id && y.record_type === 'estimated');
      const latest = estimates[0];
      return `<div class="estimate-card">
        <div class="estimate-head"><div class="crop-ico small">${I('leaf', 16)}</div><div><strong>${U.esc(plan.crop_name)}</strong><span class="muted small"> · ${U.esc(plan.variety || '')}</span><div class="muted small">${U.esc(zone ? zone.zone_name : '')} · ${U.esc(site ? site.site_name : '')}</div></div></div>
        ${latest ? `<div class="estimate-body"><div><span class="muted small">Estimated yield</span><strong>${U.num(latest.quantity, 1)} ${U.esc(latest.unit)}</strong></div><div><span class="muted small">Expected harvest</span><strong>${U.fmtDate(plan.expected_harvest_date)}</strong></div></div>
        <p class="muted small estimate-src">${I('info', 12)} Estimate · ${U.esc(latest.estimate_source || 'Not specified')}${latest.estimate_created_at ? ' · ' + U.fmtDate(latest.estimate_created_at) : ''}</p>` : `<p class="muted small">No estimate recorded yet. Expected harvest ${U.fmtDate(plan.expected_harvest_date)}.</p>`}
      </div>`;
    }).join('');

    const rows = ownYields.map((y) => {
      const plan = SM.store.plan(y.crop_plan_id);
      const zone = plan ? SM.store.zone(plan.zone_id) : null;
      const perArea = y.yield_per_area && zone ? `${U.num(y.yield_per_area, 1)} ${U.esc(y.unit)}/${U.esc(zone.area_unit)}` : '—';
      return `<tr>
        <td><div class="cell-title">${U.esc(plan ? plan.crop_name : '—')}</div><div class="muted small">${U.esc(zone ? zone.zone_name : '—')}${plan && plan.archived ? ' · previous season' : ''}</div></td>
        <td>${badge(y.record_type === 'estimated' ? 'Estimate' : 'Actual', y.record_type === 'estimated' ? 'amber' : 'green')}</td>
        <td><strong>${U.num(y.quantity, 1)}</strong> ${U.esc(y.unit)}</td>
        <td>${perArea}</td>
        <td>${U.fmtDate(y.harvest_date)}</td>
        <td class="small muted">${y.record_type === 'estimated' ? U.esc(y.estimate_source || '—') : U.esc(y.notes || '—')}</td>
      </tr>`;
    }).join('');

    const html = `
      ${pageHead('Yield & harvest', 'Season estimates, harvest records and previous results.', `<button class="btn btn-primary" type="button" data-action="open-harvest-form">${I('plus', 16)} Submit harvest record</button>`)}
      <div class="kpi-grid">
        ${kpi('leaf', 'green', 'Active crops', activePlans.length, `${sites.length} site${sites.length === 1 ? '' : 's'} assigned`)}
        ${kpi('trending-up', 'amber', 'Estimated records', ownYields.filter((y) => y.record_type === 'estimated').length, 'Clearly labelled as estimates')}
        ${kpi('check', 'teal', 'Actual harvests', ownYields.filter((y) => y.record_type === 'actual').length, `Total ${U.num(actualTotalKg, 0)} kg recorded`)}
        ${kpi('calendar', 'blue', 'Previous seasons', archived.length, 'Completed crop plans')}
      </div>

      <section class="card">
        <div class="card-head"><div><h3>Current season estimates</h3><p>Indicative figures — actual harvest may vary with weather, pests and field conditions</p></div></div>
        ${currentList ? `<div class="estimate-grid">${currentList}</div>` : '<div class="mini-empty">No active crop plans.</div>'}
      </section>

      <div class="grid-2 grid-wide-left">
        <section class="card chart-card">
          <div class="card-head"><div><h3>Estimate vs actual</h3><p>Your completed seasons (kg)</p></div></div>
          <div id="farmer-yield-chart" class="chart-box"></div>
        </section>
        <section class="card">
          <div class="card-head"><div><h3>Harvest tips</h3><p>Recording actual harvest</p></div></div>
          <div class="tips-box">
            <p>${I('info', 15)} Record the <strong>actual harvested quantity</strong> after weighing, using the same unit consistently.</p>
            <p>${I('calendar', 15)} Choose the <strong>harvest date</strong> when the crop was cut or picked.</p>
            <p>${I('trending-up', 15)} Estimates stay labelled as estimates and keep their source and date for comparison.</p>
          </div>
        </section>
      </div>

      <section class="card">
        <div class="card-head"><div><h3>Yield history</h3><p>Estimated and actual records for your zones</p></div></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Crop / zone</th><th>Type</th><th>Quantity</th><th>Yield per area</th><th>Harvest date</th><th>Source / notes</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="6">${SM.ui.emptyState('trending-up', 'No yield records yet', 'Estimates from the administrator and your harvest submissions will appear here.')}</td></tr>`}</tbody>
        </table></div>
      </section>`;

    const after = () => {
      const cats = [], est = [], act = [];
      archived.forEach((p) => {
        const ys = ownYields.filter((y) => y.crop_plan_id === p.crop_plan_id);
        const e = ys.filter((y) => y.record_type === 'estimated').reduce((a, y) => a + U.toKg(y.quantity, y.unit), 0);
        const a = ys.filter((y) => y.record_type === 'actual').reduce((a2, y) => a2 + U.toKg(y.quantity, y.unit), 0);
        if (e || a) { cats.push(`${p.crop_name} · ${SM.store.zoneName(p.zone_id)}`); est.push(e); act.push(a); }
      });
      SM.charts.groupedBars(document.getElementById('farmer-yield-chart'), {
        categories: cats,
        series: [
          { name: 'Estimated', color: '#9CC4AD', values: est },
          { name: 'Actual harvest', color: '#1F4E3D', values: act }
        ],
        height: 270,
        valueFormat: (v) => v >= 1000 ? (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(v),
        ariaLabel: 'Estimated versus actual yield for your completed seasons'
      });
    };

    return { key: 'yield', title: 'Yield & harvest', subtitle: 'Estimates & actual harvests', html, after };
  }

  // =========================================================
  // Feedback & support
  // =========================================================
  function feedbackSupport() {
    const user = me();
    const s = S();
    const sites = SM.store.farmerSites(user.user_id);
    const zones = SM.store.farmerZones(user.user_id);
    const siteOptions = sites.map((x) => ({ value: x.site_id, label: x.site_name }));
    const zoneOptions = zones.map((z) => ({ value: z.zone_id, label: `${z.zone_name} · ${SM.store.siteName(z.site_id)}` }));

    const myFeedback = s.feedback.filter((f) => f.farmer_id === user.user_id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const mySupport = s.support.filter((r) => r.farmer_id === user.user_id).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    const feedbackCards = myFeedback.map((f) => {
      const site = SM.store.site(f.site_id);
      const zone = f.zone_id ? SM.store.zone(f.zone_id) : null;
      return `<article class="card feedback-card">
        <div class="feedback-head">
          <div><div class="cell-title">${badge(f.category, 'slate')} <span class="muted small">${U.timeAgo(f.created_at)}</span></div><div class="muted small">${U.esc(site ? site.site_name : '—')}${zone ? ' · ' + U.esc(zone.zone_name) : ''}</div></div>
          ${SM.ui.statusBadge(f.status, f.status === 'open' ? 'Open' : f.status === 'reviewing' ? 'Reviewing' : 'Resolved')}
        </div>
        <div class="feedback-rating">${SM.ui.stars(f.rating)}</div>
        <p class="feedback-msg">${U.esc(f.message)}</p>
        ${f.response ? `<div class="response-box"><span class="response-label">${I('message', 13)} Response from administrator</span><p>${U.esc(f.response)}</p></div>` : '<p class="muted small">Awaiting a response from the administrator.</p>'}
      </article>`;
    }).join('');

    const supportCards = mySupport.map((r) => {
      const site = SM.store.site(r.site_id);
      const zone = r.zone_id ? SM.store.zone(r.zone_id) : null;
      return `<article class="card feedback-card">
        <div class="feedback-head">
          <div><div class="cell-title">${U.esc(r.subject)}</div><div class="muted small">${U.esc(site ? site.site_name : '—')}${zone ? ' · ' + U.esc(zone.zone_name) : ''} · ${U.timeAgo(r.created_at)}</div></div>
          <div class="feedback-tags">${badge(U.titleCase(r.priority) + ' priority', SM.ui.severityTone(r.priority))}${SM.ui.statusBadge(r.status, r.status === 'open' ? 'Open' : r.status === 'in_progress' ? 'In progress' : 'Resolved')}</div>
        </div>
        <p class="feedback-msg">${U.esc(r.description)}</p>
        ${r.resolution_notes ? `<div class="response-box"><span class="response-label">${I('check', 13)} Resolution notes</span><p>${U.esc(r.resolution_notes)}</p></div>` : `<p class="muted small">${r.status === 'in_progress' ? 'An administrator is working on this request.' : 'Waiting to be picked up by the administrator.'}</p>`}
      </article>`;
    }).join('');

    const starInputs = [5, 4, 3, 2, 1].map((n) => `<input type="radio" id="rate-${n}" name="rating" value="${n}" ${n === 4 ? 'checked' : ''}><label for="rate-${n}" title="${n} star${n > 1 ? 's' : ''}">★</label>`).join('');

    const html = `
      ${pageHead('Feedback & support', 'Share crop observations or service feedback, and track your support requests.')}
      <div class="feedback-layout">
        <div class="stack">
          <section class="card">
            <div class="card-head"><div><h3>Share feedback</h3><p>Tell us about crop condition, irrigation or monitoring accuracy</p></div></div>
            <form class="form-grid" data-form="farmer-feedback">
              <label class="field"><span class="field-label">Farm site</span><select class="input" name="site_id" required>${SM.ui.options(siteOptions)}</select></label>
              <label class="field"><span class="field-label">Category</span><select class="input" name="category">${SM.ui.options(FEEDBACK_CATEGORIES, 'Crop health')}</select></label>
              <div class="field field-full"><span class="field-label">Rating</span><div class="star-input">${starInputs}</div></div>
              <label class="field field-full"><span class="field-label">Message</span><textarea class="input textarea" name="message" rows="4" placeholder="Describe what you observed in the field…" required></textarea></label>
              <div class="field-full form-actions"><button class="btn btn-primary" type="submit">${I('message', 15)} Submit feedback</button></div>
            </form>
          </section>

          <section class="card">
            <div class="card-head"><div><h3>New support request</h3><p>Report an issue or request a change</p></div></div>
            <form class="form-grid" data-form="farmer-support">
              <label class="field"><span class="field-label">Farm site</span><select class="input" name="site_id" required>${SM.ui.options(siteOptions)}</select></label>
              <label class="field"><span class="field-label">Zone <em>optional</em></span><select class="input" name="zone_id">${SM.ui.options([{ value: '', label: 'Entire site' }, ...zoneOptions])}</select></label>
              <label class="field field-full"><span class="field-label">Subject</span><input class="input" name="subject" placeholder="Brief summary of the issue" required maxlength="120"></label>
              <label class="field"><span class="field-label">Priority</span><select class="input" name="priority">${SM.ui.options([{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }], 'medium')}</select></label>
              <div class="field"></div>
              <label class="field field-full"><span class="field-label">Description</span><textarea class="input textarea" name="description" rows="4" placeholder="What happened, and when?" required></textarea></label>
              <div class="field-full form-actions"><button class="btn btn-primary" type="submit">${I('plus', 15)} Submit request</button></div>
            </form>
          </section>
        </div>

        <div class="stack">
          <section>
            <div class="section-title"><h3>My feedback</h3><span class="tab-count">${myFeedback.length}</span></div>
            ${feedbackCards ? `<div class="stack stack-sm">${feedbackCards}</div>` : '<div class="card mini-empty">You have not submitted any feedback yet.</div>'}
          </section>
          <section>
            <div class="section-title"><h3>My support requests</h3><span class="tab-count">${mySupport.length}</span></div>
            ${supportCards ? `<div class="stack stack-sm">${supportCards}</div>` : '<div class="card mini-empty">You have not raised any support requests yet.</div>'}
          </section>
        </div>
      </div>`;

    return { key: 'feedback', title: 'Feedback & support', subtitle: 'Feedback & support requests', html };
  }

  SM.views = SM.views || {};
  SM.views.farmer = { dashboard, crops, yield: yieldHarvest, feedback: feedbackSupport };
})();
