// Pure landmark framing math and same-frame canvas capture bridge for M6 (Malang Lens).
// No React dependency so framing rules can be thoroughly unit-tested.
import type { PhotoRecord } from "./engine.ts";
import { LANDMARK_PHOTOS, type LandmarkPhotoDef } from "./quests.ts";

export type FrameQuality = "ready" | "almost" | "too-close";

export interface PhotoFrameResult {
  landmark: LandmarkPhotoDef;
  alreadyCaptured: boolean;
  dist: number;
  dot: number;
  quality: FrameQuality;
}

/**
 * Evaluates whether the player's camera is framing one of the 9 Malang landmarks.
 * Uses horizontal look direction `(dirX, dirZ)` from camera position `(camX, camZ)`.
 * Prefers unphotographed landmarks when multiple landmarks share a sightline (e.g. around Tugu).
 */
export function evaluatePhotoFrame(
  camX: number,
  camZ: number,
  dirX: number,
  dirZ: number,
  photos: Readonly<Record<string, PhotoRecord>>,
  landmarks: readonly LandmarkPhotoDef[] = LANDMARK_PHOTOS,
): PhotoFrameResult | null {
  const dirLen = Math.hypot(dirX, dirZ);
  if (dirLen < 0.2) return null; // Looking almost straight up or down
  const nx = dirX / dirLen;
  const nz = dirZ / dirLen;

  let bestReadyNew: PhotoFrameResult | null = null;
  let bestReadyOld: PhotoFrameResult | null = null;
  let bestHintNew: PhotoFrameResult | null = null;

  for (const lm of landmarks) {
    const dx = lm.x - camX;
    const dz = lm.z - camZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 1 || dist > lm.maxDist) continue;

    const dot = (dx / dist) * nx + (dz / dist) * nz;
    if (dot < 0.52) continue;

    const alreadyCaptured = Boolean(photos[lm.id]);
    let quality: FrameQuality | null = null;

    if (dist < lm.minDist) {
      if (!alreadyCaptured && dot >= 0.74) quality = "too-close";
    } else if (dot >= 0.72) {
      quality = "ready";
    } else if (!alreadyCaptured) {
      quality = "almost";
    }

    if (!quality) continue;
    const candidate: PhotoFrameResult = { landmark: lm, alreadyCaptured, dist, dot, quality };

    if (quality === "ready") {
      if (!alreadyCaptured) {
        if (!bestReadyNew || dot > bestReadyNew.dot) bestReadyNew = candidate;
      } else if (!bestReadyOld || dot > bestReadyOld.dot) {
        bestReadyOld = candidate;
      }
    } else if (!bestHintNew || dot > bestHintNew.dot) {
      bestHintNew = candidate;
    }
  }

  return bestReadyNew ?? bestReadyOld ?? bestHintNew;
}

export interface PendingPhotoRequest {
  landmarkId: string;
  onCaptured(result: { landmarkId: string; dataUrl?: string; gameHour: number; gameDay: number }): void;
}

/**
 * Shared one-shot capture request consumed inside R3F `useFrame(..., 2)` immediately
 * after `Finish` / `PlainFinish` (`priority = 1`) draws to the WebGL drawing buffer.
 */
export const photoBridge: { pending: PendingPhotoRequest | null } = { pending: null };

let scratchCanvas: HTMLCanvasElement | null = null;

/**
 * Copies the freshly rendered WebGL canvas into a small JPEG (<= 480px wide)
 * so all 9 album photos fit comfortably inside localStorage.
 */
export function captureCanvasJpeg(
  source: HTMLCanvasElement | null | undefined,
  maxWidth = 480,
  quality = 0.72,
): string | undefined {
  if (!source || !source.width || !source.height || typeof document === "undefined") return undefined;
  try {
    const scale = Math.min(1, maxWidth / source.width);
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    if (!scratchCanvas) scratchCanvas = document.createElement("canvas");
    if (scratchCanvas.width !== width) scratchCanvas.width = width;
    if (scratchCanvas.height !== height) scratchCanvas.height = height;
    const ctx = scratchCanvas.getContext("2d");
    if (!ctx) return undefined;
    ctx.drawImage(source, 0, 0, width, height);
    const url = scratchCanvas.toDataURL("image/jpeg", quality);
    return url.startsWith("data:image/jpeg") ? url : undefined;
  } catch {
    return undefined;
  }
}
