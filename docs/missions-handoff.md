# Missions Handoff

> **Catatan 27 Des 2026:** misi dan adegan sudah dirombak. Posisi terakhir ada di [missions-rework.md](missions-rework.md). Isi di bawah ini tentang versi lama.

Diperbarui: 26 Desember 2026 (21.27 WIB).

## Posisi Terakhir
- **M1 (Rencana misi & lokasi):** **Diterima PM** (note 3).
- **M2 (Mesin misi, simpanan per akun, NFT Memori bit 0–18, `missionSummary()`, tes):** **Diterima PM** (note 8).
- **M4 (Model 3D bengkel `/models/workshop.glb` & `src/workshop/`):** Dipegang PM; tersambung dari `src/missions/World.tsx` via `setWorkshop({ open, look, style })`.
- **M3 (Rangkaian utama Bengkel Kolektif), M5 (Antar barang — Kayutangan Express), M6 (Foto landmark — Malang Lens):** Selesai dibangun; menunggu verifikasi browser PM.
- **M7 (Rig 16 tulang + Cutscene Adegan 1 sampai 6 + Animasi Dialog Biasa):** **Semua 6 poin revisi PM catatan #16 selesai diperbaiki & diverifikasi unit test + typecheck:**
  1. `src/missions/films/store.ts` & `src/missions/Panel.tsx`: adegan tidak pernah ditandai `watchedFilms` saat pemain datang naik motor/mobil (minta turun dulu untuk adegan cerita; tunda tanpa mengonsumsi untuk intro opsional motor).
  2. `src/missions/figures.tsx`, `src/missions/store.ts`, `src/missions/World.tsx`, `src/missions/Panel.tsx`: seluruh dialog biasa (Mbak Sari, Budi, Tante Lilis, Bu Ratna, Mbak Dewi, Mas Bagus, Mbak Sekar, penerima antaran, kru bengkel) kini memakai animasi bicara/mendengar/serah-terima barang penuh (badan & kepala menghadap pemain, gestur tangan aktif, mengangguk, pindah berat badan), dan karakter pemain ikut menghadap lawan bicara.
  3. `scripts/blender/missions-anim-scene1-5.py`: perbaikan tanda rotasi tulang badan Blender (`-X` condong ke depan `+Y`) — Pak Darmo kini condong ke depan (+20,9 cm di atas telapak kaki) saat jongkok dan berdiri.
  4. `src/missions/films/catalog.ts`, `scripts/blender/missions-anim-scene1-5.py`, `scripts/blender/missions-anim-scene2-6.py`: seluruh kamera & arah hadap pembicara di Adegan 1–6 (termasuk Raka di Adegan 1 detik 8, Pak Darmo di Adegan 5 potongan 1, dan 3 sudut Adegan 4) diperbaiki dan diverifikasi otomatis lewat proyeksi `PerspectiveCamera` di `tests/missions-film.test.ts`.
  5. `src/missions/missions.css`: bar letterbox atas & bawah 100% lebar penuh (14 px desktop / 12 px HP landscape), tidak menutupi saldo *"Testnet, not real money"* (`top: 16px`).
  6. Gestur tangan & tubuh diperkaya sesuai kalimat di semua 6 adegan; seluruh 7 GLB di `public/missions/anim/` di bawah 47 KB masing-masing dengan geseran kaki ≤ 1,06 cm.

## Inventaris Repo Final (Jawaban PM Catatan #17)
- **Wajib ikut repo:**
  - `src/missions/**` (15 file: `World.tsx`, `Panel.tsx`, `missions.css`, `engine.ts`, `quests.ts`, `store.ts`, `bengkel.ts`, `figures.tsx`, `photo.ts`, `index.ts`, dan `films/{catalog,armature,store,FilmPlayer,FilmOverlay}.*`)
  - `public/missions/anim/scene-*.glb` (7 file, total ~215 KB)
  - `tests/missions-engine.test.ts`, `tests/missions-film.test.ts`
  - `scripts/blender/missions-anim-rig.py`, `scripts/blender/missions-anim-scene1-5.py`, `scripts/blender/missions-anim-scene2-6.py`, `scripts/missions-pack-anim.mjs`
  - `docs/missions.md`, `docs/missions-films.md`, `docs/missions-handoff.md`, `docs/missions-requests.md`
- **TIDAK boleh ikut repo:**
  - `scripts/blender/missions-bengkel.py` (blockout bengkel lama yang sudah diganti `scripts/blender/workshop.py` milik PM)
  - `scripts/blender/__pycache__/`
  - `assets/build/missions/` (file kerja `.blend`/`.blend1`, render uji `preview-*.png`, `sb-*.png`, `rig-test.*` — bisa dibuat ulang dari skrip)
- **Status:** tidak ada fitur setengah jadi; tidak ada secret/kunci/aset berhak cipta pihak ketiga. Yang belum diuji dari sisi agent misi: tampilan & FPS langsung di browser (webview bawaan masih kena WebGL error 1282) serta transaksi testnet asli jalur kopi Kedai Mampir.
