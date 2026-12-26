// Drives the same minute through Jalan Besar Ijen every time and writes down how the game ran.
//
//   npm run bench:ijen -- --name tahap0            the drive, on the fast graphics card
//   npm run bench:ijen -- --name tahap0 --shots    the same five views, as pictures
//   npm run bench:ijen -- --name tahap0 --loads    what each part of the picture costs
//   ... --gpu low     the weak built-in graphics     ... --free     let the game choose its own picture quality
//   ... --time 20     at another hour              ... --rain     in the rain
//   ... --url http://localhost:4174                use a development build that is served already
//
// It builds the game with its measuring hooks into a temporary folder, serves that to a
// browser window nobody sees, and closes everything again. Results go to docs/bench/.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { createPath, ROADS } from "../src/game/layout.ts";

const option = (name, otherwise) => {
  const at = process.argv.indexOf(`--${name}`);
  return at < 0 ? otherwise : (process.argv[at + 1]?.startsWith("--") ?? true) ? true : process.argv[at + 1];
};
const NAME = option("name", "latest");
const SHOTS = option("shots", false);
const LOADS = option("loads", false);
const LOW = option("gpu", "high") === "low";
const FREE = option("free", false);
const [WIDTH, HEIGHT] = option("size", "1920x1080").split("x").map(Number);
const SECONDS = 60;
/** The hour in the game, as in --time 20 for the evening. */
const HOUR = Number(option("time", 16));
/** Pours all the way. */
const RAIN = option("rain", false);
/** Where the five pictures are taken, as a share of the drive. */
const VIEWS = [0.04, 0.2, 0.38, 0.62, 0.86];

// ---- The way: up one side of the avenue, round its end, and back down the other ----
const starts = [[-780, 1226], [-652, 1307], [-586, 1341], [-379, 1412], [-240, 1476], [-247, 1476], [-386, 1433], [-569, 1370], [-593, 1363], [-597, 1361], [-644, 1341], [-682, 1315]];
const pieces = starts.map(([x, z]) => {
  const road = ROADS.find((r) => /Besar Ijen/.test(r.name) && Math.hypot(r.path.points[0].x - x, r.path.points[0].z - z) < 2);
  if (!road) throw new Error(`The map no longer has the piece of Jalan Besar Ijen that starts at ${x}, ${z}.`);
  return road;
});
const line = pieces.flatMap(({ path }) => path.points).filter((p, i, all) => i === 0 || Math.hypot(p.x - all[i - 1].x, p.z - all[i - 1].z) > 0.5);
const path = createPath(line);
const way = Array.from({ length: SECONDS * 20 + 1 }, (_, i) => path.at((i / (SECONDS * 20)) * (path.length - 0.1))).map(({ x, z, heading }) => [x, z, heading]);

// ---- Build and serve ----
const folder = mkdtempSync(join(tmpdir(), "mampir-bench-"));
const URL_GIVEN = option("url", "");
if (!URL_GIVEN) execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--mode", "development", "--minify", "false", "--outDir", join(folder, "game"), "--emptyOutDir", "--logLevel", "error"], { env: { ...process.env, NODE_ENV: "development" }, stdio: "inherit" });
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".webp": "image/webp", ".json": "application/json", ".wasm": "application/wasm" };
const server = createServer((request, response) => {
  let file = join(folder, "game", decodeURIComponent(new URL(request.url, "http://x").pathname));
  if (!file.startsWith(join(folder, "game")) || !existsSync(file) || statSync(file).isDirectory()) file = join(folder, "game", "index.html");
  response.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
  response.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const url = URL_GIVEN || `http://localhost:${server.address().port}`;

// ---- A browser of its own ----
const program = [process.env.BROWSER, "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => p && existsSync(p));
if (!program) throw new Error("No Edge or Chrome found. Set BROWSER to the path of one.");
const port = 9200 + Math.floor(Math.random() * 600);
const browser = spawn(program, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${join(folder, "profile")}`, "--no-first-run", "--ignore-gpu-blocklist", "--mute-audio", "--enable-precise-memory-info", LOW ? "--force_low_power_gpu" : "--force_high_performance_gpu", `--window-size=${WIDTH},${HEIGHT}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const stop = async () => {
  watch?.kill();
  if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(browser.pid), "/T", "/F"], { stdio: "ignore" });
  else browser.kill();
  server.close();
  server.closeAllConnections();
  await sleep(800);
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    console.warn(`Could not remove ${folder}`);
  }
};

/** What the graphics card did meanwhile. A hot laptop slows it down, and then the numbers say little about the game. */
const watch = LOW ? null : spawn("nvidia-smi", ["--query-gpu=clocks.gr,clocks.max.gr,temperature.gpu,utilization.gpu", "--format=csv,noheader,nounits", "-l", "1"], { stdio: ["ignore", "pipe", "ignore"] });
watch?.on("error", () => {});
let card = [];
watch?.stdout.on("data", (text) => card.push(...String(text).trim().split("\n").map((line) => line.split(",").map(Number)).filter((row) => row.length === 4)));
const cardState = () => {
  if (!card.length) return null;
  const mean = (k) => Math.round(card.reduce((sum, row) => sum + row[k], 0) / card.length);
  return { clockMHz: mean(0), ofMHz: card[0][1], celsius: mean(2), busyPercent: mean(3), slowedByHeat: mean(0) < card[0][1] * 0.5 && mean(3) > 80 };
};

try {
  let tabs;
  for (let i = 0; i < 80 && !tabs; i++) {
    await sleep(250);
    tabs = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json(), () => undefined);
  }
  const socket = new WebSocket(tabs.find(({ type }) => type === "page").webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));
  let count = 0;
  const answers = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    answers.get(message.id)?.(message.result ?? message);
    answers.delete(message.id);
  };
  const send = (method, params = {}) => new Promise((done) => {
    answers.set(++count, done);
    socket.send(JSON.stringify({ id: count, method, params }));
  });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const until = async (expression, seconds) => {
    for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(150)) if (await run(expression).catch(() => false)) return;
    throw new Error(`Waited ${seconds} seconds for: ${expression}`);
  };
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  await send("Profiler.enable");
  await send("Page.navigate", { url: `${url}/play` });
  const START = `[...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "Start")`;
  // Signing in is skipped, and the first character does.
  await until(`(() => { if (${START}) return true; [...document.querySelectorAll("button")].find((b) => /^(Play as a guest|Rangga)/.test(b.innerText.trim()))?.click(); })()`, 120);
  await run(`${START}.click()`);
  await until(`world.useWorld.getState().ready && world.useWorld.getState().mode === "walking"`, 60);
  // A real key press, so that sound may start: it is part of the work.
  for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "w", code: "KeyW", windowsVirtualKeyCode: 87 });

  await run(`(() => {
    const { live, useWorld, setClock, pace } = world;
    const way = ${JSON.stringify(way.map((p) => p.map((v) => +v.toFixed(3))))};
    if (${!FREE}) pace.step = () => false;
    setClock(${HOUR});
    if (${Boolean(RAIN)}) live.wish.rain = 1;
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    window.bench = {
      /** Puts the car on the way, t seconds after the start. */
      put(t, speed) {
        const at = Math.min(way.length - 1.001, Math.max(0, t * 20));
        const [a, b] = [way[Math.floor(at)], way[Math.floor(at) + 1]];
        const k = at % 1;
        Object.assign(live.car, { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, heading: a[2] + wrap(b[2] - a[2]) * k, speed, slide: 0, spin: 0, sinceHit: 9 });
      },
      around() {
        const { x, z } = live.car;
        const drawn = { people: 0 };
        scene3d.scene.traverse((o) => { if (o.isInstancedMesh && o.visible && o.geometry.getAttribute("rig") && o.count) drawn.people += o.count; });
        return { vehicles: live.vehicles.filter((v) => Math.hypot(v.x - x, v.z - z) < 80).length, people: drawn.people };
      },
      drive() {
        const { gl } = scene3d;
        gl.info.autoReset = false;
        const frames = [];
        const seconds = [];
        const begin = performance.now();
        let last = begin;
        return new Promise((done) => {
          const step = () => {
            const now = performance.now();
            const t = (now - begin) / 1000;
            frames.push([now - last, gl.info.render.calls, gl.info.render.triangles]);
            gl.info.reset();
            last = now;
            if (t > seconds.length) seconds.push({ ...this.around(), heap: performance.memory.usedJSHeapSize, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures, level: pace.level });
            if (t >= ${SECONDS}) { gl.info.autoReset = true; return done({ frames: frames.slice(1), seconds }); }
            this.put(t, ${(path.length / SECONDS).toFixed(2)});
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
      },
    };
    bench.put(0, 0);
    useWorld.setState({ mode: "driving", throughEyes: false });
  })()`);
  const out = new URL("../docs/bench/", import.meta.url);
  mkdirSync(out, { recursive: true });
  // Squares of the town around the start have to arrive first.
  await sleep(7000);

  if (SHOTS) {
    mkdirSync(new URL(`${NAME}/`, out), { recursive: true });
    await run(`(() => { const s = document.createElement("style"); s.textContent = ".hint,.tip{display:none!important}"; document.head.append(s); })()`);
    for (const [i, share] of VIEWS.entries()) {
      await run(`bench.put(${share * SECONDS}, 0)`);
      await sleep(4500);
      const { data } = await send("Page.captureScreenshot", { format: "jpeg", quality: 84 });
      writeFileSync(new URL(`${NAME}/${i + 1}.jpg`, out), Buffer.from(data, "base64"));
      console.log(`View ${i + 1}:`, JSON.stringify(await run("({ ...bench.around(), x: Math.round(world.live.car.x), z: Math.round(world.live.car.z) })")));
    }
  } else if (LOADS) {
    await run(`(() => {
      const { quality } = world;
      const { scene, gl } = scene3d;
      const town = scene.children.filter((c) => c.isGroup).sort((a, b) => b.children.length - a.children.length)[0];
      const [road, land, squares, , close, ...rest] = town.children[0].children;
      const all = (list) => list.flatMap((o) => { const found = []; o.traverse((m) => { if (m.geometry) found.push(m); }); return found; });
      const has = (name) => (o) => Boolean(o.geometry?.getAttribute(name));
      const leafy = rest.findIndex((o) => o.isInstancedMesh && o.material.alphaTest > 0);
      const trees = rest.slice(leafy).filter((o) => o.isInstancedMesh);
      const others = rest.filter((o) => !trees.includes(o));
      const parts = {
        ground: [road, land], streetsAndWalls: [squares], closeFacades: [close], greeneryAndFurniture: trees, places: others,
        people: town.children.filter(has("rig")), vehicles: town.children.filter(has("roll")),
        shopsAndHome: town.children.slice(1).filter((o) => !has("rig")(o) && !has("roll")(o)),
      };
      const hide = (name) => {
        const list = all(parts[name]).map((m) => [m, m.layers.mask]);
        for (const [m] of list) m.layers.mask = 0;
        return () => { for (const [m, mask] of list) m.layers.mask = mask; };
      };
      const set = (key, value) => { const before = quality[key]; quality[key] = value; return () => (quality[key] = before); };
      const tests = {
        ...Object.fromEntries(Object.keys(parts).map((name) => [name, () => hide(name)])),
        shadows: () => set("shadowEvery", 1e9),
        cornersAndReflections: () => set("effects", false),
        smoothEdges: () => set("samples", 0),
      };
      // The card's own stopwatch. With and without take turns every other frame, so heat and
      // whatever else the computer does weigh on both alike.
      const ctx = gl.getContext();
      const watch = ctx.getExtension("EXT_disjoint_timer_query_webgl2");
      if (!watch) throw new Error("This browser has no stopwatch for the graphics card.");
      const compare = (start, block, rounds) => new Promise((done) => {
        const taken = [];
        const total = rounds * block * 4;
        let undo = null;
        let query = null;
        gl.info.autoReset = false;
        gl.info.reset();
        const step = (_, i = taken.length) => {
          if (query) { ctx.endQuery(watch.TIME_ELAPSED_EXT); Object.assign(taken[i - 1], { calls: gl.info.render.calls, triangles: gl.info.render.triangles }); }
          gl.info.reset();
          if (i === total) { undo?.(); gl.info.autoReset = true; return setTimeout(read, 400, 0); }
          const off = [0, 1, 1, 0][Math.floor(i / block) % 4] === 1;
          if (off && !undo) undo = start();
          if (!off && undo) { undo(); undo = null; }
          query = ctx.createQuery();
          ctx.beginQuery(watch.TIME_ELAPSED_EXT, query);
          taken.push({ query, off, settled: i % block >= (block > 2 ? 3 : 0) });
          requestAnimationFrame(step);
        };
        const read = (tries) => {
          if (tries < 20 && !ctx.getQueryParameter(taken.at(-1).query, ctx.QUERY_RESULT_AVAILABLE)) return setTimeout(read, 200, tries + 1);
          for (const one of taken) one.ms = ctx.getQueryParameter(one.query, ctx.QUERY_RESULT) / 1e6;
          const middle = (off, key) => {
            // Pairs of frames, because shadows are drawn every other one.
            const list = taken.filter((one) => one.off === off && one.settled).map((one) => one[key]);
            const pairs = Array.from({ length: Math.floor(list.length / 2) }, (_, k) => (list[k * 2] + list[k * 2 + 1]) / 2).sort((x, y) => x - y);
            return pairs[Math.floor(pairs.length / 2)];
          };
          const [whole, without] = [middle(false, "ms"), middle(true, "ms")];
          done({ share: Math.round((1 - without / whole) * 100), ms: +(whole - without).toFixed(2), whole: +whole.toFixed(2), calls: Math.round(middle(false, "calls") - middle(true, "calls")), triangles: Math.round(middle(false, "triangles") - middle(true, "triangles")) });
        };
        requestAnimationFrame(step);
      });
      bench.loads = async () => {
        const rows = {};
        for (const [name, start] of Object.entries(tests)) rows[name] = name === "smoothEdges" ? await compare(start, 9, 3) : await compare(start, 2, 9);
        return rows;
      };
    })()`);
    const result = { name: NAME, measured: new Date().toISOString(), size: `${WIDTH}x${HEIGHT}`, views: [] };
    for (const view of [1, 4]) {
      await run(`bench.put(${VIEWS[view] * SECONDS}, 0)`);
      await sleep(4000);
      card = [];
      const parts = await run("bench.loads()");
      result.views.push({ view: view + 1, graphics: cardState(), parts });
      console.log(`View ${view + 1}`, JSON.stringify(cardState()));
      console.table(parts);
    }
    // Which functions keep the processor busy during five seconds of driving.
    await run(`void (window.driving = setInterval(((t) => () => bench.put((t += 0.016), 20))(12), 16))`);
    await send("Profiler.start");
    const [from, frames0] = [Date.now(), await run("scene3d.gl.info.render.frame")];
    await sleep(5000);
    const { profile } = await send("Profiler.stop");
    const drawn = (await run("scene3d.gl.info.render.frame")) - frames0;
    const self = new Map();
    profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000));
    const byName = {};
    for (const { id, callFrame } of profile.nodes) byName[callFrame.functionName || "(unnamed)"] = (byName[callFrame.functionName || "(unnamed)"] ?? 0) + (self.get(id) ?? 0);
    const lasted = Date.now() - from;
    result.processor = { passes: drawn, idlePercent: Math.round((byName["(idle)"] / lasted) * 100), busiest: Object.entries(byName).filter(([name]) => !/^\(/.test(name) || /garbage/.test(name)).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([name, ms]) => `${name} ${((ms / lasted) * 100).toFixed(1)}%`) };
    console.log(result.processor);
    writeFileSync(new URL(`ijen-${NAME}-loads${LOW ? "-intel" : ""}.json`, out), `${JSON.stringify(result, null, 2)}\n`);
  } else {
    const drawnBy = await run(`(() => { const g = scene3d.gl.getContext(), e = g.getExtension("WEBGL_debug_renderer_info"); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); })()`);
    card = [];
    const { frames, seconds } = await run("bench.drive()");
    const graphics = cardState();
    let working = null;
    if (process.platform === "win32") {
      const list = `$all = Get-CimInstance Win32_Process; $ids = @(${browser.pid}); do { $n = $ids.Count; $ids = @($ids + ($all | Where-Object { $ids -contains $_.ParentProcessId }).ProcessId | Select-Object -Unique) } while ($ids.Count -gt $n); ($all | Where-Object { $ids -contains $_.ProcessId } | Measure-Object WorkingSetSize -Sum).Sum`;
      working = Math.round(Number(execFileSync("powershell", ["-NoProfile", "-Command", list], { encoding: "utf8" })) / 1e6);
    }
    const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
    const times = frames.map(([ms]) => ms).sort((a, b) => b - a);
    const column = (k) => frames.map((f) => f[k]);
    const result = {
      name: NAME, measured: new Date().toISOString(), card: drawnBy, graphics, size: `${WIDTH}x${HEIGHT}`, hour: HOUR, quality: FREE ? "chosen by the game" : "fixed", metres: Math.round(path.length), seconds: SECONDS,
      fps: +(1000 / mean(times)).toFixed(1),
      low1: +(1000 / mean(times.slice(0, Math.ceil(times.length / 100)))).toFixed(1),
      slowestFrameMs: Math.round(times[0]),
      framesOver50ms: times.filter((ms) => ms > 50).length,
      calls: { mean: Math.round(mean(column(1))), most: Math.max(...column(1)) },
      triangles: { mean: Math.round(mean(column(2))), most: Math.max(...column(2)) },
      memoryMB: { scriptStart: Math.round(seconds[0].heap / 1e6), scriptEnd: Math.round(seconds.at(-1).heap / 1e6), wholeBrowser: working },
      geometries: seconds.at(-1).geometries, textures: seconds.at(-1).textures,
      vehiclesWithin80m: { mean: +mean(seconds.map((s) => s.vehicles)).toFixed(1), secondsWithNone: seconds.filter((s) => s.vehicles === 0).length },
      peopleDrawn: { mean: +mean(seconds.map((s) => s.people)).toFixed(1) },
      levels: [...new Set(seconds.map((s) => s.level))],
      errors: errors.slice(0, 5),
    };
    writeFileSync(new URL(`ijen-${NAME}${LOW ? "-intel" : ""}${FREE ? "-free" : ""}.json`, out), `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify(result, null, 2));
  }
} finally {
  await stop();
}
