Product Requirements Document (PRD)

Product Name: Smart Water Quality Monitoring System (India-Focused)
Document Status: Draft
Target Launch: MVP
1. Executive Summary & Objective

Build a real-time, scalable, and intelligent dashboard to monitor water quality across Indian water bodies. This system integrates IoT sensor telemetry with historical data and weather APIs to detect anomalies, evaluate compliance against Indian regulatory standards (BIS & CPCB), and utilize Machine Learning for predictive contamination alerts. A core feature of the MVP is a mathematically rigorous synthetic data engine to simulate realistic, seasonal hydrochemical data prior to physical hardware deployment.
2. Problem Statement

India’s water systems face unique, severe fluctuations due to seasonal monsoon variations, unregulated industrial discharge, and agricultural runoff. Traditional monitoring infrastructure is static, non-predictive, and fails to account for highly localized seasonal conditions.
3. Target Audience

    Government Regulatory Agencies (CPCB, State Pollution Control Boards, Jal Shakti Ministry).

    Smart City Administrative Dashboards.

    Industrial Compliance and Effluent Treatment Teams.

    Environmental Researchers and NGOs.

4. Data Strategy & Sources

A robust data pipeline relies on combining real-time ingestion with historical context and meteorological triggers.

Core Data Sources
| Source Category | Provider / Link | Format | Primary Usage |
| :--- | :--- | :--- | :--- |
| Historical Data | Jal Jeevan Mission (JJM) | CSV | ML training & contamination labels |
| Historical Data | India-WRIS / CPCB RTWQMS | API / JSON | River basin time-series context |
| Weather APIs | IMD API (or Open-Meteo) | REST API | Forecasts & historical rainfall |
| Training Sets | data.gov.in / Kaggle | CSV | Clean training datasets for baseline |

Meteorological Impact Rationale
Heavy rainfall exponentially increases turbidity via runoff. Rising ambient temperatures inversely affect Dissolved Oxygen (DO) retention. Runoff events correlate directly with Biological Oxygen Demand (BOD) spikes.
5. Compliance & Regulatory Engine

The system will automatically classify incoming telemetry against official Indian standards.

BIS IS 10500:2012 Thresholds
| Parameter | Acceptable Limit | Permissible Limit (No Alt Source) |
| :--- | :--- | :--- |
| pH | 6.5 to 8.5 | No relaxation |
| Turbidity (NTU) | 1 | 5 |

CPCB Surface Water Classification
| Class | DO (mg/L) | BOD (mg/L) | pH Range | Status Indicator |
| :--- | :--- | :--- | :--- | :--- |
| A | ≥ 6.0 | ≤ 2.0 | 6.5 - 8.5 | ✅ Safe |
| B | ≥ 5.0 | ≤ 3.0 | 6.5 - 8.5 | ⚠️ Warning |
| C | ≥ 4.0 | ≤ 3.0 | 6.5 - 8.5 | ❌ Critical |
6. Synthetic Data Engine (Simulation)

To develop the frontend and ML models before physical sensor deployment, a Python-based synthetic generator will simulate realistic sensor drift and seasonal shocks.

Seasonal Modeling Parameters

    Pre-Monsoon: pH (μ=7.8, σ=0.3), Turbidity (μ=8, σ=3), DO (μ=5.5, σ=1.2)

    Monsoon: pH (μ=7.2, σ=0.4), Turbidity (μ=150, σ=50), DO (μ=7.0, σ=0.8)

AR(1) Time-Series Model for Sensor Drift
Data will be generated using a first-order autoregressive model to ensure smooth, realistic variations over time rather than erratic randomized jumps:
Xt​=c+ϕXt−1​+ϵt​
(Where ϕ = 0.85 to 0.95 for smooth variation, and ϵt​ represents random white noise).

Standardized MQTT Payload Schema
JSON

{
  "sensor_id": "ganga_node_01",
  "timestamp": "2026-03-25T10:00:00Z",
  "pH": 7.3,
  "turbidity": 140,
  "DO": 6.8
}

7. System Architecture & Tech Stack

The platform utilizes an event-driven, microservices-oriented architecture.

Infrastructure Breakdown
| Layer | Technologies | Responsibilities |
| :--- | :--- | :--- |
| IoT / Messaging | Python, MQTT (EMQX/Mosquitto) | Publish telemetry (telemetry/india/{basin}/{id}) |
| Ingestion API | Node.js (Express) | Subscribe to MQTT, validate schema payloads |
| Processing / ML | Python (Scikit-learn, LSTM) | Run Isolation Forest (Anomalies), Evaluate Rules |
| Database | PostgreSQL + TimescaleDB | Store time-series telemetry and compliance logs |
| Caching | Redis | Cache external weather data and latest node states |
| Frontend | React / Next.js, ECharts / D3.js | Render real-time charts, map viz, and WebSocket feeds |

Linear Data Flow

    Sensor (or Simulator) publishes JSON payload via MQTT.

    Node.js ingestion service consumes, validates, and standardizes the data.

    Payload is written to TimescaleDB.

    Python Rules Engine cross-references the reading with BIS/CPCB limits.

    ML Engine scans for statistical anomalies (e.g., sudden turbidity spikes).

    Weather service fetches local IMD data for correlation.

    System generates an alert if thresholds are breached.

    WebSockets push the updated state to the React Dashboard.

8. Advanced Features & Differentiators

    Predictive Alerts: Utilizing localized rainfall forecasts to predict imminent turbidity spikes before they register on sensors.

    Dynamic Thresholding: Automatically relaxing standard turbidity alert thresholds during the monsoon season to prevent alert fatigue.

    Geospatial Intelligence: Mapping sensor nodes against major Indian river basins for regional tracking.

9. Non-Functional Requirements (KPIs) & Risks

Performance KPIs

    Data ingestion latency: < 2 seconds from publisher to database.

    System Uptime: 99.5% target.

    Alert Accuracy: > 90% (minimizing false positives).

Risk Mitigation Strategy
| Identified Risk | Mitigation Plan |
| :--- | :--- |
| Hardware deployment delays | Rely entirely on the AR(1) synthetic data generator for MVP. |
| IMD API access restrictions | Use Open-Meteo free tier as a highly reliable fallback. |
| Schema drift from external APIs | Implement strict ETL normalization at the ingestion layer. |