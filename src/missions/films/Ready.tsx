// Makes the people of a scene ready while the player is still on the way to it. Their sleeves, hands and
// mouths are cut out of the figures of the streets, and a phone stood still for seconds when that
// happened as the scene began. Here it is done in small steps, with many pictures between them.
import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef, useState } from "react";
import { useAccount } from "../../account/account.ts";
import { KIND } from "../../chain/toko.ts";
import { type Figure, useClothes, usePlayer, useTownsfolk } from "../../game/people.ts";
import { whereabouts } from "../../game/world.ts";
import { PIECES, useWardrobe } from "../../shop/wardrobe.ts";
import { useMissions } from "../store.ts";
import { type FilmId, FILMS } from "./catalog.ts";
import { making, SMILES } from "./Puppet.tsx";

/** From how far away, in metres, and how many pictures lie between two steps. */
const [NEAR, REST] = [160, 5];

/** The scenes around this place that the player has not seen yet. */
export function scenesNear(at: { x: number; z: number }, watched: readonly string[]): FilmId[] {
  return (Object.keys(FILMS) as FilmId[]).filter((id) => !watched.includes(id) && Math.hypot(FILMS[id].origin.x - at.x, FILMS[id].origin.z - at.z) < NEAR);
}

type Steps = Generator<undefined, unknown>;
function useSteps(all: readonly Steps[]) {
  const left = useMemo(() => [...all], [all]);
  const rest = useRef(REST);
  useFrame(() => {
    if (!left.length || rest.current-- > 0) return;
    rest.current = REST;
    if (left[0]!.next().done) left.shift();
  });
}
function Cast({ who }: { who: string }) {
  const figures = useTownsfolk();
  useSteps(useMemo(() => who.split(" ").flatMap((name) => (figures[name] ? [making(figures[name])] : [])), [figures, who]));
  return null;
}
function Self() {
  const who = useAccount((s) => s.character) ?? "man";
  const figures = usePlayer(who);
  useSteps(useMemo(() => ["self", "own-top", "own-bottom"].map((name) => making(figures[name]!, name === "own-bottom", SMILES[who])), [figures, who]));
  return null;
}
function Worn({ kind }: { kind: (typeof KIND)[keyof typeof KIND] }) {
  const figure: Figure = useClothes()[PIECES[kind]]!;
  useSteps(useMemo(() => [making(figure, kind === KIND.Trousers)], [figure, kind]));
  return null;
}

export function Ready() {
  const [who, setWho] = useState("");
  const { top, bottom } = useWardrobe();
  const wait = useRef(0);
  useFrame((_, dt) => {
    if ((wait.current -= dt) > 0) return;
    wait.current = 1.5;
    const cast = new Set(scenesNear(whereabouts(), useMissions.getState().state.watchedFilms).flatMap((id) => FILMS[id].roles.map((role) => role.who)));
    setWho([...cast].filter(Boolean).join(" "));
  });
  if (!who) return null;
  return (
    <Suspense fallback={null}>
      <Cast who={who} />
      <Self />
      {top && <Worn kind={top.kind} />}
      {bottom && <Worn kind={bottom.kind} />}
    </Suspense>
  );
}
