// What each street looks like: who builds there, how big the trees are, what stands
// on the pavement. Written down while looking at street photographs, one street at a
// time. `seen` holds the photographs (Mapillary, CC BY-SA); nothing was copied from
// them, and streets without one follow their neighbourhood. docs/streets.md lists
// every street with its source.
//
// row:     old trading streets, two floors, wall to wall, concrete canopies
// trade:   wider roads with shops, offices and parking in front
// garden:  the villa quarters of the 1920s and 30s, behind garden walls
// kampung: small houses along lanes
export type Quarter = "row" | "trade" | "garden" | "kampung";

export interface Street {
  quarter: Quarter;
  /** Size of the street trees, where 1 is about seven metres, and how many of the usual spots have one. */
  trees: number;
  leafy: number;
  /** Palms, or trees kept narrow like pillars. Otherwise broad crowns. */
  form?: "palm" | "pillar";
  /** Kerb stones: black and white, or green and white. */
  curb?: "green";
  /** Parts of the kerb with food carts. */
  carts: number;
  /** Large advertisement boards on steel frames. */
  boards: number;
  /** Cables along the facades. */
  cables: number;
  /** Rebuilt as a promenade; see kayutangan.ts. */
  heritage?: boolean;
  seen?: string;
}

const QUARTERS: Record<Quarter, Street> = {
  row: { quarter: "row", trees: 0.5, leafy: 0.45, carts: 0.12, boards: 0.05, cables: 9 },
  trade: { quarter: "trade", trees: 0.85, leafy: 0.7, carts: 0.08, boards: 0.07, cables: 7 },
  garden: { quarter: "garden", trees: 1.25, leafy: 0.95, carts: 0.03, boards: 0, cables: 4 },
  kampung: { quarter: "kampung", trees: 0.6, leafy: 0.4, carts: 0.05, boards: 0, cables: 5 },
};

/** First match wins. Names are the ones on the map. */
const STREETS: [RegExp, Quarter, Partial<Street>?][] = [
  // The old trading streets.
  [/Basuki R/, "row", { trees: 0.42, leafy: 0.3, cables: 12, heritage: true, seen: "1008206406526409 (2022)" }],
  [/Pasar Besar/, "row", { trees: 0.45, leafy: 0.35, carts: 0.2, boards: 0.09, seen: "636921031051092 (2022)" }],
  [/^(Jl\.|Jalan) Ade Irma Suryani$/, "row", { trees: 1.1, leafy: 0.6, carts: 0.35, seen: "400493765540503 (2022)" }],
  [/Zainul Arifin$/, "row", { trees: 0.4, leafy: 0.4, seen: "2425217544560269 (2021)" }],
  [/Agus Salim/, "row", { trees: 0.7, leafy: 0.8, boards: 0.14, seen: "1764538997222922 (2022)" }],
  [/^(Jl\.|Jalan) Kauman$/, "row", { trees: 0.4, leafy: 0.2, seen: "191405226588232 (2022)" }],
  [/Arif Margono$/, "row", { trees: 0.7, leafy: 0.6, seen: "172516371927406 (2022)" }],
  [/Hasyim Asy'ari$/, "row", { trees: 0.45, leafy: 0.45, cables: 12, seen: "169499538960276 (2022)" }],
  [/Merdeka/, "row", { trees: 1.2, leafy: 0.8, curb: "green", boards: 0.1, seen: "976893503048599 (2018)" }],
  [/Aris Munandar$/, "row", { trees: 0.9, leafy: 0.6, seen: "895241162834052 (2021)" }],
  [/Gatot Subroto/, "row", { trees: 0.7, leafy: 0.45, seen: "501063998498802 (2022)" }],
  [/Sutan Syahrir|Wiromargo|Usman$|K\.K\.O|KKO|Ahmad Dahlan$|Yulius Usman$|Juanda$|Syarif Al-Qodri$|Katamso$|Kabupaten/, "row"],
  // Wider roads with traffic.
  [/Suprapto/, "trade", { trees: 1, boards: 0.16, curb: "green", seen: "524252498742411 (2018)" }],
  [/^(Jl\.|Jalan) Kawi( Atas)?$/, "trade", { trees: 1, leafy: 0.75, seen: "311448854516336 (2022)" }],
  [/Sudirman/, "trade", { trees: 1.15, leafy: 0.9, boards: 0.08, seen: "803014407718926 (2022)" }],
  [/Urip Sumoharjo/, "trade", { trees: 1.1, leafy: 1, form: "pillar", seen: "610393467398523 (2022)" }],
  [/Pattimura$/, "trade", { trees: 0.95, leafy: 0.85, seen: "2873990242813723 (2018)" }],
  [/Slamet Riyadi/, "trade", { trees: 0.7, leafy: 0.45, seen: "836128605888158 (2021)" }],
  [/Ridwan Rais$/, "trade", { trees: 0.5, leafy: 0.3, seen: "292694682326803 (2018)" }],
  [/Trunojoyo|Cokroaminoto|Thamrin|Rahman Hakim|Wahid Hasyim|Sugiyopranoto|Brantas|Belakang Rumah|Lapangan|Diponegoro|Mangunsarkoro|Setiabudi|Tangkuban/, "trade"],
  // Bouwplan streets: large trees over walled gardens.
  [/^(Jl\.|Jalan) Besar Ijen$/, "garden", { form: "palm", trees: 1, leafy: 1, seen: "785250925996479 (2022)" }],
  [/^(Jl\.|Jalan) Semeru$/, "garden", { trees: 1.35, carts: 0.06, seen: "909502999830104 (2018)" }],
  [/^(Jl\.|Jalan) Bromo$/, "garden", { trees: 1.05, seen: "930922361016747 (2018)" }],
  [/^(Jl\.|Jalan) Arjuno$/, "garden", { trees: 1.3, seen: "289212882828795 (2018)" }],
  [/Buring/, "garden", { trees: 1.45, carts: 0.06, seen: "107098398731337 (2022)" }],
  [/Kahuripan/, "garden", { trees: 1.5, seen: "336200807850267 (2018)" }],
  [/Gajah Mada/, "garden", { trees: 1.5, seen: "foto pemilik proyek, 26 Des 2026" }],
  [/Kertanegara/, "garden", { trees: 1.5, curb: "green", seen: "155695753154291 (2018)" }],
  [/Majapahit/, "garden", { trees: 1.45, seen: "132232678840225 (2018)" }],
  [/^(Jl\.|Jalan) Suropati$|Tugu/, "garden", { trees: 1.5, seen: "1164353689105119 (2021)" }],
  [/Ijen|Slamet|Welirang|Wilis|Retawu|Ciremai|Merbabu|Sumbing|Sindoro|Lawu|Merapi|Muria|Argopuro|Telomoyo|Rinjani|Batok|Tanggamus|Panderman|Lamongan|Kelud|Pandan|Indrakila|Dempo|Arjuno$|Tenes$|Sultan Agung|Pajajaran|Brawijaya|Tumapel|Sriwijaya|Suropati|Sutomo|Kartini$|Wiryopranoto|Lombok|Sulawesi|Kawi Selatan|Ronggowarsito|Pemandian/, "garden"],
  // Lanes between the houses.
  [/Bareng Raya/, "kampung", { seen: "1289687914812872 (2018)" }],
];

const known = new Map<string, Street>();
export function streetOf(name: string): Street {
  let found = known.get(name);
  if (!found) {
    const [, quarter, own] = (/Gang|\d/.test(name) ? undefined : STREETS.find(([pattern]) => pattern.test(name))) ?? STREETS.find(([pattern, q]) => q === "kampung" && pattern.test(name)) ?? [/./, "kampung" as const];
    found = { ...QUARTERS[quarter], ...own };
    known.set(name, found);
  }
  return found;
}
