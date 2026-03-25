# 💧 Smart Water Quality Monitoring System

**Real-time, intelligent dashboard for monitoring water quality across Indian river basins.**

Built with IoT telemetry simulation, machine learning anomaly detection, and regulatory compliance evaluation against Indian standards (BIS IS 10500:2012 & CPCB).

![Dashboard Preview](https://img.shields.io/badge/Status-Live-00c853?style=for-the-badge) ![Node.js](https://img.shields.io/badge/Node.js-20-339933?style=for-the-badge&logo=nodedotjs) ![Next.js](https://img.shields.io/badge/Next.js-14-000?style=for-the-badge&logo=nextdotjs) ![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)

---

## 📋 Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Data Pipeline](#data-pipeline)
- [Quick Start](#quick-start)
- [Project Structure](#project-structure)
- [Backend — Ingestion API](#backend--ingestion-api)
- [Frontend — Dashboard](#frontend--dashboard)
- [Compliance Engine](#compliance-engine)
- [Anomaly Detection](#anomaly-detection)
- [Synthetic Data Generator](#synthetic-data-generator)
- [API Reference](#api-reference)
- [Configuration](#configuration)
- [Docker Deployment](#docker-deployment)

---

## Overview

India's rivers face severe quality fluctuations from monsoon runoff, industrial discharge, and agricultural pollution. This system provides a **real-time monitoring platform** that:

- **Simulates** realistic sensor telemetry using an AR(1) autoregressive model
- **Ingests** data via MQTT protocol with JSON schema validation
- **Evaluates** every reading against BIS & CPCB regulatory standards
- **Detects** statistical anomalies using Z-score analysis
- **Adjusts** alert thresholds dynamically based on the current season
- **Visualizes** everything on a premium dark-mode dashboard with live charts and maps

### Monitored Rivers (6 Sensors)

| Sensor ID | River | Location |
|:---|:---|:---|
| `ganga_node_01` | Ganga | Varanasi — Dashashwamedh Ghat |
| `ganga_node_02` | Ganga | Haridwar — Har Ki Pauri |
| `yamuna_node_01` | Yamuna | Delhi — Wazirabad Barrage |
| `yamuna_node_02` | Yamuna | Agra — Taj Mahal Stretch |
| `godavari_node_01` | Godavari | Nashik — Ramkund |
| `godavari_node_02` | Godavari | Rajahmundry — Pushkar Ghat |

---

## Architecture

The system runs as **two processes** in local dev mode (no Docker required):

```
┌─────────────────────────────────────────────────────────────────┐
│                    Process 1: Ingestion API                      │
│                                                                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────┐   │
│  │  Embedded     │◄──│  AR(1) Data   │    │  REST API        │   │
│  │  MQTT Broker  │    │  Generator    │    │  :3001           │   │
│  │  (aedes)      │    │  (6 sensors)  │    │                  │   │
│  │  :1883        │    │  every 5s     │    │  GET /sensors    │   │
│  └──────┬───────┘    └──────────────┘    │  GET /water-quality│  │
│         │ subscribe                      │  GET /alerts       │   │
│         ▼                                │  GET /sensor-health│   │
│  ┌──────────────────────────────────┐    │  GET /compliance   │   │
│  │         Processing Pipeline       │    └────────┬─────────┘   │
│  │                                   │             │              │
│  │  Validate (Ajv + Range Checks)    │    ┌────────┴─────────┐   │
│  │       ▼                           │    │  WebSocket        │   │
│  │  Season Engine (monsoon detect)   │    │  :3001/ws         │   │
│  │       ▼                           │    │  Broadcasts:      │   │
│  │  Compliance (BIS + CPCB)          │    │  - readings       │   │
│  │       ▼                           │    │  - alerts         │   │
│  │  Anomaly Detection (Z-score)      │    │  - sensor_offline │   │
│  │       ▼                           │    └──────────────────┘   │
│  │  In-Memory Store (10K readings)   │                           │
│  │       ▼                           │                           │
│  │  Alert Dedup (10-min cooldown)    │                           │
│  │       ▼                           │                           │
│  │  WebSocket Broadcast              │                           │
│  └──────────────────────────────────┘                            │
└─────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────┐
│                   Process 2: Dashboard (Next.js)                 │
│                                                                  │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────────────┐   │
│  │ KPI Cards │ │ ECharts  │ │ Leaflet  │ │ Compliance Gauge │   │
│  │ (animated)│ │ (pH/Turb │ │ Map (6   │ │ (BIS/CPCB grid)  │   │
│  │           │ │ /DO/Anom)│ │ sensors) │ │                  │   │
│  └──────────┘ └──────────┘ └──────────┘ └──────────────────┘   │
│  ┌──────────────────┐  ┌───────────────────────────────────┐    │
│  │ Sensor Table      │  │ Live Alerts Panel (WebSocket)     │    │
│  │ (health + values) │  │ (compliance + ML anomaly alerts)  │    │
│  └──────────────────┘  └───────────────────────────────────┘    │
│                                                                  │
│  Polls REST API every 10s + WebSocket for instant updates        │
│  http://localhost:3002                                            │
└─────────────────────────────────────────────────────────────────┘
```

---

## Data Pipeline

Every 5 seconds, for each of the 6 sensors:

```
1. GENERATE   →  AR(1) model creates pH, turbidity, DO, BOD, temperature
2. PUBLISH    →  JSON payload sent to MQTT topic: telemetry/india/{river}/{sensor_id}
3. VALIDATE   →  Ajv schema check + physical range validation (pH 0-14, turbidity 0-2000, etc.)
4. SEASON     →  Detect current season (Jun-Sep = monsoon, rest = pre-monsoon)
5. COMPLIANCE →  Evaluate against BIS IS 10500 + CPCB (with seasonal dynamic thresholds)
6. ANOMALY    →  Z-score detection: flag if any param > 2.5σ from seasonal mean
7. STORE      →  Save to in-memory store (ON CONFLICT skip for MQTT QoS dedup)
8. ALERT      →  If non-SAFE: check dedup (10-min cooldown) → store alert
9. BROADCAST  →  Push reading + any alerts via WebSocket to dashboard
```

---

## Quick Start

### Prerequisites

- **Node.js** ≥ 18 (with npm)
- No Docker, no database, no Redis required

### Launch

**Terminal 1 — Start the backend (API + MQTT + data generator):**
```bash
cd ingestion-api
npm install
node src/index.js
```

You should see:
```
═══════════════════════════════════════════════════════════
  Smart Water Quality Monitoring — Local Dev Mode
═══════════════════════════════════════════════════════════
  ✅ API Server:    http://localhost:3001/api
  ✅ WebSocket:     ws://localhost:3001/ws
  ✅ MQTT Broker:   mqtt://localhost:1883
  ✅ Data Generator: 6 sensors × 5s intervals
```

**Terminal 2 — Start the dashboard:**
```bash
cd dashboard
npm install
npx next dev -p 3002
```

**Open http://localhost:3002** in your browser.

---

## Project Structure

```
River_dashboard/
├── README.md
├── docker-compose.yml          # Docker deployment (optional)
├── .env                        # Environment variables
│
├── db/
│   └── init.sql                # TimescaleDB schema (for Docker mode)
│
├── mosquitto/
│   └── mosquitto.conf          # Mosquitto config (for Docker mode)
│
├── data-generator/             # Python AR(1) generator (for Docker mode)
│   ├── Dockerfile
│   ├── requirements.txt
│   └── generator.py
│
├── ingestion-api/              # ★ Main Backend Service
│   ├── Dockerfile
│   ├── package.json
│   └── src/
│       ├── index.js            # Server entry: MQTT broker + API + generator
│       ├── db.js               # In-memory data store (replaces TimescaleDB)
│       ├── validation.js       # Ajv schema + range/sanity checks
│       ├── compliance.js       # BIS IS 10500 + CPCB rules engine
│       ├── season.js           # Season detection + dynamic thresholds
│       ├── anomaly.js          # Z-score anomaly detection
│       ├── alertDedup.js       # In-memory alert deduplication
│       ├── sensorHealth.js     # Sensor online/offline tracking
│       ├── dataGenerator.js    # AR(1) data generator (JS port)
│       ├── ws.js               # WebSocket broadcast
│       └── routes/
│           ├── sensors.js      # GET /api/sensors
│           ├── waterQuality.js # GET /api/water-quality
│           └── alerts.js       # GET /api/alerts
│
├── ml-service/                 # Python ML service (for Docker mode)
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py             # FastAPI + MQTT anomaly subscriber
│       ├── anomaly.py          # Isolation Forest model
│       └── weather.py          # Open-Meteo + Redis caching
│
└── dashboard/                  # ★ Next.js Frontend
    ├── Dockerfile
    ├── package.json
    ├── next.config.js
    └── src/
        ├── app/
        │   ├── layout.js       # Root layout + meta tags
        │   ├── page.js         # Main dashboard page
        │   └── globals.css     # Design system (dark mode, glassmorphism)
        ├── components/
        │   ├── Header.jsx      # Title + connection status + season badge
        │   ├── StatsCards.jsx   # Animated KPI cards
        │   ├── WaterQualityChart.jsx  # ECharts time-series
        │   ├── ComplianceGauge.jsx    # BIS/CPCB status grid
        │   ├── AlertsPanel.jsx        # Live alerts feed
        │   ├── RiverMap.jsx           # Leaflet map with sensors
        │   └── SensorTable.jsx        # Sensor data grid
        └── lib/
            ├── api.js          # REST API client
            └── ws.js           # WebSocket hook (auto-reconnect)
```

---

## Backend — Ingestion API

### Self-Contained Architecture (Local Dev)

In local dev mode, the ingestion API is fully self-contained:

| Component | Implementation | Notes |
|:---|:---|:---|
| MQTT Broker | `aedes` (embedded) | Runs on port 1883, no external install |
| Database | In-memory arrays | 10K readings + 2K alerts, FIFO eviction |
| Alert Dedup | In-memory Map | 10-minute cooldown per sensor+severity |
| Data Generator | JS AR(1) model | 6 sensors publishing every 5 seconds |
| Anomaly Detection | Z-score analysis | Inline, no Python service needed |

### Key Modules

**`validation.js`** — Two-layer validation:
1. JSON schema validation via Ajv (required fields, types)
2. Physical range checks: pH [0, 14], turbidity [0, 2000], DO [0, 20]
3. Sanity flags: turbidity > 1000 triggers review warning

**`compliance.js`** — Dual-standard evaluation:
- **BIS IS 10500:2012**: pH 6.5–8.5, turbidity acceptable=1 NTU / permissible=5 NTU
- **CPCB Classification**: Class A (DO≥6, BOD≤2), Class B (DO≥5, BOD≤3), Class C (DO≥4)
- Returns overall status: `SAFE` | `WARNING` | `CRITICAL`

**`season.js`** — Dynamic threshold engine:
- Auto-detects monsoon (Jun–Sep) vs pre-monsoon
- During monsoon: turbidity thresholds relaxed (acceptable=10, permissible=50) to prevent alert fatigue

**`anomaly.js`** — Statistical anomaly detection:
- Z-score for each parameter against seasonal baseline
- Anomaly flagged if any Z > 2.5 standard deviations
- Provides confidence score (0–1)

**`alertDedup.js`** — Prevents alert spam:
- Same sensor + same severity = 10-minute cooldown
- Auto-cleanup of expired entries

---

## Frontend — Dashboard

### Design System

- **Theme**: Deep navy dark mode (#060a1a) with glassmorphism cards
- **Accents**: Electric cyan (#00d4ff), emerald (#00c853), amber (#ffc107), crimson (#ff1744)
- **Typography**: Inter (Google Fonts), 300–900 weights
- **Effects**: Backdrop blur, glow shadows, micro-animations, animated counters
- **Responsive**: Desktop + tablet + mobile layouts

### Components

| Component | Description |
|:---|:---|
| **Header** | System title, live connection indicator (green pulse), season badge |
| **StatsCards** | 4 KPI cards with animated value counters (pH, turbidity, DO, alerts) |
| **WaterQualityChart** | ECharts multi-line chart: pH (cyan), Turbidity (yellow), DO (green), Anomaly markers (red). Supports zoom, pan, brush select. Dual Y-axis. |
| **RiverMap** | Leaflet dark-tile map of India with 6 sensor markers. Color = SAFE (green) / WARNING (amber) / CRITICAL (red). Click for popup with readings. |
| **ComplianceGauge** | BIS compliance rate, status bar (SAFE/WARNING/CRITICAL distribution), CPCB class grid (A/B/C/Below C) |
| **AlertsPanel** | Real-time scrolling alert feed via WebSocket. Severity badges, timestamps, sensor IDs. |
| **SensorTable** | Sortable grid: sensor ID, basin, pH, turbidity, DO, compliance status, online/offline health, last seen |

### Data Flow

1. **Initial load**: Fetches sensors, water quality (24h), and alerts from REST API
2. **Polling**: Refreshes API data every 10 seconds
3. **Real-time**: WebSocket pushes every new reading and alert instantly
4. **Merge**: WebSocket alerts merged with API alerts (deduplicated)

---

## Compliance Engine

### BIS IS 10500:2012 (Drinking Water)

| Parameter | Acceptable | Permissible | Monsoon Adjusted |
|:---|:---|:---|:---|
| pH | 6.5 – 8.5 | No relaxation | Same |
| Turbidity (NTU) | ≤ 1 | ≤ 5 | ≤ 10 (acc) / ≤ 50 (perm) |

### CPCB Surface Water Classification

| Class | DO (mg/L) | BOD (mg/L) | pH | Dashboard Indicator |
|:---|:---|:---|:---|:---|
| **A** | ≥ 6.0 | ≤ 2.0 | 6.5 – 8.5 | ✅ SAFE (green) |
| **B** | ≥ 5.0 | ≤ 3.0 | 6.5 – 8.5 | ⚠️ WARNING (amber) |
| **C** | ≥ 4.0 | ≤ 3.0 | — | ❌ CRITICAL (red) |
| **Below C** | < 4.0 | > 3.0 | — | ❌ CRITICAL (red) |

---

## Anomaly Detection

### Z-Score Method

For each reading, calculate Z-scores against seasonal baselines:

```
Z = |X - μ_season| / σ_season
```

| Parameter | Pre-Monsoon (μ, σ) | Monsoon (μ, σ) |
|:---|:---|:---|
| pH | 7.8 ± 0.3 | 7.2 ± 0.4 |
| Turbidity | 8.0 ± 3.0 | 150.0 ± 50.0 |
| DO | 5.5 ± 1.2 | 7.0 ± 0.8 |

**Anomaly threshold**: Max Z > 2.5 → flagged as anomaly

---

## Synthetic Data Generator

### AR(1) Autoregressive Model

Generates realistic sensor drift (not random noise):

```
X_t = c + φ · X_{t-1} + ε_t

Where:
  φ = 0.9 (autoregressive coefficient — smooth variation)
  c = μ · (1 - φ) (mean-reversion constant)
  ε_t ~ N(0, σ · √(1 - φ²)) (scaled white noise)
```

This ensures readings **drift smoothly** over time, mimicking real sensor behavior: gradual changes with occasional larger swings — not erratic random jumps.

---

## API Reference

### `GET /api/sensors`
Returns all 6 sensors with metadata and latest reading.

```json
{
  "success": true,
  "count": 6,
  "data": [
    {
      "sensor_id": "ganga_node_01",
      "river_basin": "Ganga",
      "location_name": "Varanasi Dashashwamedh Ghat",
      "latitude": 25.3109,
      "longitude": 83.0107,
      "latest_ph": 7.82,
      "latest_turbidity": 10.4,
      "latest_do": 5.61,
      "latest_status": "WARNING",
      "is_online": true
    }
  ]
}
```

### `GET /api/water-quality`
| Param | Type | Default | Description |
|:---|:---|:---|:---|
| `sensor_id` | string | all | Filter by sensor |
| `timerange` | string | `24h` | `1h`, `6h`, `24h`, `7d`, `30d` |
| `page` | number | `1` | Pagination |
| `limit` | number | `200` | Results per page (max 1000) |

### `GET /api/alerts`
| Param | Type | Default | Description |
|:---|:---|:---|:---|
| `severity` | string | all | `INFO`, `WARNING`, `CRITICAL` |
| `sensor_id` | string | all | Filter by sensor |
| `timerange` | string | `24h` | Time window |
| `page` | number | `1` | Pagination |
| `limit` | number | `20` | Results per page (max 100) |

### `GET /api/sensor-health`
Returns online/offline status for all sensors (30s threshold).

### `GET /api/compliance-timeline`
Returns 30-minute bucketed compliance status history.

### `WebSocket ws://localhost:3001/ws`
Events pushed to clients:
- `reading` — New sensor reading (every 5s per sensor)
- `alert` — Compliance breach or ML anomaly
- `sensor_offline` — Sensor hasn't reported in 30s

---

## Configuration

### Environment Variables (`.env`)

| Variable | Default | Description |
|:---|:---|:---|
| `PORT` | `3001` | Ingestion API port |
| `NEXT_PUBLIC_API_URL` | `http://localhost:3001` | Dashboard → API URL |
| `NEXT_PUBLIC_WS_URL` | `ws://localhost:3001` | Dashboard → WebSocket URL |

---

## Docker Deployment

For production, the project includes full Docker support with 7 services:

```bash
docker compose up --build
```

| Service | Port | Technology |
|:---|:---|:---|
| TimescaleDB | 5432 | PostgreSQL + TimescaleDB hypertables |
| Mosquitto | 1883, 9001 | MQTT + WebSocket broker |
| Redis | 6379 | Weather cache + alert dedup |
| Ingestion API | 3001 | Node.js/Express |
| ML Service | 8000 | Python/FastAPI + Isolation Forest |
| Data Generator | — | Python AR(1) MQTT publisher |
| Dashboard | 3002 | Next.js |

---

## Tech Stack

| Layer | Technology |
|:---|:---|
| **Protocol** | MQTT (aedes embedded / Mosquitto) |
| **Backend** | Node.js, Express, WebSocket |
| **Database** | In-memory store (dev) / TimescaleDB (prod) |
| **ML** | Z-score (dev) / Isolation Forest (prod) |
| **Frontend** | Next.js 14, React 18, ECharts, Leaflet |
| **DevOps** | Docker Compose |

---

*Built for monitoring India's rivers — from the Ganges to the Godavari.* 🇮🇳
