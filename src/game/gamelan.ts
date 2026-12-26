// Bronze that rings, worked out by the browser. No recordings.
let audio: AudioContext | undefined;

/** One struck piece of bronze: a few tones that do not quite agree, fading at their own pace. */
function strike(pitch: number, seconds: number, loud: number, tones: readonly (readonly [ratio: number, share: number, life: number])[]) {
  audio ??= new AudioContext();
  void audio.resume();
  const now = audio.currentTime;
  const out = audio.createGain();
  out.gain.value = loud;
  out.connect(audio.destination);
  for (const [ratio, share, life] of tones) {
    // Two strings of the same tone, a little apart, beat slowly like a large gong.
    for (const off of [-1, 1]) {
      const tone = audio.createOscillator();
      const fade = audio.createGain();
      tone.frequency.value = pitch * ratio + off * (0.6 + ratio * 0.25);
      fade.gain.setValueAtTime(0, now);
      fade.gain.linearRampToValueAtTime(share / 2, now + 0.006 + (pitch < 120 ? 0.05 : 0));
      fade.gain.exponentialRampToValueAtTime(0.0001, now + seconds * life);
      tone.connect(fade).connect(out);
      tone.start(now);
      tone.stop(now + seconds * life + 0.05);
    }
  }
}

export const strikeGong = (large = true) =>
  strike(large ? 46 : 68, large ? 9 : 5, 0.5, [[1, 0.8, 1], [1.52, 0.35, 0.7], [2.01, 0.4, 0.6], [2.74, 0.2, 0.35], [3.9, 0.1, 0.18], [5.4, 0.06, 0.1]]);

/** Five steps that divide the octave almost evenly, the idea behind the slendro scale. */
const SARON = [0, 1, 2, 3, 4].map((step) => 294 * 2 ** (step / 5));
export const strikeSaron = (note: number) => strike(SARON[note]!, 2.2, 0.28, [[1, 0.8, 1], [2.76, 0.22, 0.4], [5.4, 0.1, 0.15]]);
