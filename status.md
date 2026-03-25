# Smart River Quality Monitoring System
**Project Status & Strategic Roadmap**

## 1. Current State of the Project (Executive Summary)
The platform has evolved from a noisy IoT prototype into a stable, highly intelligent, professional-grade monitoring platform for Indian river basins. It securely ingests real-time sensor data, applies sophisticated environmental rules engines, and visualizes complex telemetry on a high-density, SaaS-grade UI.

### Integrated Subsystems
*   **Decoupled 14-Stage Ingestion Pipeline**: `MQTT → Validate → Season → Weather → Baseline → Compliance → Anomaly → Fusion → Predict → WQI → Event Detection → Root Cause → Explainability → Store → Alert (dedup) → Persist → WebSocket`.
*   **Data Fusion Engine**: Correlates rainfall API telemetry (`Open-Meteo`) with water parameters (Turbidity, pH) to distinguish natural sediment runoffs from suspected industrial pollution events.
*   **Intelligent Scoring & State Machines**:
    *   **WQI Evaluator**: Weighted mathematical scoring (Turbidity 40%, pH 30%, DO 30%) utilizing continuous curves for fluid changes without harsh jumps. Tracks persistent 15m trend directions (`↓ DEGRADING`).
    *   **Event State Engine**: Maps telemetry over localized state-machines to calculate true temporal event persistence (Started: `X mins ago`, Peak duration) and eliminates duplicated UI flickering.
    *   **Root Cause Generator**: Derives human-readable insight strings coupled natively with data-driven confidence statistics mathematically bounded by deviation sizes, strength, and time consistency.
*   **SaaS-Grade Dashboard Interface**:
    *   Dark enterprise visual aesthetic leveraging dense `2fr 1fr` grids, tight typography (`Inter`), and strict semantic indicators.
    *   **WQI / Event / Root Cause Panel Stack**: Instantly decodes backend anomaly data into contextualized actions mimicking Datadog workflows.
    *   **Water Quality Engine Chart**: Un-squashed mapping with properly isolated `pH/DO` Left-Y axis and `Turbidity` Right-Y axis.

---

## 2. Future Scope & Feature Improvements
While the core logical systems are robust, the architectural layers require hardening for true production deployment. Here is the roadmap to improve every feature stack:

### 🚀 Data Ingestion & Storage Enhancements
*   **Current Limitations**: Persistence relies on a local JSON file store operating at a 30s flush cadence.
*   **Improvement**: Migrate metrics and historical artifacts to a localized **TimescaleDB** or **PostgreSQL** database managed via **Prisma ORM**.
*   **Scope**: Enables massive historical querying, data-lake extraction, backward ML-training capability, and prevents total IO blocking at extreme sensor counts.

### 🧠 Advanced Machine Learning Refinement
*   **Current Limitations**: Anomaly detection logic utilizes fixed heuristics and standard Deviation Z-score multipliers managed within the Node.js backend loop.
*   **Improvement**: Decouple detection into an independent Python microservice executing `Isolation Forest` algorithms via Scikit-Learn.
*   **Scope**: Enhances mathematical robustness, enables training upon previous unlabelled events offline, and protects the principal ingestion IO thread from intense AI compute stalls.

### 🗺️ Geospatial & GIS Upgrades
*   **Current Limitations**: Leaflet map initializes static latitude & longitude points and drops basic color flags.
*   **Improvement**: Integrate multi-layer map polygons illustrating predicted pollution dispersion flows taking current water velocities and terrain topology into account.
*   **Scope**: Helps authorities visualize *where* a detected anomaly will hit next rather than just where it started. 

### 🚨 Alert Dispatching & Orchestration
*   **Current Limitations**: Notifications are completely confined physically to the web dashboard socket connections.
*   **Improvement**: Execute a multi-channel webhook dispatcher to ping remote stakeholders based on Event Severity boundaries.
*   **Scope**: Integrate **SendGrid** for daily digest reports. Integrate **Twilio SMS** or **PagerDuty** exclusively for `CRITICAL` grade pollution/hypoxia triggers.

### 🔒 Authentication & Access Administration
*   **Current Limitations**: Dashboard allows view access completely unconditionally.
*   **Improvement**: Add NextAuth (Auth.js) session integration utilizing JWTs and role-based clearance (e.g., `Government Inspector` vs `System Admin`).
*   **Scope**: Allows features like acknowledging or "muting" specific alerts directly, adding comments to Events tracking, and enforcing audit trailing.
