/**
 * GET /api/sensors — List all sensors with metadata, latest reading, and health
 */
const { Router } = require("express");
const pool = require("../db");

const router = Router();

router.get("/", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        sm.*,
        wq.ph AS latest_ph,
        wq.turbidity AS latest_turbidity,
        wq.dissolved_oxygen AS latest_do,
        wq.bod AS latest_bod,
        wq.temperature AS latest_temp,
        wq.compliance_status AS latest_status,
        wq.is_anomaly AS latest_anomaly,
        wq.time AS latest_reading_time,
        CASE
          WHEN sm.last_seen IS NOT NULL
               AND sm.last_seen > NOW() - INTERVAL '30 seconds'
          THEN true
          ELSE false
        END AS is_online
      FROM sensors_metadata sm
      LEFT JOIN LATERAL (
        SELECT * FROM water_quality wq2
        WHERE wq2.sensor_id = sm.sensor_id
        ORDER BY wq2.time DESC
        LIMIT 1
      ) wq ON true
      ORDER BY sm.sensor_id
    `);

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (err) {
    console.error("[API] /sensors error:", err.message);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
});

module.exports = router;
