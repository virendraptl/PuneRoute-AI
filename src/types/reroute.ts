export type OutputLanguage = "en" | "hi" | "mr";

export type IncidentType =
  | "waterlogging"
  | "breakdown"
  | "construction"
  | "accident"
  | "congestion"
  | "other";

export type SeverityLevel = "LOW" | "MEDIUM" | "HIGH";

export type ModeSlug = "auto" | "pune_metro" | "pmpml_bus" | "walk" | "cab";

export type AlternateModeSlug =
  | "own_car"
  | "own_two_wheeler"
  | "cab_ola_uber"
  | "bike_taxi_rapido";

export interface GeoPoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface RerouteStep {
  step: number;
  mode: ModeSlug;
  from: string;
  to: string;
  est_mins: number;
  note: string;
}

export interface AlternateOption {
  mode: AlternateModeSlug;
  est_mins: number;
  route_corridor: string;
  rough_cost_note: string;
  caveat: string;
}

export interface RerouteResult {
  is_valid_traffic_alert: boolean;
  incident_type: IncidentType;
  severity: SeverityLevel;
  confidence: number;
  blocked_corridors: string[];
  affected_landmarks: string[];
  summary: string;
  recommended_modes: ModeSlug[];
  reroute_steps: RerouteStep[];
  direct_route_est_mins: number;
  reroute_total_mins: number;
  estimated_time_saved_mins: number;
  tradeoff_note: string;
  alternate_options: AlternateOption[];
}

export type ResponseSource = "live" | "lru_cache" | "demo_fallback";

export interface RerouteApiResponse {
  data: RerouteResult;
  meta: {
    source: ResponseSource;
    model: string;
    elapsedMs: number;
    language: OutputLanguage;
    cachedAt?: string;
    diagnostic?: string;
    presetId?: string;
  };
}

export interface RerouteRequestPayload {
  origin: string;
  destination: string;
  originCoords?: GeoPoint;
  destinationCoords?: GeoPoint;
  incidentLocation?: string;
  incidentCoords?: GeoPoint;
  departureTime: string;
  alertText: string;
  language?: OutputLanguage;
  imageBase64?: string;
  imageMimeType?: string;
  bypassCache?: boolean;
  presetId?: string;
}

export type PlaceCategory =
  | "it_park"
  | "suburb"
  | "junction"
  | "metro_aqua"
  | "metro_purple"
  | "metro_interchange"
  | "live_address";

export interface CityPlace {
  name: string;
  address: string;
  category: PlaceCategory;
  area: string;
  lat: number;
  lng: number;
  aliases?: string[];
}

export interface CityTransitPack {
  id: string;
  name: string;
  state: string;
  disclaimer: string;
  places: CityPlace[];
  customVocabulary: string[];
  transitKnowledgeBasePrompt: string;
}

export interface RoutePreviewSegment {
  step: number;
  mode: ModeSlug;
  fromLabel: string;
  toLabel: string;
  estMins: number;
  coordinates: Array<[number, number]>; // [lat, lng]
}

export interface RoutePreviewGeometry {
  origin: GeoPoint;
  destination: GeoPoint;
  blockedPoint?: GeoPoint;
  blockedPath: Array<[number, number]>; // [lat, lng]
  optimizedSegments: RoutePreviewSegment[];
  snappedByOsrm: boolean;
}
