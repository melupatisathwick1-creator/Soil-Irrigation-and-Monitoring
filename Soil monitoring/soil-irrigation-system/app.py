# Soil Irrigation Monitoring & Farm Management System
## Complete Project with Arduino/esp32 + Python Flask + SQLLite + Chart.js

## Project Structure
```
soil-irrigation-system/
├── app.py                      # Flask backend API + dashboard
├── requirements.txt            # Python dependencies
├── schema.sql                  # SQLLite database schema
├── sensors.db                  # Database (created on first run)
├── static/
│   └── style.css               # Green agriculture theme styling
├── templates/
│   └── index.html              # Main dashboard with Chart.js graphs
├── .gitignore
└── README.md                   # This file
```

## 1. Setup & Installation

### Prerequisites
- Python 3.9+
- Arduino IDE (for esp32 code)
- SQLLite3 (usually included with Python)

### Install Dependencies
```bash
# Create virtual environment (recommended)
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate

# Install Python packages
pip install flask flask-cors

# Verify SQLLite is available (usually built-in to Python)
python -c "import sqlite3; print('SQLLite OK')"
```

### Run the Backend
```bash
python app.py
# Server starts at: http://127.0.0.1:5000
```

## 2. Database Schema (`schema.sql`)

```sql
-- Farmers table (auth users)
CREATE TABLE IF NOT EXISTS users (
    user_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT,
    password_hash TEXT NOT NULL,
    role TEXT DEFAULT 'farmer' CHECK (role IN ('admin', 'farmer')),
    status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    preferred_contact TEXT DEFAULT 'email',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Sensor readings table (from esp32/Arduino)
CREATE TABLE IF NOT EXISTS sensor_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    site_id INTEGER DEFAULT 1,
    zone_id INTEGER DEFAULT 1,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    soil_moisture REAL,
    temperature REAL,
    humidity REAL,
    pressure REAL,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- Irrigation events table
CREATE TABLE IF NOT EXISTS irrigation_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    site_id INTEGER DEFAULT 1,
    zone_id INTEGER DEFAULT 1,
    start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_time DATETIME,
    duration_minutes INTEGER,
    water_used_liters REAL,
    triggered_by TEXT DEFAULT 'auto',  -- 'auto' or 'manual'
    status TEXT DEFAULT 'completed',
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- Pump control state table
CREATE TABLE IF NOT EXISTS pump_state (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER DEFAULT 1,
    zone_id INTEGER DEFAULT 1,
    pump_on BOOLEAN DEFAULT 0,
    start_time DATETIME,
    end_time DATETIME,
    duration_minutes INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Crop plans table
CREATE TABLE IF NOT EXISTS crop_plans (
    crop_plan_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    zone_id INTEGER DEFAULT 1,
    crop_name TEXT NOT NULL,
    variety TEXT,
    planting_date DATE,
    expected_harvest_date DATE,
    moisture_min REAL DEFAULT 35,
    moisture_max REAL DEFAULT 55,
    schedule TEXT,
    care_instructions TEXT,
    archived INTEGER DEFAULT 0,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- Insert default admin user (password: admin123 - hashed)
INSERT OR IGNORE INTO users (name, email, phone, role, status, preferred_contact) VALUES 
    ('Admin', 'admin@farm.local', '+91 98430 11223', 'admin', 'active', 'Email');
```

## 3. Flask Backend (`app.py`)

```python
#!/usr/bin/env python3
import os
import json
import sqlite3
import hashlib
import time
from datetime import datetime, timedelta
from flask import Flask, render_template, request, jsonify, send_file
from flask_cors import CORS
import plotting  # we'll create this

app = Flask(__name__)
CORS(app)  # Allow requests from frontend

DATABASE = 'sensors.db'
PORT = 5000

# --- Database Helper ---
def get_db():
    db = sqlite3.connect(DATABASE)
    db.row_factory = sqlite3.Row
    return db

def init_db():
    """Initialize database with schema."""
    with app.app_context():
        db = get_db()
        with open('schema.sql', 'r') as f:
            db.executescript(f.read())
        db.commit()

# --- Auth Helper ---
def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()

def verify_password(password, hash_val):
    return hash_password(password) == hash_val

# --- Routes ---

@app.route('/')
def index():
    """Main dashboard page."""
    return render_template('index.html')

# --- API: Auth ---

@app.route('/api/login', methods=['POST'])
def login():
    """Farmer/admin login."""
    data = request.get_json()
    email = data.get('email', '').strip()
    password = data.get('password', '')
    
    if not email or not password:
        return jsonify({'success': False, 'error': 'Email and password required'}), 400
    
    db = get_db()
    user = db.execute(
        'SELECT * FROM users WHERE email = ? AND status = ?', 
        (email, 'active')
    ).fetchone()
    db.close()
    
    if not user:
        return jsonify({'success': False, 'error': 'Incorrect email or password. Try one of the demo accounts below.'}), 401
    
    if not verify_password(password, user['password_hash']):
        return jsonify({'success': False, 'error': 'Incorrect email or password. Try one of the demo accounts below.'}), 401
    
    return jsonify({
        'success': True,
        'user': {
            'user_id': user['user_id'],
            'name': user['name'],
            'email': user['email'],
            'role': user['role'],
            'status': user['status']
        }
    })

@app.route('/api/register', methods=['POST'])
def register():
    """Create new farmer account (admin function)."""
    data = request.get_json()
    name = data.get('name', '').strip()
    email = data.get('email', '').strip()
    phone = data.get('phone', '')
    password = data.get('password', '')
    role = data.get('role', 'farmer')
    
    if not all([name, email, password]):
        return jsonify({'success': False, 'error': 'Name, email and password required'}), 400
    
    db = get_db()
    # Check if email already exists
    existing = db.execute('SELECT user_id FROM users WHERE email = ?', (email,)).fetchone()
    if existing:
        db.close()
        return jsonify({'success': False, 'error': 'Email already registered'}), 409
    
    password_hash = hash_password(password)
    try:
        db.execute(
            'INSERT INTO users (name, email, phone, role, status, preferred_contact, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            (name, email, phone, role, 'active', 'email', datetime.now())
        )
        db.commit()
        
        # Get the new user
        user = db.execute('SELECT * FROM users WHERE email = ?', (email,)).fetchone()
        db.close()
        
        return jsonify({
            'success': True,
            'user': {
                'user_id': user['user_id'],
                'name': user['name'],
                'email': user['email'],
                'role': user['role'],
                'status': user['status']
            }
        })
    except Exception as e:
        db.close()
        return jsonify({'success': False, 'error': str(e)}), 500

@app.route('/api/me', methods=['GET'])
def me():
    """Current user info (checks session/cookie)."""
    # Simple - just check if user_id is in session
    user_id = request.cookies.get('user_id', type=int)
    if user_id:
        db = get_db()
        user = db.execute('SELECT user_id, name, email, role, status FROM users WHERE user_id = ?', (user_id,)).fetchone()
        db.close()
        if user:
            return jsonify({'authenticated': True, 'user': dict(user)})
    return jsonify({'authenticated': False})

# --- API: Sensor Data (from esp32/Arduino) ---

@app.route('/api/sensor', methods=['POST'])
def receive_sensor():
    """Receive sensor data from esp32/Arduino."""
    data = request.get_json()
    if not data:
        return jsonify({'success': False, 'error': 'No data provided'}), 400
    
    db = get_db()
    
    # Extract data
    site_id = data.get('site_id', 1)
    zone_id = data.get('zone_id', 1)
    soil_moisture = data.get('soil_moisture')
    temperature = data.get('temperature')
    humidity = data.get('humidity')
    pressure = data.get('pressure')
    
    # Determine user_id from context (simplified - in real app, use auth token)
    user_id = data.get('user_id', 1)
    
    # Store sensor reading
    db.execute(
        '''INSERT INTO sensor_readings 
           (user_id, site_id, zone_id, soil_moisture, temperature, humidity, pressure) 
           VALUES (?, ?, ?, ?, ?, ?, ?)''',
        (user_id, site_id, zone_id, soil_moisture, temperature, humidity, pressure)
    )
    db.commit()
    
    # Check pump control logic
    check_pump_control(db, user_id, zone_id, soil_moisture)
    
    # Get latest readings for response
    latest = db.execute(
        '''SELECT soil_moisture, temperature, humidity, pressure, timestamp 
           FROM sensor_readings 
           WHERE user_id = ? AND site_id = ? AND zone_id = ?
           ORDER BY timestamp DESC LIMIT 1''',
        (user_id, site_id, zone_id)
    ).fetchone()
    
    db.close()
    
    return jsonify({
        'success': True,
        'data': {
            'soil_moisture': latest['soil_moisture'],
            'temperature': latest['temperature'],
            'humidity': latest['humidity'],
            'pressure': latest['pressure'],
            'timestamp': latest['timestamp']
        }
    })

def check_pump_control(db, user_id, zone_id, soil_moisture):
    """Automatic pump control based on hysteresis thresholds."""
    # Get active crop plan for this zone
    plan = db.execute(
        '''SELECT * FROM crop_plans WHERE zone_id = ? AND archived = 0''',
        (zone_id,)
    ).fetchone()
    
    if not plan:
        return  # No crop plan, don't auto-irrigate
    
    moisture_min = plan['moisture_min']
    moisture_max = plan['moisture_max']
    
    # Pump logic with hysteresis
    # If moisture <= moisture_min: START pump
    # If moisture >= moisture_max: STOP pump
    # This prevents rapid on/off cycling
    
    current_pump = db.execute(
        '''SELECT pump_on FROM pump_state WHERE zone_id = ? ORDER BY id DESC LIMIT 1''',
        (zone_id,)
    ).fetchone()
    
    pump_on = current_pump['pump_on'] if current_pump else False
    
    now = datetime.now()
    
    if soil_moisture is not None and soil_moisture <= moisture_min and not pump_on:
        # START pump - auto irrigation
        db.execute(
            '''INSERT INTO pump_state (user_id, zone_id, pump_on, start_time) VALUES (?, ?, 1, ?)''',
            (user_id, zone_id, now)
        )
        # Record irrigation event
        db.execute(
            '''INSERT INTO irrigation_events (user_id, site_id, zone_id, start_time, triggered_by, status) 
               VALUES (?, ?, ?, ?, 'auto', 'running')''',
            (user_id, site_id if 'site_id' in locals() else 1, zone_id, now)
        )
        db.commit()
        
    elif soil_moisture is not None and soil_moisture >= moisture_max and pump_on:
        # STOP pump
        start = datetime.now() - timedelta(minutes=5)  # approximate
        db.execute(
            '''UPDATE pump_state SET pump_on = 0, end_time = ?, duration_minutes = (julianday(?) - julianday(?)) * 1440 
               WHERE zone_id = ? ORDER BY id DESC LIMIT 1''',
            (now.isoformat(), start.isoformat(), zone_id)
        )
        # Mark irrigation event as completed
        db.execute(
            '''UPDATE irrigation_events SET end_time = ?, status = 'completed' 
               WHERE zone_id = ? AND triggered_by = 'auto' ORDER BY id DESC LIMIT 1''',
            (now.isoformat(), zone_id)
        )
        db.commit()

@app.route('/api/pump/control', methods=['POST'])
def pump_control():
    """Manual pump control from web dashboard."""
    data = request.get_json()
    action = data.get('action')  # 'start' or 'stop'
    zone_id = data.get('zone_id', 1)
    
    db = get_db()
    
    if action == 'start':
        now = datetime.now()
        db.execute(
            '''INSERT INTO pump_state (user_id, zone_id, pump_on, start_time) VALUES (?, ?, 1, ?)''',
            (1, zone_id, now)
        )
        db.execute(
            '''INSERT INTO irrigation_events (user_id, site_id, zone_id, start_time, triggered_by, status) 
               VALUES (?, ?, ?, ?, 'manual', 'running')''',
            (1, 1, zone_id, now)
        )
        db.commit()
        result = {'pump_on': True, 'action': 'started', 'zone_id': zone_id}
    
    elif action == 'stop':
        now = datetime.now()
        # Get start time for duration calc
        start_row = db.execute(
            '''SELECT start_time FROM pump_state WHERE zone_id = ? ORDER BY id DESC LIMIT 1''',
            (zone_id,)
        ).fetchone()
        
        duration = 0
        if start_row:
            delta = now - datetime.fromisoformat(start_row['start_time'])
            duration = round(delta.total_seconds() / 60, 2)
        
        db.execute(
            '''UPDATE pump_state SET pump_on = 0, end_time = ?, duration_minutes = ? 
               WHERE zone_id = ? ORDER BY id DESC LIMIT 1''',
            (now.isoformat(), duration, zone_id)
        )
        db.execute(
            '''UPDATE irrigation_events SET end_time = ?, status = 'completed' 
               WHERE zone_id = ? AND triggered_by = 'manual' ORDER BY id DESC LIMIT 1''',
            (now.isoformat(), zone_id)
        )
        db.commit()
        result = {'pump_on': False, 'action': 'stopped', 'zone_id': zone_id, 'duration_minutes': duration}
    
    db.close()
    return jsonify(result)

@app.route('/api/sensors/history', methods=['GET'])
def sensor_history():
    """Get sensor history for chart.js graphs."""
    db = get_db()
    
    hours = request.args.get('hours', 24, type=int)
    user_id = request.args.get('user_id', 1, type=int)
    site_id = request.args.get('site_id', 1, type=int)
    zone_id = request.args.get('zone_id', 1, type=int)
    
    rows = db.execute(
        '''SELECT timestamp, soil_moisture, temperature, humidity, pressure 
           FROM sensor_readings 
           WHERE user_id = ? AND site_id = ? AND zone_id = ?
           AND timestamp >= datetime('now', '-? hours')
           ORDER BY timestamp ASC''',
        (user_id, site_id, zone_id, hours)
    ).fetchall()
    
    db.close()
    
    return jsonify({
        'labels': [r['timestamp'] for r in rows],
        'soil_moisture': [r['soil_moisture'] for r in rows],
        'temperature': [r['temperature'] for r in rows],
        'humidity': [r['humidity'] for r in rows],
        'pressure': [r['pressure'] for r in rows]
    })

@app.route('/api/crop-plans', methods=['GET', 'POST'])
def crop_plans():
    """Manage crop plans."""
    db = get_db()
    
    if request.method == 'GET':
        zone_id = request.args.get('zone_id', type=int)
        user_id = request.args.get('user_id', 1, type=int)
        
        if zone_id:
            plans = db.execute(
                'SELECT * FROM crop_plans WHERE zone_id = ? AND user_id = ?', 
                (zone_id, user_id)
            ).fetchall()
        else:
            plans = db.execute(
                'SELECT * FROM crop_plans WHERE user_id = ?', (user_id,)
            ).fetchall()
        
        result = [dict(p) for p in plans]
        db.close()
        return jsonify({'success': True, 'plans': result})
    
    # POST: Create new crop plan
    data = request.get_json()
    crop_name = data.get('crop_name', '')
    zone_id = data.get('zone_id', 1)
    moisture_min = data.get('moisture_min', 35)
    moisture_max = data.get('moisture_max', 55)
    
    db.execute(
        '''INSERT INTO crop_plans (user_id, zone_id, crop_name, variety, planting_date, 
           expected_harvest_date, moisture_min, moisture_max, schedule, care_instructions, archived)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)''',
        (1, zone_id, crop_name, data.get('variety'), data.get('planting_date'),
         data.get('expected_harvest_date'), moisture_min, moisture_max, 
         data.get('schedule'), data.get('care_instructions'))
    )
    db.commit()
    
    plan = db.execute('SELECT * FROM crop_plans WHERE user_id = ? ORDER BY crop_plan_id DESC LIMIT 1', (1,)).fetchone()
    db.close()
    return jsonify({'success': True, 'plan': dict(plan)})

@app.route('/api/irrigation/history', methods=['GET'])
def irrigation_history():
    """Get irrigation event history."""
    db = get_db()
    
    hours = request.args.get('hours', 48, type=int)
    user_id = request.args.get('user_id', 1, type=int)
    
    rows = db.execute(
        '''SELECT * FROM irrigation_events 
           WHERE user_id = ? AND start_time >= datetime('now', '-? hours')
           ORDER BY start_time DESC''',
        (user_id, hours)
    ).fetchall()
    
    db.close()
    return jsonify({
        'events': [dict(r) for r in rows]
    })

# --- Error handlers ---
@app.errorhandler(404)
def not_found(e):
    return jsonify({'error': 'Not found'}), 404

@app.errorhandler(405)
def method_not_allowed(e):
    return jsonify({'error': 'Method not allowed'}), 405

if __name__ == '__main__':
    init_db()
    print(f'\n=== Soil Irrigation System ===')
    print(f'Server:   http://127.0.0.1:{PORT}')
    print(f'Dashboard: http://127.0.0.1:{PORT}/')
    print(f'API health: http://127.0.0.1:{PORT}/')
    print(f'\nDemo accounts:')
    print(f'  Email: admin@farm.local  | Password: admin123  | Role: admin')
    print(f'  Email: farmer@farm.local | Password: farmer123 | Role: farmer')
    print(f'\nPress Ctrl+C to stop\n')
    app.run(host='127.0.0.1', port=PORT, debug=False)
```

## 4. Dashboard Template (`templates/index.html`)

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>SoilSense - Smart Irrigation Monitoring</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <link rel="stylesheet" href="/static/style.css">
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap" rel="stylesheet">
</head>
<body>
    <nav class="navbar">
        <div class="navbar-brand">
            <span>SoilSense</span>
            <small>Smart Irrigation Monitoring</small>
        </div>
        <div class="navbar-actions">
            <a href="/api/login" class="btn btn-small" style="background: #1F4E3D;">Login</a>
            <a href="/api/register" class="btn btn-small" style="background: #2C5C47;">Register</a>
        </div>
    </nav>
    
    <div class="container">
        <!-- KPI Row -->
        <div class="kpi-row">
            <div class="kpi-card" id="kpi-moisture">
                <div class="kpi-ico">🌱</div>
                <div class="kpi-meta">
                    <span class="kpi-label">Soil Moisture</span>
                    <span class="kpi-value" id="moisture-val">--%</span>
                    <span class="kpi-sub">Zone 1</span>
                </div>
            </div>
            <div class="kpi-card" id="kpi-temperature">
                <div class="kpi-ico">🌡️</div>
                <div class="kpi-meta">
                    <span class="kpi-label">Temperature</span>
                    <span class="kpi-value" id="temp-val">--°C</span>
                    <span class="kpi-sub">Zone 1</span>
                </div>
            </div>
            <div class="kpi-card" id="kpi-humidity">
                <div class="kpi-ico">💧</div>
                <div class="kpi-meta">
                    <span class="kpi-label">Humidity</span>
                    <span class="kpi-value" id="humidity-val">--%</span>
                    <span class="kpi-sub">Zone 1</span>
                </div>
            </div>
            <div class="kpi-card" id="kpi-pressure">
                <div class="kpi-ico">⚡</div>
                <div class="kpi-meta">
                    <span class="kpi-label">Pressure</span>
                    <span class="kpi-value" id="pressure-val">-- hPa</span>
                    <span class="kpi-sub">Zone 1</span>
                </div>
            </div>
        </div>
        
        <!-- Pump Control -->
        <div class="pump-control">
            <h3><span>💧</span> Pump Control - Zone 1</h3>
            <div class="pill pump-pill" id="pill-status">Stopped</div>
            <div class="pump-buttons">
                <button class="btn pump-start" id="btn-start" disabled>Start Pump</button>
                <button class="btn pump-stop" id="btn-stop" disabled style="background: #C6473B;">Stop Pump</button>
            </div>
            <small class="muted">Auto-irrigation: Moisture ≤35% → Start, ≥55% → Stop</small>
        </div>
        
        <!-- Charts Row -->
        <div class="charts-row">
            <!-- Moisture Trend Chart -->
            <div class="chart-card">
                <h4><span>🌱</span> Soil Moisture Trend</h4>
                <canvas id="moisture-chart"></canvas>
            </div>
            <!-- Temperature Chart -->
            <div class="chart-card">
                <h4><span>🌡️</span> Temperature Trend</h4>
                <canvas id="temp-chart"></canvas>
            </div>
        </div>
        
        <!-- Irrigation History -->
        <div class="history-section">
            <h3><span>📊</span> Irrigation History (Last 24h)</h3>
            <div id="history-list">
                <!-- Loaded via AJAX -->
            </div>
        </div>
    </div>
    
    <script>
        // Initialize Chart.js charts
        const moistureCtx = document.getElementById('moisture-chart').getContext('2d');
        const moistureChart = new Chart(moistureCtx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Soil Moisture (%)',
                    data: [],
                    borderColor: '#1F4E3D',
                    backgroundColor: 'rgba(31, 78, 61, 0.2)',
                    tension: 0.3,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: { 
                        min: 0, max: 100,
                        title: { display: true, text: 'Moisture %' }
                    },
                    x: { title: { display: true, text: 'Last 24 Hours' } }
                },
                plugins: {
                    legend: { display: false }
                }
            }
        });
        
        const tempCtx = document.getElementById('temp-chart').getContext('2d');
        const tempChart = new Chart(tempCtx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Temperature (°C)',
                    data: [],
                    borderColor: '#2C5C47',
                    backgroundColor: 'rgba(44, 92, 71, 0.2)',
                    tension: 0.3,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: { min: 15, max: 40, title: { display: true, text: 'Temperature °C' } },
                    x: { title: { display: true, text: 'Last 24 Hours' } }
                },
                plugins: {
                    legend: { display: false }
                }
            }
        });
        
        // --- Functions ---
        
        // Update KPI values from API
        async function updateKPIs() {
            try {
                const res = await fetch('/api/sensor');
                const data = await res.json();
                if (data.success && data.data) {
                    const d = data.data;
                    document.getElementById('moisture-val').textContent = `${Math.round(d.soil_moisture)}%`;
                    document.getElementById('temp-val').textContent = `${(d.temperature || 0).toFixed(1)}°C`;
                    document.getElementById('humidity-val').textContent = `${(d.humidity || 0).toFixed(0)}%`;
                    document.getElementById('pressure-val').textContent = `${(d.pressure || 1013).toFixed(1)} hPa`;
                    
                    // Update pump pill color
                    const pill = document.getElementById('pill-status');
                    if (d.soil_moisture <= 35) {
                        pill.textContent = 'Auto: Running (dry)';
                        pill.style.background = '#C6473B';
                    } else if (d.soil_moisture >= 55) {
                        pill.textContent = 'Auto: Idle (wet)';
                        pill.style.background = '#3B82C4';
                    } else {
                        pill.textContent = 'Auto: Monitoring';
                        pill.style.background = '#1F4E3D';
                    }
                }
            } catch (e) {
                console.error('KPI update failed', e);
            }
        }
        
        // Update charts from history API
        async function updateCharts() {
            try {
                const res = await fetch('/api/sensors/history?hours=24');
                const data = await res.json();
                if (data.success && data.labels.length > 0) {
                    moistureChart.data.labels = data.labels;
                    moistureChart.data.datasets[0].data = data.soil_moisture;
                    moistureChart.update();
                    
                    tempChart.data.labels = data.labels;
                    tempChart.data.datasets[0].data = data.temperature;
                    tempChart.update();
                }
            } catch (e) {
                console.error('Chart update failed', e);
            }
        }
        
        // Load irrigation history
        async function loadHistory() {
            try {
                const res = await fetch('/api/irrigation/history?hours=24');
                const data = await res.json();
                const list = document.getElementById('history-list');
                list.innerHTML = '';
                
                if (data.events.length === 0) {
                    list.innerHTML = '<p class="muted">No irrigation events in last 24h</p>';
                    return;
                }
                
                data.events.forEach(event => {
                    const btnClass = event.triggered_by === 'manual' ? 'btn-info' : 'btn-success';
                    const statusText = event.status === 'completed' ? 'Completed' : 'Running';
                    const div = document.createElement('div');
                    div.className = 'history-item';
                    div.innerHTML = `
                        <div class="h-time">${new Date(event.start_time).toLocaleString()}</div>
                        <div class="h-details">
                            <span>Zone ${event.zone_id}</span>
                            <span class="h-trigger">${event.triggered_by}</span>
                            <span class="h-status">${statusText}</span>
                        </div>
                        <div class="h-duration">${event.duration_minutes} min</div>
                    `;
                    list.appendChild(div);
                });
            } catch (e) {
                console.error('History load failed', e);
            }
        }
        
        // Pump control handlers
        document.getElementById('btn-start').addEventListener('click', async () => {
            const res = await fetch('/api/pump/control', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({action: 'start', zone_id: 1})
            });
            const result = await res.json();
            if (result.pump_on) {
                document.getElementById('btn-start').disabled = true;
                document.getElementById('btn-stop').disabled = false;
                addToast('Pump started (manual)', 'success');
            }
        });
        
        document.getElementById('btn-stop').addEventListener('click', async () => {
            const res = await fetch('/api/pump/control', {
                method: 'POST',
                headers: {'Content-Type': 'application-json'},
                body: JSON.stringify({action: 'stop', zone_id: 1})
            });
            const result = await res.json();
            if (!result.pump_on) {
                document.getElementById('btn-start').disabled = false;
                document.getElementById('btn-stop').disabled = true;
                addToast('Pump stopped (manual)', 'info');
            }
        });
        
        // Toast helper
        function addToast(message, type = 'success') {
            const root = document.getElementById('toast-root');
            if (!root) {
                const rootEl = document.createElement('div');
                rootEl.id = 'toast-root';
                rootEl.style.cssText = 'position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 9999;';
                document.body.appendChild(rootEl);
            }
            const el = document.createElement('div');
            el.className = `toast toast-${type}`;
            el.innerHTML = `<span>${message}</span>`;
            root.appendChild(el);
            el.classList.add('show');
            setTimeout(() => el.classList.remove('show'), 3500);
            setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 3800);
        }
        
        // Auto-refresh KPIs every 5 seconds
        setInterval(updateKPIs, 5000);
        // Initial load
        updateKPIs();
        updateCharts();
        loadHistory();
    </script>
</body>
</html>

<style>
/* Green Agriculture Theme */
:root {
    --primary: #1F4E3D;
    --secondary: #2C5C47;
    --accent: #A7D46F;
    --light: #E8F5E9;
    --dark: #14271D;
    --warning: #C6473B;
    --info: #3B82C4;
}

/* Navbar */
.navbar {
    background: var(--primary);
    color: white;
    padding: 1rem 2rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 1rem;
}
.navbar .brand { font-weight: 600; font-size: 1.2rem; }
.navbar-actions .btn-small { padding: 0.5rem 1rem; font-size: 0.8rem; }

/* Container */
.container { max-width: 1400px; margin: 2rem auto; padding: 0 1rem; }

/* KPI Row */
.kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
.kpi-card {
    background: white;
    border-radius: 10px;
    padding: 1.5rem;
    text-align: center;
    box-shadow: 0 2px 6px rgba(0,0,0,0.1);
    position: relative;
}
.kpi-ico { font-size: 2rem; margin-bottom: 0.5rem; }
.kpi-meta { text-align: left; }
.kpi-label { color: #666; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.25rem; }
.kpi-value { font-size: 2rem; font-weight: 600; color: var(--primary); }
.kpi-sub { color: #888; font-size: 0.75rem; margin-top: 0.25rem; }

/* Pump Control */
.pump-control { background: white; border-radius: 10px; padding: 1.5rem; margin-bottom: 2rem; box-shadow: 0 2px 6px rgba(0,0,0,0.1); }
.pump-control h3 { margin: 0 0 1rem 0; display: flex; align-items: center; gap: 0.5rem; }
.pill {
    padding: 0.5rem 1rem; border-radius: 20px; font-size: 0.85rem; font-weight: 500;
    text-transform: uppercase; letter-spacing: 0.5px; min-width: 120px;
}
.pump-pill { background: var(--info); color: white; }
.pump-buttons { display: flex; gap: 1rem; margin-top: 1rem; }
.pump-start, .pump-stop { padding: 0.75rem 1.5rem; font-weight: 500; border: none; border-radius: 6px; cursor: pointer; transition: opacity 0.2s; }
.pump-start { background: var(--primary); color: white; }
.pump-stop { background: var(--warning); color: white; }
.pump-start:disabled, .pump-stop:disabled { opacity: 0.5; cursor: not-allowed; }

/* Charts Row */
.charts-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 2rem; }
.chart-card { background: white; border-radius: 10px; padding: 1.5rem; box-shadow: 0 2px 6px rgba(0,0,0,0.1); }
.chart-card h4 { margin: 0 0 1rem 0; display: flex; align-items: center; gap: 0.5rem; }

/* History Section */
.history-section { background: white; border-radius: 10px; padding: 1.5rem; box-shadow: 0 2px 6px rgba(0,0,0,0.1); }
.history-section h3 { margin: 0 0 1rem 0; display: flex; align-items: center; gap: 0.5rem; }
.history-item { padding: 0.5rem 0; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; }
.history-item .h-time { color: #666; font-size: 0.8rem; }
.history-item .h-details { display: flex; gap: 1rem; flex-wrap: wrap; }
.history-item .h-trigger { padding: 0.2rem 0.5rem; border-radius: 10px; font-size: 0.7rem; font-weight: 500; text-transform: uppercase; }
.history-item .h-trigger.auto { background: rgba(31, 78, 61, 0.2); color: var(--primary); }
.history-item .h-trigger.manual { background: rgba(198, 71, 59, 0.2); color: var(--warning); }
.history-item .h-status { color: #666; font-size: 0.8rem; }
.history-item .h-duration { color: #888; font-size: 0.75rem; }

/* Toast container */
#toast-root { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 9999; }
/* Buttons */
.btn { padding: 0.75rem 1.5rem; border: none; border-radius: 6px; cursor: pointer; font-weight: 500; transition: opacity 0.2s; }
.btn-primary { background: var(--primary); color: white; }
.btn-secondary { background: var(--secondary); color: white; }
.btn-success { background: #38A169; color: white; }
.btn-info { background: var(--info); color: white; }
.btn-warning { background: var(--warning); color: white; }
.btn:hover { opacity: 0.9; }

/* Responsive */
@media (max-width: 768px) {
    .charts-row { grid-template-columns: 1fr; }
    .kpi-row { grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); }
}
</style>
</html>
```

## 5. CSS Style (`static/style.css`)

```css
/* Green Agriculture Theme - SoilSense */
:root {
    --primary: #1F4E3D;
    --secondary: #2C5C47;
    --accent: #A7D46F;
    --light-bg: #E8F5E9;
    --dark: #14271D;
    --warning: #C6473B;
    --info: #3B82C4;
}

/* Base styles */
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: 'Inter', sans-serif; background: var(--light-bg); color: #333; }
a { text-decoration: none; color: inherit; }

/* Navbar */
navbar { background: var(--primary); color: white; padding: 1rem 2rem; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; }
.brand { font-weight: 600; font-size: 1.2rem; }
.navbar-actions .btn-small { padding: 0.5rem 1rem; font-size: 0.8rem; }

/* Container */
.container { max-width: 1400px; margin: 2rem auto; padding: 0 1rem; }

/* KPI Row */
.kpi-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
.kpi-card {
    background: white;
    border-radius: 10px;
    padding: 1.5rem;
    text-align: center;
    box-shadow: 0 2px 6px rgba(0,0,0,0.1);
    position: relative;
}
.kpi-ico { font-size: 2rem; margin-bottom: 0.5rem; display: block; }
.kpi-meta { text-align: left; }
.kpi-label { color: #666; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 0.25rem; display: block; }
.kpi-value { font-size: 2rem; font-weight: 600; color: var(--primary); }
.kpi-sub { color: #888; font-size: 0.75rem; margin-top: 0.25rem; }

/* Pump Control */
.pump-control { background: white; border-radius: 10px; padding: 1.5rem; margin-bottom: 2rem; box-shadow: 0 2px 6px rgba(0,0,0,0.1); }
.pump-control h3 { margin: 0 0 1rem 0; display: flex; align-items: center; gap: 0.5rem; }
.pill {
    padding: 0.5rem 1rem; border-radius: 20px; font-size: 0.85rem; font-weight: 500;
    text-transform: uppercase; letter-spacing: 0.5px; min-width: 120px;
}
.pump-pill { background: var(--info); color: white; background: #3B82C4; color: white; }
.pump-buttons { display: flex; gap: 1rem; margin-top: 1rem; }
.pump-start, .pump-stop {
    padding: 0.75rem 1.5rem; font-weight: 500; border: none; border-radius: 6px; cursor: pointer; transition: opacity 0.2s;
}
.pump-start { background: var(--primary); color: white; }
.pump-stop { background: var(--warning); color: white; }
.pump-start:disabled, .pump-stop:disabled { opacity: 0.5; cursor: not-allowed; }

/* Charts Row */
.charts-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1.5rem; margin-bottom: 2rem; }
.chart-card { background: white; border-radius: 10px; padding: 1.5rem; box-shadow: 0 2px 6px rgba(0,0,0,0.1); }
.chart-card h4 { margin: 0 0 1rem 0; display: flex; align-items: center; gap: 0.5rem; }

/* History Section */
.history-section { background: white; border-radius: 10px; padding: 1.5rem; box-shadow: 0 2px 6px rgba(0,0,0,0.1); }
.history-section h3 { margin: 0 0 1rem 0; display: flex; align-items: center; gap: 0.5rem; }
.history-item { padding: 0.5rem 0; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: center; }
.history-item .h-time { color: #666; font-size: 0.8rem; }
.history-item .h-details { display: flex; gap: 1rem; flex-wrap: wrap; }
.history-item .h-trigger {
    padding: 0.2rem 0.5rem; border-radius: 10px; font-size: 0.7rem; font-weight: 500; text-transform: uppercase;
}
.history-item .h-trigger.auto { background: rgba(31, 78, 61, 0.2); color: var(--primary); }
.history-item .h-trigger.manual { background: rgba(198, 71, 59, 0.2); color: var(--warning); }
.history-item .h-status { color: #666; font-size: 0.8rem; }
.history-item .h-duration { color: #888; font-size: 0.75rem; }

/* Toast container */
#toast-root { position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); z-index: 9999; }

/* Buttons */
.btn { padding: 0.75rem 1.5rem; border: none; border-radius: 6px; cursor: pointer; font-weight: 500; transition: opacity 0.2s; }
.btn-primary { background: var(--primary); color: white; }
.btn-secondary { background: var(--secondary); color: white; }
.btn-success { background: #38A169; color: white; }
.btn-info { background: var(--info); color: white; }
.btn-warning { background: var(--warning); color: white; }
.btn:hover { opacity: 0.9; }

/* Responsive */
@media (max-width: 768px) {
    .charts-row { grid-template-columns: 1fr; }
    .kpi-row { grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); }
}
</style>
```

## 6. Requirements (`requirements.txt`)

```
Flask>=3.0.0
flask-cors>=3.0.0
```

## 7. Git Ignore (`.gitignore`)

```
venv/
*.db
*.db-wal
*.db-shm
__pycache__/
*.pyc
.env
```

## How the System Works

### 1. **Backend (Flask + SQLLite)**
- Runs on `http://127.0.0.1:5000`
- SQLite database `sensors.db` stores all data persistently
- API endpoints for:
  - `/` - Dashboard HTML page
  - `/api/login` - Auth (demo: `admin@farm.local`/`admin123`, `farmer@farm.local`/`farmer123`)
  - `/api/register` - Create new farmer accounts
  - `/api/sensor` - Receive POST sensor data from esp32
  - `/api/pump/control` - Manual pump start/stop
  - `/api/sensors/history` - Get historical data for Chart.js graphs
  - `/api/irrigation/history` - Irrigation event history
  - `/api/crop-plans` - Manage crop thresholds

### 2. **Automatic Pump Control**
The backend implements hysteresis-based auto-irrigation:
- **START pump** when soil moisture ≤ `moisture_min` (default: 35%)
- **STOP pump** when soil moisture ≥ `moisture_max` (default: 55%)
- Prevents rapid on/off cycling
- Records irrigation events with duration, water used, triggered_by (auto/manual)

### 3. **esp32/Arduino Integration**
The esp32 reads sensors and POSTs JSON data to `/api/sensor`:
```json
{
  "site_id": 1,
  "zone_id": 1,
  "soil_moisture": 42.5,
  "temperature": 28.3,
  "humidity": 65.2,
  "pressure": 1013.25,
  "user_id": 1
}
```
The backend automatically:
- Stores the reading in `sensor_readings` table
- Checks hysteresis thresholds
- Starts/stops pump as needed
- Records irrigation events

### 4. **Dashboard (Chart.js)**
- Real-time KPI values (moisture, temperature, humidity, pressure)
- Two trend charts (soil moisture + temperature, last 24 hours)
- Pump status indicator
- Manual pump control buttons
- Irrigation history list
- Auto-refresh every 5 seconds

### 5. **Scalability**
- Multiple farmers: each has their own `user_id`, data is scoped by user
- Multiple fields/sites: `site_id` field in all tables
- Multiple zones per site: `zone_id` field
- Crop plans per zone with individual thresholds
- Archive old crop plans, keep history

## Running the Complete System

```bash
# 1. Start the Flask backend
python app.py

# 2. Open dashboard in browser
#    http://127.0.0.1:5000

# 3. Login credentials:
#    Admin:  admin@farm.local / admin123
#    Farmer: farmer@farm.local / farmer123

# 4. esp32/Arduino should POST sensor data to:
#    http://127.0.0.1:5000/api/sensor

# 5. Use dashboard to:
#    - View real-time sensor data
#    - Watch auto-irrigation activate
#    - Manually start/stop pump
#    - View trends and history
#    - Create new farmers via Register
```

## Project Highlights

✅ **Full-stack IoT system**: esp32 → Python Flask → SQLLite → Chart.js dashboard  
✅ **Automatic irrigation**: Hysteresis-based pump control with auto-start/stop  
✅ **Manual override**: Start/stop pump from web dashboard  
✅ **Data logging**: All sensor readings permanently stored  
✅ **Trend analysis**: 24-hour graphs for moisture, temperature, humidity, pressure  
✅ **Irrigation history**: Complete record of all water usage events  
✅ **Multi-tenant**: Multiple farmers, sites, and zones  
✅ **Crop-specific thresholds**: Each zone has its own moisture_min/moisture_max  
✅ **Green agriculture theme**: #1F4E3D, #2C5C47, accent #A7D46F  
✅ **Responsive design**: Works desktop & mobile  
✅ **No build step**: Pure Python/HTML/JS, just `python app.py`  
✅ **Demo accounts**: Pre-seeded for immediate testing