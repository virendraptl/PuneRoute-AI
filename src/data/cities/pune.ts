import type { CityTransitPack } from "@/types/reroute";

export const PUNE_TRANSIT_PACK: CityTransitPack = {
  id: "pune",
  name: "Pune",
  state: "Maharashtra",
  disclaimer:
    "Curated sprint sample data for Pune (Aqua & Purple Metro lines, PMPML feeders, autos) — not live GTFS or real-time Maps telemetry.",
  places: [
    // Major IT Parks & Business Hubs
    {
      name: "Hinjawadi Phase 1",
      category: "it_park",
      area: "West Pune / PCMC",
      aliases: ["Hinjewadi Phase 1", "Rajiv Gandhi Infotech Park Phase 1", "Infosys Circle"],
    },
    {
      name: "Hinjawadi Phase 2",
      category: "it_park",
      area: "West Pune / PCMC",
      aliases: ["Hinjewadi Phase 2", "Wipro Circle"],
    },
    {
      name: "Hinjawadi Phase 3",
      category: "it_park",
      area: "West Pune / PCMC",
      aliases: ["Hinjewadi Phase 3", "TCS Sahyadri Park", "Megapolis"],
    },
    {
      name: "Kharadi (EON IT Park)",
      category: "it_park",
      area: "East Pune",
      aliases: ["EON IT Park", "World Trade Center Kharadi", "WTC Kharadi"],
    },
    {
      name: "Magarpatta City",
      category: "it_park",
      area: "East Pune / Hadapsar",
      aliases: ["Cybercity Magarpatta", "Seasons Mall"],
    },
    {
      name: "SP Infocity (Phursungi)",
      category: "it_park",
      area: "South-East Pune",
      aliases: ["Fursungi", "Hadapsar IT Park"],
    },
    {
      name: "Balewadi High Street",
      category: "it_park",
      area: "West Pune",
      aliases: ["Balewadi", "Baner-Balewadi"],
    },
    {
      name: "Commerzone (Yerwada)",
      category: "it_park",
      area: "North-East Pune",
      aliases: ["Business Bay", "Panchshil Tech Park Yerwada"],
    },

    // Major Suburbs & Residential Hubs
    {
      name: "Viman Nagar",
      category: "suburb",
      area: "East Pune",
      aliases: ["Phoenix Marketcity", "Symbiosis Viman Nagar", "Pune Airport"],
    },
    {
      name: "Kalyani Nagar",
      category: "suburb",
      area: "East Pune",
      aliases: ["Joggers Park", "East Avenue"],
    },
    {
      name: "Koregaon Park",
      category: "suburb",
      area: "Central-East Pune",
      aliases: ["KP", "North Main Road"],
    },
    {
      name: "Baner",
      category: "suburb",
      area: "West Pune",
      aliases: ["Baner Road", "Pan Card Club Road"],
    },
    {
      name: "Aundh",
      category: "suburb",
      area: "North-West Pune",
      aliases: ["Parihar Chowk", "Bremen Chowk", "Westend Mall"],
    },
    {
      name: "Wakad",
      category: "suburb",
      area: "West Pune / PCMC",
      aliases: ["Bhumkar Chowk", "Dange Chowk"],
    },
    {
      name: "Pimple Saudagar",
      category: "suburb",
      area: "PCMC",
      aliases: ["Kokane Chowk", "Shivar Garden"],
    },
    {
      name: "Kothrud",
      category: "suburb",
      area: "West Pune",
      aliases: ["Paud Road", "Karve Statue", "MIT Kothrud"],
    },
    {
      name: "Bavdhan",
      category: "suburb",
      area: "West Pune",
      aliases: ["NDA Pashan Road"],
    },
    {
      name: "Pashan",
      category: "suburb",
      area: "West Pune",
      aliases: ["NCL Pune", "Sus Road"],
    },
    {
      name: "Hadapsar",
      category: "suburb",
      area: "East Pune",
      aliases: ["Gadital", "Amanora Park Town"],
    },
    {
      name: "Wagholi",
      category: "suburb",
      area: "North-East Pune",
      aliases: ["Kesnand Phata", "Nagar Road"],
    },
    {
      name: "Lohegaon (Pune Airport)",
      category: "suburb",
      area: "North-East Pune",
      aliases: ["Pune Airport", "Dhanori"],
    },
    {
      name: "Kondhwa",
      category: "suburb",
      area: "South Pune",
      aliases: ["NIBM Road", "Undri"],
    },
    {
      name: "Katraj",
      category: "suburb",
      area: "South Pune",
      aliases: ["Katraj Chowk", "Bharati Vidyapeeth"],
    },
    {
      name: "Sinhagad Road",
      category: "suburb",
      area: "South-West Pune",
      aliases: ["Dhayari", "Vadgaon Budruk", "Rajaram Bridge"],
    },
    {
      name: "Warje",
      category: "suburb",
      area: "South-West Pune",
      aliases: ["Warje Malwadi", "Mai Mangeshkar Hospital"],
    },
    {
      name: "Camp (MG Road)",
      category: "suburb",
      area: "Central Pune",
      aliases: ["MG Road", "East Street", "Pulgate"],
    },
    {
      name: "FC Road (Fergusson College)",
      category: "suburb",
      area: "Central Pune",
      aliases: ["JM Road", "Goodluck Chowk"],
    },
    {
      name: "Vishrantwadi",
      category: "suburb",
      area: "North Pune",
      aliases: ["Tingre Nagar", "Alandi Road"],
    },
    {
      name: "Chinchwad",
      category: "suburb",
      area: "PCMC",
      aliases: ["Akurdi", "Nigdi", "Pimpri"],
    },
    {
      name: "Ravet",
      category: "suburb",
      area: "PCMC / West",
      aliases: ["Punawale", "Kiwaale"],
    },

    // Key Choke Points & Road Junctions
    {
      name: "Wakad Bridge",
      category: "junction",
      area: "NH-48 / West Pune",
      aliases: ["Wakad Flyover", "Mula River Bridge Wakad"],
    },
    {
      name: "University Chowk",
      category: "junction",
      area: "Ganeshkhind Road",
      aliases: ["SPPU Chowk", "Savitribai Phule Pune University", "Pune University"],
    },
    {
      name: "Chandni Chowk",
      category: "junction",
      area: "West Pune / NH-48",
      aliases: ["Chandani Chowk", "NDA Chowk"],
    },
    {
      name: "Navale Bridge",
      category: "junction",
      area: "South-West Pune / NH-48",
      aliases: ["Narhe", "Wadgaon Bridge"],
    },
    {
      name: "Shastri Nagar Chowk (Yerwada)",
      category: "junction",
      area: "Nagar Road",
      aliases: ["Yerwada Junction", "Golf Club Chowk"],
    },
    {
      name: "Kharadi Bypass",
      category: "junction",
      area: "Nagar Road / East Pune",
      aliases: ["Chandan Nagar", "Kharadi Chowk"],
    },
    {
      name: "Sancheti Chowk",
      category: "junction",
      area: "Shivajinagar",
      aliases: ["COEP Chowk", "Old Mumbai Pune Highway"],
    },
    {
      name: "Bhumkar Chowk",
      category: "junction",
      area: "Wakad / Hinjawadi",
      aliases: ["Wakad Chowk", "Mumbai Bengaluru Highway"],
    },

    // Operational Pune Metro — Interchange
    {
      name: "Civil Court Metro (Interchange)",
      category: "metro_interchange",
      area: "Central Pune (Aqua ↔ Purple)",
      aliases: ["District Court Metro", "Civil Court", "Interchange"],
    },

    // Operational Pune Metro — Aqua Line (Vanaz ↔ Ramwadi)
    {
      name: "Vanaz Metro Station",
      category: "metro_aqua",
      area: "Aqua Line (West Terminus)",
      aliases: ["Vanaz", "Kothrud Metro"],
    },
    {
      name: "Anand Nagar Metro Station",
      category: "metro_aqua",
      area: "Aqua Line",
      aliases: ["Anand Nagar Kothrud"],
    },
    {
      name: "Ideal Colony Metro Station",
      category: "metro_aqua",
      area: "Aqua Line",
    },
    {
      name: "Nal Stop Metro Station",
      category: "metro_aqua",
      area: "Aqua Line",
      aliases: ["Nal Stop", "Karve Road"],
    },
    {
      name: "Garware College Metro Station",
      category: "metro_aqua",
      area: "Aqua Line",
    },
    {
      name: "Deccan Gymkhana",
      category: "metro_aqua",
      area: "Aqua Line / Central Pune",
      aliases: ["Deccan Metro", "Deccan"],
    },
    {
      name: "Chhatrapati Sambhaji Udyan Metro",
      category: "metro_aqua",
      area: "Aqua Line",
      aliases: ["Sambhaji Park"],
    },
    {
      name: "PMC Metro Station",
      category: "metro_aqua",
      area: "Aqua Line",
      aliases: ["PMC Bhavan", "Pune Municipal Corporation"],
    },
    {
      name: "Mangalwar Peth Metro Station",
      category: "metro_aqua",
      area: "Aqua Line",
      aliases: ["RTO Pune"],
    },
    {
      name: "Pune Railway Station Metro",
      category: "metro_aqua",
      area: "Aqua Line / Central",
      aliases: ["Pune Junction", "Pune Station"],
    },
    {
      name: "Ruby Hall Clinic Metro",
      category: "metro_aqua",
      area: "Aqua Line",
      aliases: ["Sassoon Road", "Ruby Hall"],
    },
    {
      name: "Bund Garden Metro Station",
      category: "metro_aqua",
      area: "Aqua Line",
      aliases: ["Bund Garden", "Sangamwadi"],
    },
    {
      name: "Yerwada Metro Station",
      category: "metro_aqua",
      area: "Aqua Line",
      aliases: ["Yerwada", "Yerawada"],
    },
    {
      name: "Kalyani Nagar Metro Station",
      category: "metro_aqua",
      area: "Aqua Line",
    },
    {
      name: "Ramwadi Metro Station",
      category: "metro_aqua",
      area: "Aqua Line (East Terminus)",
      aliases: ["Ramwadi", "Viman Nagar Metro"],
    },

    // Operational Pune Metro — Purple Line (PCMC ↔ Swargate)
    {
      name: "PCMC Metro Station",
      category: "metro_purple",
      area: "Purple Line (North Terminus)",
      aliases: ["Pimpri", "PCMC Bhavan"],
    },
    {
      name: "Sant Tukaram Nagar Metro",
      category: "metro_purple",
      area: "Purple Line",
      aliases: ["Vallabhnagar ST Stand"],
    },
    {
      name: "Bhosari (Nashik Phata) Metro",
      category: "metro_purple",
      area: "Purple Line",
      aliases: ["Nashik Phata", "Bhosari"],
    },
    {
      name: "Kasarwadi Metro Station",
      category: "metro_purple",
      area: "Purple Line",
    },
    {
      name: "Phugewadi Metro Station",
      category: "metro_purple",
      area: "Purple Line",
    },
    {
      name: "Dapodi Metro Station",
      category: "metro_purple",
      area: "Purple Line",
    },
    {
      name: "Bopodi Metro Station",
      category: "metro_purple",
      area: "Purple Line",
    },
    {
      name: "Khadki Metro Station",
      category: "metro_purple",
      area: "Purple Line",
    },
    {
      name: "Shivajinagar",
      category: "metro_purple",
      area: "Purple Line / Central Hub",
      aliases: ["Shivajinagar Metro", "Shivajinagar Bus Stand"],
    },
    {
      name: "Kasba Peth Metro Station",
      category: "metro_purple",
      area: "Purple Line (Underground)",
    },
    {
      name: "Mandai Metro Station",
      category: "metro_purple",
      area: "Purple Line (Underground)",
      aliases: ["Mahatma Phule Mandai", "Tulshibaug"],
    },
    {
      name: "Swargate",
      category: "metro_purple",
      area: "Purple Line (South Terminus)",
      aliases: ["Swargate Metro", "Swargate ST Stand"],
    },
  ],
  customVocabulary: [
    "Hinjawadi",
    "Hinjewadi",
    "Wakad",
    "Wakad Bridge",
    "Bhumkar Chowk",
    "Viman Nagar",
    "Kalyani Nagar",
    "Koregaon Park",
    "Yerwada",
    "Yerawada",
    "Shastri Nagar",
    "Kharadi",
    "EON IT Park",
    "Magarpatta",
    "Hadapsar",
    "Wagholi",
    "Baner",
    "Balewadi",
    "Aundh",
    "Pashan",
    "Bavdhan",
    "Kothrud",
    "Vanaz",
    "Nal Stop",
    "Deccan Gymkhana",
    "Shivajinagar",
    "Civil Court",
    "Swargate",
    "Mandai",
    "Kasba Peth",
    "PCMC",
    "Nashik Phata",
    "Dapodi",
    "Bopodi",
    "Khadki",
    "Phugewadi",
    "Kasarwadi",
    "Ramwadi",
    "Bund Garden",
    "Ruby Hall",
    "University Chowk",
    "Ganeshkhind Road",
    "Chandni Chowk",
    "Navale Bridge",
    "Katraj",
    "Sinhagad Road",
    "Kondhwa",
    "Warje",
    "PMPML",
    "Pune Metro",
    "Aqua Line",
    "Purple Line",
    "Nagar Road",
    "Paud Road",
    "Karve Road",
    "Pimple Saudagar",
    "Lohegaon",
  ],
  transitKnowledgeBasePrompt: `
CURATED PUNE TRANSIT KNOWLEDGE BASE (SPRINT SAMPLE DATA — NOT LIVE GTFS):
1. OPERATIONAL PUNE METRO LINES (ONLY use these real operational stations & interchange):
   - Aqua Line (East-West, ~35 mins end-to-end, freq 7-10 mins peak):
     Vanaz <-> Anand Nagar <-> Ideal Colony <-> Nal Stop <-> Garware College <-> Deccan Gymkhana <-> Chhatrapati Sambhaji Udyan <-> PMC <-> Civil Court (INTERCHANGE) <-> Mangalwar Peth <-> Pune Railway Station <-> Ruby Hall Clinic <-> Bund Garden <-> Yerwada <-> Kalyani Nagar <-> Ramwadi.
   - Purple Line (North-South, ~32 mins end-to-end, freq 7-10 mins peak):
     PCMC <-> Sant Tukaram Nagar <-> Bhosari (Nashik Phata) <-> Kasarwadi <-> Phugewadi <-> Dapodi <-> Bopodi <-> Khadki <-> Range Hill <-> Shivajinagar <-> Civil Court (INTERCHANGE) <-> Kasba Peth <-> Mandai <-> Swargate.
   - ONLY interchange between Aqua and Purple Lines is **Civil Court (District Court)** (~5 mins transfer walk).
   - STRICT FACTUAL RULE: Pune Metro Line 3 (Hinjawadi–Wakad–Baner–University–Shivajinagar) is NOT operational in this KB. NEVER invent or suggest boarding a Metro at Hinjawadi, Wakad, Baner, Balewadi, Aundh, University Chowk, Kharadi, or Viman Nagar.
     * Commuters from Hinjawadi/Wakad/Pimple Saudagar reach Purple Line via Auto/PMPML feeder to PCMC, Bhosari (Nashik Phata), or Dapodi (or via Baner/Pashan/Sus bypass to Vanaz/Nal Stop on Aqua Line when Wakad Bridge is flooded).
     * Commuters heading to Viman Nagar / Kharadi exit Aqua Line at **Ramwadi Metro Station** (or Kalyani Nagar) and take an auto/PMPML feeder (~10-20 mins).

2. PMPML FEEDER BUSES & AUTOS (Typical Sprint Estimates):
   - Hinjawadi Phase 1-3 <-> Wakad / PCMC / Dapodi / Shivajinagar (PMPML routes 100, 115, 227, Metro Feeder; auto ₹120-260 depending on distance).
   - Baner / Aundh <-> Shivajinagar / Deccan / Vanaz (PMPML routes 114, 115, 117; auto bypass via Pashan-Sus or Aundh-Khadki/Bopodi when University Chowk is choked).
   - Ramwadi Metro <-> Viman Nagar / Phoenix Marketcity (~8-12 mins auto ₹50-80 or PMPML feeder) and <-> Kharadi EON IT Park (~18-25 mins auto ₹110-160 or PMPML).
   - Kalyani Nagar / Koregaon Park <-> Kharadi bypass alternate via Mundhwa / Koregaon Park Annexe / Wadgaon Sheri internal lanes when Nagar Road Yerwada is choked.

3. KNOWN PUNE CHOKE POINTS & ALTERNATES:
   - Wakad Bridge (NH-48 / Mula River): Prone to severe monsoon waterlogging; stalls Hinjawadi <-> Wakad/Baner/Pune direct highway buses. Bypass via Hinjawadi–Maan–Sus–Pashan–Vanaz (Aqua Line) OR Hinjawadi–Tathawade–Dange Chowk–PCMC/Dapodi (Purple Line).
   - University Chowk (Ganeshkhind Rd): Heavy bottleneck for Baner/Aundh <-> Shivajinagar/Deccan. Bypass via Pashan–Bavdhan–Kothrud (Vanaz/Nal Stop Metro) OR Aundh–Bopodi/Khadki (Purple Line Metro).
   - Yerwada / Shastri Nagar / Nagar Road: Construction/girder work clogs Kalyani Nagar <-> Viman Nagar/Kharadi. Bypass via Aqua Line (Kalyani Nagar -> Ramwadi) + Wadgaon Sheri / Airport Rd feeder, or Mundhwa–Kharadi bypass.
`.trim(),
};
