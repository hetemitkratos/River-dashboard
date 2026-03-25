/**
 * AR(1) Synthetic Data Generator — Realistic & Smooth
 * =====================================================
 * FIXED: Much slower value changes, EMA smoothing, turbidity spike events
 *
 * pH:        ±0.02 max per step (very stable)
 * DO:        ±0.1 max per step (moderate)
 * Turbidity: Mostly stable, occasional spikes (event-based)
 */

const PUBLISH_INTERVAL = parseInt(process.env.SENSOR_INTERVAL || 30000); // 30 seconds (configurable)

const SENSORS = [
  { sensor_id: "ganga_node_01",    river: "ganga",    lat: 25.3109, lon: 83.0107 },
  { sensor_id: "ganga_node_02",    river: "ganga",    lat: 29.9457, lon: 78.1642 },
  { sensor_id: "yamuna_node_01",   river: "yamuna",   lat: 28.7041, lon: 77.2280 },
  { sensor_id: "yamuna_node_02",   river: "yamuna",   lat: 27.1751, lon: 78.0421 },
  { sensor_id: "godavari_node_01", river: "godavari", lat: 20.0063, lon: 73.7900 },
  { sensor_id: "godavari_node_02", river: "godavari", lat: 17.0005, lon: 81.8040 },
];

const SEASON_PARAMS = {
  pre_monsoon: {
    ph:        { mu: 7.5, maxDelta: 0.02 },
    turbidity: { mu: 6.0, maxDelta: 0.3, spikeProb: 0.015, spikeMax: 40 },
    do:        { mu: 6.0, maxDelta: 0.08 },
    bod:       { mu: 2.5, maxDelta: 0.05 },
    temp:      { mu: 32.0, maxDelta: 0.1 },
  },
  monsoon: {
    ph:        { mu: 7.2, maxDelta: 0.03 },
    turbidity: { mu: 25.0, maxDelta: 1.0, spikeProb: 0.04, spikeMax: 200 },
    do:        { mu: 7.0, maxDelta: 0.1 },
    bod:       { mu: 3.5, maxDelta: 0.08 },
    temp:      { mu: 28.0, maxDelta: 0.15 },
  },
};

// EMA smoothing alpha (lower = smoother)
const EMA_ALPHA = {
  ph: 0.08,
  turbidity: 0.12,
  do: 0.10,
  bod: 0.10,
  temp: 0.05,
};

// Box-Muller normal distribution
function randn() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function getSeason() {
  const month = new Date().getMonth() + 1;
  return (month >= 6 && month <= 9) ? "monsoon" : "pre_monsoon";
}

/**
 * Realistic parameter generator with:
 * - Tiny random walk (clamped by maxDelta)
 * - Mean reversion (gentle pull toward seasonal mean)
 * - EMA smoothing on output
 */
class RealisticGenerator {
  constructor(mu, maxDelta, alpha) {
    this.mu = mu;
    this.maxDelta = maxDelta;
    this.alpha = alpha;
    // Start near the mean
    this.raw = mu + (randn() * maxDelta * 2);
    this.smoothed = this.raw;
  }

  next() {
    // Tiny random step, clamped to maxDelta
    const noise = clamp(randn() * this.maxDelta * 0.5, -this.maxDelta, this.maxDelta);

    // Mean reversion pull (2% toward mean each step)
    const reversion = (this.mu - this.raw) * 0.02;

    this.raw += noise + reversion;

    // EMA smooth
    this.smoothed = this.alpha * this.raw + (1 - this.alpha) * this.smoothed;

    return Math.round(this.smoothed * 10000) / 10000;
  }

  updateParams(mu, maxDelta) {
    this.mu = mu;
    this.maxDelta = maxDelta;
  }
}

/**
 * Turbidity generator with:
 * - Mostly stable (small random walk)
 * - Occasional spike events (sharp rise, gradual decay)
 */
class TurbidityGenerator {
  constructor(mu, maxDelta, spikeProb, spikeMax, alpha) {
    this.mu = mu;
    this.maxDelta = maxDelta;
    this.spikeProb = spikeProb;
    this.spikeMax = spikeMax;
    this.alpha = alpha;
    this.raw = mu + (randn() * maxDelta);
    this.smoothed = this.raw;
    this.spikeActive = false;
    this.spikeDecay = 0;
  }

  next() {
    // Check for spike event
    if (!this.spikeActive && Math.random() < this.spikeProb) {
      // Trigger spike: jump turbidity
      const spikeMagnitude = 10 + Math.random() * this.spikeMax;
      this.raw += spikeMagnitude;
      this.spikeActive = true;
      this.spikeDecay = 0.85 + Math.random() * 0.1; // Decay rate 85-95%
    }

    if (this.spikeActive) {
      // Gradual decay back toward baseline
      const diff = this.raw - this.mu;
      this.raw = this.mu + diff * this.spikeDecay;
      if (Math.abs(this.raw - this.mu) < 1.0) {
        this.spikeActive = false;
      }
    } else {
      // Normal: small random walk
      const noise = clamp(randn() * this.maxDelta * 0.3, -this.maxDelta, this.maxDelta);
      const reversion = (this.mu - this.raw) * 0.03;
      this.raw += noise + reversion;
    }

    this.raw = Math.max(0, this.raw);

    // EMA smooth
    this.smoothed = this.alpha * this.raw + (1 - this.alpha) * this.smoothed;
    return Math.round(Math.max(0, this.smoothed) * 100) / 100;
  }

  updateParams(mu, maxDelta, spikeProb, spikeMax) {
    this.mu = mu;
    this.maxDelta = maxDelta;
    this.spikeProb = spikeProb;
    this.spikeMax = spikeMax;
  }
}

class SensorSimulator {
  constructor(cfg, season) {
    this.sensorId = cfg.sensor_id;
    this.river = cfg.river;
    this.season = season;
    const p = SEASON_PARAMS[season];

    // Per-sensor parameter variation (±5% offset from base parameters)
    const offset = () => 0.95 + Math.random() * 0.1;

    this.generators = {
      ph:   new RealisticGenerator(p.ph.mu * offset(), p.ph.maxDelta, EMA_ALPHA.ph),
      turb: new TurbidityGenerator(p.turbidity.mu * offset(), p.turbidity.maxDelta, p.turbidity.spikeProb, p.turbidity.spikeMax, EMA_ALPHA.turbidity),
      do:   new RealisticGenerator(p.do.mu * offset(), p.do.maxDelta, EMA_ALPHA.do),
      bod:  new RealisticGenerator(p.bod.mu * offset(), p.bod.maxDelta, EMA_ALPHA.bod),
      temp: new RealisticGenerator(p.temp.mu * offset(), p.temp.maxDelta, EMA_ALPHA.temp),
    };
  }

  updateSeason(season) {
    if (season !== this.season) {
      this.season = season;
      const p = SEASON_PARAMS[season];
      this.generators.ph.updateParams(p.ph.mu, p.ph.maxDelta);
      this.generators.turb.updateParams(p.turbidity.mu, p.turbidity.maxDelta, p.turbidity.spikeProb, p.turbidity.spikeMax);
      this.generators.do.updateParams(p.do.mu, p.do.maxDelta);
      this.generators.bod.updateParams(p.bod.mu, p.bod.maxDelta);
      this.generators.temp.updateParams(p.temp.mu, p.temp.maxDelta);
    }
  }

  generate() {
    const ph = clamp(this.generators.ph.next(), 5.5, 9.5);
    const turbidity = this.generators.turb.next();
    const doVal = clamp(this.generators.do.next(), 1.0, 14.0);
    const bod = clamp(this.generators.bod.next(), 0, 10.0);
    const temp = clamp(this.generators.temp.next(), 10.0, 45.0);

    return {
      sensor_id: this.sensorId,
      timestamp: new Date().toISOString(),
      pH: Math.round(ph * 100) / 100,
      turbidity: Math.round(turbidity * 100) / 100,
      DO: Math.round(doVal * 100) / 100,
      BOD: Math.round(bod * 100) / 100,
      temperature: Math.round(temp * 100) / 100,
      season: this.season,
    };
  }

  get topic() {
    return `telemetry/india/${this.river}/${this.sensorId}`;
  }
}

/**
 * Start the embedded data generator — STAGGERED.
 * Each sensor publishes at PUBLISH_INTERVAL, but offset by ~5s so
 * the UI receives smooth, continuous updates instead of bursts.
 */
function startGenerator(mqttClient) {
  const season = getSeason();
  const stagger = Math.min(5000, Math.floor(PUBLISH_INTERVAL / SENSORS.length));
  console.log(`[GENERATOR] Starting realistic generator (season: ${season}, interval: ${PUBLISH_INTERVAL}ms, stagger: ${stagger}ms)`);
  console.log(`[GENERATOR] pH ±0.02/step | DO ±0.1/step | Turb spike-based | EMA smoothing ON`);

  const simulators = SENSORS.map((s) => new SensorSimulator(s, season));
  let cycle = 0;

  simulators.forEach((sim, i) => {
    // Offset each sensor so they don't all publish at the same instant
    setTimeout(() => {
      // Publish immediately on first tick
      const currentSeason = getSeason();
      sim.updateSeason(currentSeason);
      const reading = sim.generate();
      mqttClient.publish(sim.topic, JSON.stringify(reading), { qos: 1 });
      console.log(`[GENERATOR] ${sim.sensorId} → pH=${reading.pH}, turb=${reading.turbidity}, DO=${reading.DO}`);

      // Then repeat at the full interval
      setInterval(() => {
        const s2 = getSeason();
        sim.updateSeason(s2);
        const r = sim.generate();
        mqttClient.publish(sim.topic, JSON.stringify(r), { qos: 1 });
        cycle++;
        if (cycle % 6 === 0) {
          console.log(`[GENERATOR] ${sim.sensorId} → pH=${r.pH}, turb=${r.turbidity}, DO=${r.DO}`);
        }
      }, PUBLISH_INTERVAL);
    }, i * stagger);
  });
}

module.exports = { startGenerator, SENSORS };
