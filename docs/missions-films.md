> **Catatan 27 Des 2026:** dokumen ini tentang animasi lama dari Blender, yang sudah diganti. Adegan sekarang digerakkan langsung oleh kode di `src/missions/films/`. Keadaan terbaru ada di [missions-rework.md](missions-rework.md).

## Asal suara dan lisensinya (dicek 27 Des 2026)

| File | Asal | Lisensi |
|---|---|---|
| `public/missions/voices/*.mp3` (46) | Dibuat di PC pemilik dengan Kokoro-82M v1.0 lewat `kokoro-js` 1.2.1. Kalimatnya tulisan sendiri | Model, versi ONNX, dan pustakanya Apache-2.0 |
| `public/missions/sounds/shutter.wav` | Dihitung oleh `scripts/missions-shutter-sound.py`, tanpa rekaman | Karya sendiri |

**Suara bawaan Kokoro yang dipakai:** Pak Darmo `bm_george`, Galang `am_fenrir`, Raka `am_puck`, Mbak Sari `af_heart`, Mas Bagus `am_michael`, Mbak Sekar `af_bella`. Kalimat The Night Job (28 Des) dibuat dengan cara yang sama. Tidak ada tiruan suara orang yang dibuat untuk game ini.

**Pemakaian komersial:** Apache-2.0 mengizinkannya, dan halaman model menyebut Kokoro sudah dipakai di API komersial. Tidak ada kewajiban menyebut sumber untuk audio hasilnya di halaman yang dibaca. Kami tetap mencantumkannya di sini.

**Yang perlu diketahui:**
- Menurut pembuatnya, model dilatih dengan audio domain publik, audio berlisensi Apache atau MIT, dan audio sintetis dari model suara tertutup milik penyedia besar. Pernyataan itu tidak bisa kami periksa sendiri.
- Data latihnya juga memuat Koniwa (CC BY 3.0) dan SIWIS (CC BY 4.0). Di daftar suara, catatan itu hanya melekat pada suara Jepang dan Prancis, yang tidak dipakai di sini.
- Ini hasil membaca halaman resmi, bukan nasihat hukum.
- Percobaan pertama memakai suara bawaan Windows. File itu tidak masuk game: ke-23 MP3 dibandingkan dengan rekaman Kokoro aslinya dan semuanya cocok (kemiripan 0,997 ke atas).
- Dialog di luar adegan dibacakan oleh suara yang sudah ada di perangkat pemain lewat browser. Tidak ada file suara untuk itu.

**Sumber:** [model](https://huggingface.co/hexgrad/Kokoro-82M), [daftar suara](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md), [versi ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX), [pustaka](https://github.com/hexgrad/kokoro). Skrip pembuatnya ada di `assets/build/missions/voice-tools.tar.gz` (tidak masuk git).

# Ngalamverse Mission Cutscenes (M7)

Dibuat sendiri 100% secara prosedural di Blender 5.3 (tanpa motion capture / tanpa Mixamo), diekspor sebagai armature 16 tulang (`src/game/body.ts`) + kamera kosong (`shot`, `aim`) ke `public/missions/anim/*.glb`, lalu diputar langsung secara *real-time* di dalam game lewat `src/game/film.ts` dan `src/game/Actor.tsx`.

Karena diputar langsung di dunia 3D game:
- **Pencahayaan dan cuaca selalu mengikuti jam & cuaca pemain saat itu** (siang tetap siang, sore tetap sore, malam tetap malam, hujan tetap hujan).
- Karakter pemain selalu memakai model aktif (**Rangga** atau **Nadia**) beserta baju toko yang sedang dipakai.
- Dialog bahasa Inggris antar karakter disajikan pendek (maksimal 2 baris, nama pembicara di atas, durasi tampil minimal 1,8 detik) dan selalu bisa dilewati dengan tahan **Space** atau tombol layar **Hold to skip** (≥ 44 px) selama 0,6 detik.
- **Perbaikan catatan PM #16 (26 Des, 21.04 WIB):**
  1. **Tidak hilang jika datang naik motor/mobil:** `useFilms.play()` tidak pernah menandai `watchedFilms` jika pemain masih di kendaraan; adegan cerita meminta pemain turun dulu (dan intro opsional motor tidak dikonsumsi).
  2. **Animasi percakapan untuk semua dialog biasa:** `src/missions/figures.tsx` kini menggerakkan seluruh rantai tubuh atas (badan & kepala menghadap pemain, gestur tangan & lengan saat bicara, mengangguk saat menunggu pilihan, pindah berat badan, serta gestur serah terima barang) untuk semua NPC misi, dan karakter pemain ikut memutar menghadap lawan bicara.
  3. **Arah condong Pak Darmo saat jongkok & berdiri (Adegan 1):** pitch tulang badan diperbaiki sesuai kaidah tangan kanan Blender (`-X` condong ke depan `+Y`), terverifikasi matematis kepala berada **20,9 cm di depan pinggul** di atas telapak kaki selama jongkok & berdiri.
  4. **Kamera setiap pembicara terverifikasi otomatis:** seluruh 7 adegan (termasuk Raka di Adegan 1 detik 8, Pak Darmo di Adegan 5 potongan 1, dan 3 sudut Adegan 4) dites otomatis dengan proyeksi frustum `PerspectiveCamera` — setiap pembicara masuk layar (`|ndc.x| <= 0,75`) dan wajah menghadap kamera (`facingDot >= 0,35`).
  5. **Bar letterbox atas & bawah 100% penuh dan simetris:** tebal 14 px desktop / 12 px HP landscape, berada di atas kartu saldo (`top: 16px`) sehingga tulisan *"Testnet, not real money"* tetap bersih terlihat.
  6. **Gestur tangan & badan diperkaya** mengikuti isi tiap kalimat di Adegan 1 sampai 6.

## Daftar Adegan, Ukuran File, dan Geseran Kaki

Semua angka geseran kaki (`max_slide_cm` pada `toesR`/`toesL` selama fase menapak) dan tinggi ujung kaki minimum (`min_toe_z_cm`) diukur otomatis tiap frame pada 30 fps oleh `scripts/blender/missions-anim-rig.py` (batas maksimal: **3,0 cm**, tanpa menembus lantai). Semua file GLB dioptimalkan lewat `scripts/missions-pack-anim.mjs` (batas maksimal: **300 KB** per adegan).

| # | File GLB | Durasi | Potongan & Lensa | Ukuran Akhir | Pemeran (maks 4) | Geseran Kaki Maks (`toesR`/`toesL`) | Tinggi Kaki Min |
|---|---|---:|---|---:|---|---:|---:|
| 1 | `public/missions/anim/scene-1-arrival.glb` | 14,0 dtk | 4 potongan (48° / 36° / 38° / 40°) | 43,0 KB | Pak Darmo (`owner`), Raka (`mechanic`), Pemain (`player`) | 1,02 cm (`mechanic`/`player`), 0,73 cm (`owner`) | -0,04 cm |
| 2 | `public/missions/anim/scene-2-parts.glb` | 10,5 dtk | 3 potongan (36° / 38° / 40°) | 25,9 KB | Pak Darmo, Raka, Pemain | 0,28 cm (`mechanic`), 0,27 cm (`owner`), 0,22 cm (`player`) | +0,02 cm |
| 3 | `public/missions/anim/scene-3-testdrive.glb` | 10,0 dtk | 3 potongan (36° / 36° / 45°) | 31,9 KB | Raka, Pak Darmo, Pemain | 1,06 cm (`mechanic`), 0,27 cm (`owner`), 0,16 cm (`player`) | -0,05 cm |
| 4 | `public/missions/anim/scene-4-choose.glb` | 12,0 dtk | 3 sudut interaktif (36°) | 35,0 KB | Raka, Pak Darmo, Mbak Sari (`partner`), Pemain | 0,53 cm (`partner`), 0,45 cm (`owner`), 0,31 cm (`mechanic`), 0,17 cm (`player`) | 0,00 cm |
| 5 | `public/missions/anim/scene-5-reopen.glb` | 15,0 dtk | 4 potongan (48° / 36° / 38° / 48°) | 46,3 KB | Pak Darmo, Raka, Bu Ratna (`neighbor`), Pemain | 0,68 cm (`mechanic`), 0,42 cm (`player`), 0,41 cm (`neighbor`), 0,27 cm (`owner`) | -0,03 cm |
| 6a | `public/missions/anim/scene-6a-delivery.glb` | 4,2 dtk | 2 potongan (38° / 44°) | 16,5 KB | Mas Bagus (`courier`), Pemain | 0,24 cm (`courier`), 0,16 cm (`player`) | +0,03 cm |
| 6b | `public/missions/anim/scene-6b-photo.glb` | 4,2 dtk | 2 potongan (38° / 44°) | 16,2 KB | Mbak Sekar (`guide`), Pemain | 0,25 cm (`guide`), 0,16 cm (`player`) | +0,02 cm |

## Sumber Animasi & Skrip Reproduksi
1. Rig 16 tulang + analytic 2-bone leg IK + pengukur geseran kaki: `scripts/blender/missions-anim-rig.py`
2. Adegan 1 & 5: `scripts/blender/missions-anim-scene1-5.py`
3. Adegan 2, 3, 4, 6a, & 6b: `scripts/blender/missions-anim-scene2-6.py`
4. Optimasi ukuran GLB (`@gltf-transform` `resample` + `prune`): `scripts/missions-pack-anim.mjs`

## Yang Masih Belum Diuji / Catatan Jujur
- **Belum dilihat ulang di browser dari sisi agent misi** (webview browser bawaan masih kena WebGL `Shader Error 1282` / context lost); verifikasi visual & angka FPS menunggu pengecekan PM/pemilik di browser.
