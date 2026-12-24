/* SoilSense — demo seed data (runs in the browser and in Node.js) */
(function (root) {
  'use strict';
  const SM = root.SM;
  const U = SM.util;
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;

  SM.SEED_VERSION = 3;

  SM.buildSeedState = function buildSeedState() {
    const now = new Date();
    const nowMs = now.getTime();
    const iso = (ms) => new Date(ms).toISOString();
    const ago = (ms) => iso(nowMs - ms);
    const ahead = (ms) => iso(nowMs + ms);

    const users = [
      { user_id: 'u-admin', name: 'Aarav Menon', email: 'admin@soilmonitor.local', phone: '+91 98430 11223', password: 'admin123', role: 'admin', status: 'active', preferred_contact: 'Email', created_at: ago(180 * DAY) },
      { user_id: 'u-f1', name: 'Ravi Kumar', email: 'farmer@soilmonitor.local', phone: '+91 98765 43210', password: 'farmer123', role: 'farmer', status: 'active', preferred_contact: 'SMS', created_at: ago(120 * DAY) },
      { user_id: 'u-f2', name: 'Lakshmi Devi', email: 'lakshmi@soilmonitor.local', phone: '+91 90031 55678', password: 'farmer123', role: 'farmer', status: 'active', preferred_contact: 'WhatsApp', created_at: ago(95 * DAY) },
      { user_id: 'u-f3', name: 'Murugan S', email: 'murugan@soilmonitor.local', phone: '+91 94422 78105', password: 'farmer123', role: 'farmer', status: 'active', preferred_contact: 'SMS', created_at: ago(60 * DAY) },
      { user_id: 'u-f4', name: 'Anitha R', email: 'anitha@soilmonitor.local', phone: '+91 90920 33418', password: 'farmer123', role: 'farmer', status: 'inactive', preferred_contact: 'Phone', created_at: ago(30 * DAY) }
    ];

    const sites = [
      { site_id: 'site-01', farmer_id: 'u-f1', site_name: 'Green Valley Farm', location: 'Pollachi, Coimbatore, Tamil Nadu', total_area: 5.2, cultivated_area: 4.0, area_unit: 'acre', soil_type: 'Red loam', irrigation_method: 'Drip', water_source: 'Borewell', created_at: ago(120 * DAY) },
      { site_id: 'site-02', farmer_id: 'u-f2', site_name: 'Sunrise Organics', location: 'Gobichettipalayam, Erode, Tamil Nadu', total_area: 3.8, cultivated_area: 3.0, area_unit: 'acre', soil_type: 'Black cotton soil', irrigation_method: 'Sprinkler', water_source: 'Open well', created_at: ago(95 * DAY) },
      { site_id: 'site-03', farmer_id: 'u-f3', site_name: 'Riverside Plot', location: 'Kangeyam, Tiruppur, Tamil Nadu', total_area: 2.4, cultivated_area: 2.0, area_unit: 'acre', soil_type: 'Sandy loam', irrigation_method: 'Drip', water_source: 'Canal', created_at: ago(60 * DAY) }
    ];

    const zones = [
      { zone_id: 'zone-01', site_id: 'site-01', zone_name: 'North Block', area: 1.5, area_unit: 'acre', soil_type: 'Red loam', irrigation_method: 'Drip', status: 'active', manual_allowed: false },
      { zone_id: 'zone-02', site_id: 'site-01', zone_name: 'South Block', area: 1.2, area_unit: 'acre', soil_type: 'Red loam', irrigation_method: 'Drip', status: 'active', manual_allowed: true },
      { zone_id: 'zone-03', site_id: 'site-01', zone_name: 'East Block', area: 1.3, area_unit: 'acre', soil_type: 'Red loam', irrigation_method: 'Drip', status: 'active', manual_allowed: false },
      { zone_id: 'zone-04', site_id: 'site-02', zone_name: 'Field A', area: 1.5, area_unit: 'acre', soil_type: 'Black cotton soil', irrigation_method: 'Sprinkler', status: 'active', manual_allowed: true },
      { zone_id: 'zone-05', site_id: 'site-02', zone_name: 'Field B', area: 1.5, area_unit: 'acre', soil_type: 'Black cotton soil', irrigation_method: 'Sprinkler', status: 'active', manual_allowed: false },
      { zone_id: 'zone-06', site_id: 'site-03', zone_name: 'Canal Side', area: 2.0, area_unit: 'acre', soil_type: 'Sandy loam', irrigation_method: 'Drip', status: 'active', manual_allowed: false }
    ];

    const cropPlans = [
      { crop_plan_id: 'cp-01', site_id: 'site-01', zone_id: 'zone-01', crop_name: 'Tomato', variety: 'Shivam Hybrid', planting_date: U.dateInputValue(nowMs - 48 * DAY), growth_stage: 'Flowering', expected_harvest_date: U.dateInputValue(nowMs + 32 * DAY), moisture_min: 35, moisture_max: 55, schedule: '06:00–06:45 & 17:30–18:15', care_instructions: 'Maintain even moisture during flowering. Avoid wetting foliage to reduce blight risk and keep mulch in place to slow moisture loss.', archived: false },
      { crop_plan_id: 'cp-02', site_id: 'site-01', zone_id: 'zone-02', crop_name: 'Chilli', variety: 'PKM-1', planting_date: U.dateInputValue(nowMs - 60 * DAY), growth_stage: 'Fruiting', expected_harvest_date: U.dateInputValue(nowMs + 24 * DAY), moisture_min: 40, moisture_max: 60, schedule: '05:30–06:15 & 18:00–18:45', care_instructions: 'Fruiting stage is sensitive to moisture stress. Keep soil consistently moist and inspect leaves for thrips or leaf curl.', archived: false },
      { crop_plan_id: 'cp-03', site_id: 'site-01', zone_id: 'zone-03', crop_name: 'Banana', variety: 'G-9 Grand Naine', planting_date: U.dateInputValue(nowMs - 85 * DAY), growth_stage: 'Vegetative', expected_harvest_date: U.dateInputValue(nowMs + 95 * DAY), moisture_min: 45, moisture_max: 65, schedule: '06:00–07:00 & 17:00–18:00', care_instructions: 'High water demand. Ensure good drainage and split potassium application as per schedule.', archived: false },
      { crop_plan_id: 'cp-04', site_id: 'site-02', zone_id: 'zone-04', crop_name: 'Maize', variety: 'Co-6', planting_date: U.dateInputValue(nowMs - 38 * DAY), growth_stage: 'Vegetative', expected_harvest_date: U.dateInputValue(nowMs + 55 * DAY), moisture_min: 35, moisture_max: 55, schedule: '07:00–07:45 (alternate days)', care_instructions: 'Avoid waterlogging at the early vegetative stage. Side-dress nitrogen after irrigation.', archived: false },
      { crop_plan_id: 'cp-05', site_id: 'site-02', zone_id: 'zone-05', crop_name: 'Groundnut', variety: 'TMV-7', planting_date: U.dateInputValue(nowMs - 52 * DAY), growth_stage: 'Flowering', expected_harvest_date: U.dateInputValue(nowMs + 45 * DAY), moisture_min: 35, moisture_max: 50, schedule: '06:30–07:15', care_instructions: 'Flowering and pegging need steady moisture. Prefer light irrigation over heavy flooding.', archived: false },
      { crop_plan_id: 'cp-06', site_id: 'site-03', zone_id: 'zone-06', crop_name: 'Sugarcane', variety: 'Co 86032', planting_date: U.dateInputValue(nowMs - 110 * DAY), growth_stage: 'Vegetative', expected_harvest_date: U.dateInputValue(nowMs + 160 * DAY), moisture_min: 40, moisture_max: 60, schedule: '06:00–07:30 & 17:00–18:00', care_instructions: 'Deep irrigation at 7–10 day intervals. Avoid standing water and inspect the sensor after reconnecting power.', archived: false },
      { crop_plan_id: 'cp-h1', site_id: 'site-01', zone_id: 'zone-01', crop_name: 'Tomato', variety: 'Shivam Hybrid', planting_date: U.dateInputValue(nowMs - 190 * DAY), growth_stage: 'Harvested', expected_harvest_date: U.dateInputValue(nowMs - 65 * DAY), moisture_min: 35, moisture_max: 55, schedule: '06:00–06:45 & 17:30–18:15', care_instructions: '', archived: true },
      { crop_plan_id: 'cp-h2', site_id: 'site-01', zone_id: 'zone-02', crop_name: 'Chilli', variety: 'PKM-1', planting_date: U.dateInputValue(nowMs - 210 * DAY), growth_stage: 'Harvested', expected_harvest_date: U.dateInputValue(nowMs - 80 * DAY), moisture_min: 40, moisture_max: 60, schedule: '05:30–06:15 & 18:00–18:45', care_instructions: '', archived: true },
      { crop_plan_id: 'cp-h3', site_id: 'site-02', zone_id: 'zone-04', crop_name: 'Maize', variety: 'Co-6', planting_date: U.dateInputValue(nowMs - 170 * DAY), growth_stage: 'Harvested', expected_harvest_date: U.dateInputValue(nowMs - 40 * DAY), moisture_min: 35, moisture_max: 55, schedule: '07:00–07:45 (alternate days)', care_instructions: '', archived: true }
    ];

    const calibrations = {
      'zone-01': { dry_raw: 24800, wet_raw: 12300 },
      'zone-02': { dry_raw: 25100, wet_raw: 12100 },
      'zone-03': { dry_raw: 24600, wet_raw: 12500 },
      'zone-04': { dry_raw: 25050, wet_raw: 11950 },
      'zone-05': { dry_raw: 24700, wet_raw: 12600 },
      'zone-06': { dry_raw: 24950, wet_raw: 12250 }
    };

    const deviceSeed = [
      { zone_id: 'zone-01', site_id: 'site-01', moisture: 47.2, temperature: 27.8, humidity: 62, tank_level: 74, status: 'online' },
      { zone_id: 'zone-02', site_id: 'site-01', moisture: 32.4, temperature: 29.1, humidity: 58, tank_level: 74, status: 'online' },
      { zone_id: 'zone-03', site_id: 'site-01', moisture: 52.6, temperature: 26.9, humidity: 66, tank_level: 74, status: 'online' },
      { zone_id: 'zone-04', site_id: 'site-02', moisture: 43.1, temperature: 25.6, humidity: 70, tank_level: 61, status: 'online' },
      { zone_id: 'zone-05', site_id: 'site-02', moisture: 38.7, temperature: 26.2, humidity: 68, tank_level: 61, status: 'online' },
      { zone_id: 'zone-06', site_id: 'site-03', moisture: 36.5, temperature: 27.0, humidity: 60, tank_level: 48, status: 'offline' }
    ];

    const devices = deviceSeed.map((d) => {
      const cal = calibrations[d.zone_id];
      const raw = Math.round(cal.wet_raw + (cal.dry_raw - cal.wet_raw) * (1 - d.moisture / 100));
      const offline = d.status === 'offline';
      const lastSeen = offline ? ago(3 * HOUR) : iso(nowMs);
      return {
        device_id: 'pi-' + d.zone_id,
        site_id: d.site_id,
        zone_id: d.zone_id,
        device_type: 'Raspberry Pi 4 + ADS1115',
        status: d.status,
        last_seen: lastSeen,
        last_history_at: lastSeen,
        firmware_version: '1.0.4',
        moisture: d.moisture,
        temperature: d.temperature,
        humidity: d.humidity,
        tank_level: d.tank_level,
        pump_on: false,
        pump_started_at: null,
        pump_event_id: null,
        pump_trigger: null,
        last_stop_at: offline ? null : ago(55 * MIN),
        mode: 'auto',
        raw_adc: raw,
        voltage: U.round(raw / 32768 * 4.096, 3),
        calibration: { dry_raw: cal.dry_raw, wet_raw: cal.wet_raw, version: 'cal-v1', calibrated_at: ago(21 * DAY) }
      };
    });

    // ---- 24 h of history per device (30-minute cadence) ----
    const readings = [];
    devices.forEach((dev, idx) => {
      const cal = dev.calibration;
      const offline = dev.status === 'offline';
      const endMs = offline ? nowMs - 3 * HOUR : nowMs;
      const points = 49;
      for (let i = 0; i < points; i++) {
        const t = endMs - (points - 1 - i) * 30 * MIN;
        let m;
        if (i === points - 1) {
          m = dev.moisture;
        } else {
          const phase = idx * 1.1;
          m = dev.moisture + 4.5 * Math.sin((i / 48) * Math.PI * 2.4 + phase) + 1.1 * Math.sin(i * 0.8 + phase);
          m = U.clamp(m, 18, 78);
        }
        m = U.round(m, 1);
        const temp = U.round(U.clamp(dev.temperature + 1.8 * Math.sin((i / points) * Math.PI * 2 - 1) + (Math.random() - 0.5) * 0.3, 18, 40), 1);
        const hum = U.round(U.clamp(dev.humidity - 1.5 * Math.sin((i / points) * Math.PI * 2 - 1) + (Math.random() - 0.5) * 1.2, 30, 95), 1);
        const raw = Math.round(cal.wet_raw + (cal.dry_raw - cal.wet_raw) * (1 - m / 100));
        readings.push({
          reading_id: `rd-seed-${dev.zone_id}-${i}`,
          device_id: dev.device_id,
          site_id: dev.site_id,
          zone_id: dev.zone_id,
          moisture: m,
          raw_adc: raw,
          voltage: U.round(raw / 32768 * 4.096, 3),
          temperature: temp,
          humidity: hum,
          tank_level: dev.tank_level,
          calibration_version: cal.version,
          recorded_at: iso(t)
        });
      }
    });

    // ---- Irrigation events ----
    let evSeq = 0;
    const mkEvent = (zoneId, minsAgoStart, durMin, trigger, result, stopReason) => {
      const z = zones.find((x) => x.zone_id === zoneId);
      const dev = devices.find((d) => d.zone_id === zoneId);
      const startMs = nowMs - minsAgoStart * MIN;
      return {
        event_id: 'ev-seed-' + String(++evSeq).padStart(2, '0'),
        site_id: z.site_id,
        zone_id: zoneId,
        device_id: dev.device_id,
        start_time: iso(startMs),
        end_time: iso(startMs + durMin * MIN),
        duration_seconds: durMin * 60,
        trigger_type: trigger,
        result,
        stop_reason: stopReason
      };
    };
    const events = [
      mkEvent('zone-01', 1320, 18, 'auto', 'completed', 'upper_threshold'),
      mkEvent('zone-01', 540, 15, 'auto', 'completed', 'upper_threshold'),
      mkEvent('zone-02', 1800, 24, 'auto', 'completed', 'upper_threshold'),
      mkEvent('zone-02', 840, 12, 'manual', 'completed', 'manual'),
      mkEvent('zone-02', 420, 30, 'auto', 'completed', 'max_runtime'),
      mkEvent('zone-03', 1140, 27, 'auto', 'completed', 'upper_threshold'),
      mkEvent('zone-03', 240, 21, 'auto', 'completed', 'upper_threshold'),
      mkEvent('zone-04', 1560, 15, 'manual', 'completed', 'manual'),
      mkEvent('zone-04', 600, 20, 'auto', 'completed', 'upper_threshold'),
      mkEvent('zone-05', 960, 18, 'auto', 'completed', 'upper_threshold'),
      mkEvent('zone-06', 2880, 25, 'auto', 'completed', 'upper_threshold'),
      mkEvent('zone-06', 2160, 22, 'auto', 'completed', 'upper_threshold')
    ].sort((a, b) => new Date(b.start_time) - new Date(a.start_time));

    // ---- Inventory & stock movements ----
    const inventory = [
      { item_id: 'item-01', site_id: 'site-01', item_name: 'Urea (46% N)', category: 'Fertilizer', quantity: 18, unit: 'kg', reorder_level: 25, supplier: 'Kisan Agro Traders', purchase_date: U.dateInputValue(nowMs - 40 * DAY), expiry_date: '' },
      { item_id: 'item-02', site_id: 'site-01', item_name: 'DAP fertilizer', category: 'Fertilizer', quantity: 40, unit: 'kg', reorder_level: 20, supplier: 'Kisan Agro Traders', purchase_date: U.dateInputValue(nowMs - 35 * DAY), expiry_date: '' },
      { item_id: 'item-03', site_id: 'site-01', item_name: 'Tomato hybrid seeds', category: 'Seeds', quantity: 6, unit: 'packet', reorder_level: 8, supplier: 'GreenSeed Co.', purchase_date: U.dateInputValue(nowMs - 55 * DAY), expiry_date: U.dateInputValue(nowMs + 220 * DAY) },
      { item_id: 'item-04', site_id: 'site-01', item_name: 'Neem oil bio-pesticide', category: 'Pesticide', quantity: 12, unit: 'litre', reorder_level: 5, supplier: 'AgriCare Supplies', purchase_date: U.dateInputValue(nowMs - 28 * DAY), expiry_date: U.dateInputValue(nowMs + 180 * DAY) },
      { item_id: 'item-05', site_id: 'site-02', item_name: 'Maize seeds Co-6', category: 'Seeds', quantity: 20, unit: 'kg', reorder_level: 10, supplier: 'Tamil Nadu Seed Corp.', purchase_date: U.dateInputValue(nowMs - 45 * DAY), expiry_date: U.dateInputValue(nowMs + 120 * DAY) },
      { item_id: 'item-06', site_id: 'site-02', item_name: 'Muriate of Potash (MOP)', category: 'Fertilizer', quantity: 8, unit: 'kg', reorder_level: 15, supplier: 'Kisan Agro Traders', purchase_date: U.dateInputValue(nowMs - 38 * DAY), expiry_date: '' },
      { item_id: 'item-07', site_id: 'site-02', item_name: 'Drip lateral spare roll', category: 'Irrigation spare', quantity: 2, unit: 'roll', reorder_level: 1, supplier: 'AquaFlow Irrigation', purchase_date: U.dateInputValue(nowMs - 20 * DAY), expiry_date: '' },
      { item_id: 'item-08', site_id: 'site-03', item_name: 'Sugarcane setts', category: 'Seeds', quantity: 520, unit: 'setts', reorder_level: 200, supplier: 'Local cooperative', purchase_date: U.dateInputValue(nowMs - 110 * DAY), expiry_date: '' },
      { item_id: 'item-09', site_id: 'site-03', item_name: 'Pump seal kit', category: 'Irrigation spare', quantity: 0, unit: 'kit', reorder_level: 1, supplier: 'AquaFlow Irrigation', purchase_date: U.dateInputValue(nowMs - 70 * DAY), expiry_date: '' }
    ];

    const stockMoves = [
      { move_id: 'mv-01', item_id: 'item-01', type: 'out', quantity: 6, note: 'Top dressing — North Block', created_at: ago(120 * MIN) },
      { move_id: 'mv-02', item_id: 'item-04', type: 'out', quantity: 1.5, note: 'Foliar spray — South Block', created_at: ago(1 * DAY) },
      { move_id: 'mv-03', item_id: 'item-07', type: 'in', quantity: 4, note: 'Purchase — Sunrise Organics', created_at: ago(3 * DAY) },
      { move_id: 'mv-04', item_id: 'item-02', type: 'out', quantity: 10, note: 'Basal application — East Block', created_at: ago(5 * DAY) },
      { move_id: 'mv-05', item_id: 'item-06', type: 'out', quantity: 12, note: 'Top dressing — Field A', created_at: ago(6 * DAY) }
    ];

    // ---- Yield records ----
    const zoneOf = (plan) => zones.find((z) => z.zone_id === plan.zone_id);
    const yp = (plan, qty) => {
      const z = zoneOf(plan);
      return z && z.area ? U.round(qty / z.area, 1) : null;
    };
    const yields = [
      { yield_id: 'y-01', crop_plan_id: 'cp-01', harvest_date: U.dateInputValue(nowMs + 32 * DAY), quantity: 5200, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-01' }, 5200), record_type: 'estimated', estimate_source: 'Agronomic baseline (crop stage + area)', estimate_created_at: ago(7 * DAY), model_version: 'manual-v1', notes: 'First estimate for the current season.' },
      { yield_id: 'y-02', crop_plan_id: 'cp-02', harvest_date: U.dateInputValue(nowMs + 24 * DAY), quantity: 2400, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-02' }, 2400), record_type: 'estimated', estimate_source: 'Three-season farm average', estimate_created_at: ago(7 * DAY), model_version: 'manual-v1', notes: '' },
      { yield_id: 'y-03', crop_plan_id: 'cp-03', harvest_date: U.dateInputValue(nowMs + 95 * DAY), quantity: 22000, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-03' }, 22000), record_type: 'estimated', estimate_source: 'Agronomic baseline (crop stage + area)', estimate_created_at: ago(10 * DAY), model_version: 'manual-v1', notes: '' },
      { yield_id: 'y-04', crop_plan_id: 'cp-04', harvest_date: U.dateInputValue(nowMs + 55 * DAY), quantity: 4100, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-04' }, 4100), record_type: 'estimated', estimate_source: 'Three-season farm average', estimate_created_at: ago(9 * DAY), model_version: 'manual-v1', notes: '' },
      { yield_id: 'y-05', crop_plan_id: 'cp-05', harvest_date: U.dateInputValue(nowMs + 45 * DAY), quantity: 1600, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-05' }, 1600), record_type: 'estimated', estimate_source: 'Agronomic baseline (crop stage + area)', estimate_created_at: ago(9 * DAY), model_version: 'manual-v1', notes: '' },
      { yield_id: 'y-06', crop_plan_id: 'cp-06', harvest_date: U.dateInputValue(nowMs + 160 * DAY), quantity: 42000, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-06' }, 42000), record_type: 'estimated', estimate_source: 'Agronomic baseline (crop stage + area)', estimate_created_at: ago(12 * DAY), model_version: 'manual-v1', notes: '' },
      { yield_id: 'y-07', crop_plan_id: 'cp-h1', harvest_date: U.dateInputValue(nowMs - 190 * DAY), quantity: 3900, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-01' }, 3900), record_type: 'estimated', estimate_source: 'Three-season farm average', estimate_created_at: ago(185 * DAY), model_version: 'manual-v1', notes: 'Pre-harvest estimate.' },
      { yield_id: 'y-08', crop_plan_id: 'cp-h1', harvest_date: U.dateInputValue(nowMs - 65 * DAY), quantity: 4200, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-01' }, 4200), record_type: 'actual', estimate_source: '', estimate_created_at: null, model_version: '', notes: 'Weighed at harvest.' },
      { yield_id: 'y-09', crop_plan_id: 'cp-h2', harvest_date: U.dateInputValue(nowMs - 206 * DAY), quantity: 2000, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-02' }, 2000), record_type: 'estimated', estimate_source: 'Three-season farm average', estimate_created_at: ago(200 * DAY), model_version: 'manual-v1', notes: 'Pre-harvest estimate.' },
      { yield_id: 'y-10', crop_plan_id: 'cp-h2', harvest_date: U.dateInputValue(nowMs - 80 * DAY), quantity: 1850, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-02' }, 1850), record_type: 'actual', estimate_source: '', estimate_created_at: null, model_version: '', notes: '' },
      { yield_id: 'y-11', crop_plan_id: 'cp-h3', harvest_date: U.dateInputValue(nowMs - 166 * DAY), quantity: 3300, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-04' }, 3300), record_type: 'estimated', estimate_source: 'Three-season farm average', estimate_created_at: ago(160 * DAY), model_version: 'manual-v1', notes: 'Pre-harvest estimate.' },
      { yield_id: 'y-12', crop_plan_id: 'cp-h3', harvest_date: U.dateInputValue(nowMs - 40 * DAY), quantity: 3500, unit: 'kg', yield_per_area: yp({ zone_id: 'zone-04' }, 3500), record_type: 'actual', estimate_source: '', estimate_created_at: null, model_version: '', notes: '' }
    ];

    // ---- Feedback & support ----
    const feedback = [
      { feedback_id: 'fb-01', farmer_id: 'u-f1', site_id: 'site-01', zone_id: 'zone-01', category: 'Crop health', rating: 4, message: 'Tomato plants look healthy overall, but a few lower leaves show yellowing after the last irrigation cycle.', photo_url: '', status: 'resolved', response: 'Thanks for reporting. Mild yellowing can follow heavy irrigation; zone-01 run time has been trimmed and we will monitor.', created_at: ago(6 * DAY) },
      { feedback_id: 'fb-02', farmer_id: 'u-f1', site_id: 'site-01', zone_id: 'zone-02', category: 'Irrigation', rating: 3, message: 'Chilli block dries out faster in the afternoon. Could the evening irrigation window start 30 minutes earlier?', photo_url: '', status: 'reviewing', response: '', created_at: ago(2 * DAY) },
      { feedback_id: 'fb-03', farmer_id: 'u-f2', site_id: 'site-02', zone_id: 'zone-05', category: 'Monitoring accuracy', rating: 4, message: 'Soil moisture reading dropped suddenly yesterday evening though the soil felt moist. Please check the sensor contact.', photo_url: '', status: 'open', response: '', created_at: ago(1 * DAY) },
      { feedback_id: 'fb-04', farmer_id: 'u-f3', site_id: 'site-03', zone_id: 'zone-06', category: 'Service experience', rating: 3, message: 'Dashboard stopped updating for my plot since morning. The device shows offline.', photo_url: '', status: 'open', response: '', created_at: ago(4 * HOUR) },
      { feedback_id: 'fb-05', farmer_id: 'u-f2', site_id: 'site-02', zone_id: 'zone-04', category: 'Water availability', rating: 5, message: 'Tank level alerts are very helpful. We topped up the well before the afternoon sprinkler cycle.', photo_url: '', status: 'resolved', response: 'Glad to hear it. Keep an eye on the tank before the 16:30 cycle.', created_at: ago(4 * DAY) }
    ];

    const support = [
      { request_id: 'sr-01', farmer_id: 'u-f1', site_id: 'site-01', zone_id: 'zone-02', subject: 'Request to shift evening irrigation window', description: 'Please start the South Block evening irrigation at 17:30 instead of 18:00. The block dries faster in the afternoon.', priority: 'medium', status: 'open', assigned_admin_id: null, created_at: ago(36 * HOUR), resolved_at: null, resolution_notes: '' },
      { request_id: 'sr-02', farmer_id: 'u-f3', site_id: 'site-03', zone_id: 'zone-06', subject: 'Device offline — no sensor updates', description: 'Canal Side has not reported anything since morning. Power was restored at the pump shed, but the dashboard is still stale.', priority: 'high', status: 'in_progress', assigned_admin_id: 'u-admin', created_at: ago(5 * HOUR), resolved_at: null, resolution_notes: '' },
      { request_id: 'sr-03', farmer_id: 'u-f2', site_id: 'site-02', zone_id: 'zone-05', subject: 'Replace worn drip lateral', description: 'A 15 m stretch of lateral in Field B is leaking near the third row.', priority: 'low', status: 'resolved', assigned_admin_id: 'u-admin', created_at: ago(10 * DAY), resolved_at: ago(8 * DAY), resolution_notes: 'Site visit completed; 15 m of lateral replaced from spare stock.' }
    ];

    const alerts = [
      { alert_id: 'al-01', site_id: 'site-01', zone_id: 'zone-02', device_id: 'pi-zone-02', alert_type: 'low_moisture', message: 'Soil moisture in South Block (32%) is below the configured minimum (40%).', severity: 'high', created_at: ago(30 * MIN), resolved_at: null },
      { alert_id: 'al-02', site_id: 'site-03', zone_id: 'zone-06', device_id: 'pi-zone-06', alert_type: 'device_offline', message: 'Device pi-zone-06 (Canal Side) has not reported for over 3 hours.', severity: 'high', created_at: ago(3 * HOUR), resolved_at: null },
      { alert_id: 'al-03', site_id: 'site-02', zone_id: null, device_id: null, alert_type: 'low_stock', message: 'Muriate of Potash (MOP) at Sunrise Organics is at 8 kg, below reorder level 15 kg.', severity: 'medium', created_at: ago(1 * DAY), resolved_at: null },
      { alert_id: 'al-04', site_id: 'site-01', zone_id: null, device_id: null, alert_type: 'low_stock', message: 'Urea (46% N) at Green Valley Farm is at 18 kg, below reorder level 25 kg.', severity: 'medium', created_at: ago(2 * DAY), resolved_at: null },
      { alert_id: 'al-05', site_id: 'site-01', zone_id: 'zone-01', device_id: 'pi-zone-01', alert_type: 'low_moisture', message: 'Soil moisture in North Block recovered above the configured minimum.', severity: 'low', created_at: ago(2 * DAY), resolved_at: ago(2 * DAY - 20 * MIN) }
    ];

    const observations = [
      { obs_id: 'obs-01', zone_id: 'zone-01', site_id: 'site-01', farmer_id: 'u-f1', stage: 'Flowering', note: 'First flowers visible on most plants. Looks even across the block.', photo: '', type: 'stage', created_at: ago(6 * DAY) },
      { obs_id: 'obs-02', zone_id: 'zone-02', site_id: 'site-01', farmer_id: 'u-f1', stage: 'Fruiting', note: 'Fruits forming well. Some afternoon wilting on the western edge.', photo: '', type: 'observation', created_at: ago(2 * DAY) },
      { obs_id: 'obs-03', zone_id: 'zone-05', site_id: 'site-02', farmer_id: 'u-f2', stage: 'Flowering', note: 'Yellow flowers appearing; pegging starting in the moist rows.', photo: '', type: 'stage', created_at: ago(4 * DAY) }
    ];

    return {
      version: SM.SEED_VERSION,
      users, sites, zones, cropPlans, devices, readings, events,
      inventory, stockMoves, yields, feedback, support, alerts, observations,
      meta: { createdAt: iso(nowMs) }
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
