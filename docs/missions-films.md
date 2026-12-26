# Mampir Mission Cutscenes (M7)

Dibuat sendiri 100% secara prosedural di Blender 5.3 (tanpa motion capture / tanpa Mixamo), diekspor sebagai armature 16 tulang (`src/game/body.ts`) + kamera kosong (`shot`, `aim`) ke `public/missions/anim/*.glb`, lalu diputar langsung secara *real-time* di dalam game lewat `src/game/film.ts` dan `src/game/Actor.tsx`.

Karena diputar langsung di dunia 3D game:
- **Pencahayaan dan cuaca selalu mengikuti jam & cuaca pemain saat itu** (siang tetap siang, sore tetap sore, malam tetap malam, hujan tetap hujan).
- Karakter pemain selalu memakai model aktif (**Rangga** atau **Nadia**) beserta baju toko yang sedang dipakai.
- Dialog bahasa Inggris antar karakter disajikan pendek (maksimal 2 baris, nama pembicara di atas, durasi tampil minimal 1,8 detik) dan selalu bisa dilewati dengan tahan **Space** atau tombol layar **Hold to skip** (≥ 44 px) selama 0,6 detik.

## Daftar Adegan, Ukuran File, dan Geseran Kaki

Semua angka geseran kaki (`max_slide_cm` pada `toesR`/`toesL` selama fase menapak) dan tinggi ujung kaki minimum (`min_toe_z_cm`) diukur otomatis tiap frame pada 30 fps oleh `scripts/blender/missions-anim-rig.py` (batas maksimal: **3,0 cm**, tanpa menembus lantai). Semua file GLB dioptimalkan lewat `scripts/missions-pack-anim.mjs` (batas maksimal: **300 KB** per adegan).

| # | File GLB | Durasi | Potongan & Lensa | Ukuran Akhir | Pemeran (maks 4) | Geseran Kaki Maks (`toesR`/`toesL`) | Tinggi Kaki Min |
|---|---|---:|---|---:|---|---:|---:|
| 1 | `public/missions/anim/scene-1-arrival.glb` | 14,0 dtk | 4 potongan (26 / 42 / 50 / 38 mm) | 36,4 KB | Pak Darmo (`owner`), Raka (`mechanic`), Pemain (`player`) | 0,92 cm (`player`), 0,89 cm (`mechanic`), 0,65 cm (`owner`) | -0,02 cm |
| 2 | `public/missions/anim/scene-2-parts.glb` | 10,5 dtk | 3 potongan (42 / 50 / 35 mm) | 23,1 KB | Pak Darmo, Raka, Pemain | 0,27 cm (`mechanic`), 0,26 cm (`owner`), 0,22 cm (`player`) | +0,02 cm |
| 3 | `public/missions/anim/scene-3-testdrive.glb` | 10,0 dtk | 3 potongan (45 / 50 / 28 mm) | 28,5 KB | Raka, Pak Darmo, Pemain | 1,07 cm (`mechanic`), 0,27 cm (`owner`), 0,16 cm (`player`) | -0,04 cm |
| 4 | `public/missions/anim/scene-4-choose.glb` | 12,0 dtk | 3 sudut interaktif (38 mm, geser saat sorot pilihan) | 26,2 KB | Raka, Pak Darmo, Mbak Sari (`partner`), Pemain | 0,53 cm (`partner`), 0,45 cm (`owner`), 0,29 cm (`mechanic`), 0,17 cm (`player`) | 0,00 cm |
| 5 | `public/missions/anim/scene-5-reopen.glb` | 15,0 dtk | 4 potongan (26 / 45 / 50 / 28 mm) | 43,8 KB | Pak Darmo, Raka, Bu Ratna (`neighbor`), Pemain | 0,72 cm (`mechanic`), 0,41 cm (`neighbor`/`player`), 0,30 cm (`owner`) | -0,03 cm |
| 6a | `public/missions/anim/scene-6a-delivery.glb` | 4,2 dtk | 2 potongan (38 / 28 mm) | 16,1 KB | Mas Bagus (`courier`), Pemain | 0,23 cm (`courier`), 0,16 cm (`player`) | +0,03 cm |
| 6b | `public/missions/anim/scene-6b-photo.glb` | 4,2 dtk | 2 potongan (38 / 28 mm) | 15,7 KB | Mbak Sekar (`guide`), Pemain | 0,24 cm (`guide`), 0,16 cm (`player`) | +0,03 cm |

Total seluruh 7 file GLB animasi: **189,8 KB**.

## Sumber Animasi & Skrip Reproduksi
Semua aset animasi dapat dibuat ulang dari nol secara deterministik tanpa langkah manual:
1. Rig 16 tulang + analytic 2-bone leg IK + pengukur geseran kaki: `scripts/blender/missions-anim-rig.py`
2. Adegan 1 & 5: `scripts/blender/missions-anim-scene1-5.py`
3. Adegan 2, 3, 4, 6a, & 6b: `scripts/blender/missions-anim-scene2-6.py`
4. Optimasi ukuran GLB (`@gltf-transform` `resample` + `prune`): `scripts/missions-pack-anim.mjs`
5. File `.blend` sumber dan laporan metrik mentah: `assets/build/missions/scene-*.blend` dan `assets/build/missions/anim-metrics.json`.

## Integrasi Game (`src/missions/films/`)
- `src/missions/films/catalog.ts`: katalog durasi, sudut lensa (`fov`), penempatan pemeran, subtitle percakapan, efek suara (`live.noises`), dan kejadian bengkel langsung pada Adegan 5 (lampu menyala di 1,6 dtk, kedua rolling door naik di 3,2 dtk via `setWorkshop()`).
- `src/missions/films/armature.ts`: menormalkan sufiks duplikat `GLTFLoader` (`hips_1` → `hips`) per subtree armature sehingga `readArmature()` dari `src/game/film.ts` bekerja mulus pada multi-karakter dengan `AnimationMixer` terpisah dan deterministik berbasis waktu (`setTime`).
- `src/missions/films/store.ts`: menyimpan status tonton (`watchedFilms`), tombol **Replay** di Jurnal Misi, jaminan hasil identik saat dilewati di detik mana pun, pemulihan posisi `live.walker` tanpa lompatan, serta fallback aman jika pemain memicu misi dari kendaraan.
- `src/missions/films/FilmPlayer.tsx`: lazy-load GLB saat adegan dimulai dengan timeout 4 detik, menghormati `prefersStill` dan pengaturan *camera shake* (`useSettings`), nol alokasi per frame, dan memanggil `endFilm()` di semua jalur keluar termasuk unmount.
- `src/missions/films/FilmOverlay.tsx`: garis hitam tipis CSS yang menyisakan pojok kanan atas saldo *"Testnet, not real money"* tetap terlihat, subtitle 2 baris, tombol **Hold to skip** (Space / layar sentuh ≥ 44 px, 0,6 dtk), serta pemilih arah bengkel interaktif untuk Adegan 4.

## Yang Masih Belum Diuji / Catatan Jujur
- **Belum dilihat langsung di browser (1440×900 & 844×390, siang & malam, Rangga & Nadia + baju toko, serta angka FPS saat adegan berjalan):** webview browser bawaan agent masih gagal membuka 3D WebGL (`Shader Error 1282` / context lost), sehingga tangkapan layar tiap potongan dan inspeksi visual kamera terhadap pohon/warga di dalam game belum bisa dilakukan dari sisi agent misi dan menunggu verifikasi visual di browser oleh PM/pemilik.
- Adegan 3 (*Before Test Drive*) menganimasikan gerakan Raka menutup kap & menepuk atap di halaman bengkel mengikuti kendaraan pemain yang ada di dekat bengkel, tanpa memindahkan atau memodifikasi mesh mobil/motor pemain secara paksa.
