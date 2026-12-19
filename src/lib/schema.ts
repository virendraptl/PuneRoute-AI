import { z } from "zod";
import type { RerouteResult } from "@/types/reroute";

export const INCIDENT_TYPES = [
  "waterlogging",
  "breakdown",
  "construction",
  "accident",
  "congestion",
  "other",
] as const;

export const SEVERITY_LEVELS = ["LOW", "MEDIUM", "HIGH"] as const;

export const MODE_SLUGS = [
  "auto",
  "pune_metro",
  "pmpml_bus",
  "walk",
  "cab",
] as const;

export const ALTERNATE_MODE_SLUGS = [
  "own_car",
  "own_two_wheeler",
  "cab_ola_uber",
  "bike_taxi_rapido",
] as const;

/**
 * Strict JSON Schema passed to Gemini Interactions API response_format.
 */
export const REROUTE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    is_valid_traffic_alert: {
      type: "boolean",
      description:
        "False when text/image is a meme, joke, casual caption, unrelated photo, or lacks any actionable road/traffic disruption.",
    },
    incident_type: {
      type: "string",
      enum: [...INCIDENT_TYPES],
    },
    severity: {
      type: "string",
      enum: [...SEVERITY_LEVELS],
      description:
        "HIGH = full corridor closure, severe flooding, or multi-lane gridlock; MEDIUM = single-lane breakdown/slowdown with partial flow; LOW = minor delay or invalid input.",
    },
    confidence: {
      type: "number",
      description: "Confidence score between 0.0 and 1.0.",
    },
    blocked_corridors: {
      type: "array",
      items: { type: "string" },
      description: "Empty array when is_valid_traffic_alert is false.",
    },
    affected_landmarks: {
      type: "array",
      items: { type: "string" },
    },
    summary: {
      type: "string",
      description: "Concise 1-2 sentence triage & reroute summary for the commuter.",
    },
    recommended_modes: {
      type: "array",
      items: {
        type: "string",
        enum: [...MODE_SLUGS],
      },
    },
    reroute_steps: {
      type: "array",
      description: "Empty array when is_valid_traffic_alert is false.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          step: { type: "integer" },
          mode: { type: "string", enum: [...MODE_SLUGS] },
          from: { type: "string" },
          to: { type: "string" },
          est_mins: { type: "integer" },
          note: { type: "string" },
        },
        required: ["step", "mode", "from", "to", "est_mins", "note"],
      },
    },
    direct_route_est_mins: {
      type: "integer",
      description:
        "Estimated direct highway/road commute duration in minutes under this incident (0 if invalid alert).",
    },
    reroute_total_mins: {
      type: "integer",
      description:
        "Total duration in minutes of the recommended multimodal reroute (sum of reroute_steps est_mins; 0 if invalid alert).",
    },
    estimated_time_saved_mins: {
      type: "integer",
      description: "Non-negative integer minutes saved compared to taking the blocked direct route.",
    },
    tradeoff_note: {
      type: "string",
      description: "Honest practical tradeoff or caveat for taking this detour.",
    },
    alternate_options: {
      type: "array",
      description: "Empty array when is_valid_traffic_alert is false; otherwise 4 options covering own_car, own_two_wheeler, cab_ola_uber, bike_taxi_rapido.",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          mode: { type: "string", enum: [...ALTERNATE_MODE_SLUGS] },
          est_mins: { type: "integer" },
          route_corridor: { type: "string" },
          rough_cost_note: { type: "string" },
          caveat: { type: "string" },
        },
        required: ["mode", "est_mins", "route_corridor", "rough_cost_note", "caveat"],
      },
    },
  },
  required: [
    "is_valid_traffic_alert",
    "incident_type",
    "severity",
    "confidence",
    "blocked_corridors",
    "affected_landmarks",
    "summary",
    "recommended_modes",
    "reroute_steps",
    "direct_route_est_mins",
    "reroute_total_mins",
    "estimated_time_saved_mins",
    "tradeoff_note",
    "alternate_options",
  ],
} as const;

export const RerouteResultSchema = z.object({
  is_valid_traffic_alert: z.boolean(),
  incident_type: z.enum(INCIDENT_TYPES),
  severity: z.enum(SEVERITY_LEVELS),
  confidence: z.number(),
  blocked_corridors: z.array(z.string()),
  affected_landmarks: z.array(z.string()),
  summary: z.string(),
  recommended_modes: z.array(z.enum(MODE_SLUGS)),
  reroute_steps: z.array(
    z.object({
      step: z.number().int().min(1),
      mode: z.enum(MODE_SLUGS),
      from: z.string(),
      to: z.string(),
      est_mins: z.number().int().min(0),
      note: z.string(),
    })
  ),
  direct_route_est_mins: z.number().int().min(0),
  reroute_total_mins: z.number().int().min(0),
  estimated_time_saved_mins: z.number().int().min(0),
  tradeoff_note: z.string(),
  alternate_options: z.array(
    z.object({
      mode: z.enum(ALTERNATE_MODE_SLUGS),
      est_mins: z.number().int().min(0),
      route_corridor: z.string(),
      rough_cost_note: z.string(),
      caveat: z.string(),
    })
  ),
});

export function normalizeRerouteResult(raw: RerouteResult): RerouteResult {
  const clampedConfidence = Math.min(1, Math.max(0, Number(raw.confidence.toFixed(2))));

  if (!raw.is_valid_traffic_alert) {
    return {
      ...raw,
      is_valid_traffic_alert: false,
      severity: "LOW",
      confidence: clampedConfidence,
      blocked_corridors: [],
      recommended_modes: [],
      reroute_steps: [],
      direct_route_est_mins: 0,
      reroute_total_mins: 0,
      estimated_time_saved_mins: 0,
      alternate_options: [],
    };
  }

  const normalizedSteps = raw.reroute_steps.map((step, idx) => ({
    ...step,
    step: idx + 1,
    est_mins: Math.max(1, Math.round(step.est_mins)),
  }));

  const stepSum = normalizedSteps.reduce((acc, s) => acc + s.est_mins, 0);
  const rerouteTotal = stepSum > 0 ? stepSum : Math.max(0, Math.round(raw.reroute_total_mins));
  const saved = Math.max(0, Math.round(raw.estimated_time_saved_mins));
  const directTotal = Math.max(
    rerouteTotal + saved,
    Math.round(raw.direct_route_est_mins)
  );
  const reconciledSaved = Math.max(0, directTotal - rerouteTotal);

  return {
    ...raw,
    confidence: clampedConfidence,
    reroute_steps: normalizedSteps,
    reroute_total_mins: rerouteTotal,
    direct_route_est_mins: directTotal,
    estimated_time_saved_mins: reconciledSaved,
  };
}
