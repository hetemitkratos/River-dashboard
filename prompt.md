Role & Objective:
Act as a Staff-Level Software Engineer, Data Engineer, and IoT Architect. Your task is to design and implement a production-ready, microservices-based "Smart Water Quality Monitoring System" tailored specifically for Indian river basins.

Context & Domain Constraints:
The system must account for Indian seasonal hydrochemistry (pre-monsoon vs. monsoon). It must integrate IoT sensor telemetry (MQTT), correlate it with weather data (APIs), evaluate it against Indian regulatory standards (BIS IS 10500:2012 / CPCB), and utilize Machine Learning for anomaly detection.

Architecture Stack:

    Message Broker: EMQX or Mosquitto (MQTT).

    Database: PostgreSQL with TimescaleDB extension + Redis for caching.

    Service 1 (Ingestion & API): Node.js (Express or Fastify) with WebSocket support.

    Service 2 (ML & Simulation): Python (FastAPI, Scikit-learn, Pandas).

    Deployment: Docker Compose.

Implementation Requirements:

1. Database Schema (TimescaleDB)

    Write the exact SQL initialization scripts.

    Include tables: water_quality (hypertable), sensors_metadata, alerts, compliance_logs.

    Include TimescaleDB-specific optimizations (e.g., create_hypertable, continuous aggregates for hourly/daily rollups).

2. Python Synthetic Data Generator (Critical Component)

    Write a robust Python script that publishes to telemetry/india/{river}/{sensor_id}.

    Implement a First-Order Autoregressive AR(1) model (Xt​=c+ϕXt−1​+ϵt​, where ϕ≈0.9) to simulate realistic sensor drift, not just random noise.

    Pre-monsoon params: pH (μ=7.8, σ=0.3), Turbidity (μ=8, σ=3), DO (μ=5.5, σ=1.2).

    Monsoon params: pH (μ=7.2, σ=0.4), Turbidity (μ=150, σ=50), DO (μ=7.0, σ=0.8).

3. Node.js Ingestion & API Service

    Implement an MQTT subscriber that validates incoming JSON schema.

    Implement the Compliance Engine rules engine:

        BIS: pH (6.5–8.5), Turbidity (Acceptable=1, Permissible=5).

        CPCB: Class A (DO ≥6, BOD ≤2), Class B (DO ≥5), Class C (DO ≥4). Assign SAFE / WARNING / CRITICAL flags.

    Provide a production-ready REST API spec (GET /sensors, GET /water-quality?timerange=24h, GET /alerts) with pagination.

    Implement a WebSocket broadcast for real-time alerts.

4. Python ML & Weather Service

    Implement an Isolation Forest model to detect anomalies in incoming (pH, Turbidity, DO) streams.

    Write a function to fetch rainfall data from Open-Meteo and correlate it with turbidity spikes.

5. DevOps & Orchestration

    Provide a complete docker-compose.yml file that networks the Node API, Python ML worker, Mosquitto Broker, Redis, and TimescaleDB together.

Strict Output Constraints:

    No laziness: Do NOT output comments like // implement logic here. Write the actual functional code.

    Provide the optimal Folder Structure first.

    Ensure all database connections utilize pooling and standard error handling.