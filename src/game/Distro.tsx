// The clothes shop. Its racks hold what the contract has in stock, in the contract's colours.
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { formatUsdc } from "../chain/money.ts";
import { KIND, type Product } from "../chain/toko.ts";
import { type Print, printOf } from "../shop/prints.ts";
import { useToko } from "../shop/toko.ts";
import { PIECES } from "../shop/wardrobe.ts";
import { DISTRO, FLOOR, FORMS, hangerAt, HOOK, MIRROR, MIRRORED, PLACES, RACKS, ROOM, STAND, toDistro } from "./distro.ts";
import { wood } from "./Kedai.tsx";
import { inShop as inRoom, place } from "./distroLight.ts";
import { CURB_HEIGHT } from "./layout.ts";
import { surface } from "./materials.ts";
import { createFigureMaterial, preloadWardrobe, useClothes } from "./people.ts";
import { printed } from "./print.ts";
import { bricks, furnish, painted, woven } from "./rooms.ts";
import { Shopping } from "./Shopping.tsx";
import { MOST, piecesOf, props, TILL } from "./shopping.ts";
import { liveTexture, SIGN_FONT } from "./textures.ts";
import { pace } from "./pace.ts";
import { isLowPower, useWorld } from "./world.ts";

const MODEL = "/models/distro.glb";
/** From here on the shop is fetched, drawn, and drawn with everything in it. */
const REACH = { fetch: 190, room: 160, things: 42, mirror: 14 };

const createCoverings = (): Record<string, THREE.Material> => ({
  ...Object.fromEntries(
    Object.entries({
      "wall-in": painted("#e4ddcd"),
      clad: painted("#d8d0bf"),
      brick: bricks(place),
      charcoal: painted("#2b2a2a", 0.5),
      polished: surface("concrete", {
        metres: 2.4,
        finish: "diffuseColor.rgb *= vec3(1.0, 0.985, 0.95) * (0.42 + broad * 1.6);",
        relief: "normal = nonPerturbedNormal;\nroughnessFactor = 0.36;",
      }),
      teak: wood("#8a6446", 1.1),
      "teak-dark": wood("#4d382c", 1.1),
      rug: woven(place, "#7a2f22", "vec2 q = own.xz * 6.0;\ndye = mix(dye, vec3(0.62, 0.5, 0.36), step(0.8, fract(length(own.xz - vec2(-2.05, -9.95)) * 4.0)) * 0.7);"),
      curtain: woven(place, "#b9a682"),
      linen: woven(place, "#d8cfba"),
      cream: woven(place, "#e2dac6"),
      olive: woven(place, "#4b5236"),
      moss: woven(place, "#58623f"),
      clay: woven(place, "#93452f"),
    } as Record<string, THREE.MeshStandardMaterial>).map(([name, material]) => [name, inRoom(material)]),
  ),
  "wall-out": inRoom(painted("#77736e", 0.8)),
});

// ---- Lettering ----

function paintSign(ctx: CanvasRenderingContext2D, name: string) {
  ctx.fillStyle = "#141313";
  ctx.fillRect(0, 0, 1024, 144);
  ctx.fillStyle = "#f3ead8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.letterSpacing = "14px";
  ctx.font = `850 92px ${SIGN_FONT}`;
  ctx.fillText(name.toLowerCase(), 512, 78, 960);
}
function paintCard(ctx: CanvasRenderingContext2D, product: Product | undefined) {
  ctx.fillStyle = "#171615";
  ctx.fillRect(0, 0, 768, 236);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#efe6d4";
  ctx.font = `750 52px ${SIGN_FONT}`;
  ctx.textAlign = "left";
  if (!product) return ctx.fillText("Reading the racks…", 40, 118);
  ctx.fillText(product.name, 40, 72, 470);
  ctx.textAlign = "right";
  ctx.fillStyle = "#ffb627";
  ctx.fillText(formatUsdc(product.price), 728, 72);
  product.colours.forEach(({ rgb }, i) => {
    ctx.beginPath();
    ctx.arc(62 + i * 58, 166, 21, 0, Math.PI * 2);
    ctx.fillStyle = `#${rgb.toString(16).padStart(6, "0")}`;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#efe6d4";
    ctx.stroke();
  });
  ctx.fillStyle = "#cfc5b2";
  ctx.font = `600 34px ${SIGN_FONT}`;
  const left = product.stock.reduce((sum, n) => sum + n, 0);
  ctx.fillText(left > 0 ? `${product.sizes[0]!.name} to ${product.sizes.at(-1)!.name}` : "sold out", 728, 168);
}
function paintPrint(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#e6dcc6";
  ctx.fillRect(0, 0, 384, 512);
  ctx.fillStyle = "#93452f";
  ctx.beginPath();
  ctx.arc(192, 200, 104, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1f2422";
  // Roofs of a kampung in front of the sun.
  for (let i = 0; i < 6; i++) {
    const [x, y, w] = [i * 70 - 24, 236 + ((i * 37) % 48), 92];
    ctx.beginPath();
    ctx.moveTo(x, y + 34);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x + w, y + 34);
    ctx.lineTo(x + w - 10, 372);
    ctx.lineTo(x + 10, 372);
    ctx.fill();
  }
  ctx.textAlign = "center";
  ctx.font = `800 40px ${SIGN_FONT}`;
  ctx.fillText("masuk gang", 192, 424, 330);
  ctx.font = `600 26px ${SIGN_FONT}`;
  ctx.fillText("pelan pelan saja", 192, 466, 330);
}

// ---- What hangs there ----

const HANGER = (() => {
  const line = [[0.02, 0.0], [0.012, 0.022], [-0.012, 0.022], [-0.02, 0.0], [0, -0.03], [0, -0.075], [0.1, -0.115], [0.2, -0.17], [0.19, -0.18], [0, -0.18], [-0.19, -0.18], [-0.2, -0.17], [-0.1, -0.115], [0, -0.08]];
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "catmullrom", 0.1), 40, 0.0045, 5);
})();
const everyPlace = Array.from({ length: PLACES }, (_, i) => i);
const printFor = ({ kind, colours }: Product): Print | null => printOf(kind, colours[0]!.rgb);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

function Racks() {
  const clothes = useClothes();
  const products = useToko((s) => s.products);
  const kinds = everyPlace.map((i) => (products[i] ? `${products[i].kind} ${printFor(products[i])?.file ?? ""}` : null)).join();
  const racks = useMemo(() => {
    const steel = inRoom(new THREE.MeshStandardMaterial({ color: "#a9a79f", metalness: 0.9, roughness: 0.35 }));
    return everyPlace.map((i) => {
      const product = products[i];
      if (!product) return null;
      const { kind } = product;
      const figure = clothes[PIECES[kind]]!;
      const print = printFor(product);
      const plain = createFigureMaterial(figure);
      const cloth = new THREE.InstancedMesh(figure.rack, inRoom(print ? printed(plain, print, "vColor.rgb") : plain), MOST);
      cloth.setColorAt(0, new THREE.Color());
      const hangers = new THREE.InstancedMesh(HANGER, steel, MOST);
      for (const mesh of [cloth, hangers]) {
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.layers.enable(MIRRORED);
      }
      cloth.castShadow = true;
      return { cloth, hangers, trousers: kind === KIND.Trousers };
    });
  }, [clothes, kinds]);

  const hang = useRef<() => void>(null);
  useEffect(() => {
    hang.current = () =>
      racks.forEach((rack, i) => {
        const product = products[i];
        if (!rack || !product) return;
        const pieces = piecesOf(i);
        rack.cloth.count = rack.hangers.count = pieces.length;
        const matrix = new THREE.Matrix4();
        const deep = i < RACKS.length ? Math.min(0.42, Math.min(0.13, (RACKS[i]!.z1 - RACKS[i]!.z0) / Math.max(1, pieces.length)) / 0.3) : 0.3;
        pieces.forEach((colour, k) => {
          const { x, z, turn } = hangerAt(i, k, pieces.length)!;
          // This one is in somebody's hands.
          const gone = props.hanger?.product === i && props.hanger.k === k;
          matrix.makeRotationY(turn).setPosition(x, HOOK, z);
          rack.hangers.setMatrixAt(k, gone ? HIDDEN : matrix);
          matrix.makeRotationY(turn).multiply(new THREE.Matrix4().makeScale(0.92, 1, deep)).setPosition(x, rack.trousers ? 0.66 : 0.215, z);
          rack.cloth.setMatrixAt(k, gone ? HIDDEN : matrix);
          rack.cloth.setColorAt(k, new THREE.Color(product.colours[colour]!.rgb));
        });
        for (const mesh of [rack.cloth, rack.hangers]) mesh.instanceMatrix.needsUpdate = true;
        rack.cloth.instanceColor!.needsUpdate = true;
      });
    hang.current();
  }, [racks, products]);
  const gone = useRef(props.hanger);
  useFrame(() => {
    if (gone.current === props.hanger) return;
    gone.current = props.hanger;
    hang.current?.();
  });

  const forms = useMemo(() => {
    const shape = new THREE.LatheGeometry([[0, 0.86], [0.135, 0.87], [0.15, 0.95], [0.125, 1.1], [0.15, 1.27], [0.13, 1.39], [0.062, 1.45], [0.055, 1.53], [0, 1.535]].map(([x, y]) => new THREE.Vector2(x, y)), 24).scale(1, 1, 0.72);
    const linen = inRoom(new THREE.MeshStandardMaterial({ color: "#cbbfa6", roughness: 0.9 }));
    return { shape, linen };
  }, []);
  // What has a print goes in the window.
  const tops = products.filter(({ kind }) => kind !== KIND.Trousers).sort((a, b) => Number(Boolean(printFor(b))) - Number(Boolean(printFor(a))));
  return (
    <>
      {racks.map((rack) => rack && [rack.cloth, rack.hangers].map((mesh) => <primitive key={mesh.uuid} object={mesh} />))}
      {FORMS.map(([x, z], i) => {
        const product = tops[i % Math.max(1, tops.length)];
        return (
          <group key={i} position={[x, 0.27, z]} rotation-y={Math.PI + (i - 1) * 0.35}>
            <mesh geometry={forms.shape} material={forms.linen} castShadow receiveShadow />
            {product && <Shown product={product} colour={printFor(product) ? 0 : (i * 2 + 1) % product.colours.length} />}
          </group>
        );
      })}
    </>
  );
}
/** One garment on a dress form. */
function Shown({ product, colour }: { product: Product; colour: number }) {
  const figure = useClothes()[PIECES[product.kind]]!;
  const print = printFor(product);
  const mesh = useMemo(() => {
    const plain = createFigureMaterial(figure);
    const made = new THREE.InstancedMesh(figure.rack, inRoom(print ? printed(plain, print, "vColor.rgb") : plain), 1);
    made.setMatrixAt(0, new THREE.Matrix4());
    made.castShadow = made.receiveShadow = true;
    made.frustumCulled = false;
    return made;
  }, [figure, print]);
  mesh.setColorAt(0, new THREE.Color(product.colours[colour]!.rgb));
  mesh.instanceColor!.needsUpdate = true;
  return <primitive object={mesh} />;
}

/** The stand in the middle of the room: two posts, a bar, and an arm to the front for every print. */
function Stand({ material }: { material: THREE.Material }) {
  const { arms, front, back } = STAND;
  const [bar, high] = [back - 0.03, HOOK - 0.012];
  const rods: [at: [number, number, number], size: [number, number, number]][] = [
    [[-1.27, high / 2 + FLOOR / 2, bar], [0.035, high - FLOOR, 0.035]],
    [[1.27, high / 2 + FLOOR / 2, bar], [0.035, high - FLOOR, 0.035]],
    [[0, high, bar], [2.575, 0.035, 0.035]],
    [[-1.27, FLOOR + 0.02, (front + back) / 2], [0.05, 0.035, 0.66]],
    [[1.27, FLOOR + 0.02, (front + back) / 2], [0.05, 0.035, 0.66]],
    ...arms.map((x): [[number, number, number], [number, number, number]] => [[x, high, (front + back) / 2 + 0.02], [0.018, 0.018, front - back + 0.09]]),
  ];
  return rods.map(([at, size], i) => (
    <mesh key={i} position={at} material={material} castShadow receiveShadow onUpdate={(mesh) => mesh.layers.enable(MIRRORED)}>
      <boxGeometry args={size} />
    </mesh>
  ));
}

const GLASS = {
  name: "ShopMirror",
  uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    void main() { vUv = textureMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec4 vUv;
    void main() {
      gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * vec3(0.9, 0.92, 0.91), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** The cup and the laptop stand where clothes are folded now, so they go to the side. */
const ASIDE = [
  { x0: 2.38, x1: 2.52, z0: -10.32, z1: -10.18, by: 1.13 },
  { x0: 2.72, x1: 3.08, z0: -10.56, z1: -10.18, by: 0.4 },
] as const;
function clearCounter(root: THREE.Object3D) {
  const p = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    // The model is kept between visits: only once.
    if (!mesh.isMesh || mesh.geometry.userData.cleared) return;
    const { position } = mesh.geometry.attributes;
    if (!position) return;
    mesh.geometry.userData.cleared = true;
    const back = mesh.matrixWorld.clone().invert();
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const aside = p.y > TILL.top - 0.005 && p.y < 1.5 && ASIDE.find(({ x0, x1, z0, z1 }) => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1);
      if (!aside) continue;
      p.x += aside.by;
      p.applyMatrix4(back);
      position.setXYZ(i, p.x, p.y, p.z);
    }
    position.needsUpdate = true;
  });
}

function Room() {
  const { scene: model } = useGLTF(MODEL, false, true);
  const { gl, camera, scene } = useThree();
  const whole = useRef<THREE.Group>(null);
  const contents = useRef<THREE.Group>(null);
  const [warm, setWarm] = useState(false);
  const parts = useMemo(() => {
    const root = furnish(model, createCoverings(), inRoom);
    root.traverse((object) => object.layers.enable(MIRRORED));
    clearCounter(root);
    const mirror = new Reflector(new THREE.PlaneGeometry(MIRROR.width, MIRROR.height), { textureWidth: isLowPower ? 384 : 640, textureHeight: isLowPower ? 440 : 736, clipBias: 0.003, multisample: isLowPower ? 0 : 4, shader: GLASS });
    const seen = mirror as unknown as { getReflectionCamera(camera: THREE.Camera): THREE.Camera };
    const lookBack = seen.getReflectionCamera.bind(mirror);
    seen.getReflectionCamera = (from) => {
      const back = lookBack(from);
      back.layers.set(MIRRORED);
      return back;
    };
    // A weak graphics card draws the reflection less often than the room itself.
    const reflect = mirror.onBeforeRender;
    let frame = 0;
    mirror.onBeforeRender = (...scene) => {
      const every = pace.level < 2 ? 1 : useWorld.getState().mode === "fitting" ? 2 : 4;
      if (frame++ % every === 0) reflect.apply(mirror, scene);
    };
    mirror.position.set(MIRROR.x, FLOOR + 0.1 + MIRROR.height / 2, MIRROR.z);
    mirror.rotation.y = Math.PI / 2;
    const print = liveTexture(384, 512);
    print.redraw(paintPrint);
    const paper = (map: THREE.Texture, glow = 0.5) => inRoom(new THREE.MeshStandardMaterial({ map, roughness: 0.7, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: glow }));
    const sign = liveTexture(1024, 144);
    const cards = everyPlace.map(() => liveTexture(768, 236));
    const iron = inRoom(new THREE.MeshStandardMaterial({ color: "#1c1b1b", metalness: 0.6, roughness: 0.45 }));
    return { iron, things: root.getObjectByName("things")!, root, mirror, sign, cards, signMaterial: paper(sign.texture, 1), cardMaterials: cards.map(({ texture }) => paper(texture)), print: paper(print.texture, 0) };
  }, [model]);

  // The boards show what the contract says, whenever that changes.
  useEffect(() => {
    const paint = () => {
      const { shop, products } = useToko.getState();
      parts.sign.redraw((ctx) => paintSign(ctx, shop?.name ?? "toko"));
      parts.cards.forEach((card, i) => card.redraw((ctx) => paintCard(ctx, products[i])));
    };
    paint();
    void document.fonts.ready.then(paint);
    return useToko.subscribe((now, before) => {
      if (now.products !== before.products || now.shop !== before.shop) paint();
    });
  }, [parts]);

  // Builds the shaders in the background, or the street would stand still for a moment.
  useEffect(() => {
    let gone = false;
    const target = isLowPower ? null : new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    // The mirror only sees what is in its layer, light included.
    scene.traverse((object) => (object as THREE.Light).isLight && object.layers.enable(MIRRORED));
    const before = gl.getRenderTarget();
    gl.setRenderTarget(target);
    const done = () => !gone && setWarm(true);
    gl.compileAsync(whole.current!, camera, scene).then(done, done);
    gl.setRenderTarget(before);
    return () => {
      gone = true;
      target?.dispose();
      parts.mirror.dispose();
    };
  }, [gl, camera, scene, parts]);

  useFrame(() => {
    const at = toDistro(camera.position);
    const away = Math.hypot(at.x, at.z + 6);
    if (whole.current) whole.current.visible = warm && away < REACH.room;
    if (contents.current) contents.current.visible = away < REACH.things;
    parts.things.visible = away < REACH.things;
    // Drawing the room twice is only worth it for someone who can look into the glass.
    parts.mirror.visible = away < REACH.mirror && at.z < 0 && at.z > ROOM.back;
  });

  return (
    <group ref={whole} visible={false} position={[DISTRO.x, CURB_HEIGHT, DISTRO.z]} rotation-y={DISTRO.facing}>
      <primitive object={parts.root} />
      <primitive object={parts.mirror} />
      <group ref={contents}>
        <Suspense fallback={null}>
          <Racks />
        </Suspense>
        <Suspense fallback={null}>
          <Shopping hanger={HANGER} />
        </Suspense>
        <Stand material={parts.iron} />
        {STAND.arms.map((x, i) => (
          <mesh key={x} material={parts.cardMaterials[RACKS.length + i]!} position={[x, HOOK + 0.17, STAND.back + 0.02]} onUpdate={(mesh) => mesh.layers.enable(MIRRORED)}>
            <planeGeometry args={[0.8, 0.246]} />
          </mesh>
        ))}
        {RACKS.map(({ side, z0, z1 }, i) => (
          <mesh key={i} material={parts.cardMaterials[i]!} position={[side * (ROOM.side - 0.11), 2.35, (z0 + z1) / 2]} rotation-y={(-side * Math.PI) / 2} onUpdate={(mesh) => mesh.layers.enable(MIRRORED)}>
            <planeGeometry args={[1.46, 0.449]} />
          </mesh>
        ))}
        <mesh material={parts.print} position={[ROOM.side - 0.11, 2, -11.4]} rotation-y={-Math.PI / 2}>
          <planeGeometry args={[0.62, 0.827]} />
        </mesh>
      </group>
      {/* The name stands on the edge of the canopy. */}
      <mesh position={[0, 4.09, 1.2]} castShadow>
        <boxGeometry args={[4.26, 0.64, 0.07]} />
        <meshStandardMaterial color="#141313" roughness={0.7} />
      </mesh>
      <mesh material={parts.signMaterial} position={[0, 4.09, 1.24]}>
        <planeGeometry args={[4.2, 0.59]} />
      </mesh>
    </group>
  );
}

/** Nothing of the shop is loaded until somebody comes near. */
export function Distro() {
  const [near, setNear] = useState(false);
  const refresh = useToko((s) => s.refresh);
  useFrame(({ camera }) => {
    if (near || !useWorld.getState().ready || useWorld.getState().mode === "title") return;
    if (Math.hypot(camera.position.x - DISTRO.x, camera.position.z - DISTRO.z) < REACH.fetch) setNear(true);
  });
  useEffect(() => {
    if (!near) return;
    preloadWardrobe();
    void refresh().catch(() => {});
  }, [near, refresh]);
  if (!near) return null;
  return (
    <Suspense fallback={null}>
      <Room />
    </Suspense>
  );
}
