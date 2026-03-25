/**
 * GET /api/water-quality — Time-series data with filtering and pagination
 */
const { Router } = require("express");
const pool = require("../db");

const router = Router();

const TIME_RANGES = {
  "1h":  "1 hour",
  "6h":  "6 hours",
  "24h": "24 hours",
  "7d":  "7 days",
  "30d": "30 days",
};

router.get("/", async (req, res) => {
  try {
    const {
      sensor_id,
      timerange = "24h",
      page = 1,
      limit = 200,
      aggregate,
    } = req.query;

    const interval = TIME_RANGES[timerange] || "24 hours";
    const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
    const lim = Math.min(parseInt(limit) || 200, 1000);

    let query, countQuery, params;

    if (aggregate === "hourly") {
      // Use continuous aggregate
      query = `
        SELECT bucket AS time, sensor_id,
               avg_ph, avg_turbidity, avg_do, avg_bod, sample_count
        FROM wq_hourly
        WHERE bucket >= NOW() - INTERVAL '${interval}'
        ${sensor_id ? "AND sensor_id = $1" : ""}
        ORDER BY bucket DESC
        LIMIT ${lim} OFFSET ${offset}
      `;
      countQuery = `
        SELECT COUNT(*) FROM wq_hourly
        WHERE bucket >= NOW() - INTERVAL '${interval}'
        ${sensor_id ? "AND sensor_id = $1" : ""}
      `;
      params = sensor_id ? [sensor_id] : [];
    } else {
      // Raw data
      query = `
        SELECT time, sensor_id, ph, turbidity, dissolved_oxygen, bod,
               temperature, season, compliance_status, bis_status,
               cpcb_class, is_anomaly
        FROM water_quality
        WHERE time >= NOW() - INTERVAL '${interval}'
        ${sensor_id ? "AND sensor_id = $1" : ""}
        ORDER BY time DESC
        LIMIT ${lim} OFFSET ${offset}
      `;
      countQuery = `
        SELECT COUNT(*) FROM water_quality
        WHERE time >= NOW() - INTERVAL '${interval}'
        ${sensor_id ? "AND sensor_id = $1" : ""}
      `;
      params = sensor_id ? [sensor_id] : [];
    }

    const [data, countResult] = await Promise.all([
      pool.query(query, params),
      pool.query(countQuery, params),
    ]);

    const total = parseInt(countResult.rows[0].count);

    res.json({
      success: true,
      count: data.rows.length,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / lim),
      timerange,
      data: data.rows,
    });
  } catch (err) {
    console.error("[API] /water-quality error:", err.message);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

module.exports = router;
