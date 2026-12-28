// Cutscene UI overlay (M7): thin CSS letterbox bars (never covering wallet "Testnet, not real money"),
// max-2-line English dialogue subtitles, 0.6s Hold-to-Skip (Space or >=44px button),
// and interactive 3-mechanic direction picker for Scene 4.
import { useEffect, useRef } from "react";
import { WORKSHOP_STYLES } from "../quests.ts";
import { FILMS } from "./catalog.ts";
import { useFilms } from "./store.ts";

const HOLD_SKIP_MS = 600;

export function FilmOverlay() {
  const active = useFilms((s) => s.active);
  const subtitle = useFilms((s) => s.subtitle);
  const skipProgress = useFilms((s) => s.skipProgress);
  const dark = useFilms((s) => s.dark);
  const holdRef = useRef<{ holding: boolean; startedAt: number; raf: number }>({
    holding: false,
    startedAt: 0,
    raf: 0,
  });

  // Spacebar hold-to-skip (0.6s) while a film is running
  useEffect(() => {
    if (!active) return;

    const tick = () => {
      const h = holdRef.current;
      if (!h.holding) return;
      const p = (performance.now() - h.startedAt) / HOLD_SKIP_MS;
      useFilms.getState().setSkipProgress(p);
      if (p >= 1) {
        h.holding = false;
        useFilms.getState().finish(true);
        return;
      }
      h.raf = requestAnimationFrame(tick);
    };

    const startHold = () => {
      const h = holdRef.current;
      if (h.holding) return;
      h.holding = true;
      h.startedAt = performance.now();
      h.raf = requestAnimationFrame(tick);
    };

    const stopHold = () => {
      const h = holdRef.current;
      if (!h.holding) return;
      h.holding = false;
      cancelAnimationFrame(h.raf);
      useFilms.getState().setSkipProgress(0);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        startHold();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        e.preventDefault();
        stopHold();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      cancelAnimationFrame(holdRef.current.raf);
      holdRef.current.holding = false;
    };
  }, [active]);

  if (!active) return null;
  const def = FILMS[active.id];

  const beginTouchHold = () => {
    const h = holdRef.current;
    if (h.holding) return;
    h.holding = true;
    h.startedAt = performance.now();
    const tick = () => {
      if (!h.holding) return;
      const p = (performance.now() - h.startedAt) / HOLD_SKIP_MS;
      useFilms.getState().setSkipProgress(p);
      if (p >= 1) {
        h.holding = false;
        useFilms.getState().finish(true);
        return;
      }
      h.raf = requestAnimationFrame(tick);
    };
    h.raf = requestAnimationFrame(tick);
  };

  const endTouchHold = () => {
    const h = holdRef.current;
    h.holding = false;
    cancelAnimationFrame(h.raf);
    useFilms.getState().setSkipProgress(0);
  };

  return (
    <div className="ms-film" aria-live="polite">
      <div className="ms-film-dark" data-on={dark || undefined} aria-hidden="true" />
      {/* Thin letterbox bars — top bar stays narrow on left/center so top-right wallet stays clear */}
      <div className="ms-film-bar ms-film-bar-top" aria-hidden="true" />
      <div className="ms-film-bar ms-film-bar-bottom" aria-hidden="true" />

      {/* Where this is, as a film writes it. */}
      {def.place && !dark && (
        <div className="ms-film-place" key={def.id}>
          <strong>{def.place[0]}</strong>
          <span>{def.place[1]}</span>
        </div>
      )}

      {/* Hold-to-skip button (>= 44px, bottom-right, works with Space or touch/mouse) */}
      <button
        type="button"
        className="ms-film-skip"
        onPointerDown={beginTouchHold}
        onPointerUp={endTouchHold}
        onPointerLeave={endTouchHold}
        onPointerCancel={endTouchHold}
      >
        <span className="ms-film-skip-fill" style={{ width: `${Math.round(skipProgress * 100)}%` }} />
        <span className="ms-film-skip-label">Hold to skip · Space</span>
      </button>

      {/* Natural English conversation subtitles (speaker above, max 2 lines) */}
      {subtitle && (
        <div className={`ms-film-sub ${def.choices ? "ms-film-sub-raised" : ""}`}>
          <div className="ms-film-speaker">{subtitle.speaker}</div>
          <p className="ms-film-line">{subtitle.text}</p>
        </div>
      )}

      {/* Scene 4 interactive direction picker: hovering/selecting moves camera between the 3 mechanics */}
      {def.choices && (
        <div className="ms-film-picker" role="group" aria-label="Choose workshop direction">
          {WORKSHOP_STYLES.map((st) => {
            const focused = active.interactiveChoice === st.id;
            return (
              <div
                key={st.id}
                className={`ms-film-card ${focused ? "ms-film-card-active" : ""}`}
                onMouseEnter={() => useFilms.getState().setInteractiveChoice(st.id)}
                onFocus={() => useFilms.getState().setInteractiveChoice(st.id)}
              >
                <button
                  type="button"
                  className="ms-film-card-preview"
                  onClick={() => useFilms.getState().setInteractiveChoice(st.id)}
                >
                  <span className="ms-film-dot" style={{ background: st.neonColour }} />
                  <span>
                    <strong>{st.title}</strong>
                    <small>{st.champion} · {st.neonLabel}</small>
                  </span>
                </button>
                {focused && (
                  <button
                    type="button"
                    className="ms-btn ms-btn-main ms-film-confirm"
                    onClick={() => useFilms.getState().confirmInteractiveStyle(st.id)}
                  >
                    Choose {st.title.split(" ")[0]}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
