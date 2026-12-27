// Sounds made for one scene, played through the loudspeaker of the game: its volume and its mute count here too.
import { openStudio } from "../../game/sound.ts";

export interface SceneSound {
  /** In public/missions/sounds. It begins with the scene, so it carries its own timing. */
  file: string;
  loud: number;
}

/** Gets ready at once. `start` begins at that second of the scene, as soon as it has arrived; `stop` fades it out. */
export function sceneSound({ file, loud }: SceneSound) {
  const data = fetch(`/missions/sounds/${file}`).then((r) => (r.ok ? r.arrayBuffer() : null), () => null);
  let over = false;
  let stop = () => {};
  return {
    start(second: () => number) {
      const studio = openStudio();
      if (!studio) return;
      const { audio, main } = studio;
      void data.then((bytes) => bytes && audio.decodeAudioData(bytes)).then((sound) => {
        const from = second();
        if (over || !sound || from >= sound.duration) return;
        const source = audio.createBufferSource();
        source.buffer = sound;
        const gain = audio.createGain();
        gain.gain.value = loud;
        source.connect(gain).connect(main);
        source.start(0, from);
        stop = () => {
          gain.gain.setTargetAtTime(0, audio.currentTime, 0.05);
          source.stop(audio.currentTime + 0.3);
        };
      }, () => {});
    },
    stop() {
      over = true;
      stop();
    },
  };
}
