/** Pictures taken inside the game, shared by the landing page and the loading screen. */
export interface Scene {
  image: string;
  name: string;
  /** What the picture shows, for people who cannot see it. */
  alt: string;
  note: string;
  /** Metres from Kedai Mampir in a straight line, measured on the game's map. */
  metres: number;
  /** The part to keep in view on tall screens. */
  focus: string;
}

export const KAYUTANGAN: Scene = {
  image: "/shots/kayutangan.webp",
  name: "Kayutangan",
  alt: "Kayutangan at night: a wide wet street, old shopfronts, billboards and a green lamp post with three lanterns",
  note: "The old shopping street. Your coffee is on this road.",
  metres: 100,
  focus: "25% 50%",
};

export const PLACES: readonly Scene[] = [
  KAYUTANGAN,
  {
    image: "/shots/tugu.webp",
    name: "Tugu",
    alt: "The round Tugu park from above at sunset, with its pond, monument and the city hall behind it",
    note: "A round park with a pond and a monument in the middle.",
    metres: 510,
    focus: "52% 50%",
  },
  {
    image: "/shots/balaikota.webp",
    name: "Balai Kota",
    alt: "The white city hall with stacked red roofs, a flag in front and people walking past the flower beds",
    note: "The city hall, right across from Tugu.",
    metres: 480,
    focus: "56% 50%",
  },
  {
    image: "/shots/masjid.webp",
    name: "Masjid Jami’",
    alt: "The great mosque's dome and two minarets at sunset, mountains behind the rooftops",
    note: "The great mosque, with the mountains behind the roofs.",
    metres: 475,
    focus: "36% 50%",
  },
  {
    image: "/shots/ijen.webp",
    name: "Jalan Ijen",
    alt: "Jalan Ijen at dusk, two long rows of tall palms with a flower garden between the lanes",
    note: "Two long rows of palms and gardens down the middle.",
    metres: 1050,
    focus: "50% 50%",
  },
];

export const SHOP: Scene = {
  image: "/shots/kedai.webp",
  name: "Kedai Mampir",
  alt: "Kedai Mampir lit up at night, seen from across the wet road",
  note: "Go in and order at the counter.",
  metres: 0,
  focus: "34% 50%",
};

export const RIDING: Scene = {
  image: "/shots/motor-depan.webp",
  name: "Kayutangan",
  alt: "The player riding towards the camera in Kayutangan, headlight on",
  note: "",
  metres: 100,
  focus: "47% 50%",
};

export const distance = (metres: number) => (metres < 1000 ? `${metres} m` : `${(metres / 1000).toFixed(1)} km`);
