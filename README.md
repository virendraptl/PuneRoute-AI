# PuneRoute AI

**Smart Multimodal Commute & Incident Rerouter for Pune** — built under the **AI for India** theme using Google Gemini models and containerized for **Google Cloud Run**.

PuneRoute AI turns messy crowdsourced traffic alerts (WhatsApp/X-style text in English, Hinglish, Hindi, or Marathi, spoken voice notes, and/or uploaded road photos) into a strict-schema severity triage, multimodal detour plan (Pune Metro Aqua & Purple Lines, PMPML feeder buses, autos, and walking), and alternate mode comparison grounded in an in-app curated Pune transit knowledge base.

> **Data Disclaimer:** Grounded in curated Pune sprint sample data (operational Aqua Line Vanaz–Ramwadi, Purple Line PCMC–Swargate via Civil Court interchange, PMPML feeders, and autos) — **not** live GTFS or real-time Ola/Uber/Google Maps telemetry.

---

## Key Features & Google Gemini Models

All Gemini API calls execute strictly **server-side** via `@google/genai` (Interactions API) so `GEMINI_API_KEY` is never exposed to the browser.

| Capability | Google Model | API Route | Details |
| :--- | :--- | :--- | :--- |
| **Multimodal Triage, Vision, Guardrail, Rerouting & Localization** | `gemini-3.5-flash-lite` (`thinking_level: "minimal"`) | `POST /api/reroute` | Single fast call accepting text + optional compressed road photo, enforcing a strict JSON schema (`response_format`). |
| **Multilingual Voice Alert Input** | `gemini-transcribe-1` (`v1beta`) | `POST /api/transcribe` | Records microphone audio in English, Hinglish, Hindi, or Marathi (`smart` mode) with **custom vocabulary** of ~60 Pune landmarks (*Hinjawadi, Wakad, Yerwada, Swargate, Shivajinagar, PMPML*, etc.). |
| **Opt-In Voice Read-Aloud (TTS)** | `gemini-3.8-flash-lite-tts` (`v1beta`) | `POST /api/tts` | **Off by default.** Only runs when a commuter explicitly enables *Voice Read-Aloud* and clicks *Listen to Reroute*, returning natural `audio/wav` speech in English, Hindi, or Marathi. |

### Inside `POST /api/reroute` (`gemini-3.5-flash-lite`)
1. **Messy Alert NLP**: Parses informal WhatsApp/X forwards (English, Hinglish, Hindi, Marathi) into structured corridors and landmarks.
2. **Multimodal Road Photo Analysis**: Inspects uploaded photos (auto-resized client-side to ≤1280px JPEG) for waterlogging, breakdowns, lane closures, or unrelated/meme content.
3. **Guardrail & Severity Calibration**:
   - Sets `is_valid_traffic_alert: false` with empty `blocked_corridors`, `reroute_steps`, and `alternate_options` for jokes, memes, captions, or unrelated photos.
   - Calibrates `HIGH` (full closure / severe flooding / multi-lane gridlock), `MEDIUM` (single-lane breakdown / partial flow), and `LOW` (minor delay / invalid alert).
4. **Pune Transit KB Grounding**: Uses only operational **Aqua Line (Vanaz–Ramwadi)** and **Purple Line (PCMC–Swargate)** stations via **Civil Court interchange**, with explicit instructions never to invent non-operational Line 3 (Hinjawadi Metro) stations.
5. **Output Language Switcher (`EN` / `हिंदी` / `मराठी`)**: Localizes human-readable prose (`summary`, step notes, tradeoffs, caveats) while keeping JSON keys and enum slugs strictly in English for reliable UI rendering.

---

## Non-AI Engineering, UX & Resilience Layer

- **Default Dark UI + Light/Dark Toggle**: High-contrast dark commuter command-center aesthetic by default (`localStorage` persisted, zero theme flash) with a 1-click Sun/Moon toggle in the header.
- **Exact Street-Level Pune Addresses + GPS + Direct Coordinates**: All ~70 curated Pune IT parks, suburbs, junctions, and operational Metro stations include full street addresses, PIN codes, and WGS-84 coordinates (`src/data/cities/pune.ts`), backed by live Pune-bounded search (`GET /api/geocode`), 1-click **Use GPS**, and an optional **Coords (`lat, lng` or Google Maps URL)** pin input across **Origin**, **Destination**, and **Blocked / Incident Location** for meter-level routing & map preview accuracy.
- **Route Detour Snapshot Preview (Red Blocked vs. Green/Blue Optimized)**: Geo-accurate map snapshot card (`POST /api/route-preview` + HTML5 canvas over Dark-filtered / Light OpenStreetMap tiles with Esri fallback) plotting the original blocked highway in **dashed crimson red** vs. the optimized detour in **emerald green** (feeder/road legs, road-snapped via OSRM with instant curve fallback) and **electric blue** (operational Pune Metro Aqua/Purple elevated viaducts), complete with **Save PNG** and **Open in Maps**.
- **4 Demo Presets & Fallback Safety**:
  1. **Load Wakad Waterlogging Demo** *(Primary 1-click)*: Hinjawadi Phase 1 → Viman Nagar (`18:30`, severe monsoon waterlogging)
  2. **University Chowk Breakdown**: Baner → Shivajinagar / Deccan (`18:15`, Hinglish bus breakdown alert)
  3. **Yerwada Construction**: Kalyani Nagar / Yerwada → Kharadi / Viman Nagar (`19:00`, girder work lane closure)
  4. **Meme / Invalid Guardrail**: Hinjawadi Phase 1 → Viman Nagar (`18:30`, `"Haha true Pune traffic meme lol"`)
- **Timeout, Auto-Retry & Diagnostics**:
  - Client forwards `AbortSignal` into `fetch` with a `30000ms` timeout and 1 automatic retry (`500ms` backoff) on timeout, network error, or `502`/`503`/`504`.
  - Every API route is wrapped in `try/catch` to return clean JSON (never HTML 502).
  - Exact HTTP status, error code, elapsed ms, and SDK error message are logged and surfaced in the alert banner if a preset falls back to `DEMO_FALLBACK_RESPONSES` (with a **Retry Live Analysis** button).
- **Session LRU Cache**: In-memory LRU cache (`max 50 entries`, `15-min TTL`) keyed by normalized `origin + destination + departureTime + language + alertText + imageHash`. Demo fallbacks are **never** cached in the LRU. Served cache hits show a **Cached (session)** pill.
- **Public Share Protection**: Lightweight per-IP rate limiting (`40 req / 5 min`), strict MIME/size checks on image & audio payloads, and Zod schema validation + math reconciliation (`direct_route_est_mins - reroute_total_mins = estimated_time_saved_mins`).
- **One-Click WhatsApp Share & Judge JSON Toggle**: Formats the detour plan into a ready-to-forward WhatsApp message (`wa.me`) or clipboard copy, plus a **View Raw JSON** toggle for inspecting the strict schema output.

---

## Strict JSON Response Schema (`/api/reroute`)

```json
{
  "is_valid_traffic_alert": true,
  "incident_type": "waterlogging | breakdown | construction | accident | congestion | other",
  "severity": "LOW | MEDIUM | HIGH",
  "confidence": 0.94,
  "blocked_corridors": ["string"],
  "affected_landmarks": ["string"],
  "summary": "string",
  "recommended_modes": ["auto", "pune_metro", "pmpml_bus", "walk", "cab"],
  "reroute_steps": [
    { "step": 1, "mode": "auto", "from": "string", "to": "string", "est_mins": 20, "note": "string" }
  ],
  "direct_route_est_mins": 110,
  "reroute_total_mins": 82,
  "estimated_time_saved_mins": 28,
  "tradeoff_note": "string",
  "alternate_options": [
    {
      "mode": "own_car | own_two_wheeler | cab_ola_uber | bike_taxi_rapido",
      "est_mins": 110,
      "route_corridor": "string",
      "rough_cost_note": "string",
      "caveat": "string"
    }
  ]
}
```

---

## API Endpoints

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/api/health` | `GET` | Cloud Run health/readiness check (reports `status`, `city`, `keyConfigured`, `cacheEntries`). |
| `/api/reroute` | `POST` | Multimodal incident triage & Pune detour plan (`gemini-3.5-flash-lite` + LRU cache + preset fallbacks). |
| `/api/transcribe` | `POST` | Speech-to-text voice alert transcription (`gemini-transcribe-1` with Pune custom vocabulary). |
| `/api/tts` | `POST` | On-demand WAV speech read-aloud (`gemini-3.8-flash-lite-tts`, opt-in only). |
| `/api/geocode` | `GET` | Pune-bounded live street/building search (`?q=`) via optional Google Places API (New) or free Photon + OSM Nominatim with progressive comma-segment fallback, plus GPS reverse geocoding (`?lat=&lng=`). |
| `/api/route-preview` | `POST` | Computes road-snapped (OSRM) blocked route + operational Pune Metro & feeder coordinates for the map snapshot. |

---

## Project Structure

```text
PuneRoute-AI/
├── Dockerfile                        # Multi-stage Node 22 standalone build for Google Cloud Run
├── .dockerignore
├── .env.example                      # Template for GEMINI_API_KEY
├── next.config.ts                    # output: "standalone"
├── public/
│   └── icon.svg                      # Static PuneRoute SVG favicon
└── src/
    ├── app/
    │   ├── layout.tsx                # Metadata, Plus Jakarta Sans font, static icon link
    │   ├── page.tsx                  # Main entry page
    │   ├── globals.css               # Tailwind CSS v4 base styles
    │   └── api/
    │       ├── health/route.ts
    │       ├── reroute/route.ts
    │       ├── transcribe/route.ts
    │       └── tts/route.ts
    ├── components/
    │   ├── PuneRouteApp.tsx          # Main layout, presets, language toggle, form & photo upload
    │   ├── PlaceAutocomplete.tsx     # Accessible combobox over ~64 Pune locations
    │   ├── VoiceRecorderButton.tsx   # MediaRecorder -> /api/transcribe
    │   └── ResultPanel.tsx           # KPI bar, timeline, opt-in TTS, WhatsApp share, raw JSON
    ├── data/
    │   ├── cities/pune.ts            # Modular CityTransitPack (Pune KB + places + vocabulary)
    │   └── presets.ts                # 4 presets + DEMO_FALLBACK_RESPONSES
    ├── lib/
    │   ├── gemini.ts                 # @google/genai client, prompt builder, diagnostic parser
    │   ├── schema.ts                 # Strict JSON Schema + Zod validator & normalizer
    │   ├── lru-cache.ts              # 50-entry / 15-min TTL in-memory LRU cache
    │   ├── rate-limit.ts             # Per-IP sliding-window rate limiter
    │   └── client-utils.ts           # Image compression, 30s retry fetch, WhatsApp & TTS scripts
    └── types/
        └── reroute.ts                # Shared TypeScript interfaces
```

---

## Local Development

### Prerequisites
- Node.js `>= 20` (tested on Node `22.12`)
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)

### Setup & Run
1. Copy `.env.example` to `.env.local` and paste your key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   ```
   > **Windows note:** Next.js gives OS environment variables precedence over `.env.local`. If you previously set an older `GEMINI_API_KEY` in Windows User environment variables, clear it before running `npm run dev`.

2. Install dependencies and start the dev server:
   ```bash
   npm install
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

### Quality Checks
```bash
npm run typecheck   # TypeScript strict check
npm run build       # Standalone production build
```

---

## Deploy to Google Cloud Run (Public Shareable URL)

This repository is ready for **Google Cloud Run** (`Dockerfile` listens on `0.0.0.0:8080` and serves Next.js `standalone`).

### Option A: Zero-CLI Continuous Deploy from GitHub (Recommended)
1. Open [Google Cloud Console → Cloud Run](https://console.cloud.google.com/run).
2. Click **Deploy container → Service** → choose **Continuously deploy from a repository** and select **`PuneRoute-AI`**.
3. Build configuration: **Dockerfile** (auto-detected at repo root).
4. Region: **`asia-south1` (Mumbai)** for lowest latency in Pune.
5. Authentication: **Allow unauthenticated invocations** (makes the HTTPS URL publicly shareable).
6. Under **Variables & Secrets**, add `GEMINI_API_KEY` (or mount it from **Secret Manager**).
7. Optional for live demos: set **Minimum instances = `1`** to eliminate cold starts and keep the session LRU cache warm.
8. Click **Create** to receive your shareable `https://puneroute-ai-xxxx.run.app` link.

### Option B: Deploy via `gcloud` CLI
```bash
gcloud config set project YOUR_GCP_PROJECT_ID

gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com

gcloud run deploy puneroute-ai \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --timeout 60 \
  --set-env-vars GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
```

### Optional Local Docker Test
```bash
docker build -t puneroute-ai .
docker run -p 8080:8080 -e GEMINI_API_KEY="YOUR_GEMINI_API_KEY" puneroute-ai
```
Then open [http://localhost:8080](http://localhost:8080).
