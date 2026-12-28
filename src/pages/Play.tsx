import { lazy, Suspense, useEffect } from "react";
import { useAccount } from "../account/account.ts";
import { AccountKeeper } from "../account/Gate.tsx";
import { PinDialog } from "../account/PinDialog.tsx";
import { Scene } from "../game/Scene.tsx";
import { useKeyboard, useLook } from "../game/input.ts";
import { useWorld } from "../game/world.ts";
import { watchMemory } from "../memory/memory.ts";
import { usePolling } from "../shop/polling.ts";
import { goOnline } from "../online/town.ts";
import { Online } from "../ui/Online.tsx";
import { useShop } from "../shop/store.ts";
import { isDemoToko, useToko } from "../shop/toko.ts";
import { Apart } from "../ui/Apart.tsx";
import { CityMap } from "../ui/CityMap.tsx";
import { Counter } from "../ui/Counter.tsx";
import { Fitting } from "../ui/Fitting.tsx";
import { Hud } from "../ui/Hud.tsx";
import { SignInFirst } from "../ui/SignInFirst.tsx";
import { Title } from "../ui/Title.tsx";
import { Upright } from "../ui/Upright.tsx";
import "../ui/play.css";

const Missions = lazy(() => import("../missions/Panel.tsx"));

const { refreshShop, refreshOrder, setUpWallet } = useShop.getState();
const { refresh: refreshRacks, refreshParcels } = useToko.getState();
const nothing = async () => {};
const report = (online: boolean) => useShop.setState({ online });

export default function Play() {
  const mode = useWorld((s) => s.mode);
  const ready = useWorld((s) => s.ready);
  const mapOpen = useWorld((s) => s.mapOpen);
  const travelling = useWorld((s) => s.travelling);
  useKeyboard();
  useLook();
  useEffect(watchMemory, []);
  usePolling(refreshShop, 8000, report);
  usePolling(refreshOrder, 3000, report);
  // The racks only matter to someone standing in front of them.
  usePolling(mode === "fitting" ? refreshRacks : nothing, 6000, report);
  usePolling(refreshParcels, 4000, report);
  // The wallet fills in the background from the moment someone is in, so it is ready on arrival.
  const signedIn = useAccount((s) => s.signer !== null);
  useEffect(() => {
    if (signedIn) void setUpWallet();
  }, [signedIn]);
  const started = mode !== "title";
  useEffect(() => (started ? goOnline() : undefined), [started]);
  useEffect(() => {
    if (!started) return;
    // A seller's own link leads to the seller's racks.
    if (!isDemoToko) useWorld.setState({ goal: "toko" });
    // Signs and map need the name of the clothes shop.
    void refreshRacks().catch(() => {});
  }, [started]);

  return (
    <main className="play">
      <Scene />
      <AccountKeeper />
      {mode === "title" && <Title />}
      {(mode === "riding" || mode === "driving" || mode === "walking") && <Hud mode={mode} />}
      <SignInFirst />
      {mode !== "title" && (
        <Apart>
          <Suspense fallback={null}>
            <Missions />
          </Suspense>
        </Apart>
      )}
      {mode !== "title" && (
        <Apart>
          <Online />
        </Apart>
      )}
      {mapOpen && <CityMap />}
      <div className="curtain" data-closed={travelling || undefined} role="status">
        {travelling && <p>On the way…</p>}
      </div>
      {mode === "counter" ? <Counter /> : mode === "fitting" ? <Fitting /> : ready && <Upright />}
      <PinDialog />
    </main>
  );
}
