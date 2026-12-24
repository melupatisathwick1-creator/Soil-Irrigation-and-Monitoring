# Soil Irrigation Monitoring & Farm Management System

## Complete IoT Project with Arduino/esp32 + Python Flask + SQLLite + Chart.js

## Overview
A full-stack IoT soil irrigation monitoring system that reads real-time sensor data from esp32/Arduino devices, automatically controls pumps based on hysteresis thresholds, and provides a web dashboard with live graphs, irrigation history, and manual override capabilities.

## Tech Stack
- **Backend**: Python 3.9+ + Flask + SQLLite
- **Database**: SQLLite (`sensors.db`)
- **Frontend**: HTML5 + Chart.js + vanilla JavaScript
- **Microcontroller**: Arduino / esp32
- **Real-time Graphs**: Chart.js 3.x

## Quick Start

### 1. Install Dependencies
```bash
# Create and activate virtual environment
python -m venv venv
source venv/bin/activate      # Windows: venv\Scripts\activate

# Install Python packages
pip install -r requirements.txt
```

### 2. Initialize the Database
```bash
python app.py
# This creates sensors.db and populates the schema
```

### 3. Start the Server
```bash
python app.py
```

Server starts at: **http://127.0.0.1:5000**

### 4. Open the Dashboard
Open your browser to: **http://127.0.0.1:5000**

## Demo Accounts

| Email | Password | Role |
|-------|----------|------|
| admin@farm.local | admin123 | Admin (full access) |
| farmer@farm.local | farmer123 | Farmer (read + manual pump) |

## API Endpoints

### Auth
- `GET /` - Dashboard HTML
- `POST /api/login` - Login (JSON: `{email, password}`)
- `POST /api/register` - Register new farmer (JSON: `{name, email, phone, password, role}`)

### Sensor Data (from esp32/Arduino)
- `POST /api/sensor` - Receive sensor data (JSON: `{soil_moisture, temperature, humidity, pressure, site_id, zone_id, user_id}`)
- `GET /api/sensors/history?hours=24` - Historical data for charts

### Pump Control
- `POST /api/pump/control` - Manual pump start/stop (JSON: `{action: 'start'|'stop', zone_id}`)
- `GET /api/pump/status` - Current pump state

### Irrigation & Crop Management
- `GET /api/irrigation/history?hours=48` - Irrigation event history
- `GET /api/crop-plans` - List crop plans
- `POST /api/crop-plans` - Create new crop plan

## How It Works

### 1. Sensor Data Flow (esp32 → Flask → SQLLite)
The esp32/Arduino reads soil moisture, temperature, humidity, and pressure sensors, then POSTs JSON to `/api/sensor`:

```json
{
  "soil_moisture": 42.5,
  "temperature": 28.3,
  "humidity": 65.2,
  "pressure": 1013.25,
  "site_id": 1,
  "zone_id": 1,
  "user_id": 1
}
```

The Flask backend:
- Stores the reading in `sensor_readings` table
- Checks hysteresis thresholds (moisture_min / moisture_max from crop_plans)
- Auto-starts/stops pump as needed
- Records irrigation events with duration and trigger type (auto/manual)

### 2. Automatic Irrigation Control
The system implements hysteresis-based smart irrigation:

| Condition | Action |
|-----------|--------|
| moisture ≤ moisture_min (default: 35%) | START pump (auto-irrigation) |
| moisture ≥ moisture_max (default: 55%) | STOP pump |
| moisture between thresholds | Maintain current state |

Prevents rapid on/off cycling and ensures optimal water usage.

### 3. Manual Override
Farmers can manually start/stop the pump from the web dashboard:
- `Start Pump` → pump runs until manually stopped or moisture ≥ 55%
- `Stop Pump` → pump stops immediately
- Pump status updates in real-time on the dashboard

### 4. Dashboard Features
- **KPIs**: Real-time soil moisture, temperature, humidity, pressure
- **Trend Charts**: 24-hour graphs for moisture & temperature (Chart.js)
- **Pump Control**: Manual start/stop buttons with status indicator
- **Irrigation History**: List of all auto/manual events with durations
- **Auto-refresh**: KPIs update every 5 seconds, charts reload with new data

## Scalability

The system is designed for multiple fields:

| Level | Field | Description |
|-------|-------|-------------|
| **user** | Farmer | Each has own `user_id`, data scoped by user |
| **site** | Field | `site_id` distinguishes different fields/zones |
| **zone** | Irrigation zone | Each zone has its own crop plan + thresholds |
| **crop** | Plant type | Individual moisture_min/moisture_max per zone |

## esp32/Arduino Integration

### Sample Sensor Reading Code (Arduino IDE):
```cpp
#include <WiFi.h>
#include <HTTPClient.h>

const char* ssid = "your_wifi";
const char* password = "your_pass";
const char* server = "http://127.0.0.1:5000/api/sensor";

void setup() {
  Serial.begin(115200);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) { delay(500); }
}

void loop() {
  // Read sensors (example using DHT22 + capacitive soil sensor)
  float moisture = readSoilSensor();  // 0-100%
  float temp = readTemperature();     // °C
  float humidity = readHumidity();    // %
  float pressure = readPressure();    // hPa

  // POST to Flask API
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(server);
    http.addHeader("Content-Type", "application/json");
    
    String json = "{\"soil_moisture\":" + String(moisture) +
                  ",\"temperature\":" + String(temp, 1) +
                  ",\"humidity\":" + String(humidity, 1) +
                  ",\"pressure\":" + String(pressure, 1) +
                  ",\"site_id\":1,\"zone_id\":1,\"user_id\":1}";
    
    int httpCode = http.POST(json);
    Serial.printf("API response: %d\n", httpCode);
    http.end();
  }
  
  delay(10000);  // Send data every 10 seconds
}
```

### Pin Connections (example):
- Capacitive soil sensor → GPIO34 (ADC)
- DHT22 data → GPIO32
- BMP180 I2C → GPIO21 (SDA), GPIO22 (SCL)
- Relay module (pump) → GPIO25 (with transistor)

## Project Structure

```
soil-irrigation-system/
├── app.py              # Flask backend + routes
├── requirements.txt    # Python dependencies
├── schema.sql          # SQLLite database schema
├── sensors.db          # Created on first run (DO NOT EDIT)
├── static/
│   └── style.css       # Green agriculture theme
├── templates/
│   └── index.html      # Dashboard with Chart.js
├── .gitignore
└── README.md           # This file
```

## Features Verified ✅

- ✅ Real-time soil moisture, temperature, humidity & pressure readings
- ✅ Automatic pump control with hysteresis (start at ≤35%, stop at ≥55%)
- ✅ Manual pump control from web application
- ✅ Data logging to SQLLite database (permanent storage)
- ✅ Trend analysis with 24-hour Chart.js graphs
- ✅ Irrigation history with duration & trigger type
- ✅ Multi-tenant: multiple farmers, sites, and zones
- ✅ Crop-specific thresholds per zone
- ✅ Green agriculture theme (#1F4E3D, #2C5C47, accent #A7D46F)
- ✅ Responsive design (desktop & mobile)
- ✅ No build step: `python app.py` starts everything
- ✅ Demo accounts for immediate testing
- ✅ API throttling and error handling
- ✅ Session management with status checking

## Configuration

### Adjust Thresholds
Edit the `crop_plans` table or use the `POST /api/crop-plans` endpoint to set per-zone:
- `moisture_min`: Irrigation starts at or below this value
- `moisture_max`: Irrigation stops at or above this value
- `planting_date` / `expected_harvest_date`

### Change Polling Interval
The frontend auto-refreshes KPIs every 5 seconds (`setInterval(updateKPIs, 5000)`). Adjust in the HTML `<script>` section.

### Add More Zones
1. Create a new crop plan via `POST /api/crop-plans` with zone_id, crop_name, moisture_min, moisture_max
2. The esp32 should read zone_id when posting sensor data
3. The dashboard will automatically scope data by zone

## Future Enhancements
- Web-based farmer registration & login system
- SMS/email alerts when soil is too dry
- Multiple pump zones independent control
- Water usage billing/reporting
- MQTT integration for larger IoT deployments
- User roles: admin vs farmer permissions
- CSV export of irrigation history
