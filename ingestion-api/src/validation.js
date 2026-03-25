/**
 * Validation Layer — Ajv schema + range/sanity checks
 */
const Ajv = require("ajv");
const ajv = new Ajv({ allErrors: true });

// JSON schema for MQTT telemetry payload
const telemetrySchema = {
  type: "object",
  required: ["sensor_id", "timestamp", "pH", "turbidity", "DO"],
  properties: {
    sensor_id:   { type: "string", minLength: 1 },
    timestamp:   { type: "string", format: "date-time" },
    pH:          { type: "number" },
    turbidity:   { type: "number" },
    DO:          { type: "number" },
    BOD:         { type: "number" },
    temperature: { type: "number" },
    season:      { type: "string" },
  },
  additionalProperties: false,
};

// Add format support
ajv.addFormat("date-time", {
  type: "string",
  validate: (s) => !isNaN(Date.parse(s)),
});

const validateSchema = ajv.compile(telemetrySchema);

/**
 * Range validation rules — physical bounds + sanity checks
 */
const RANGE_RULES = {
  pH:          { min: 0, max: 14, rejectOutside: true },
  turbidity:   { min: 0, max: 2000, rejectOutside: true, flagAbove: 1000 },
  DO:          { min: 0, max: 20, rejectOutside: true },
  BOD:         { min: 0, max: 50, rejectOutside: true },
  temperature: { min: -10, max: 60, rejectOutside: true },
};

/**
 * Validate incoming telemetry payload
 * @returns {{ valid: boolean, errors: string[], warnings: string[], data: object }}
 */
function validatePayload(payload) {
  const result = { valid: true, errors: [], warnings: [], data: payload };

  // Step 1: JSON schema validation
  const schemaValid = validateSchema(payload);
  if (!schemaValid) {
    result.valid = false;
    result.errors = validateSchema.errors.map(
      (e) => `${e.instancePath} ${e.message}`
    );
    return result;
  }

  // Step 2: Range validation + sanity checks
  for (const [param, rules] of Object.entries(RANGE_RULES)) {
    const value = payload[param];
    if (value === undefined || value === null) continue;

    if (value < rules.min || value > rules.max) {
      if (rules.rejectOutside) {
        result.valid = false;
        result.errors.push(
          `${param}=${value} outside physical bounds [${rules.min}, ${rules.max}]`
        );
      }
    }

    if (rules.flagAbove && value > rules.flagAbove) {
      result.warnings.push(
        `${param}=${value} exceeds sanity threshold ${rules.flagAbove} — flagging for review`
      );
    }
  }

  return result;
}

module.exports = { validatePayload };
