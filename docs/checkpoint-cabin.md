> **28 Des 2026:** nomor 2 dan 4 di bagian Masih kurang sudah dikerjakan. Posisi terbaru ada di [handoff.md](handoff.md).

# Checkpoint: kabin mobil, naik turun, dan duduk (26 Des 2026)

## Posisi terakhir (malam, build kedua)
- http://localhost:4173 SUDAH berisi kabin mobil, animasi naik turun, dan duduk. Refresh dengan Ctrl+Shift+R.
- Dilihat di browser (build tes 4174, desktop, RTX 3050): kabin dengan setir, kunci, jam, spion tengah dan samping; naik motor pakai helm; duduk di bangku taman, bangku warung, kursi, sofa, kursi santai, kasur.
- Tes: semua file tes lulus sebelum perubahan jarak kursi santai; sesudahnya hanya `tests/boarding.test.ts` (15/15) dan `tsc` yang diulang.
- Agent misi: M7 (rig dan animasi adegan 1 sampai 6) jalan atas perintah pemilik, lihat catatan 11 dan 13 di `docs/agents/from-game.md`.

## Belum diuji
- Masuk mobil dari pintu kiri di browser, ukuran HP, Intel UHD, FPS dengan spion hidup, rekaman turun dari motor.
- M3, M5, M6 buatan agent misi di browser.

## Masih kurang
1. Patah saat pertama naik mobil: 214 ms (21 shader baru) lalu 472 ms.
2. Bengkel: lampu lebih terang, cat terkelupas terlalu kuat. Pelat lantai sementara dilaporkan sudah dihapus agent misi, belum dilihat.
3. Mobil putih di parkiran bergaris merah saat kamera dekat.
4. Dokumen: `docs/ijen-stage-4.md`, `docs/workshop.md`, `docs/movement.md`, README, handoff, `docs/agents/BOARD.md`.
5. Hapus file sementara: `pose-test.html`, `scripts/_*.mjs` (`_vite.mjs` dipakai build tes).

## Menunggu pemilik
Izin unduh data OpenStreetMap area barat; Privy App ID (ke agent landing).

## File utama
`src/game/stage.ts`, `boarding.ts`, `seats.ts`, `carried.ts`, `OwnCar.tsx`, `Rides.tsx`, `Player.tsx`, `Rider.tsx`, `body.ts`, `crowd.ts`, `scripts/blender/cabin.py`, `scripts/blender/helmet.py`, `scripts/build-own-car.mjs`, `public/models/own-car.glb`.

## Menunggu pemilik
Izin unduh data OpenStreetMap area barat; Privy App ID (ke agent landing).
