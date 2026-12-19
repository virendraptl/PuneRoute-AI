import type { GeoPoint, RerouteResult } from "@/types/reroute";

export interface DemoPreset {
  id: string;
  label: string;
  shortLabel: string;
  isPrimary?: boolean;
  badge: string;
  origin: string;
  originCoords: GeoPoint;
  destination: string;
  destinationCoords: GeoPoint;
  incidentLocation?: string;
  incidentCoords?: GeoPoint;
  departureTime: string;
  alertText: string;
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "wakad-waterlogging",
    label: "Load Wakad Waterlogging Demo",
    shortLabel: "Wakad Waterlogging",
    isPrimary: true,
    badge: "Monsoon Demo",
    origin: "Rajiv Gandhi Infotech Park, Phase 1, Hinjawadi, Pune 411057",
    originCoords: { lat: 18.5913, lng: 73.7389, label: "Hinjawadi Phase 1" },
    destination: "Phoenix Marketcity, Nagar Road, Viman Nagar, Pune 411014",
    destinationCoords: { lat: 18.5679, lng: 73.9143, label: "Viman Nagar" },
    incidentLocation: "Wakad Bridge, Mumbai-Bengaluru Highway (NH-48), Wakad, Pune 411057",
    incidentCoords: { lat: 18.5978, lng: 73.7647, label: "Wakad Bridge" },
    departureTime: "18:30",
    alertText:
      "Heavy waterlogging near Wakad bridge, traffic stalled both ways, buses not moving",
  },
  {
    id: "university-breakdown",
    label: "University Chowk Breakdown",
    shortLabel: "University Breakdown",
    badge: "Hinglish Alert",
    origin: "Baner Road, Near Balewadi Phata, Baner, Pune 411045",
    originCoords: { lat: 18.559, lng: 73.7868, label: "Baner Road" },
    destination: "Deccan Gymkhana Metro Station, JM Road, Deccan Gymkhana, Pune 411004",
    destinationCoords: { lat: 18.5158, lng: 73.8417, label: "Deccan Gymkhana" },
    incidentLocation: "Savitribai Phule Pune University Chowk, Ganeshkhind Road, Pune 411007",
    incidentCoords: { lat: 18.5416, lng: 73.829, label: "University Chowk" },
    departureTime: "18:15",
    alertText:
      "University Chowk pe PMPML bus breakdown ho gaya hai, Ganeshkhind road pe ek lane band hai, Baner se Shivajinagar heavy jam",
  },
  {
    id: "yerwada-construction",
    label: "Yerwada Construction",
    shortLabel: "Yerwada Girder Work",
    badge: "Lane Closure",
    origin: "East Avenue, Near Joggers Park, Kalyani Nagar, Pune 411006",
    originCoords: { lat: 18.5463, lng: 73.9033, label: "Kalyani Nagar" },
    destination: "EON Free Zone IT Park, Cluster C, Kharadi, Pune 411014",
    destinationCoords: { lat: 18.5515, lng: 73.9478, label: "EON IT Park Kharadi" },
    incidentLocation: "Shastri Nagar Chowk, Pune-Ahmednagar Highway, Yerwada, Pune 411006",
    incidentCoords: { lat: 18.5535, lng: 73.892, label: "Shastri Nagar Chowk" },
    departureTime: "19:00",
    alertText:
      "Girder work near Yerwada Shastri Nagar chowk on Nagar Road, two lanes closed towards Kharadi and Viman Nagar, bumper to bumper crawl",
  },
  {
    id: "meme-guardrail",
    label: "Meme / Invalid Guardrail",
    shortLabel: "Invalid Meme Test",
    badge: "Guardrail",
    origin: "Rajiv Gandhi Infotech Park, Phase 1, Hinjawadi, Pune 411057",
    originCoords: { lat: 18.5913, lng: 73.7389, label: "Hinjawadi Phase 1" },
    destination: "Phoenix Marketcity, Nagar Road, Viman Nagar, Pune 411014",
    destinationCoords: { lat: 18.5679, lng: 73.9143, label: "Viman Nagar" },
    incidentLocation: "Wakad Bridge, Mumbai-Bengaluru Highway (NH-48), Wakad, Pune 411057",
    incidentCoords: { lat: 18.5978, lng: 73.7647, label: "Wakad Bridge" },
    departureTime: "18:30",
    alertText: "Haha true Pune traffic meme lol",
  },
];

export const DEMO_FALLBACK_RESPONSES: Record<string, RerouteResult> = {
  "wakad-waterlogging": {
    is_valid_traffic_alert: true,
    incident_type: "waterlogging",
    severity: "HIGH",
    confidence: 0.94,
    blocked_corridors: [
      "Wakad Bridge (NH-48 Mula River Crossing)",
      "Hinjawadi–Wakad Connector Road",
      "Baner–University Chowk Highway Approach",
    ],
    affected_landmarks: ["Wakad Bridge", "Bhumkar Chowk", "Hinjawadi Phase 1"],
    summary:
      "Severe waterlogging has stalled both directions at Wakad Bridge and halted direct PMPML highway buses. Bypass Wakad via Dange Chowk/PCMC onto Pune Metro Purple Line, switch at Civil Court to Aqua Line up to Ramwadi, and take a short auto feeder into Viman Nagar.",
    recommended_modes: ["auto", "pune_metro", "walk"],
    reroute_steps: [
      {
        step: 1,
        mode: "auto",
        from: "Rajiv Gandhi Infotech Park, Phase 1, Hinjawadi",
        to: "PCMC Metro Station",
        est_mins: 24,
        note: "Skip Wakad Bridge completely by taking the Tathawade–Dange Chowk northern feeder to PCMC Metro.",
      },
      {
        step: 2,
        mode: "pune_metro",
        from: "PCMC Metro Station",
        to: "Civil Court Metro (Interchange)",
        est_mins: 22,
        note: "Elevated Purple Line completely bypasses NH-48 monsoon waterlogging and Old Mumbai-Pune Hwy bottlenecks.",
      },
      {
        step: 3,
        mode: "walk",
        from: "Civil Court Metro (Interchange)",
        to: "Civil Court Metro (Aqua Line Platform)",
        est_mins: 5,
        note: "Follow overhead interchange signage to switch to Eastbound Aqua Line towards Ramwadi.",
      },
      {
        step: 4,
        mode: "pune_metro",
        from: "Civil Court Metro (Interchange)",
        to: "Ramwadi Metro Station",
        est_mins: 18,
        note: "Direct elevated ride across Pune Station, Bund Garden, Yerwada, and Kalyani Nagar.",
      },
      {
        step: 5,
        mode: "auto",
        from: "Ramwadi Metro Station",
        to: "Phoenix Marketcity, Viman Nagar",
        est_mins: 10,
        note: "Last-mile meter auto or PMPML feeder via Symbiosis / Phoenix Marketcity stretch.",
      },
    ],
    direct_route_est_mins: 122,
    reroute_total_mins: 79,
    estimated_time_saved_mins: 43,
    tradeoff_note:
      "Requires one Metro interchange at Civil Court and short auto legs at both ends, but avoids ~2 hours of stalled waterlogged gridlock at Wakad Bridge. Estimated using curated Pune sprint data.",
    alternate_options: [
      {
        mode: "own_car",
        est_mins: 122,
        route_corridor: "Wakad Bridge -> Baner -> University Chowk -> Nagar Rd",
        rough_cost_note: "₹180–240 fuel",
        caveat: "High stall & engine-hydro-lock risk near flooded Wakad Bridge approaches.",
      },
      {
        mode: "own_two_wheeler",
        est_mins: 92,
        route_corridor: "Hinjawadi -> Sus -> Pashan -> Senapati Bapat Rd -> Sangamwadi -> Viman Nagar",
        rough_cost_note: "₹65–90 fuel",
        caveat: "Slippery wet roads and splash risk; carry rain gear and avoid low-lying underpasses.",
      },
      {
        mode: "cab_ola_uber",
        est_mins: 118,
        route_corridor: "NH-48 / Sus Bypass -> Aundh -> Sangamwadi -> Viman Nagar",
        rough_cost_note: "₹520–780 (peak rain surge)",
        caveat: "High cancellation rate from Hinjawadi Phase 1 during 6:30 PM monsoon peak.",
      },
      {
        mode: "bike_taxi_rapido",
        est_mins: 88,
        route_corridor: "Hinjawadi -> Sus–Pashan -> Baner Bypass -> Yerwada -> Viman Nagar",
        rough_cost_note: "₹210–300",
        caveat: "Limited rider availability in heavy rain; wet-weather exposure across 22+ km.",
      },
    ],
  },

  "university-breakdown": {
    is_valid_traffic_alert: true,
    incident_type: "breakdown",
    severity: "MEDIUM",
    confidence: 0.91,
    blocked_corridors: [
      "Ganeshkhind Road (Eastbound near University Chowk)",
      "Baner–SPPU Approach Lane",
    ],
    affected_landmarks: ["University Chowk", "Savitribai Phule Pune University", "Baner Road"],
    summary:
      "A PMPML bus breakdown at University Chowk has blocked one lane on Ganeshkhind Road, causing slow-moving backups from Baner toward Shivajinagar. Take an auto via Pashan–Kothrud to Nal Stop on Aqua Line Metro for a predictable hop into Deccan Gymkhana.",
    recommended_modes: ["auto", "pune_metro", "walk"],
    reroute_steps: [
      {
        step: 1,
        mode: "auto",
        from: "Baner Road, Near Balewadi Phata",
        to: "Nal Stop Metro Station",
        est_mins: 20,
        note: "Cut south via Pashan Circle and Paud Road to completely avoid the Ganeshkhind Rd lane bottleneck.",
      },
      {
        step: 2,
        mode: "pune_metro",
        from: "Nal Stop Metro Station",
        to: "Deccan Gymkhana Metro Station",
        est_mins: 6,
        note: "Two quick elevated stops directly into Deccan Gymkhana; continue 3 stops to Civil Court -> Shivajinagar if needed.",
      },
      {
        step: 3,
        mode: "walk",
        from: "Deccan Gymkhana Metro Station",
        to: "JM Road, Deccan Gymkhana",
        est_mins: 6,
        note: "Short walk via Deccan / Sambhaji Bridge; or connect via Civil Court Purple Line for Shivajinagar (+10 mins).",
      },
    ],
    direct_route_est_mins: 56,
    reroute_total_mins: 32,
    estimated_time_saved_mins: 24,
    tradeoff_note:
      "Slight detour south toward Paud Road adds ~₹120 auto fare, but skips single-lane evening choke at University Chowk. Curated sprint estimate.",
    alternate_options: [
      {
        mode: "own_car",
        est_mins: 56,
        route_corridor: "Baner Rd -> University Chowk -> Ganeshkhind Rd -> Shivajinagar",
        rough_cost_note: "₹80–110 fuel",
        caveat: "Bumper-to-bumper merge past the broken-down bus at SPPU gate.",
      },
      {
        mode: "own_two_wheeler",
        est_mins: 38,
        route_corridor: "Baner -> Pashan -> Senapati Bapat Rd -> FC Rd / Deccan",
        rough_cost_note: "₹30–45 fuel",
        caveat: "Moderate evening congestion near Senapati Bapat Rd signals.",
      },
      {
        mode: "cab_ola_uber",
        est_mins: 54,
        route_corridor: "Baner Rd -> University Chowk -> Shivajinagar",
        rough_cost_note: "₹240–340",
        caveat: "Drivers frequently get stuck at the Baner-Aundh merge before pickup.",
      },
      {
        mode: "bike_taxi_rapido",
        est_mins: 35,
        route_corridor: "Baner -> Pashan -> Law College Rd -> Deccan",
        rough_cost_note: "₹95–140",
        caveat: "Quickest single-mode road bypass if traveling light.",
      },
    ],
  },

  "yerwada-construction": {
    is_valid_traffic_alert: true,
    incident_type: "construction",
    severity: "HIGH",
    confidence: 0.93,
    blocked_corridors: [
      "Nagar Road Eastbound (Yerwada – Shastri Nagar Chowk)",
      "Golf Club – Gunjan Chowk Merge",
    ],
    affected_landmarks: ["Yerwada", "Shastri Nagar Chowk", "Kalyani Nagar"],
    summary:
      "Two-lane girder work closure near Shastri Nagar Chowk has severely jammed Nagar Road toward Viman Nagar and Kharadi. Ride Pune Metro Aqua Line from Kalyani Nagar to Ramwadi to fly over the construction zone, then take an auto feeder along Wadgaon Sheri bypass to EON IT Park Kharadi.",
    recommended_modes: ["walk", "pune_metro", "auto"],
    reroute_steps: [
      {
        step: 1,
        mode: "walk",
        from: "East Avenue, Kalyani Nagar",
        to: "Kalyani Nagar Metro Station",
        est_mins: 7,
        note: "Walk or hop a quick ₹30 e-rickshaw to the Aqua Line station.",
      },
      {
        step: 2,
        mode: "pune_metro",
        from: "Kalyani Nagar Metro Station",
        to: "Ramwadi Metro Station",
        est_mins: 5,
        note: "Elevated viaduct clears the entire Shastri Nagar girder-work choke point in minutes.",
      },
      {
        step: 3,
        mode: "auto",
        from: "Ramwadi Metro Station",
        to: "EON Free Zone IT Park, Kharadi",
        est_mins: 18,
        note: "Use Wadgaon Sheri / Sainikwadi internal corridor for Kharadi EON IT Park, or turn left for Viman Nagar (~8 mins).",
      },
    ],
    direct_route_est_mins: 58,
    reroute_total_mins: 30,
    estimated_time_saved_mins: 28,
    tradeoff_note:
      "Ramwadi is the current Aqua Line terminus, so Kharadi commuters still need an 18-min feeder leg; Viman Nagar commuters arrive even faster (~20 mins total).",
    alternate_options: [
      {
        mode: "own_car",
        est_mins: 58,
        route_corridor: "Nagar Rd -> Shastri Nagar -> Kharadi Bypass",
        rough_cost_note: "₹90–130 fuel",
        caveat: "Severe two-lane funnel at Shastri Nagar girder site during 7 PM peak.",
      },
      {
        mode: "own_two_wheeler",
        est_mins: 36,
        route_corridor: "Kalyani Nagar -> Wadgaon Sheri internal lanes -> Kharadi",
        rough_cost_note: "₹35–50 fuel",
        caveat: "Narrow neighborhood lanes with evening local traffic.",
      },
      {
        mode: "cab_ola_uber",
        est_mins: 55,
        route_corridor: "Kalyani Nagar -> Mundhwa Bridge -> Kharadi Bypass",
        rough_cost_note: "₹260–380",
        caveat: "Mundhwa Chowk also sees heavy 7 PM IT-park spillover.",
      },
      {
        mode: "bike_taxi_rapido",
        est_mins: 34,
        route_corridor: "Kalyani Nagar -> Wadgaon Sheri -> Viman Nagar / Kharadi",
        rough_cost_note: "₹100–150",
        caveat: "Good solo alternative if Metro station walk isn't convenient.",
      },
    ],
  },

  "meme-guardrail": {
    is_valid_traffic_alert: false,
    incident_type: "other",
    severity: "LOW",
    confidence: 0.98,
    blocked_corridors: [],
    affected_landmarks: [],
    summary:
      "This input appears to be a casual joke or meme rather than an actionable Pune traffic incident. Please enter a specific road alert (e.g., waterlogging, bus breakdown, lane closure) or upload a real road photo to generate a multimodal reroute.",
    recommended_modes: [],
    reroute_steps: [],
    direct_route_est_mins: 0,
    reroute_total_mins: 0,
    estimated_time_saved_mins: 0,
    tradeoff_note:
      "Guardrail active: no detour generated because no verified corridor disruption was described.",
    alternate_options: [],
  },
};

export function matchDemoPreset(
  origin: string,
  destination: string,
  alertText: string,
  presetId?: string
): DemoPreset | null {
  // 1. Direct preset ID match if client tracked it and alert still matches closely
  if (presetId) {
    const byId = DEMO_PRESETS.find((p) => p.id === presetId);
    if (byId) {
      const normIn = alertText.trim().toLowerCase();
      const normPreset = byId.alertText.trim().toLowerCase();
      if (normIn === normPreset || normIn.includes(normPreset.slice(0, 24))) {
        return byId;
      }
    }
  }

  const normAlert = alertText.trim().toLowerCase();
  const normOrigin = origin.trim().toLowerCase();
  const normDest = destination.trim().toLowerCase();

  // 2. Exact match on alertText + origin + destination
  for (const preset of DEMO_PRESETS) {
    if (
      preset.alertText.trim().toLowerCase() === normAlert &&
      preset.origin.trim().toLowerCase() === normOrigin &&
      preset.destination.trim().toLowerCase() === normDest
    ) {
      return preset;
    }
  }

  // 3. Match on exact preset alert text alone (tolerates slight address tweaks)
  for (const preset of DEMO_PRESETS) {
    if (preset.alertText.trim().toLowerCase() === normAlert) {
      return preset;
    }
  }

  return null;
}
