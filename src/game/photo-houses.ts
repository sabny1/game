// The houses on the owner's photographs that the town did not have yet: Jalan Ijen from end to
// end, Museum Brawijaya, Semeru, Tangkuban Perahu, Arjuno, Bromo and Terusan Ijen. Places come
// from where each picture was taken (docs/photo-checklist.md names the pictures), shapes are
// built by scripts/blender/ijen.py. Every house is our own drawing and shop names are invented.
// No imports from layout.ts, which needs these outlines itself.
import type { Point } from "./roads.ts";
import type { TreeKind } from "./trees.ts";

type Corner = [number, number];
/** Name, the front from left to right as seen from the street, depth, metres of ground before it
 * that stay open, then where its fence stands and which part of that fence is the gate. */
type Row = [name: string, a: Corner, b: Corner, depth: number, open: number, fence?: number, gate?: Corner];

const PLOTS: Row[] = [
  ["museum", [-629, 1409], [-677.6, 1385.5], 46, 0, 16, [0.6, 0.74]],
  ["tudor-bungalow", [-1285.5, 934.2], [-1267.4, 942.6], 16, 14, 6, [0.75, 0.95]],
  ["wood-gate-villa", [-1260.8, 945.7], [-1240.8, 954.9], 15, 14, 6, [0.7, 0.95]],
  ["puncak-corner", [-1220.4, 964.6], [-1214.6, 950.7], 13, 14, 6, [0.55, 0.85]],
  ["white-rail-house", [-1179.9, 965.1], [-1186, 979.9], 14, 15, 7, [0.1, 0.3]],
  ["long-bungalow", [-1143.3, 999.1], [-1127, 1006.8], 15, 15, 7, [0.05, 0.3]],
  ["red-gate-house", [-1123.9, 1008.3], [-1108.5, 1015.5], 15, 15, 7, [0.4, 0.9]],
  ["twin-gable-white", [-1106.4, 1017.5], [-1091, 1024.7], 14, 14, 6, [0.85, 1]],
  ["panel-modern", [-1086.8, 1027.8], [-1074.2, 1033.7], 12, 13, 5, [0.1, 0.4]],
  ["cream-post-house", [-1225.8, 1013.6], [-1243.9, 1005.2], 15, 15, 7, [0.3, 0.45]],
  ["green-fence-house", [-1202.6, 1023.3], [-1220.8, 1014.9], 14, 14, 6, [0.55, 0.8]],
  ["stone-modern", [-1181.3, 1033.3], [-1197.6, 1025.7], 14, 14, 6, [0.05, 0.3]],
  ["picket-hip", [-1160.6, 1043], [-1176.9, 1035.4], 14, 14, 6, [0.6, 0.85]],
  ["brown-bungalow", [-1136.9, 1055.2], [-1156.9, 1045.8], 16, 15, 7, [0, 0.2]],
  ["terrace-mansion", [-1113.1, 1068.6], [-1133, 1059.2], 16, 17, 9, [0.85, 1]],
  ["grass-hip", [-1089.2, 1077.5], [-1107.3, 1069], 14, 15, 7, [0.1, 0.3]],
  ["pyramid-house", [-967.8, 1080.4], [-953.6, 1089.7], 14, 13, 5, [0, 0.25]],
  ["wide-cream", [-936.9, 1098.4], [-916.8, 1111.4], 17, 15, 7, [0.72, 0.95]],
  ["thatched-house", [-908.7, 1117.8], [-894.4, 1127], 13, 14, 6, [0.6, 0.9]],
  ["grey-hip", [-889.1, 1129.5], [-875.4, 1137.9], 13, 14, 6, [0.7, 0.9]],
  ["tree-wall-house", [-869.9, 1142.9], [-857.4, 1151.1], 13, 14, 6, [0.1, 0.35]],
  ["orange-cottage", [-853.1, 1155.1], [-841.4, 1162.8], 13, 13, 5, [0, 0.2]],
  ["screen-house", [-837.8, 1165.2], [-826.1, 1172.9], 13, 13, 5, [0.7, 0.9]],
  ["dark-grille-house", [-819.6, 1176], [-806.2, 1184.8], 13, 14, 6, [0.1, 0.35]],
  ["scallop-gate-house", [-801, 1188.3], [-785.9, 1198.2], 14, 14, 6, [0.4, 0.6]],
  ["old-white-low", [-768.4, 1207.1], [-754.2, 1218], 13, 15, 7, [0.75, 0.95]],
  ["brown-long-house", [-721.3, 1240.9], [-710.5, 1248.1], 12, 14, 6, [0.3, 0.5]],
  ["tower-villa", [-704.7, 1251.9], [-689.7, 1261.8], 14, 14, 6, [0.6, 0.85]],
  ["portal-modern", [-997, 1130.9], [-1012.2, 1123.3], 14, 13, 5, [0.25, 0.75]],
  ["concrete-fold", [-976, 1146.6], [-992.7, 1135.6], 16, 14, 6, [0.1, 0.3]],
  ["little-tower-house", [-956.1, 1162], [-971.2, 1152.1], 14, 16, 8, [0.35, 0.6]],
  ["grey-fence-hips", [-919.9, 1185.6], [-939.4, 1171.6], 15, 15, 7, [0.4, 0.6]],
  ["creeper-house", [-881.1, 1208.9], [-897.9, 1197.9], 14, 14, 6, [0.05, 0.2]],
  ["dempo-villa", [-889.5, 1254.8], [-879.9, 1239.6], 15, 8.5, 3.5, [0.3, 0.6]],
  ["dempo-orange", [-872.5, 1227.2], [-866, 1217], 12, 9, 4, [0.4, 0.7]],
  ["dempo-bungalow", [-841.3, 1227.7], [-849.3, 1240.4], 13, 9, 4, [0.4, 0.7]],
  ["mint-gable", [-808.4, 1255.4], [-821.6, 1246.4], 13, 13, 5, [0, 0.2]],
  ["cream-tall", [-790.1, 1268.4], [-804.1, 1260.7], 14, 14, 6, [0.75, 1]],
  ["slant-pillar-house", [-770.5, 1281.1], [-785.6, 1271.2], 15, 14, 6, [0.75, 0.95]],
  ["steep-gable", [-749.3, 1293.8], [-763.5, 1284.5], 14, 13, 5, [0, 0.3]],
  ["cream-orange-villa", [-730.3, 1307.5], [-744.6, 1298.1], 14, 14, 6, [0.1, 0.35]],
  ["orange-hip", [-710.1, 1320.7], [-723.5, 1311.9], 13, 14, 6, [0.6, 0.85]],
  ["balcony-cream", [-553.2, 1398], [-572.5, 1392.7], 15, 15, 6, [0.1, 0.3]],
  ["maroon-long", [-526.5, 1407.5], [-549.2, 1399.7], 15, 15, 6, [0.7, 0.9]],
  ["stepped-wall-house", [-482.4, 1422.7], [-501.3, 1416.2], 14, 15, 6, [0.75, 0.95]],
  ["blue-fence-house", [-457.9, 1432.2], [-476.8, 1425.7], 14, 16, 7, [0.1, 0.35]],
  ["hedge-bungalow", [-555.3, 1333.3], [-536.3, 1339.4], 14, 13, 5, [0.65, 0.85]],
  ["slot-wall-house", [-509.3, 1347.4], [-490.4, 1353.7], 14, 14, 6, [0.75, 0.95]],
  ["joglo-two", [-484.1, 1355.8], [-465.2, 1362.1], 14, 14, 6, [0.7, 0.9]],
  ["red-hips", [-455.3, 1365.4], [-438.2, 1371.1], 14, 14, 6, [0.2, 0.45]],
  ["porch-gable", [-426.4, 1375], [-411.3, 1380.1], 13, 14, 6, [0.5, 0.8]],
  ["white-box-modern", [-353.3, 1400], [-336.4, 1406.2], 14, 14, 6, [0.5, 0.8]],
  ["maroon-office", [-270.7, 1429.7], [-248.1, 1437.8], 15, 14, 8, [0.4, 0.55]],
  ["terusan-stalls", [-184.1, 1482.2], [-140.8, 1497.5], 5, 2],
  ["terusan-school", [-192, 1466.6], [-148.6, 1482], 9, 14],
  ["terusan-row", [-165.4, 1510], [-208.8, 1494.6], 11, 5],
  ["semeru-awning", [-568.8, 1194.9], [-561.8, 1184], 13, 8],
  ["court-bungalow", [-563.1, 1182.1], [-556.6, 1170.9], 13, 10, 3, [0.35, 0.65]],
  ["barrel-house", [-555.9, 1169.7], [-549.9, 1159.3], 13, 10, 3, [0, 0.3]],
  ["orange-cafe", [-531.3, 1126.3], [-524.7, 1116.3], 12, 9, 3, [0.6, 0.95]],
  ["cream-balcony-villa", [-523.1, 1114.4], [-512.1, 1096.5], 15, 9, 3, [0.62, 0.82]],
  ["louver-house", [-508.1, 1094.2], [-503, 1086.8], 11, 7, 2, [0.1, 0.5]],
  ["red-box-cafe", [-497.8, 1074.4], [-506.1, 1068.7], 7, 4],
  ["red-gable-house", [-526.1, 1189.5], [-533.8, 1203.5], 13, 9, 4, [0.4, 0.6]],
  ["wide-eave-house", [-517, 1175.2], [-523.3, 1186.6], 13, 10, 4, [0, 0.35]],
  ["gable-terrace", [-497.7, 1148.2], [-511.8, 1168.8], 14, 12],
  ["mirror-pharmacy", [-469.3, 1095.6], [-475.9, 1105.6], 13, 9],
  ["arch-diner", [-411.3, 709.2], [-418.5, 706.9], 9, 3],
  ["box-cafe", [-430.8, 704.5], [-438.3, 700.5], 12, 5.5],
  ["corner-kiosk", [-471.1, 1088.1], [-473.1, 1091.2], 3, 3.5],
  ["soto-stall", [-453.1, 1089.3], [-462, 1088.1], 8, 4],
  ["corner-bungalow", [-482.6, 1055.2], [-475.7, 1046.6], 12, 9, 4, [0, 0.25]],
  ["raw-shop", [-475.1, 1045.8], [-468.1, 1037.3], 13, 9],
  ["brown-gate-house", [-467.1, 1036], [-460.2, 1027.5], 12, 9, 4, [0, 0.6]],
  ["red-band-house", [-427.5, 990.6], [-416.2, 977.9], 13, 9, 3, [0.7, 0.95]],
  ["two-tone-garage", [-413.6, 975], [-403.7, 963.8], 13, 9, 3, [0, 0.9]],
  ["brown-iron-house", [-402, 961.9], [-392.7, 951.5], 13, 9, 3, [0.7, 0.95]],
  ["red-canopy-resto", [-390.3, 950.2], [-380.2, 939.1], 13, 8],
  ["grey-depot", [-376.8, 938.7], [-364.9, 928.1], 12, 6],
  ["blue-red-shops", [-362.8, 926.2], [-351.5, 916.2], 12, 6],
  ["brick-resto", [-254.9, 837.7], [-230, 814.5], 10, 5],
  ["orange-low", [-213, 871.4], [-197.7, 876], 13, 9, 4, [0.3, 0.6]],
  ["hexagon-hall", [-188.7, 879.7], [-177.4, 888], 18, 10],
  ["beige-ruko", [-174.9, 890.1], [-168, 895.9], 16, 10],
  ["black-triangle", [-164.8, 899.7], [-154, 908.6], 22, 9],
  ["green-post-house", [-146.5, 916.1], [-135.7, 925], 13, 8, 3, [0.6, 0.95]],
  ["clinic-lab", [-129.9, 925.8], [-114.8, 938.9], 16, 11],
  ["awning-diner", [-157.2, 752], [-149, 775.6], 15, 10],
  ["corner-cottage", [-159.9, 802.9], [-174.3, 798.7], 12, 9, 4, [0.4, 0.7]],
  ["blue-bank-tower", [-95.2, 730.4], [-109.9, 727.3], 20, 13],
  ["covered-hall", [-91.9, 697.8], [-66.6, 704.1], 18, 11],
  ["purple-ruko", [-140.9, 684.2], [-134.2, 668.6], 12, 6],
  ["arch-lattice-old", [-133.4, 652.7], [-130.6, 630.9], 12, 8],
  ["bakso-red", [-128.2, 619], [-128.3, 611], 9, 4],
  ["blue-warung", [-127.8, 603], [-127.6, 597.9], 5, 4],
  ["corrugated-hall", [-101.5, 603.5], [-101.5, 613], 14, 0],
  ["black-cream-bungalow", [-484, 686.1], [-481.7, 672.3], 12, 8, 4, [0, 0.3]],
  ["tooth-clinic", [-500.4, 630.3], [-486.9, 638.8], 13, 10, 5, [0.7, 0.95]],
  ["carved-gate-house", [-474.5, 648], [-460.7, 656], 13, 9, 4, [0.1, 0.55]],
  ["small-red-hip", [-441.2, 669.6], [-431.7, 675.3], 11, 8, 4, [0.4, 0.75]],
  ["blue-red-shop", [-428.6, 678], [-418.8, 682.8], 12, 7],
  ["white-gable-bungalow", [-415.3, 682.2], [-404.2, 686.7], 12, 9, 4, [0.2, 0.6]],
  ["stall-row", [-404.3, 693.9], [-391, 698.1], 4, 2],
  ["green-tall-house", [-369.7, 700.6], [-360.1, 703.5], 12, 6, 2, [0.2, 0.7]],
  ["pink-letter-cafe", [-356.8, 701.3], [-340.5, 706.3], 13, 9],
  ["white-workshop", [-378.9, 721.3], [-387.5, 718.7], 13, 5],
  ["beige-gate-house", [-371.5, 726.7], [-378.2, 724.6], 10, 8, 3, [0.1, 0.9]],
  ["timber-pavilion", [-330.8, 712.5], [-315.5, 717.1], 11, 6],
  ["dark-fence-house", [-310.5, 714.9], [-294.4, 720.2], 13, 9, 4, [0.3, 0.5]],
  ["brown-pair", [-289.8, 721.4], [-274.5, 725.9], 12, 9, 4, [0.5, 0.75]],
  ["orange-gable", [-300.4, 747.9], [-313.2, 745.8], 13, 8, 3, [0.2, 0.6]],
  ["lattice-resto", [-281.6, 753.6], [-295, 749.5], 13, 8],
  ["blue-fence-villa", [-236.8, 738.8], [-221.6, 743.6], 13, 8, 3, [0.6, 0.9]],
  ["ochre-villa", [-563, 1257.6], [-569.3, 1270.1], 13, 9, 4, [0.1, 0.4]],
  ["green-gate-hip", [-613.5, 1278.6], [-607.7, 1268.1], 9, 8, 3.5, [0.1, 0.45]],
  ["lawu-cream", [-634, 1191.3], [-620.4, 1197.7], 12, 8, 3, [0.7, 0.95]],
  ["lawu-green-gable", [-630.4, 1221.3], [-647.6, 1213.2], 14, 9, 4, [0.4, 0.6]],
  ["mini-mart", [-1369.2, 955.5], [-1371, 941.6], 12, 7],
  ["letter-shop", [-1376, 908], [-1371.7, 899], 12, 6],
];

/** A place `x` along the front of a plot and `z` metres before it. */
function spot([, a, b]: Row, x: number, z: number): Point {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [c, s] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  return { x: a[0] + c * x - s * z, z: a[1] + s * x + c * z };
}
const width = ([, a, b]: Row) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export const PHOTO_HOUSES = PLOTS.map((plot) => {
  const [name, , , depth, , fence = 0, gate = null] = plot;
  const long = width(plot);
  return { name, points: [spot(plot, 0, 0), spot(plot, long, 0), spot(plot, long, -depth), spot(plot, 0, -depth)], fence, gate };
});

/** The museum's grounds: its fence with two gates, what stands along the service road, and the
 * island with the tank between that road and Jalan Ijen. */
const at = (list: readonly (readonly [number, number])[]): Point[] => list.map(([x, z]) => ({ x, z }));
const LINE = Math.atan2(-24, 52);
export const MUSEUM = {
  fence: at([[-667.6, 1362], [-624.6, 1381.9]]),
  sides: [at([[-680.6, 1357.6], [-681.4, 1372], [-678.4, 1384.9]]), at([[-612.6, 1387.4], [-613.4, 1398], [-628, 1408.6]])],
  gates: [{ x: -674, z: 1359.1, facing: LINE + Math.PI }, { x: -618.6, z: 1384.6, facing: LINE + Math.PI }].map((g) => ({ ...g, width: 9 })),
  gun: { x: -646.4, z: 1369.9, facing: LINE + Math.PI },
  tank: { x: -634.5, z: 1361.4, facing: LINE + Math.PI },
  boat: { x: -617.4, z: 1367.6, facing: LINE + Math.PI },
  flak: { x: -651.5, z: 1351.6, facing: LINE + Math.PI },
  loop: at([[-660.8, 1345], [-655, 1345.4], [-644, 1349.8], [-629, 1357.5], [-613, 1363.3], [-607.2, 1365.8], [-607, 1367.4], [-611.5, 1370.6], [-618, 1372.7], [-627.5, 1370.8], [-641.5, 1364.1], [-654.3, 1355.3], [-659.2, 1350.6], [-660.8, 1345]]),
  tents: [[-683.2, 1365.2], [-686.6, 1370.6]].map(([x, z]) => ({ x: x!, z: z!, facing: 1.0 })),
};
/** The green arch at the start of Terusan Ijen, between two pink towers. */
export const TERUSAN_ARCH = { x: -214.6, z: 1481.4, facing: Math.atan2(-1, -0.1), width: 17 };
/** The arch with iron letters over the lane beside the river, and the vines across from it. */
export const RIVER_ARCH = { x: -127.6, z: 594.3, facing: Math.PI / 2, width: 7 };

/** Ground that belongs to one of these houses, up to the pavement: nothing else is built on it. */
export const PHOTO_YARDS: Point[][] = [
  ...PLOTS.filter(([name]) => name !== "museum").map((plot) => [spot(plot, -0.8, -0.5), spot(plot, width(plot) + 0.8, -0.5), spot(plot, width(plot) + 0.8, plot[4] - 0.4), spot(plot, -0.8, plot[4] - 0.4)]),
  at([[-680, 1385], [-629, 1409], [-606, 1388], [-606, 1374], [-662, 1345], [-686, 1357], [-694, 1375]]),
  at([[-680, 1385], [-702, 1433], [-712, 1424], [-689, 1370]]),
  at([[-629, 1408], [-653, 1457], [-640, 1460], [-610, 1395]]),
  // The café on Jalan Semeru and its tables stand in full view of the street.
  at([[-551.4, 1153.1], [-536.5, 1127.7], [-528, 1133], [-543, 1158]]),
  // The sports field beside Jalan Semeru.
  at([[-404, 1016], [-374, 984], [-352, 1002], [-384, 1034]]),
];

/** Palms and other trees that the photographs show around the museum. */
export const PHOTO_TREES: { x: number; z: number; kind: TreeKind; size: number }[] = ([
  [-657.6, 1348.4, "palm", 0.95], [-645, 1355.6, "palm", 0.86], [-626, 1364, "palm", 1], [-611, 1367, "palm", 0.8], [-641, 1359.6, "coco", 0.7],
  [-660, 1363.4, "palm", 1.05], [-652.4, 1366.6, "round", 0.62], [-639.4, 1373, "round", 0.62], [-633, 1375.6, "palm", 0.9], [-628, 1378, "round", 0.6],
  [-664, 1373, "pillar", 0.9], [-655, 1377.6, "pillar", 1], [-640, 1384.6, "pillar", 0.95], [-629, 1390, "pillar", 0.9], [-662, 1382, "coco", 0.8], [-634, 1397, "coco", 0.75], [-620, 1398, "pine", 0.9], [-686.6, 1379, "rain", 0.7],
] as const).map(([x, z, kind, size]) => ({ x, z, kind, size }));

/** Shops and offices: anybody may walk round these. */
const PUBLIC = new Set(["museum", "portal-modern", "maroon-office", "barrel-house", "orange-cafe", "black-cream-bungalow", "tooth-clinic"]);
/** Between the end of a fence and the corner of its house: without these, a yard could be entered past the side of the house. */
export const yardSides = (): [Point, Point][] =>
  PLOTS.filter((plot) => plot[5] && !PUBLIC.has(plot[0])).flatMap((plot): [Point, Point][] => {
    const long = width(plot);
    return [[spot(plot, -1.2, -0.5), spot(plot, 0, -0.5)], [spot(plot, long, -0.5), spot(plot, long + 1.2, -0.5)]];
  });
/** Fences are closed in front and at both ends; the museum's gates stand open. */
export const photoWalls = (): Point[][] => [
  ...PLOTS.filter((plot) => plot[5] && plot[0] !== "museum").map((plot) => {
    const [z, long] = [plot[5]!, width(plot)];
    return [spot(plot, -1.2, -0.5), spot(plot, -1.2, z), spot(plot, long + 1.2, z), spot(plot, long + 1.2, -0.5)];
  }),
  ...yardSides(), MUSEUM.fence, ...MUSEUM.sides, MUSEUM.loop,
];
export const photoPosts = () => [
  ...MUSEUM.gates.flatMap(({ x, z, facing, width: w }) => [-0.5, 0.5].map((k) => ({ x: x + Math.cos(facing) * w * k, z: z - Math.sin(facing) * w * k, radius: 1.5 }))),
  { x: MUSEUM.gun.x, z: MUSEUM.gun.z, radius: 1.9 },
  ...[TERUSAN_ARCH, RIVER_ARCH].flatMap(({ x, z, facing, width: w }) => [-0.5, 0.5].map((k) => ({ x: x + Math.cos(facing) * w * k, z: z - Math.sin(facing) * w * k, radius: w > 9 ? 1.2 : 0.2 }))),
];
