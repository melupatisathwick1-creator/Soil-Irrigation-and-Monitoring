/* SoilSense — shared domain operations (validation + mutation rules).
   The same code runs in the browser (local demo mode) and on the Node.js backend (authoritative API). */
(function (root) {
  'use strict';
  const SM = root.SM;
  const U = SM.util;
  const STAGES = ['Seedling', 'Vegetative', 'Flowering', 'Fruiting', 'Maturity'];

  const store = () => SM.store;

  const fail = (message, status) => {
    const err = new Error(message);
    err.status = status || 400;
    return err;
  };

  const text = (payload, key) => {
    const v = payload ? payload[key] : undefined;
    return v === undefined || v === null ? '' : String(v).trim();
  };

  const flag = (payload, key) => {
    const v = payload ? payload[key] : false;
    return v === true || v === 'true' || v === 'on' || v === 1 || v === '1';
  };

  const number = (payload, key) => {
    const t = text(payload, key);
    return t === '' ? NaN : Number(t);
  };

  function requireFarmer(user) {
    if (!user || user.role !== 'farmer') throw fail('Farmer access required.', 403);
  }

  // =========================================================
  // Admin operations
  // =========================================================
  function setFarmerStatus(userId, status) {
    const u = store().user(userId);
    if (!u || u.role !== 'farmer') throw fail('Farmer account not found.', 404);
    u.status = status === 'active' ? 'active' : 'inactive';
    return { message: `${u.name} is now ${u.status}.`, user: u };
  }

  function saveFarmer(payload) {
    const s = store().state;
    const id = text(payload, 'user_id') || null;
    const name = text(payload, 'name');
    const email = text(payload, 'email').toLowerCase();
    const phone = text(payload, 'phone');
    const preferred = text(payload, 'preferred_contact') || 'SMS';
    const status = text(payload, 'status') === 'inactive' ? 'inactive' : 'active';
    const pwd = payload && typeof payload.password === 'string' ? payload.password : '';
    if (!name || !email || !phone) throw fail('Name, email and phone are required.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw fail('Please enter a valid email address.');
    if (s.users.some((u) => u.email.toLowerCase() === email && u.user_id !== id)) throw fail('A user with this email already exists.');
    if ((!id || pwd) && pwd.length < 6) throw fail('Password must be at least 6 characters long.');
    let target;
    if (!id) {
      target = {
        user_id: store().nextFarmerId(), name, email, phone, role: 'farmer', status,
        preferred_contact: preferred, created_at: new Date().toISOString()
      };
      s.users.push(target);
    } else {
      target = store().user(id);
      if (!target || target.role !== 'farmer') throw fail('Farmer account not found.', 404);
      Object.assign(target, { name, email, phone, preferred_contact: preferred, status });
    }
    const checked = new Set(Array.isArray(payload.site_ids) ? payload.site_ids : []);
    s.sites.forEach((site) => {
      if (checked.has(site.site_id)) site.farmer_id = target.user_id;
      else if (site.farmer_id === target.user_id) site.farmer_id = null;
    });
    return {
      message: id ? 'Farmer details updated.' : `Farmer account created for ${name}.`,
      user: target,
      password: (!id || pwd) ? pwd : ''
    };
  }

  function saveSite(payload) {
    const s = store().state;
    const id = text(payload, 'site_id') || null;
    const site_name = text(payload, 'site_name');
    const location = text(payload, 'location');
    const total = number(payload, 'total_area');
    const cult = number(payload, 'cultivated_area');
    if (!site_name || !location) throw fail('Site name and location are required.');
    if (!(total > 0)) throw fail('Total land area must be greater than zero.');
    if (!(cult >= 0)) throw fail('Cultivated area cannot be negative.');
    if (cult > total) throw fail('Cultivated area cannot be larger than total land area.');
    const farmerId = text(payload, 'farmer_id') || null;
    if (farmerId) {
      const f = store().user(farmerId);
      if (!f || f.role !== 'farmer') throw fail('Choose a valid farmer.');
    }
    const values = {
      site_name, location, farmer_id: farmerId,
      total_area: U.round(total, 2), cultivated_area: U.round(cult, 2),
      area_unit: text(payload, 'area_unit') || 'acre',
      soil_type: text(payload, 'soil_type') || 'Red loam',
      irrigation_method: text(payload, 'irrigation_method') || 'Drip',
      water_source: text(payload, 'water_source') || 'Not specified'
    };
    if (!id) {
      const site = { site_id: store().nextId('site', s.sites, 'site_id'), ...values, created_at: new Date().toISOString() };
      s.sites.push(site);
      return { message: `Farm site "${site_name}" created.`, site };
    }
    const site = store().site(id);
    if (!site) throw fail('Farm site not found.', 404);
    Object.assign(site, values);
    return { message: 'Farm site updated.', site };
  }

  function saveZone(payload) {
    const s = store().state;
    const id = text(payload, 'zone_id') || null;
    const siteId = text(payload, 'site_id');
    const zone_name = text(payload, 'zone_name');
    const area = number(payload, 'area');
    if (!zone_name) throw fail('Zone name is required.');
    if (!(area > 0)) throw fail('Zone area must be greater than zero.');
    const values = {
      zone_name, area: U.round(area, 2),
      area_unit: text(payload, 'area_unit') || 'acre',
      soil_type: text(payload, 'soil_type') || 'Red loam',
      irrigation_method: text(payload, 'irrigation_method') || 'Drip',
      status: text(payload, 'status') === 'fallow' ? 'fallow' : 'active',
      manual_allowed: flag(payload, 'manual_allowed')
    };
    if (!id) {
      const site = store().site(siteId);
      if (!site) throw fail('Choose a valid farm site.');
      const zoneId = store().nextId('zone', s.zones, 'zone_id');
      s.zones.push({ zone_id: zoneId, site_id: siteId, ...values });
      const now = new Date().toISOString();
      const cal = { dry_raw: 25000, wet_raw: 12200, version: 'cal-v1', calibrated_at: now };
      const dev = {
        device_id: 'pi-' + zoneId, site_id: siteId, zone_id: zoneId, device_type: 'Raspberry Pi 4 + ADS1115',
        status: 'online', last_seen: now, last_history_at: now, firmware_version: '1.0.4',
        moisture: 45.0, temperature: 27.0, humidity: 60, tank_level: 70,
        pump_on: false, pump_started_at: null, pump_event_id: null, pump_trigger: null, last_stop_at: null,
        mode: 'auto', raw_adc: 0, voltage: 0, calibration: cal
      };
      store().updateRawVoltage(dev);
      s.devices.push(dev);
      store().pushReading(dev, now);
      return { message: `Zone "${zone_name}" created with a new online device.` };
    }
    const zone = store().zone(id);
    if (!zone) throw fail('Zone not found.', 404);
    Object.assign(zone, values);
    return { message: 'Zone updated.' };
  }

  function saveCropPlan(payload) {
    const s = store().state;
    const id = text(payload, 'crop_plan_id') || null;
    const zoneId = text(payload, 'zone_id');
    const zone = store().zone(zoneId);
    if (!zone) throw fail('Choose a valid zone.');
    const crop_name = text(payload, 'crop_name');
    if (!crop_name) throw fail('Crop name is required.');
    const planting = text(payload, 'planting_date');
    const harvest = text(payload, 'expected_harvest_date');
    if (!planting || !harvest) throw fail('Planting and expected harvest dates are required.');
    if (new Date(harvest) < new Date(planting)) throw fail('Expected harvest date cannot be before the planting date.');
    const min = number(payload, 'moisture_min');
    const max = number(payload, 'moisture_max');
    if (!Number.isFinite(min) || !Number.isFinite(max)) throw fail('Moisture thresholds are required.');
    if (min < 0 || max > 100) throw fail('Moisture thresholds must be between 0 and 100%.');
    if (min >= max) throw fail('Moisture minimum must be lower than moisture maximum.');
    const conflict = s.cropPlans.find((p) => p.zone_id === zoneId && !p.archived && p.crop_plan_id !== id);
    if (conflict) throw fail(`This zone already has an active crop plan (${conflict.crop_name}). Edit that plan instead.`);
    const stage = text(payload, 'growth_stage');
    if (!STAGES.includes(stage)) throw fail('Choose a valid growth stage.');
    const values = {
      site_id: zone.site_id, zone_id: zoneId, crop_name, variety: text(payload, 'variety'),
      planting_date: planting, growth_stage: stage, expected_harvest_date: harvest,
      moisture_min: min, moisture_max: max, schedule: text(payload, 'schedule'),
      care_instructions: text(payload, 'care_instructions')
    };
    if (!id) {
      const plan = { crop_plan_id: store().nextId('cp', s.cropPlans, 'crop_plan_id'), ...values, archived: false };
      s.cropPlans.push(plan);
      return { message: `Crop plan added for ${crop_name}.`, plan };
    }
    const plan = store().plan(id);
    if (!plan) throw fail('Crop plan not found.', 404);
    Object.assign(plan, values);
    return { message: 'Crop plan updated.', plan };
  }

  function saveYield(payload) {
    const s = store().state;
    const id = text(payload, 'yield_id') || null;
    const planId = text(payload, 'crop_plan_id');
    const plan = store().plan(planId);
    if (!plan) throw fail('Choose a valid crop plan.');
    const record_type = text(payload, 'record_type') === 'actual' ? 'actual' : 'estimated';
    const qty = number(payload, 'quantity');
    if (!(qty > 0)) throw fail('Quantity must be greater than zero.');
    const unit = text(payload, 'unit') || 'kg';
    const harvest_date = text(payload, 'harvest_date');
    if (!harvest_date) throw fail('Harvest or expected date is required.');
    const source = text(payload, 'estimate_source');
    if (record_type === 'estimated' && !source) throw fail('Please provide the estimate source for an estimate record.');
    const existing = id ? s.yields.find((y) => y.yield_id === id) : null;
    if (id && !existing) throw fail('Yield record not found.', 404);
    const values = {
      crop_plan_id: planId, harvest_date, quantity: U.round(qty, 2), unit,
      yield_per_area: store().computeYieldPerArea(plan, qty),
      record_type,
      estimate_source: record_type === 'estimated' ? source : '',
      estimate_created_at: record_type === 'estimated' ? (existing && existing.estimate_created_at ? existing.estimate_created_at : new Date().toISOString()) : null,
      model_version: record_type === 'estimated' ? 'manual-v1' : '',
      notes: text(payload, 'notes')
    };
    if (!existing) {
      const rec = { yield_id: store().nextId('y', s.yields, 'yield_id'), ...values };
      s.yields.push(rec);
      return { message: 'Yield record added.', yield: rec };
    }
    Object.assign(existing, values);
    return { message: 'Yield record updated.', yield: existing };
  }

  function saveItem(payload) {
    const s = store().state;
    const id = text(payload, 'item_id') || null;
    const item_name = text(payload, 'item_name');
    if (!item_name) throw fail('Item name is required.');
    const siteId = text(payload, 'site_id');
    if (!store().site(siteId)) throw fail('Choose a valid farm site.');
    const qty = number(payload, 'quantity');
    const reorder = number(payload, 'reorder_level');
    if (!Number.isFinite(qty) || qty < 0) throw fail('Quantity must be zero or greater.');
    if (!Number.isFinite(reorder) || reorder < 0) throw fail('Reorder level must be zero or greater.');
    const values = {
      site_id: siteId, item_name, category: text(payload, 'category') || 'Other',
      quantity: U.round(qty, 2), unit: text(payload, 'unit') || 'unit',
      reorder_level: U.round(reorder, 2), supplier: text(payload, 'supplier'),
      purchase_date: text(payload, 'purchase_date'), expiry_date: text(payload, 'expiry_date')
    };
    if (!id) {
      const it = { item_id: store().nextId('item', s.inventory, 'item_id'), ...values };
      s.inventory.push(it);
      return { message: 'Inventory item added.', item: it };
    }
    const it = store().item(id);
    if (!it) throw fail('Inventory item not found.', 404);
    Object.assign(it, values);
    return { message: 'Inventory item updated.', item: it };
  }

  function recordStock(payload) {
    const s = store().state;
    const it = store().item(text(payload, 'item_id'));
    if (!it) throw fail('Inventory item not found.', 404);
    const moveType = text(payload, 'type') === 'out' ? 'out' : 'in';
    const qty = number(payload, 'quantity');
    if (!(qty > 0)) throw fail('Quantity must be greater than zero.');
    if (moveType === 'out' && qty > Number(it.quantity) + 1e-9) throw fail(`Only ${U.num(it.quantity, 2)} ${it.unit} available in stock.`);
    it.quantity = U.round(moveType === 'in' ? Number(it.quantity) + qty : Number(it.quantity) - qty, 2);
    s.stockMoves.unshift({
      move_id: store().nextId('mv', s.stockMoves, 'move_id'), item_id: it.item_id, type: moveType,
      quantity: U.round(qty, 2), note: text(payload, 'note') || (moveType === 'in' ? 'Stock received' : 'Stock issued'),
      created_at: new Date().toISOString()
    });
    const nowIso = new Date().toISOString();
    if (it.quantity <= it.reorder_level) {
      store().addAlert({
        site_id: it.site_id, alert_type: 'low_stock', severity: 'medium',
        message: `${it.item_name} at ${store().siteName(it.site_id)} is at ${U.num(it.quantity, 2)} ${it.unit}, below reorder level ${U.num(it.reorder_level, 2)} ${it.unit}.`
      });
    } else {
      s.alerts.forEach((a) => {
        if (!a.resolved_at && a.alert_type === 'low_stock' && a.site_id === it.site_id && a.message.includes(it.item_name)) a.resolved_at = nowIso;
      });
    }
    return { message: `Stock ${moveType === 'in' ? 'added' : 'issued'}: ${it.item_name} is now ${U.num(it.quantity, 2)} ${it.unit}.` };
  }

  function updateFeedback(payload) {
    const fb = store().state.feedback.find((f) => f.feedback_id === text(payload, 'feedback_id'));
    if (!fb) throw fail('Feedback not found.', 404);
    const raw = text(payload, 'status');
    const status = ['open', 'reviewing', 'resolved'].includes(raw) ? raw : fb.status;
    const response = text(payload, 'response');
    if (status === 'resolved' && !response) throw fail('Add a short response before marking this feedback as resolved.');
    fb.status = status;
    fb.response = response;
    return { message: 'Feedback updated.' };
  }

  function updateSupport(payload) {
    const s = store().state;
    const req = s.support.find((x) => x.request_id === text(payload, 'request_id'));
    if (!req) throw fail('Support request not found.', 404);
    const raw = text(payload, 'status');
    const status = ['open', 'in_progress', 'resolved'].includes(raw) ? raw : req.status;
    const notes = text(payload, 'resolution_notes');
    if (status === 'resolved' && !notes) throw fail('Add resolution notes before marking the request resolved.');
    if (status === 'resolved' && req.status !== 'resolved') req.resolved_at = new Date().toISOString();
    if (status !== 'resolved') req.resolved_at = null;
    req.status = status;
    req.assigned_admin_id = text(payload, 'assigned_admin_id') || null;
    req.resolution_notes = notes;
    return { message: 'Support request updated.' };
  }

  function resolveAlert(alertId) {
    if (!store().resolveAlert(alertId)) throw fail('Alert was not found or is already resolved.', 404);
    return { message: 'Alert marked as resolved.' };
  }

  // =========================================================
  // Farmer operations
  // =========================================================
  function submitFarmerFeedback(payload, user) {
    requireFarmer(user);
    const s = store().state;
    const siteId = text(payload, 'site_id');
    if (!store().farmerSites(user.user_id).some((x) => x.site_id === siteId)) throw fail('Choose one of your assigned farm sites.');
    const message = text(payload, 'message');
    if (!message) throw fail('Please write your feedback message.');
    const rating = Math.max(0, Math.min(5, Math.round(Number(payload && payload.rating) || 0)));
    const fb = {
      feedback_id: store().nextId('fb', s.feedback, 'feedback_id'), farmer_id: user.user_id, site_id: siteId, zone_id: null,
      category: text(payload, 'category') || 'Other', rating, message, photo_url: '', status: 'open', response: '',
      created_at: new Date().toISOString()
    };
    s.feedback.unshift(fb);
    return { message: 'Feedback submitted. The administrator will review it.', feedback: fb };
  }

  function submitFarmerSupport(payload, user) {
    requireFarmer(user);
    const s = store().state;
    const siteId = text(payload, 'site_id');
    if (!store().farmerSites(user.user_id).some((x) => x.site_id === siteId)) throw fail('Choose one of your assigned farm sites.');
    const subject = text(payload, 'subject');
    const description = text(payload, 'description');
    if (!subject || !description) throw fail('Subject and description are required.');
    let zoneId = text(payload, 'zone_id') || null;
    if (zoneId) {
      const z = store().zone(zoneId);
      if (!z || z.site_id !== siteId) zoneId = null;
    }
    const rawPriority = text(payload, 'priority');
    const priority = ['low', 'medium', 'high'].includes(rawPriority) ? rawPriority : 'medium';
    const request = {
      request_id: store().nextId('sr', s.support, 'request_id'), farmer_id: user.user_id, site_id: siteId, zone_id: zoneId,
      subject, description, priority, status: 'open', assigned_admin_id: null, created_at: new Date().toISOString(),
      resolved_at: null, resolution_notes: ''
    };
    s.support.unshift(request);
    return { message: 'Support request submitted. You can track its status here.', request };
  }

  function submitObservation(payload, user) {
    requireFarmer(user);
    const s = store().state;
    const zone = store().zone(text(payload, 'zone_id'));
    if (!zone || !store().farmerSites(user.user_id).some((x) => x.site_id === zone.site_id)) throw fail('You can only add observations to your own zones.', 403);
    const note = text(payload, 'note');
    if (!note) throw fail('Please add a short observation note.');
    let photo = payload && typeof payload.photo === 'string' ? payload.photo : '';
    if (photo) {
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(photo) || photo.length > 2.5 * 1024 * 1024) throw fail('Photo must be a compressed JPG/PNG data URL under 2 MB.');
    }
    const plan = store().activePlanForZone(zone.zone_id);
    const observation = {
      obs_id: store().nextId('obs', s.observations, 'obs_id'), zone_id: zone.zone_id, site_id: zone.site_id,
      farmer_id: user.user_id, stage: plan ? plan.growth_stage : '', note, photo: photo || '',
      type: 'observation', created_at: new Date().toISOString()
    };
    s.observations.unshift(observation);
    return { message: 'Observation saved.', observation };
  }

  function updateStage(payload, user) {
    requireFarmer(user);
    const s = store().state;
    const zone = store().zone(text(payload, 'zone_id'));
    if (!zone || !store().farmerSites(user.user_id).some((x) => x.site_id === zone.site_id)) throw fail('You can only update your own crops.', 403);
    const plan = store().activePlanForZone(zone.zone_id);
    if (!plan) throw fail('No active crop plan for this zone.');
    const stage = text(payload, 'growth_stage');
    const note = text(payload, 'note');
    if (!STAGES.includes(stage)) throw fail('Choose a valid growth stage.');
    if (stage === plan.growth_stage && !note) throw fail('Choose a new growth stage or add a note about the crop.');
    plan.growth_stage = stage;
    s.observations.unshift({
      obs_id: store().nextId('obs', s.observations, 'obs_id'), zone_id: zone.zone_id, site_id: zone.site_id,
      farmer_id: user.user_id, stage, note: note || `Growth stage updated to ${stage}.`, photo: '',
      type: 'stage', created_at: new Date().toISOString()
    });
    return { message: `Growth stage updated to ${stage}.` };
  }

  function submitHarvest(payload, user) {
    requireFarmer(user);
    const s = store().state;
    const plan = store().plan(text(payload, 'crop_plan_id'));
    if (!plan) throw fail('Choose a valid crop.');
    if (!store().farmerZones(user.user_id).some((z) => z.zone_id === plan.zone_id)) throw fail('You can only record harvests for your own crops.', 403);
    const qty = number(payload, 'quantity');
    if (!(qty > 0)) throw fail('Harvest quantity must be greater than zero.');
    const harvest_date = text(payload, 'harvest_date');
    if (!harvest_date) throw fail('Harvest date is required.');
    const rec = {
      yield_id: store().nextId('y', s.yields, 'yield_id'), crop_plan_id: plan.crop_plan_id,
      harvest_date, quantity: U.round(qty, 2), unit: text(payload, 'unit') || 'kg',
      yield_per_area: store().computeYieldPerArea(plan, qty), record_type: 'actual',
      estimate_source: '', estimate_created_at: null, model_version: '', notes: text(payload, 'notes')
    };
    s.yields.push(rec);
    return { message: 'Harvest record submitted.', yield: rec };
  }

  // =========================================================
  // Device / telemetry operations
  // =========================================================
  function demoAdjust(zoneId, mode) {
    const ctx = store().zoneContext(zoneId);
    if (!ctx || !ctx.dev || ctx.dev.status !== 'online') throw fail('Device is offline — demo control is unavailable.', 409);
    if (!ctx.plan) throw fail('Assign an active crop plan to this zone first.');
    const dev = ctx.dev;
    const isDry = mode === 'dry';
    dev.moisture = isDry ? U.round(Math.max(5, ctx.plan.moisture_min - 3), 1) : U.round(Math.min(95, ctx.plan.moisture_max + 3), 1);
    dev.last_seen = new Date().toISOString();
    store().updateRawVoltage(dev);
    store().pushReading(dev, new Date().toISOString());
    dev.last_history_at = new Date().toISOString();
    store().tick();
    if (isDry) {
      return {
        message: dev.pump_on
          ? `Moisture lowered below ${ctx.plan.moisture_min}% — auto irrigation started.`
          : `Moisture lowered below ${ctx.plan.moisture_min}% — pump blocked by safety/cooldown, check alerts.`,
        tone: dev.pump_on ? 'success' : 'info',
        pump_on: dev.pump_on
      };
    }
    return { message: `Moisture raised above ${ctx.plan.moisture_max}% — pump stopped if running.`, tone: 'info', pump_on: dev.pump_on };
  }

  function togglePump(zoneId, user) {
    const ctx = store().zoneContext(zoneId);
    if (!ctx || !ctx.dev) throw fail('No device found for this zone.', 404);
    const dev = ctx.dev;
    if (dev.status !== 'online') throw fail('Device is offline. Pump command cannot be delivered.', 409);
    if (!user) throw fail('Please sign in to continue.', 401);
    if (user.role === 'farmer') {
      const owns = store().farmerSites(user.user_id).some((s) => s.site_id === ctx.zone.site_id);
      if (!owns) throw fail('You can only control devices on your own sites.', 403);
      if (!ctx.zone.manual_allowed) throw fail('Manual control is disabled for this zone by the administrator.', 403);
    }
    if (dev.pump_on) {
      store().stopPump(dev, 'manual');
      store().pushReading(dev, new Date().toISOString());
      return { ok: true, message: `Pump stopped for ${ctx.zone.zone_name}.`, pump_on: false };
    }
    const res = store().startPump(dev, 'manual');
    if (!res.ok) return { ok: false, error: res.error };
    store().pushReading(dev, new Date().toISOString());
    return { ok: true, message: `Pump started for ${ctx.zone.zone_name}.`, pump_on: true };
  }

  function reconnectDevice(deviceId) {
    const dev = store().state.devices.find((d) => d.device_id === deviceId);
    if (!dev) throw fail('Device not found.', 404);
    store().reconnectDevice(dev);
    return { message: `${dev.device_id} reconnected — live telemetry resumed.` };
  }

  SM.domain = {
    setFarmerStatus, saveFarmer, saveSite, saveZone, saveCropPlan, saveYield, saveItem, recordStock,
    updateFeedback, updateSupport, resolveAlert,
    submitFarmerFeedback, submitFarmerSupport, submitObservation, updateStage, submitHarvest,
    demoAdjust, togglePump, reconnectDevice
  };
})(typeof window !== 'undefined' ? window : globalThis);
