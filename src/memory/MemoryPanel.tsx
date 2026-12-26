// The saved game in Settings: what is in it, whether it is saved, and the clothes they own.
import { useAccount } from "../account/account.ts";
import { KIND } from "../chain/toko.ts";
import { contractUrl } from "../chain/network.ts";
import { memoriDeployment } from "../config/memori.ts";
import { type Garment, sameGarment, useWardrobe } from "../shop/wardrobe.ts";
import { save, useMemory } from "./memory.ts";
import { countBits, PLACES } from "./places.ts";

const NAMES = { [KIND.Tee]: "Tee", [KIND.Shirt]: "Shirt", [KIND.Sweater]: "Sweater", [KIND.Trousers]: "Trousers" };

function Clothes() {
  const { owned, top, bottom, putOn, takeOff } = useWardrobe();
  if (owned.length === 0) return null;
  const on = (garment: Garment) => [top, bottom].some((worn) => worn && sameGarment(worn, garment));
  return (
    <fieldset className="owned">
      <legend>Your clothes</legend>
      {owned.map((garment) => (
        <button key={JSON.stringify(garment)} type="button" aria-pressed={on(garment)} onClick={() => (on(garment) ? takeOff(garment.kind) : putOn(garment))}>
          <i style={{ background: `#${garment.rgb.toString(16).padStart(6, "0")}` }} />
          {NAMES[garment.kind]} {garment.size.name}
        </button>
      ))}
    </fieldset>
  );
}

export function MemoryPanel() {
  const own = useAccount((s) => s.kind === "wallet");
  const { loaded, token, places, unsaved, saving, error } = useMemory();
  const state = saving ? "Saving…" : !loaded ? "Asking the chain…" : unsaved ? (own ? "Not saved yet" : "Saves in a moment") : token === null ? "Nothing to save yet" : "Saved";
  return (
    <>
      <Clothes />
      <dl>
        <dt>Places visited</dt>
        <dd title={PLACES.filter((_, bit) => places & (1 << bit)).map(({ name }) => name).join(", ")}>
          {countBits(places)} of {PLACES.length}
        </dd>
        <dt>Memory NFT</dt>
        <dd>
          {token !== null && (
            <a href={contractUrl(memoriDeployment.contractId)} target="_blank" rel="noreferrer">
              #{token}
            </a>
          )}
          <span role="status">{state}</span>
        </dd>
      </dl>
      {own && unsaved && loaded && (
        <button type="button" disabled={saving} onClick={() => void save()}>
          Save to my wallet
        </button>
      )}
      <p>Your character, clothes and places are kept on the chain, where anyone can read them. Your name and address are never part of it.</p>
      {error && (
        <p className="wrong" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
