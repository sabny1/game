import { useOjek } from "../ojek/play.ts";
import { lazy, Suspense, useEffect, useRef, useState, type PointerEvent } from "react";
import { isFinal, STATUS } from "../chain/kedai.ts";
import { formatUsdc } from "../chain/money.ts";
import { clockText, dayNow, dayText, hourNow } from "../game/clock.ts";
import { inHall } from "../game/cafe.ts";
import { KEDAI, nearestRoad, PARKING, type Point, ROADS } from "../game/layout.ts";
import { DISTRO } from "../game/distro.ts";
import { useToko } from "../shop/toko.ts";
import { goFitting } from "../game/shopping.ts";
import { getOff, getOn, goToCounter, isLowPower, live, openMap, setPin, switchSettings, switchView, useWorld, whereabouts } from "../game/world.ts";
import { useShop } from "../shop/store.ts";
import { orderName, STEP_NAMES } from "./Ticket.tsx";
import { MuteKey, Settings } from "./Settings.tsx";
import { MuseumPanel } from "./MuseumPanel.tsx";
import { Meters } from "./Meters.tsx";
import { openBases } from "../game/bases.ts";
import { bikeOut, isHere } from "../game/fleet.ts";
import { runErrand } from "../game/errands.ts";
import { SignInFirst } from "./SignInFirst.tsx";
import { PhoneButton } from "./Online.tsx";
import { homeOf } from "../online/homes.ts";
import { others } from "../online/town.ts";
import { feel } from "../game/feel.ts";
import { air } from "../game/weather.ts";
import { ARRIVED, drawPlayer, drawWay, pinSpot, roundMetres, wayToGoal } from "./way.ts";
import { angleOn, steerOf, turnWheel } from "./wheel.ts";

const hereText = (ride: { x: number; z: number; heading: number }, onFoot: boolean) => {
  if (onFoot || useWorld.getState().goal === "toko") return "Right here";
  const side = (KEDAI.x - ride.x) * Math.cos(ride.heading) - (KEDAI.z - ride.z) * Math.sin(ride.heading);
  return side < 0 || Math.abs(PARKING.x - ride.x) > 9 ? "Here, on your left" : "Here, on your right";
};



/** Road sign and round map, redrawn from the ride without re-rendering React. */
function Guidance() {
  const arrow = useRef<SVGSVGElement>(null);
  const metres = useRef<HTMLSpanElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const road = useRef<HTMLParagraphElement>(null);
  const goal = useWorld((s) => s.goal);
  const coffee = useShop((s) => s.shop?.name ?? "Coffee");
  const clothes = useToko((s) => s.shop?.name ?? "Clothes");
  const pin = useWorld((s) => s.pin);
  const name = pin?.name ?? (goal === "toko" ? clothes : coffee);

  useEffect(() => {
    let frame = 0;
    let last = 0;
    let arrived = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 50) return;
      last = now;
      const ride = whereabouts();
      const onFoot = ride === live.walker;
      const { points, distance, heading } = wayToGoal();
      const picked = useWorld.getState().pin;
      if (!picked) arrived = 0;
      else if (distance < ARRIVED) arrived ||= now;
      // The sign says so for a moment, then leads to the shop again.
      if (arrived && now - arrived > 4000) {
        arrived = 0;
        setPin(null);
      }
      if (arrow.current) arrow.current.style.transform = `rotate(${ride.heading - heading}rad)`;
      if (metres.current) {
        const text = arrived ? "You have arrived" : distance < (inHall(ride) ? 2.5 : 5) ? hereText(ride, onFoot) : roundMetres(distance);
        if (metres.current.textContent !== text) metres.current.textContent = text;
      }
      if (map.current) drawMap(map.current, points);
      const street = `${dayText(dayNow())} ${clockText(hourNow())}\n${nearestRoad(ride).road.name || "Gang"}\n${air.sky[0]!.toUpperCase() + air.sky.slice(1)} ${Math.round(feel.heat)}°C`;
      if (road.current && road.current.textContent !== street) {
        road.current.textContent = street;
        // A long street name takes two lines; the meters below it move down.
        const { offsetTop, offsetHeight } = road.current;
        document.documentElement.style.setProperty("--below-road", `${offsetTop + offsetHeight + 6}px`);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <>
      <div className="sign" role="status" aria-live="off">
        <svg ref={arrow} viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
          <path d="M12 2 21 12.5h-5.4V22H8.4v-9.5H3z" fill="currentColor" />
        </svg>
        <p>
          <strong>{name}</strong>
          <span ref={metres} />
        </p>
      </div>
      <button type="button" className="map" aria-label="Open the map" onClick={openMap}>
        <canvas ref={map} width={256} height={256} aria-hidden="true" />
        {!isLowPower && <kbd>M</kbd>}
      </button>
      <p ref={road} className="road" />
    </>
  );
}

function drawMap(canvas: HTMLCanvasElement, way: readonly Point[]) {
  const ctx = canvas.getContext("2d")!;
  const { vehicles } = live;
  const ride = whereabouts();
  const scale = 1.55;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#8d8579";
  ctx.fillRect(0, 0, 256, 256);
  ctx.translate(128, 150);
  ctx.scale(scale, scale);
  ctx.rotate(ride.heading);
  ctx.translate(-ride.x, -ride.z);
  ctx.lineCap = ctx.lineJoin = "round";
  for (const { kind, width, path, extent } of ROADS) {
    if (extent[0] > ride.x + 110 || extent[2] < ride.x - 110 || extent[1] > ride.z + 110 || extent[3] < ride.z - 110) continue;
    ctx.strokeStyle = kind === 0 ? "#3f4549" : "#6f6e69";
    ctx.lineWidth = Math.max(width, 3);
    ctx.beginPath();
    for (const { x, z } of path.points) ctx.lineTo(x, z);
    ctx.stroke();
  }
  drawWay(ctx, way, 5);
  ctx.fillStyle = "#d9d5cb";
  for (const car of vehicles) ctx.fillRect(car.x - 1.3, car.z - 1.3, 2.6, 2.6);

  // Other players: a dot with a white edge.
  for (const { now } of live.alone ? [] : others.tracks.values()) {
    ctx.beginPath();
    ctx.arc(now.x, now.z, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = "#4f8dff";
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  }
  if (!bikeOut()) for (const { bike } of openBases()) {
    ctx.fillStyle = "#19a08c";
    ctx.fillRect(bike.x - 3.4, bike.z - 3.4, 6.8, 6.8);
  }
  for (const [own, colour] of [[live.ride, "#19a08c"], [live.car, "#d0392b"]] as const) {
    if (own === ride || !isHere(own)) continue;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(own.x, own.z, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // The goal stays on the rim when it is out of range.
  const { pin, goal } = useWorld.getState();
  const shop = goal === "toko" ? DISTRO : KEDAI;
  const to = pin ? pinSpot(pin) : { x: shop.x, z: shop.z + 5 };
  const dx = to.x - ride.x;
  const dz = to.z - ride.z;
  const reach = Math.min(1, 62 / Math.max(1, Math.hypot(dx, dz)));
  ctx.beginPath();
  ctx.arc(ride.x + dx * reach, ride.z + dz * reach, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = "#ffb627";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#171a1c";
  ctx.stroke();

  ctx.setTransform(1, 0, 0, 1, 128, 150);
  drawPlayer(ctx);
}

export function Wallet() {
  const balance = useShop((s) => s.balance);
  const online = useShop((s) => s.online);
  return (
    <div className="wallet" role="status">
      <b>{online ? (balance === null ? "Filling wallet" : `${formatUsdc(balance)} USDC`) : "No connection"}</b>
      <span>{online ? "Testnet, not real money" : "Trying the testnet again"}</span>
    </div>
  );
}

const R = 52;
const SWEEP = 2 * Math.PI * R * 0.75;
/** Speed, gear and revs of the car. */
function Speed() {
  const speed = useRef<HTMLElement>(null);
  const gear = useRef<HTMLSpanElement>(null);
  const revs = useRef<SVGCircleElement>(null);
  useEffect(() => {
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const { car } = live;
      const texts = [String(Math.round(Math.abs(car.speed) * 3.6)), car.speed < -0.3 ? "R" : String(car.gear + 1)];
      [speed.current, gear.current].forEach((at, i) => at && at.textContent !== texts[i] && (at.textContent = texts[i]!));
      if (!revs.current) return;
      revs.current.style.strokeDashoffset = String(SWEEP * (1 - Math.min(1, car.revs)));
      revs.current.toggleAttribute("data-red", car.revs > 0.88);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="speed" aria-hidden="true">
      <svg viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={R} strokeDasharray={`${SWEEP} 999`} />
        <circle ref={revs} className="revs" cx="60" cy="60" r={R} strokeDasharray={`${SWEEP} 999`} />
      </svg>
      <b ref={speed}>0</b>
      <small>km/h</small>
      <span ref={gear}>1</span>
    </div>
  );
}

/** Push the knob where you want to walk; pushed all the way, you run, and well beyond the ring you sprint. Touch screens only. */
function WalkStick() {
  const knob = useRef<HTMLSpanElement>(null);
  const push = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const reach = box.width / 2;
    let [x, y] = [(event.clientX - box.left - reach) / reach, (event.clientY - box.top - reach) / reach];
    const far = Math.hypot(x, y);
    if (far > 1) [x, y] = [x / far, y / far];
    Object.assign(live.controls, { side: Math.abs(x) > 0.25 ? x : 0, gas: y < -0.25, brake: y > 0.35, run: far > 0.92, sprint: far > 1.35 });
    if (knob.current) knob.current.style.transform = `translate(${x * reach * 0.62}px, ${y * reach * 0.62}px)`;
  };
  const letGo = () => {
    Object.assign(live.controls, { side: 0, gas: false, brake: false, run: false, sprint: false });
    if (knob.current) knob.current.style.transform = "";
  };
  useEffect(() => letGo, []);
  return (
    <div
      className="stick"
      role="application"
      aria-label="Push to walk"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        push(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && push(e)}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={letGo}
    >
      <span ref={knob} />
    </div>
  );
}

/** Turn it with a thumb, like a real one; let go and it comes back to the middle. A motorbike gets its handlebars. */
function Wheel({ bike }: { bike: boolean }) {
  const drawing = useRef<SVGSVGElement>(null);
  const held = useRef<{ id: number; at: number | null; turn: number } | null>(null);
  const show = (turn: number, loose: boolean) => {
    live.controls.steer = steerOf(turn);
    if (!drawing.current) return;
    drawing.current.style.transition = loose ? "transform 0.18s ease-out" : "none";
    drawing.current.style.transform = `rotate(${turn}deg)`;
  };
  const where = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return angleOn(event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2, box.width / 2);
  };
  const letGo = (event: PointerEvent<HTMLDivElement>) => {
    if (held.current?.id !== event.pointerId) return;
    held.current = null;
    show(0, true);
  };
  return (
    <div
      className="steer"
      role="application"
      aria-label="Turn to steer"
      onPointerDown={(e) => {
        if (held.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        held.current = { id: e.pointerId, at: where(e), turn: 0 };
        show(0, false);
      }}
      onPointerMove={(e) => {
        const hand = held.current;
        if (hand?.id !== e.pointerId) return;
        const at = where(e);
        if (at !== null && hand.at !== null) show((hand.turn = turnWheel(hand.turn, hand.at, at)), false);
        hand.at = at;
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
      onLostPointerCapture={letGo}
      onContextMenu={(e) => e.preventDefault()}
    >
      <svg ref={drawing} viewBox="0 0 120 120" aria-hidden="true">
        {bike ? (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="60" cy="60" r="57" fill="#17191c" fillOpacity="0.4" stroke="#fff" strokeOpacity="0.45" strokeWidth="2" />
            <path d="M42 60 34 34M78 60l8-26" stroke="#d9dde0" strokeWidth="3" />
            <path d="M26 31h16M78 31h16" stroke="#d9dde0" strokeWidth="9" />
            <path d="M22 70 40 62h40l18 8" stroke="#d9dde0" strokeWidth="8" />
            <path d="M12 76 30 67M108 76 90 67" stroke="#fff" strokeWidth="18" />
            <path d="M12 76 30 67M108 76 90 67" stroke="#17191c" strokeWidth="14" />
            <circle cx="60" cy="60" r="15" fill="#17191c" stroke="#ffb629" strokeWidth="4" />
            <path d="M60 60V51" stroke="#fff" strokeWidth="3" />
          </g>
        ) : (
          <g fill="none">
            <path d="M16 60h88M60 66v38" stroke="#fff" strokeOpacity="0.55" strokeWidth="16" />
            <path d="M14 60h92M60 66v42" stroke="#2b2f33" strokeWidth="13" />
            <circle cx="60" cy="60" r="50" stroke="#fff" strokeOpacity="0.55" strokeWidth="17" />
            <circle cx="60" cy="60" r="50" stroke="#17191c" strokeWidth="14" />
            <path d="M54 10.4a50 50 0 0 1 12 0" stroke="#ffb629" strokeWidth="14" />
            <circle cx="60" cy="61" r="17" fill="#17191c" stroke="#fff" strokeOpacity="0.45" strokeWidth="2" />
            <path d="M54 68V55l12 12V54" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        )}
      </svg>
    </div>
  );
}

/** A wheel to steer, pedals to go. Shown on touch screens only. */
function TouchControls({ mode }: { mode: Moving }) {
  const onFoot = mode === "walking";
  useEffect(
    () => () => {
      Object.assign(live.controls, { steer: 0, gas: false, brake: false, jump: false });
    },
    [],
  );
  const pedal = (name: "gas" | "brake" | "jump", label: string) => (
    <button
      type="button"
      className={`pedal ${name}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        live.controls[name] = true;
      }}
      onPointerUp={() => (live.controls[name] = false)}
      onPointerCancel={() => (live.controls[name] = false)}
      onLostPointerCapture={() => (live.controls[name] = false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
  if (onFoot) {
    return (
      <div className="touch">
        <WalkStick />
        <div className="pedals">{pedal("jump", "Jump")}</div>
      </div>
    );
  }
  return (
    <div className="touch">
      <Wheel bike={mode === "riding"} />
      <div className="pedals">
        {mode === "driving" && pedal("jump", "Drift")}
        {pedal("brake", "Brake")}
        {pedal("gas", "Go")}
      </div>
    </div>
  );
}

type Moving = "riding" | "driving" | "walking";

/** "/play?tune" opens the panel with every number behind the movement. */
const tuning = new URLSearchParams(globalThis.location?.search ?? "").has("tune");
const Tuning = lazy(() => import("./Tuning.tsx"));

/** Whose house this is, in place of the green sign. */
function HouseSign({ house }: { house: number }) {
  return (
    <div className="sign museum" role="status">
      <p>
        <strong>{homeOf(house)?.title}</strong>
        <span>Your house</span>
      </p>
    </div>
  );
}

export function Hud({ mode }: { mode: Moving }) {
  const onFoot = mode === "walking";
  const driving = mode === "driving";
  const mapOpen = useWorld((s) => s.mapOpen);
  const away = useWorld((s) => s.away);
  const inside = useWorld((s) => s.inside);
  const canPark = useWorld((s) => s.canPark);
  const offer = useWorld((s) => s.offer);
  const rack = useToko((s) => (offer?.at === "rack" ? s.products[offer.rack]?.name : undefined));
  const packed = useToko((s) => s.bag.length > 0);
  const errand = useWorld((s) => s.errand);
  const tip = useWorld((s) => s.tip);
  const sleeping = useWorld((s) => s.sleeping);
  // The card of the taxi takes the same place.
  const fares = useOjek((s) => s.sign !== null || s.offer !== null || s.asks || s.bill !== null || s.receipt !== null);
  const canMount = useWorld((s) => s.canMount);
  const canDrive = useWorld((s) => s.canDrive);
  const canSit = useWorld((s) => s.canSit);
  const sitting = useWorld((s) => s.sitting);
  const settings = useWorld((s) => s.settingsOpen);
  const filming = useWorld((s) => s.filming);
  const mouseHeld = useWorld((s) => s.mouseHeld);
  const latest = useShop((s) => s.order);
  const order = latest && !isFinal(latest.status) ? latest : null;
  const [helped, setHelped] = useState(false);
  useEffect(() => {
    setHelped(false);
    const timer = setTimeout(() => setHelped(true), 9000);
    return () => clearTimeout(timer);
  }, [mode]);

  if (filming)
    return (
      <div className="hud">
        <Wallet />
      </div>
    );
  return (
    <div className="hud" hidden={mapOpen}>
      {inside !== null ? <HouseSign house={inside} /> : away ? <MuseumPanel /> : <Guidance />}
      <Wallet />
      <SignInFirst />
      {away && inside === null ? null : offer && onFoot ? (
        <button type="button" className="park" onClick={() => goFitting(offer)}>
          {offer.at === "rack" ? `Take ${rack ?? "one"} off the rail` : offer.at === "mirror" ? "Look in the mirror" : packed ? "Pay here" : "Till and parcels"}
          {!isLowPower && <kbd>E</kbd>}
        </button>
      ) : canPark && (onFoot || !fares) ? (
        <button type="button" className="park" onClick={goToCounter}>
          {onFoot ? (order ? "See your order" : "Order here") : order ? "Go to the counter" : "Park and order"}
          {!isLowPower && <kbd>E</kbd>}
        </button>
      ) : tip ? (
        <p className="note" role="status">
          {tip}
        </p>
      ) : errand ? (
        errand.does ? (
          <button type="button" className="park" onClick={runErrand}>
            {errand.text}
            {!isLowPower && <kbd>E</kbd>}
          </button>
        ) : (
          <p className="note">{errand.text}</p>
        )
      ) : order ? (
        <p className="note">
          {orderName(order.number)}: {STEP_NAMES[order.status]}
          {order.status === STATUS.Ready && ". Head back to the counter"}
        </p>
      ) : (
        !helped && (
          <p className="note">
            {isLowPower ? (
              onFoot ? "Push the ring to walk, all the way to run, further to sprint. Drag the picture to look. No vehicle yet? Order a ride on your phone." : driving ? "Hold Go, turn the wheel to steer. Hold Drift in a corner to slide." : "Hold Go, turn the handlebars to steer. Follow the green sign."
            ) : onFoot ? (
              <>
                {mouseHeld ? "Mouse to look" : "Click the picture to look with the mouse"}. <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> walk{" "}
                <kbd>Space</kbd> once to jump, again and again to run. No vehicle yet? Order a ride on your phone, <kbd>P</kbd>. <kbd>Esc</kbd> frees the mouse.
              </>
            ) : driving ? (
              <>
                <kbd>W</kbd> go <kbd>S</kbd> brake <kbd>A</kbd> <kbd>D</kbd> steer. Hold <kbd>Space</kbd> in a corner to drift, <kbd>V</kbd> to sit behind the wheel.
              </>
            ) : (
              <>
                <kbd>W</kbd> go <kbd>S</kbd> brake <kbd>A</kbd> <kbd>D</kbd> steer, <kbd>V</kbd> to look from the saddle. Follow the green sign.
              </>
            )}
          </p>
        )
      )}
      <div className="side">
        {(!onFoot || canMount || canDrive || canSit || sitting) && (
          <button type="button" className="mount" onClick={onFoot ? getOn : getOff}>
            {onFoot ? (sitting ? "Stand up" : canMount ? "Get on" : canDrive ? "Get in" : "Sit down") : driving ? "Get out" : "Get off"}
            {!isLowPower && <kbd>F</kbd>}
          </button>
        )}
        {!away && <PhoneButton />}
        <button type="button" className="mount view" onClick={switchView}>
          View{!isLowPower && <kbd>V</kbd>}
        </button>
        <button type="button" className="mount" onClick={switchSettings} aria-expanded={settings}>
          Settings{!isLowPower && <kbd>O</kbd>}
        </button>
      </div>
      {(!away || inside !== null) && <Meters />}
      {driving && <Speed />}
      <MuteKey />
      {settings && <Settings />}
      {tuning && <Suspense fallback={null}><Tuning /></Suspense>}
      {isLowPower && <TouchControls mode={mode} />}
      <div className="curtain" data-closed={sleeping || undefined}>
        <p>Sleeping</p>
      </div>
    </div>
  );
}
