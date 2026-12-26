// What the museum shows on top of the picture: where you are, what E does, and the cards.
import { useEffect, useRef, useState } from "react";
import { strikeGong, strikeSaron } from "../game/gamelan.ts";
import { FLOOR_NAMES, floorOf, inGallery, MUSEUM_NAME, museumPlace } from "../game/museum.ts";
import { closeCard, isLowPower, live, travel, tryExhibit, useWorld } from "../game/world.ts";

const NOTES = ["1", "2", "3", "4", "5"];

/** Five bronze bars and a gong, for the keys 1 to 5 and G. */
function Gamelan() {
  const [hit, setHit] = useState<string | null>(null);
  const play = (key: string) => {
    if (key === "g") strikeGong(false);
    else strikeSaron(Number(key) - 1);
    setHit(key);
  };
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || (!NOTES.includes(key) && key !== "g")) return;
      play(key);
    };
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, []);
  useEffect(() => {
    if (!hit) return;
    const timer = setTimeout(() => setHit(null), 160);
    return () => clearTimeout(timer);
  }, [hit]);
  return (
    <div className="bars">
      {NOTES.map((note) => (
        <button key={note} type="button" data-hit={hit === note || undefined} aria-label={`Note ${note}`} onPointerDown={() => play(note)} onClick={(e) => e.detail === 0 && play(note)}>
          {note}
        </button>
      ))}
      <button type="button" className="round" data-hit={hit === "g" || undefined} onPointerDown={() => play("g")} onClick={(e) => e.detail === 0 && play("g")}>
        Gong{!isLowPower && <kbd>G</kbd>}
      </button>
    </div>
  );
}

export function MuseumPanel() {
  const exhibit = useWorld((s) => s.exhibit);
  const card = useWorld((s) => s.card);
  const close = useRef<HTMLButtonElement>(null);
  const [place, setPlace] = useState("Yard");
  useEffect(() => {
    const look = () => {
      const { walker } = live;
      setPlace(inGallery(walker) ? `${museumPlace(walker)}: ${FLOOR_NAMES[floorOf(walker)]}` : "Yard, Karanglo");
    };
    look();
    const timer = setInterval(look, 300);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (card) close.current?.focus();
  }, [card]);

  return (
    <>
      <div className="sign museum" role="status">
        <p>
          <strong>{MUSEUM_NAME}</strong>
          <span>{place}</span>
        </p>
      </div>
      <button type="button" className="mount back" onClick={() => travel(false)}>
        Back to the city
      </button>
      {exhibit && !card && (
        <button type="button" className="park" onClick={tryExhibit}>
          {exhibit.verb}
          {!isLowPower && <kbd>E</kbd>}
        </button>
      )}
      {card && (
        <section className="card" role="dialog" aria-label={card.title}>
          <h2>{card.title}</h2>
          <p>{card.text}</p>
          {card.id === "gamelan" && <Gamelan />}
          <footer>
            {card.source && (
              <a href={card.source.url} target="_blank" rel="noreferrer">
                {card.source.name}
              </a>
            )}
            <button ref={close} type="button" onClick={closeCard}>
              Close{!isLowPower && <kbd>E</kbd>}
            </button>
          </footer>
        </section>
      )}
    </>
  );
}
