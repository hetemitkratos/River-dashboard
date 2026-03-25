-- ============================================================
-- Smart Water Quality Monitoring System
-- TimescaleDB Initialization Script
-- ============================================================

-- Enable TimescaleDB extension
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- ============================================================
-- 1. Sensors Metadata
-- ============================================================
CREATE TABLE IF NOT EXISTS sensors_metadata (
    id              SERIAL PRIMARY KEY,
    sensor_id       VARCHAR(64) UNIQUE NOT NULL,
    river_basin     VARCHAR(128) NOT NULL,
    location_name   VARCHAR(256),
    latitude        DOUBLE PRECISION NOT NULL,
    longitude       DOUBLE PRECISION NOT NULL,
    installation_date TIMESTAMPTZ DEFAULT NOW(),
    status          VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'maintenance')),
    last_seen       TIMESTAMPTZ,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- Seed sensor metadata for Indian river basins
INSERT INTO sensors_metadata (sensor_id, river_basin, location_name, latitude, longitude) VALUES
    ('ganga_node_01',    'Ganga',    'Varanasi Dashashwamedh Ghat',  25.3109, 83.0107),
    ('ganga_node_02',    'Ganga',    'Haridwar Har Ki Pauri',        29.9457, 78.1642),
    ('yamuna_node_01',   'Yamuna',   'Delhi Wazirabad Barrage',      28.7041, 77.2280),
    ('yamuna_node_02',   'Yamuna',   'Agra Taj Mahal Stretch',       27.1751, 78.0421),
    ('godavari_node_01', 'Godavari', 'Nashik Ramkund',               20.0063, 73.7900),
    ('godavari_node_02', 'Godavari', 'Rajahmundry Pushkar Ghat',     17.0005, 81.8040)
ON CONFLICT (sensor_id) DO NOTHING;

-- ============================================================
-- 2. Water Quality Readings (Hypertable)
-- ============================================================
CREATE TABLE IF NOT EXISTS water_quality (
    time                TIMESTAMPTZ NOT NULL,
    sensor_id           VARCHAR(64) NOT NULL,
    ph                  DOUBLE PRECISION,
    turbidity           DOUBLE PRECISION,
    dissolved_oxygen    DOUBLE PRECISION,
    bod                 DOUBLE PRECISION,
    temperature         DOUBLE PRECISION,
    season              VARCHAR(20) DEFAULT 'pre_monsoon',
    compliance_status   VARCHAR(20) DEFAULT 'SAFE',
    bis_status          VARCHAR(20),
    cpcb_class          VARCHAR(10),
    is_anomaly          BOOLEAN DEFAULT FALSE,
    UNIQUE (sensor_id, time)
);

-- Convert to hypertable (7-day chunks for efficient querying)
SELECT create_hypertable('water_quality', 'time',
    chunk_time_interval => INTERVAL '7 days',
    if_not_exists => TRUE
);

-- Index for fast sensor + time range queries
CREATE INDEX IF NOT EXISTS idx_wq_sensor_time ON water_quality (sensor_id, time DESC);
CREATE INDEX IF NOT EXISTS idx_wq_compliance ON water_quality (compliance_status, time DESC);
CREATE INDEX IF NOT EXISTS idx_wq_anomaly ON water_quality (is_anomaly, time DESC) WHERE is_anomaly = TRUE;

-- ============================================================
-- 3. Alerts
-- ============================================================
CREATE TABLE IF NOT EXISTS alerts (
    id              SERIAL,
    time            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sensor_id       VARCHAR(64) NOT NULL,
    alert_type      VARCHAR(64) NOT NULL,
    severity        VARCHAR(20) NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'CRITICAL')),
    parameter       VARCHAR(64),
    value           DOUBLE PRECISION,
    threshold       DOUBLE PRECISION,
    message         TEXT,
    dedup_key       VARCHAR(256),
    acknowledged    BOOLEAN DEFAULT FALSE,
    created_at      TIMESTAMPTZ DEFAULT NOW()
);

SELECT create_hypertable('alerts', 'time',
    chunk_time_interval => INTERVAL '7 days',
    if_not_exists => TRUE
);

CREATE INDEX IF NOT EXISTS idx_alerts_sensor ON alerts (sensor_id, time DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts (severity, time DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_dedup ON alerts (dedup_key, time DESC);

-- ============================================================
-- 4. Compliance Logs
-- ============================================================
CREATE TABLE IF NOT EXISTS compliance_logs (
    id              SERIAL,
    time            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    sensor_id       VARCHAR(64) NOT NULL,
    standard        VARCHAR(20) NOT NULL,
    classification  VARCHAR(20) NOT NULL,
    ph              DOUBLE PRECISION,
    turbidity       DOUBLE PRECISION,
    dissolved_oxygen DOUBLE PRECISION,
    bod             DOUBLE PRECISION,
    details         JSONB
);

SELECT create_hypertable('compliance_logs', 'time',
    chunk_time_interval => INTERVAL '7 days',
    if_not_exists => TRUE
);

CREATE INDEX IF NOT EXISTS idx_compliance_sensor ON compliance_logs (sensor_id, time DESC);

-- ============================================================
-- 5. Continuous Aggregates — Hourly Rollups
-- ============================================================
CREATE MATERIALIZED VIEW IF NOT EXISTS wq_hourly
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 hour', time) AS bucket,
    sensor_id,
    AVG(ph) AS avg_ph,
    MIN(ph) AS min_ph,
    MAX(ph) AS max_ph,
    AVG(turbidity) AS avg_turbidity,
    MIN(turbidity) AS min_turbidity,
    MAX(turbidity) AS max_turbidity,
    AVG(dissolved_oxygen) AS avg_do,
    MIN(dissolved_oxygen) AS min_do,
    MAX(dissolved_oxygen) AS max_do,
    AVG(bod) AS avg_bod,
    COUNT(*) AS sample_count
FROM water_quality
GROUP BY bucket, sensor_id
WITH NO DATA;

-- Refresh policy: refresh hourly aggregates every 30 minutes
SELECT add_continuous_aggregate_policy('wq_hourly',
    start_offset    => INTERVAL '3 hours',
    end_offset      => INTERVAL '1 hour',
    schedule_interval => INTERVAL '30 minutes',
    if_not_exists   => TRUE
);

-- ============================================================
-- 6. Continuous Aggregates — Daily Rollups
-- ============================================================
CREATE MATERIALIZED VIEW IF NOT EXISTS wq_daily
WITH (timescaledb.continuous) AS
SELECT
    time_bucket('1 day', time) AS bucket,
    sensor_id,
    AVG(ph) AS avg_ph,
    MIN(ph) AS min_ph,
    MAX(ph) AS max_ph,
    AVG(turbidity) AS avg_turbidity,
    MAX(turbidity) AS max_turbidity,
    AVG(dissolved_oxygen) AS avg_do,
    MIN(dissolved_oxygen) AS min_do,
    AVG(bod) AS avg_bod,
    COUNT(*) AS sample_count,
    COUNT(*) FILTER (WHERE compliance_status = 'CRITICAL') AS critical_count,
    COUNT(*) FILTER (WHERE is_anomaly = TRUE) AS anomaly_count
FROM water_quality
GROUP BY bucket, sensor_id
WITH NO DATA;

SELECT add_continuous_aggregate_policy('wq_daily',
    start_offset    => INTERVAL '3 days',
    end_offset      => INTERVAL '1 day',
    schedule_interval => INTERVAL '1 hour',
    if_not_exists   => TRUE
);

-- ============================================================
-- 7. Data Retention Policy (optional, keep 90 days raw)
-- ============================================================
SELECT add_retention_policy('water_quality', INTERVAL '90 days', if_not_exists => TRUE);
SELECT add_retention_policy('alerts', INTERVAL '90 days', if_not_exists => TRUE);
