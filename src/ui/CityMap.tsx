// The whole town on a sheet, north up, with the way drawn on it. A tap picks a place to go to.
import { SHOWROOM_NAME, showroomDoor } from "../showroom/place.ts";
import { useAccount } from "../account/account.ts";
import { openBases } from "../game/bases.ts";
import { isHere, nameOut } from "../game/fleet.ts";
import { STATIONS } from "../game/stations.ts";
import { useEffect, useRef } from "react";
import { fromCafe } from "../game/cafe.ts";
import { fromDistro } from "../game/distro.ts";
import { homeOf } from "../online/homes.ts";
import { homesOf, usePurse } from "../online/purse.ts";
import { BOUNDS, LANDMARKS, type LandmarkName, NORTH, outlineOf, type Point, RAILS, RIVERS, ROADS, townGround, WATER } from "../game/layout.ts";
import { COUNCIL } from "../game/ring.ts";
import { closeMap, isLowPower, live, type Pin, setPin, travel, useWorld, whereabouts } from "../game/world.ts";
import { useShop } from "../shop/store.ts";
import { useToko } from "../shop/toko.ts";
import { preloadMuseum } from "../game/Museum.tsx";
import { MUSEUM_OPEN } from "../game/museum.ts";
import { nameOfPlayer, others } from "../online/town.ts";
import { OFFICE } from "../online/open.ts";
import { drawPlayer, drawWay, pinSpot, reachable, roundMetres, streetAt, wayToGoal } from "./way.ts";

const FONT = '"Overpass Variable", system-ui, sans-serif';
const PLACES: Partial<Record<LandmarkName, string>> = {
  tugu: "Tugu Monument",
  station: "Malang Station",
  cityHall: "City Hall",
  grandMosque: "Grand Mosque",
  church: "Kayutangan Church",
  immanuel: "Immanuel Church",
};
/** Public buildings around the Tugu, which have no landmark entry of their own. */
const ALSO: [string, Point][] = [["City Council", COUNCIL], ["SMA 1", { x: -28, z: -92 }], ["SMA 4", { x: -108, z: -70 }]];
/** Pixels per metre. */
const NEAREST = 5;

const outline = (path: Path2D, points: readonly Point[], close = true) => {
  points.forEach(({ x, z }, i) => (i ? path.lineTo(x, z) : path.moveTo(x, z)));
  if (close) path.closePath();
};

/** Shapes that never change, traced once. */
let traced: ReturnType<typeof trace> | null = null;
function trace() {
  const buildings = new Path2D();
  const { houses, special } = townGround();
  for (const points of houses.slice(special)) outline(buildings, points);
  const marks = new Path2D();
  for (const name of Object.keys(LANDMARKS) as LandmarkName[]) outline(marks, outlineOf(name));
  const [water, river, rails] = [new Path2D(), new Path2D(), new Path2D()];
  for (const line of WATER) outline(water, line);
  for (const line of RIVERS) outline(river, line, false);
  for (const line of RAILS) outline(rails, line, false);
  // Streets of one width can be drawn in one go. Alleys first, main roads on top.
  const streets = new Map<string, { kind: number; width: number; path: Path2D }>();
  for (const { kind, width, path } of ROADS) {
    const key = `${kind} ${Math.round(width)}`;
    const group = streets.get(key) ?? { kind, width: Math.round(width), path: new Path2D() };
    outline(group.path, path.points, false);
    streets.set(key, group);
  }
  // The longest piece of each street carries its name.
  const names = new Map<string, { kind: number; length: number; x: number; z: number; heading: number; longest: number }>();
  for (const { name, kind, path } of ROADS) {
    if (!name) continue;
    const known = names.get(name);
    const total = (known?.length ?? 0) + path.length;
    if (known && known.longest >= path.length) known.length = total;
    else names.set(name, { ...path.at(path.length / 2), kind: Math.min(kind, known?.kind ?? kind), length: total, longest: path.length });
  }
  return {
    buildings,
    marks,
    water,
    river,
    rails,
    streets: [...streets.values()].sort((a, b) => b.kind - a.kind || a.width - b.width),
    names: [...names].map(([name, at]) => ({ name, ...at })).sort((a, b) => a.kind - b.kind || b.length - a.length),
  };
}

/** Parks are only known as the green channel of the ground's picture. */
let parks: HTMLCanvasElement | null = null;
async function loadParks() {
  const image = new Image();
  image.src = "/textures/zones.webp";
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width / 2;
  canvas.height = image.height / 2;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const picture = ctx.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < picture.data.length; i += 4) picture.data.set([190, 212, 168, picture.data[i + 1]!], i);
  ctx.putImageData(picture, 0, 0);
  parks = canvas;
}

export function CityMap() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const markers = { kedai: useRef<HTMLButtonElement>(null), toko: useRef<HTMLButtonElement>(null) };
  const close = useRef<HTMLButtonElement>(null);
  const act = useRef({ zoom: (_: number) => {}, centre: () => {}, redraw: () => {} });
  const flag = useRef<HTMLButtonElement>(null);
  const goal = useWorld((s) => s.goal);
  const pin = useWorld((s) => s.pin);
  const names = { kedai: useShop((s) => s.shop?.name ?? "Coffee"), toko: useToko((s) => s.shop?.name ?? "Clothes") };
  const way = useRef<ReturnType<typeof wayToGoal>>(null);
  way.current ??= wayToGoal();
  const head = (to: keyof typeof names) => {
    useWorld.setState({ goal: to, pin: null });
    way.current = wayToGoal();
    act.current.redraw();
  };
  const lift = () => {
    setPin(null);
    way.current = wayToGoal();
    act.current.redraw();
    close.current?.focus();
  };
  // Its sign has only now been put on the page.
  useEffect(() => {
    act.current.redraw();
  }, [pin]);

  useEffect(() => {
    const sheet = canvas.current!;
    const ctx = sheet.getContext("2d")!;
    const me = whereabouts();
    const shops = { kedai: fromCafe(-4, -6), toko: fromDistro(0, -6) };
    const onFoot = me === live.walker;
    const [cos, sin] = [Math.cos(NORTH), Math.sin(NORTH)];
    /** East and south of the middle of the world, in metres. */
    const turn = ({ x, z }: Point) => ({ x: cos * x - sin * z, y: sin * x + cos * z });
    const corners = [[BOUNDS.x0, BOUNDS.z0], [BOUNDS.x1, BOUNDS.z0], [BOUNDS.x1, BOUNDS.z1], [BOUNDS.x0, BOUNDS.z1]].map(([x, z]) => turn({ x: x!, z: z! }));
    const range = (list: { x: number; y: number }[]) => {
      const [xs, ys] = [list.map((p) => p.x), list.map((p) => p.y)];
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    const edge = range(corners);
    const view = { x: 0, y: 0, scale: 1 };
    const size = { wide: 1, high: 1 };
    let frame = 0;
    /** Named places in the picture, for a finger to hit. */
    let targets: { x: number; y: number; half: number; pin: Pin }[] = [];
    /** False until the size is known, and again once the map is closed. */
    let fitted = false;

    const draw = () => {
      frame = 0;
      if (!fitted) return;
      traced ??= trace();
      const { wide, high } = size;
      const least = Math.min(wide / (edge.x1 - edge.x0), high / (edge.y1 - edge.y0));
      view.scale = Math.max(least, Math.min(NEAREST, view.scale));
      view.x = Math.max(edge.x0, Math.min(edge.x1, view.x));
      view.y = Math.max(edge.y0, Math.min(edge.y1, view.y));
      const { scale } = view;
      const ratio = sheet.width / wide;
      const onSheet = (p: Point) => {
        const at = turn(p);
        return { x: wide / 2 + (at.x - view.x) * scale, y: high / 2 + (at.y - view.y) * scale };
      };
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = "#ebe7dd";
      ctx.fillRect(0, 0, wide, high);
      ctx.save();
      ctx.translate(wide / 2, high / 2);
      ctx.scale(scale, scale);
      ctx.translate(-view.x, -view.y);
      ctx.rotate(NORTH);
      if (parks) ctx.drawImage(parks, BOUNDS.x0, BOUNDS.z0, BOUNDS.x1 - BOUNDS.x0, BOUNDS.z1 - BOUNDS.z0);
      ctx.fillStyle = ctx.strokeStyle = "#a3c8d6";
      ctx.fill(traced.water);
      ctx.lineWidth = 7;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.stroke(traced.river);
      ctx.fillStyle = "#d8d1c1";
      ctx.fill(traced.buildings);
      // Thin lines keep a width that can be seen from far out.
      const wideOf = ({ kind, width }: { kind: number; width: number }) => Math.max(width, [3, 1.4, 0.6][kind]! / scale);
      for (const pass of ["edge", "road"] as const) {
        for (const street of traced.streets) {
          if (pass === "edge" && (street.kind === 2 || scale < 0.5)) continue;
          ctx.strokeStyle = pass === "edge" ? "#c5bdab" : street.kind === 0 ? "#fff3c9" : "#ffffff";
          ctx.lineWidth = wideOf(street) + (pass === "edge" ? 2 / scale : 0);
          ctx.stroke(street.path);
        }
      }
      ctx.strokeStyle = "#8f8a80";
      ctx.lineCap = "butt";
      ctx.lineWidth = Math.max(1.6, 1.2 / scale);
      ctx.stroke(traced.rails);
      ctx.fillStyle = "#c2a98a";
      ctx.fill(traced.marks);
      drawWay(ctx, way.current!.points, 6 / scale);
      ctx.restore();

      // Names, most important first. One that would cover another is left out.
      const taken: [number, number, number, number][] = [];
      const claim = (x: number, y: number, w: number, h: number) => {
        if (x + w < 0 || y + h < 0 || x - w > wide || y - h > high) return false;
        if (taken.some(([a, b, c, d]) => Math.abs(a - x) < c + w && Math.abs(b - y) < d + h)) return false;
        taken.push([x, y, w, h]);
        return true;
      };
      const write = (text: string, x: number, y: number, colour: string) => {
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgb(250 249 245 / 0.92)";
        ctx.strokeText(text, x, y);
        ctx.fillStyle = colour;
        ctx.fillText(text, x, y);
      };
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";

      const player = onSheet(me);
      const doors = { kedai: onSheet(shops.kedai), toko: onSheet(shops.toko) };
      taken.push([player.x, player.y, 20, 20], [doors.kedai.x, doors.kedai.y - 40, 92, 48], [doors.toko.x, doors.toko.y + 40, 92, 48]);
      targets = [];
      const { pin } = useWorld.getState();
      const spots: [string, Point, string, boolean][] = [
        ...homesOf(usePurse.getState().deeds, useAccount.getState().kind === "guest" ? null : useAccount.getState().address).flatMap((id): [string, Point, string, boolean][] => { const home = homeOf(id); return home ? [[home.title, home, "#8a3b1e", true]] : []; }),
        [OFFICE.name, OFFICE, "#0b4a3f", true],
        ...(live.alone ? [] : [...others.tracks]).map(([id, { now }]): [string, Point, string, boolean] => [nameOfPlayer(id), { x: now.x, z: now.z }, "#2f6fe0", true]),
        ...(onFoot ? ([[nameOut("bike") ?? "", live.ride, "#0b5a4c", true], [nameOut("car") ?? "", live.car, "#7a1210", true]] as [string, Point, string, boolean][]).filter(([name, at]) => name && isHere(at)) : []),
        [SHOWROOM_NAME, showroomDoor(), "#b3130c", true] as [string, Point, string, boolean],
        ...openBases().map(({ bike }): [string, Point, string, boolean] => ["Pangkalan", bike, "#14693f", true]),
        ...Object.entries(PLACES).map(([key, text]): [string, Point, string, boolean] => [text, LANDMARKS[key as LandmarkName], "#5f452c", false]),
        ...ALSO.map(([text, at]): [string, Point, string, boolean] => [text, at, "#5f452c", false]),
        ...STATIONS.map((s): [string, Point, string, boolean] => [s.kind === "petrol" ? "Petrol" : "Charging", s, s.kind === "petrol" ? "#0f5f59" : "#1c8f77", true]),
      ];
      ctx.font = `700 14px ${FONT}`;
      for (const [text, spot, colour, dot] of spots) {
        const { x, y } = onSheet(spot);
        const half = ctx.measureText(text).width / 2 + 4;
        const follow = spot === live.ride ? "ride" : spot === live.car ? "car" : undefined;
        targets.push({ x, y, half: 0, pin: { x: spot.x, z: spot.z, name: text, ...(follow && { follow }) } });
        // Beside the player's arrow when both are in one place.
        const low = Math.hypot(x - player.x, y - player.y) < 34 ? (text === "Home" ? 34 : -34) : dot ? 18 : 0;
        if (dot) {
          ctx.beginPath();
          ctx.arc(x, y, 6, 0, Math.PI * 2);
          ctx.fillStyle = colour;
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = "#ffffff";
          ctx.stroke();
        }
        if (claim(x, y + low, half, 10)) {
          write(text, x, y + low, colour);
          targets.at(-1)!.half = half;
          if (low) targets.push({ ...targets.at(-1)!, y: y + low });
        }
      }
      for (const { name: text, kind, x, z, heading, length } of traced.names) {
        if (scale < [0.3, 0.75, 2.2][kind]!) continue;
        const spot = onSheet({ x, z });
        ctx.font = `600 ${kind === 0 ? 14 : 13}px ${FONT}`;
        const half = ctx.measureText(text).width / 2;
        if (length * scale < half * 2.2) continue;
        // Along the street, and never upside down.
        let angle = NORTH - heading - Math.PI / 2;
        angle = Math.atan2(Math.sin(angle), Math.cos(angle));
        if (Math.abs(angle) > Math.PI / 2 + 0.01) angle += Math.PI;
        const [c, s] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
        if (!claim(spot.x, spot.y, half * c + 9 * s + 3, half * s + 9 * c + 3)) continue;
        ctx.save();
        ctx.translate(spot.x, spot.y);
        ctx.rotate(angle);
        write(text, 0, 0, "#4b4f50");
        ctx.restore();
      }

      ctx.save();
      ctx.translate(player.x, player.y);
      ctx.rotate(NORTH - me.heading);
      drawPlayer(ctx);
      ctx.restore();

      // The signs wait at the rim when their shop is out of the picture. One stands over its door, the other hangs below.
      for (const [key, up] of [["kedai", true], ["toko", false]] as const) {
        const [sign, door] = [markers[key].current!, doors[key]];
        const half = sign.offsetWidth / 2 + 10;
        const x = Math.max(half, Math.min(wide - half, door.x));
        const y = up ? Math.max(sign.offsetHeight + 84, Math.min(high - 20 - sign.offsetHeight, door.y)) : Math.max(84 + sign.offsetHeight, Math.min(high - sign.offsetHeight - 20, door.y));
        sign.style.transform = `translate(${x}px, ${y}px) translate(-50%, ${up ? "-100%" : "0"})`;
        sign.toggleAttribute("data-away", Math.hypot(x - door.x, y - door.y) > 2);
      }
      if (pin && flag.current) {
        const sign = flag.current;
        const at = onSheet(pinSpot(pin));
        ctx.beginPath();
        ctx.arc(at.x, at.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = "#ffb627";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#171a1c";
        ctx.stroke();
        const half = sign.offsetWidth / 2 + 10;
        const x = Math.max(half, Math.min(wide - half, at.x));
        const y = Math.max(sign.offsetHeight + 84, Math.min(high - 20, at.y - 6));
        sign.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        sign.toggleAttribute("data-away", Math.hypot(x - at.x, y - at.y) > 12);
      }
    };
    const redraw = () => (frame ||= requestAnimationFrame(draw));

    const fit = () => {
      const box = range([...way.current!.points, shops.kedai, shops.toko].map(turn));
      view.x = (box.x0 + box.x1) / 2;
      view.y = (box.y0 + box.y1) / 2;
      view.scale = Math.min(2.6, Math.max(80, size.wide - 140) / (box.x1 - box.x0 + 1), Math.max(80, size.high - 300) / (box.y1 - box.y0 + 1));
      // The sign takes room at the top.
      view.y -= 30 / view.scale;
    };
    /** Keeps the spot under the pointer where it is. */
    const zoom = (factor: number, x = size.wide / 2, y = size.high / 2) => {
      const before = view.scale;
      const least = Math.min(size.wide / (edge.x1 - edge.x0), size.high / (edge.y1 - edge.y0));
      view.scale = Math.max(least, Math.min(NEAREST, before * factor));
      const gain = 1 / before - 1 / view.scale;
      view.x += (x - size.wide / 2) * gain;
      view.y += (y - size.high / 2) * gain;
      redraw();
    };
    /** Leads the way to whatever is under the finger. */
    const pick = (px: number, py: number) => {
      const hit = targets
        .filter(({ x, y, half }) => Math.abs(px - x) < Math.max(18, half) && Math.abs(py - y) < 18)
        .sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py))[0];
      if (hit) setPin(hit.pin.follow ? hit.pin : { ...hit.pin, ...reachable(hit.pin) });
      else {
        const [x, y] = [view.x + (px - size.wide / 2) / view.scale, view.y + (py - size.high / 2) / view.scale];
        const at = { x: cos * x + sin * y, z: cos * y - sin * x };
        if (at.x < BOUNDS.x0 || at.x > BOUNDS.x1 || at.z < BOUNDS.z0 || at.z > BOUNDS.z1) return;
        setPin({ ...reachable(at), name: streetAt(at) });
      }
      way.current = wayToGoal();
      redraw();
    };
    const pan = (x: number, y: number) => {
      view.x -= x / view.scale;
      view.y -= y / view.scale;
      redraw();
    };
    act.current = {
      redraw,
      zoom,
      centre: () => {
        Object.assign(view, turn(me));
        view.scale = Math.max(view.scale, 1.6);
        redraw();
      },
    };

    const measure = new ResizeObserver(() => {
      size.wide = sheet.clientWidth;
      size.high = sheet.clientHeight;
      const ratio = Math.min(devicePixelRatio, 2);
      sheet.width = Math.round(size.wide * ratio);
      sheet.height = Math.round(size.high * ratio);
      if (!fitted) fit();
      fitted = true;
      draw();
    });
    measure.observe(sheet);
    if (!parks) loadParks().then(redraw, () => {});
    // The first drawing may come before the lettering has loaded.
    void document.fonts.ready.then(redraw);

    // One finger drags, two fingers pinch.
    const fingers = new Map<number, { x: number; y: number }>();
    /** Where a finger came down, as long as it may still turn out to be a tap. */
    let tap: { x: number; y: number; at: number } | null = null;
    const down = (event: PointerEvent) => {
      tap = fingers.size === 0 && event.button === 0 ? { x: event.clientX, y: event.clientY, at: event.timeStamp } : null;
      sheet.setPointerCapture(event.pointerId);
      fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };
    const move = (event: PointerEvent) => {
      const from = fingers.get(event.pointerId);
      if (!from) return;
      const to = { x: event.clientX, y: event.clientY };
      // A finger is never quite still.
      if (tap && Math.hypot(to.x - tap.x, to.y - tap.y) < 7) return;
      tap = null;
      const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
      if (other) {
        const was = Math.hypot(from.x - other.x, from.y - other.y);
        zoom(Math.hypot(to.x - other.x, to.y - other.y) / Math.max(was, 1), (to.x + other.x) / 2, (to.y + other.y) / 2);
        pan((to.x - from.x) / 2, (to.y - from.y) / 2);
      } else pan(to.x - from.x, to.y - from.y);
      fingers.set(event.pointerId, to);
    };
    const up = (event: PointerEvent) => {
      fingers.delete(event.pointerId);
      if (tap && event.type === "pointerup" && event.timeStamp - tap.at < 600) {
        const box = sheet.getBoundingClientRect();
        pick(tap.x - box.left, tap.y - box.top);
      }
      tap = null;
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      zoom(Math.exp(-Math.max(-120, Math.min(120, event.deltaY)) * 0.0022), event.clientX, event.clientY);
    };
    const key = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === "Escape" || (event.code === "KeyM" && !event.repeat)) return closeMap();
      if (event.key === "+" || event.key === "=") return zoom(1.4);
      if (event.key === "-") return zoom(1 / 1.4);
      const way = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
      if (!way) return;
      event.preventDefault();
      pan(way[0]! * 90, way[1]! * 90);
    };
    sheet.addEventListener("pointerdown", down);
    sheet.addEventListener("pointermove", move);
    sheet.addEventListener("pointerup", up);
    sheet.addEventListener("pointercancel", up);
    sheet.addEventListener("wheel", wheel, { passive: false });
    addEventListener("keydown", key);
    close.current?.focus();
    return () => {
      fitted = false;
      cancelAnimationFrame(frame);
      measure.disconnect();
      removeEventListener("keydown", key);
      sheet.removeEventListener("pointerdown", down);
      sheet.removeEventListener("pointermove", move);
      sheet.removeEventListener("pointerup", up);
      sheet.removeEventListener("pointercancel", up);
      sheet.removeEventListener("wheel", wheel);
    };
  }, []);

  return (
    <section className="city" role="dialog" aria-modal="true" aria-label="Map of Malang">
      <canvas ref={canvas} role="img" aria-label={`Map with the way to ${pin?.name ?? names[goal]}, ${roundMetres(way.current.distance)}`} />
      {(["kedai", "toko"] as const).map((key) => (
        <button key={key} ref={markers[key]} type="button" className={key === "toko" ? "sign below" : "sign"} aria-pressed={!pin && goal === key} onClick={() => head(key)}>
          <p>
            <strong>{names[key]}</strong>
            <span>{!pin && goal === key ? roundMetres(way.current!.distance) : "Take me here"}</span>
          </p>
        </button>
      ))}
      {pin && (
        <button ref={flag} type="button" className="sign" aria-pressed aria-label={`${pin.name}, ${roundMetres(way.current.distance)}. Remove`} onClick={lift}>
          <p>
            <strong>{pin.name}</strong>
            <span>{roundMetres(way.current.distance)}</span>
          </p>
          <span className="lift" aria-hidden="true">×</span>
        </button>
      )}
      {!pin && <p className="tip">{isLowPower ? "Tap" : "Click"} any place to go there</p>}
      <button ref={close} type="button" className="shut" onClick={closeMap}>
        Back to the game
      </button>
      {MUSEUM_OPEN ? (
        <button type="button" className="angkot" onPointerEnter={preloadMuseum} onClick={() => travel(true)}>
          Angkot to the museum
          <span>6 km north, off this map</span>
        </button>
      ) : (
        <p className="angkot">
          Museum closed for now
          <span>Its collection is still being checked</span>
        </p>
      )}
      <div className="zoom">
        <button type="button" aria-label="Zoom in" onClick={() => act.current.zoom(1.5)}>
          +
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => act.current.zoom(1 / 1.5)}>
          −
        </button>
        <button type="button" onClick={() => act.current.centre()}>
          Find me
        </button>
      </div>
      <small>
        ©{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap contributors
        </a>
      </small>
    </section>
  );
}
