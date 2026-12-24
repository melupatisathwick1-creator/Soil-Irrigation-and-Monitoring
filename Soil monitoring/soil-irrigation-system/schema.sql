-- Soil Irrigation System Database Schema
-- SQLite-compatible

-- 1. Users / Farmers (auth)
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

-- 2. Sensor readings (from esp32/Arduino)
CREATE TABLE IF NOT EXISTS sensor_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    site_id INTEGER DEFAULT 1,
    zone_id INTEGER DEFAULT 1,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    soil_moisture REAL,
    temperature REAL,
    humidity REAL,
    pressure REAL,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- 3. Pump state (current on/off + timing)
CREATE TABLE IF NOT EXISTS pump_state (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER DEFAULT 1,
    zone_id INTEGER DEFAULT 1,
    pump_on BOOLEAN DEFAULT 0,
    start_time DATETIME,
    end_time DATETIME,
    duration_minutes INTEGER DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- 4. Irrigation events (history)
CREATE TABLE IF NOT EXISTS irrigation_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    site_id INTEGER DEFAULT 1,
    zone_id INTEGER DEFAULT 1,
    start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
    end_time DATETIME,
    duration_minutes INTEGER,
    water_used_liters REAL DEFAULT 0,
    triggered_by TEXT DEFAULT 'auto' CHECK (triggered_by IN ('auto', 'manual')),
    status TEXT DEFAULT 'completed' CHECK (status IN ('running', 'completed', 'stopped')),
    FOREIGN KEY (user_id) REFERENCES users(user_id)
);

-- 5. Crop plans (per zone thresholds)
CREATE TABLE IF NOT EXISTS crop_plans (
    crop_plan_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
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

-- 6. System metadata
CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT
);

-- Insert default admin user (password: admin123, sha256 hashed)
INSERT OR IGNORE INTO users (name, email, phone, role, status, preferred_contact) VALUES 
    ('Admin', 'admin@farm.local', '+91 98430 11223', 'admin', 'active', 'Email');

INSERT OR IGNORE INTO meta (key, value) VALUES ('seed_version', '1');