# Missions Handoff

Diperbarui: 26 Desember 2026 (20.37 WIB).

## Posisi Terakhir
- **M1 (Rencana misi & lokasi):** **Diterima PM** (note 3).
- **M2 (Mesin misi, simpanan per akun, NFT Memori bit 0–18, `missionSummary()`, tes):** **Diterima PM** (note 8).
- **M4 (Model 3D bengkel `/models/workshop.glb` & `src/workshop/`):** Dipegang PM (`scripts/blender/workshop.py` + `src/workshop/Workshop.tsx`). Sudah disambungkan dari `src/missions/World.tsx` via `setWorkshop({ open, look, style })`.
- **M3 (Rangkaian utama Bengkel Kolektif):** Selesai dibangun; menunggu pemeriksaan visual PM di browser. Tombol Reset Missions sudah dihapus dari UI.
- **M5 (Antar barang — Kayutangan Express):** Selesai dibangun; menunggu pemeriksaan visual PM di browser.
- **M6 (Foto landmark — Malang Lens):** Selesai dibangun (9 landmark dari petunjuk tertulis, tanpa pin peta, tanpa museum, tangkapan JPEG <= 480 px di `useFrame(..., 2)`, Mbak Sekar + percakapan dinamis); menunggu pemeriksaan visual PM di browser.
- **M7 (Rig 16 tulang + Animasi Cutscene Adegan 1 sampai 6):** **Selesai dibangun & lulus semua unit test + typecheck**.
  - Skrip Blender & optimasi (100% prosedural, tanpa Mixamo/mocap):
    - `scripts/blender/missions-anim-rig.py`: armature 16 tulang tepat sesuai `BONES`/`REST` (`src/game/body.ts`), pose diam berdiri lengan turun, analytic 2-bone leg IK, pengukur `toesR`/`toesL` foot slide per frame.
    - `scripts/blender/missions-anim-scene1-5.py`: Adegan 1 (`scene-1-arrival.glb`, 14,0 dtk, 36,4 KB, maks geser kaki 0,92 cm) & Adegan 5 (`scene-5-reopen.glb`, 15,0 dtk, 43,8 KB, maks geser kaki 0,72 cm).
    - `scripts/blender/missions-anim-scene2-6.py`: Adegan 2 (10,5 dtk, 23,1 KB, 0,27 cm), Adegan 3 (10,0 dtk, 28,5 KB, 1,07 cm), Adegan 4 interaktif 3 sudut (12,0 dtk, 26,2 KB, 0,53 cm), Adegan 6a (4,2 dtk, 16,1 KB, 0,23 cm), & Adegan 6b (4,2 dtk, 15,7 KB, 0,24 cm).
    - `scripts/missions-pack-anim.mjs`: optimasi `@gltf-transform` (`resample` + `prune`, buang kanal skala statis) -> total 7 GLB hanya **189,8 KB** (semua jauh di bawah batas 300 KB/adegan).
    - Sumber `.blend` dan `anim-metrics.json` tersimpan di `assets/build/missions/`.
  - Pemutar & UI in-game (`src/missions/films/`):
    - `catalog.ts`, `armature.ts`, `store.ts`, `FilmPlayer.tsx`, `FilmOverlay.tsx`, serta penyambungan di `World.tsx`, `Panel.tsx`, dan `missions.css`.
    - Cahaya & cuaca 100% mengikuti jam/cuaca asli pemain (siang tetap siang, malam tetap malam), karakter & baju toko mengikuti pemain aktif, dialog percakapan bahasa Inggris pendek (≤ 2 baris, ≥ 1,8 dtk), Hold-to-skip 0,6 dtk (Space / tombol sentuh ≥ 44 px), timeout muat 4 dtk, tombol Replay di Jurnal Misi, `endFilm()` di semua jalur keluar, dan tidak menutupi saldo *"Testnet, not real money"*.
  - Dokumentasi lengkap metrik & adegan: `docs/missions-films.md`.
  - Tes: `tests/missions-engine.test.ts` + `tests/missions-film.test.ts` (24/24 lulus) dan `tsc --noEmit` (0 error).

## Yang Belum Diuji (Jujur)
- **Belum dilihat di browser** (1440×900 & 844×390, siang, sore, malam, hujan, Rangga & Nadia + baju toko, serta angka FPS sebelum/sesudah misi & selama cutscene): webview browser bawaan agent masih mengalami WebGL `Shader Error 1282` / context lost.
- Transaksi testnet asli untuk jalur kopi Kedai Mampir belum dijalankan dari sisi agent misi (diverifikasi lewat state/unit test `STATUS.Completed`).

## Posisi Sesuai Arahan PM (Catatan #13)
- M7 (rig + Adegan 1 sampai 6) sudah selesai. Berhenti di sini dan menunggu arahan pemilik project serta pemeriksaan browser dari PM.
