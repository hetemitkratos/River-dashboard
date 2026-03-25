/**
 * GET /api/alerts — Paginated alerts with severity filtering
 */
const { Router } = require("express");
const pool = require("../db");

const router = Router();

router.get("/", async (req, res) => {
  try {
    const {
      severity,
      sensor_id,
      page = 1,
      limit = 20,
      timerange = "24h",
    } = req.query;

    const TIME_RANGES = {
      "1h": "1 hour",
      "6h": "6 hours",
      "24h": "24 hours",
      "7d": "7 days",
    };
    const interval = TIME_RANGES[timerange] || "24 hours";
    const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
    const lim = Math.min(parseInt(limit) || 20, 100);

    const conditions = [`time >= NOW() - INTERVAL '${interval}'`];
    const params = [];
    let paramIdx = 1;

    if (severity) {
      conditions.push(`severity = $${paramIdx++}`);
      params.push(severity.toUpperCase());
    }
    if (sensor_id) {
      conditions.push(`sensor_id = $${paramIdx++}`);
      params.push(sensor_id);
    }

    const where = conditions.join(" AND ");

    const [data, countResult, stats] = await Promise.all([
      pool.query(
        `SELECT * FROM alerts WHERE ${where} ORDER BY time DESC LIMIT ${lim} OFFSET ${offset}`,
        params
      ),
      pool.query(`SELECT COUNT(*) FROM alerts WHERE ${where}`, params),
      pool.query(`
        SELECT severity, COUNT(*) as count
        FROM alerts
        WHERE time >= NOW() - INTERVAL '${interval}'
        GROUP BY severity
      `),
    ]);

    const total = parseInt(countResult.rows[0].count);

    res.json({
      success: true,
      count: data.rows.length,
      total,
      page: parseInt(page),
      totalPages: Math.ceil(total / lim),
      stats: stats.rows.reduce((acc, r) => {
        acc[r.severity] = parseInt(r.count);
        return acc;
      }, {}),
      data: data.rows,
    });
  } catch (err) {
    console.error("[API] /alerts error:", err.message);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

module.exports = router;
