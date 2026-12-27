// Volumes, camera shake and how busy the streets are.
import { useEffect, useState } from "react";
import { AccountPanel } from "../account/AccountPanel.tsx";
import { choosePicture, chosenPicture, PICTURES, type Picture } from "../game/pace.ts";
import { GROUP_NAMES, GROUPS, setShake, setVolume, useSettings } from "../game/settings.ts";
import { isMuted, setMuted } from "../game/sound.ts";
import { DENSITIES, isLowPower, setDensity, switchSettings, useWorld } from "../game/world.ts";

const muting = new Set<() => void>();
function mute(value: boolean) {
  setMuted(value);
  for (const tell of muting) tell();
}
/** N on a keyboard silences everything. */
export function MuteKey() {
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code === "KeyN" && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey) mute(!isMuted());
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  return null;
}

export function Settings() {
  const { volumes, shake } = useSettings();
  const density = useWorld((s) => s.density);
  const [picture, setPicture] = useState(chosenPicture);
  const [off, setOff] = useState(isMuted);
  useEffect(() => {
    const tell = () => setOff(isMuted());
    muting.add(tell);
    return () => void muting.delete(tell);
  }, []);
  return (
    <section className="settings" role="dialog" aria-label="Settings">
      <header>
        <h2>Settings</h2>
        <button type="button" onClick={switchSettings}>
          Close
        </button>
      </header>
      <label className="switch">
        <span>Sound {!isLowPower && <kbd>N</kbd>}</span>
        <input type="checkbox" role="switch" checked={!off} onChange={(e) => mute(!e.target.checked)} />
      </label>
      <div className="volumes" data-off={off || undefined}>
        {GROUPS.map((group) => (
          <label key={group}>
            <span>{GROUP_NAMES[group]}</span>
            <input type="range" min={0} max={100} step={5} value={Math.round(volumes[group] * 100)} onChange={(e) => setVolume(group, Number(e.target.value) / 100)} disabled={off} />
          </label>
        ))}
      </div>
      <label className="switch">
        <span>Camera shake</span>
        <input type="checkbox" role="switch" checked={shake} onChange={(e) => setShake(e.target.checked)} />
      </label>
      <fieldset>
        <legend>People and traffic</legend>
        {DENSITIES.map((name) => (
          <label key={name}>
            <input type="radio" name="density" checked={density === name} onChange={() => setDensity(name)} />
            <span>{name}</span>
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Picture</legend>
        {(Object.keys(PICTURES) as Picture[]).map((name) => (
          <label key={name}>
            <input
              type="radio"
              name="picture"
              checked={picture === name}
              onChange={() => {
                choosePicture(name);
                setPicture(name);
              }}
            />
            <span>{name}</span>
          </label>
        ))}
      </fieldset>
      <AccountPanel />
    </section>
  );
}
