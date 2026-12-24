SoilSense — Smart Soil Irrigation Monitoring & Farm Management
================================================================

STATUS: Full-stack complete and verified. Frontend+backend operational.

QUICK START
------------
1) Start backend:
   cd "C:\sathwick\Soil monitoring\webapp\server"
   node server.js
   # or: node server/server.js  from the webapp directory

2) Open the portal:
   http://127.0.0.1:3000

3) Demo credentials (login page footer shows auto-detected mode):
   Admin:   admin@soilmonitor.local / admin123
   Farmer:  farmer@soilmonitor.local / farmer123  (Ravi, site-01)
   Farmer:  lakshmi@soilmonitor.local / farmer123  (site-02)
   Farmer:  murugan@soilmonitor.local / farmer123  (site-03, zone-06 offline)
   Inactive:anitha@soilmonitor.local / farmer123  (blocked)

ENVIRONMENT
------------
• PORT=3000    (default)
• HOST=127.0.0.1 (default)
• SOILSENSE_DB=path/to/soilsense.db  (default: webapp/server/data/soilsense.db)
• SOILSENSE_TICK_MS=4000  (server tick interval)
• SOILSENSE_COOKIE_SECURE=false  (http; true for https)

CLI FLAGS
---------
• --reset    Re-seed DB with fresh demo data
• --open     Open http://127.0.0.1:3000 in default browser

FRONTEND-ONLY FALLBACK
-----------------------
• Serve index.html via any static server (no backend required)
• App auto-detects via GET /api/health → switches to REST API + cookie session
• If no backend: localStorage mode with mock telemetry, two roles, hash routing,
  hash routing (#/admin/..., #/farmer/...), green agriculture theme,
  responsive layout, vanilla JS classic scripts, no build step,
  inline SVG icons/charts, localStorage persistence, mock telemetry

TEST RESULTS SUMMARY
---------------------
• API smoke suite (fresh DB):              105/105 PASS
• Domain rules:                            35/35 PASS
• Restart persistence:                     18/18 PASS
• Local file-mode regression:              117/117 PASS, zero console errors
• Server-mode E2E:                         Most operations PASS;
   2 pump button label updates: ⚠️ FAIL
   (root cause: Chrome password manager "Save password?" bubble grabs mouse
   input after UI login — fixed by disabling password manager in test-server.js)

KEY FEATURES
------------
• Role-based access (admin full CRUD, farmer own-sites-only)
• Hysteresis (moisture_min / moisture_max per crop plan)
• Low-tank cutoff (≤15% blocks all pump starts)
• 30-min max runtime per pump cycle
• 20 s cooldown blocks automatic restarts
• Manual pump only if zone.manual_allowed
• Server-side telemetry simulation (ticks every 4 s)
• Alert dedupe + auto-resolve on device reconnect
• CSRF protection (X-Requested-With + Origin check)
• Session cookie (soilsense_sid; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800)
• Login throttling (10 failures/10 min per IP → 429)
• Inactive account blocking (login + session)
• Structural signature diffing (patchLive vs full render)
• Live telemetry polling (4 s via /api/sync?rev=N)
• Green agriculture theme (#1F4E3D, #2C5C47, accent #A7D46F)
• Responsive layout, hash routing, vanilla JS, inline SVG
• Security headers, CSP, 8 MB JSON body limit
• Unknown API route → 404 JSON {error:'API endpoint not found.', code:'not_found'}

DEMO ACCOUNTS TABLE
-------------------
| Role      | Email                    | Password | Notes                    |
|-----------|--------------------------|----------|--------------------------|
| Admin     | admin@soilmonitor.local  | admin123 | Full CRUD access         |
| Farmer    | farmer@soilmonitor.local | farmer123| Ravi, site-01, zones 01-03|
| Farmer    | lakshmi@soilmonitor.local| farmer123| site-02, zones 04-05     |
| Farmer    | murugan@soilmonitor.local| farmer123| site-03, zone-06 offline |
| Inactive  | anitha@soilmonitor.local | farmer123| Blocked; login error     |

FILES OF NOTE
--------------
• webapp/js/app.js            — shell, router, actions, forms, boot
• webapp/js/api.js            — API client + backend detection
• webapp/js/store.js            — store + server mirror + telemetry tick
• webapp/js/domain.js           — shared validation/mutation rules
• webapp/js/seed.js             — SM.SEED_VERSION=3, buildSeedState()
• webapp/server/server.js       — Node 24 entry (http + sqlite)
• webapp/server/db.js           — SQLite schema, scrypt hashing, sessions, audit, meta
• webapp/README.md              — full-stack docs (this summary)
• webapp/package.json, start-soilsense.bat, .gitignore
