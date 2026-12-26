# Referensi UI

Dibuka 25 Desember 2026 di browser desktop. Atas keputusan pemilik project, skill `hackathon-design` **tidak dibuka dan tidak dipakai**; desain dirancang sendiri dari referensi berikut.

| Referensi | Status |
|---|---|
| [TikTok gameplay](https://vt.tiktok.com/ZStJuenRq/) | Dibuka. Beberapa frame dari video 35 detik dilihat; audio tidak dianalisis |
| [Craftsman](https://craftsman-contractor-landing-page-v1.21st.app/) | Dibuka di desktop. Versi mobile belum dicek |
| Hero Orbit | **Belum ada.** Lampiran tidak masuk ke chat |
| Halden CRM Dashboard | **Belum ada.** Kode tidak masuk ke chat |

## TikTok: yang terlihat

- Sudut pandang orang pertama di atas skuter: setang, speedometer, tangan, dan dua spion yang menampilkan pengendara.
- Kontrol sentuh: geser kiri/kanan di kiri bawah, tombol Rem (merah) dan Gas (hijau) di kanan bawah.
- Papan hijau di atas menunjukkan tujuan dan jarak: "Mang Cuanki, sebelah kiri, 10 m", lalu "Rumah Ayang, 95 m".
- Minimap bulat di kiri atas, balon dialog pendek, indikator hati, poin, dan tombol pause.
- Jalan kota sore hari: pohon, lampu jalan, bangunan kolonial, bus wisata, mobil, truk, dan kemacetan.
- Tempo santai: lurus, menghindar, berhenti di tujuan.

**Diadaptasi:** kamera setang, gas/rem/geser, papan tujuan dengan jarak, tujuan berupa pedagang, suasana sore.
**Tidak disalin:** nama tempat, rute, bangunan, teks dialog, ikon, model, musik. Bukan gaya GTA.
**Ditunda:** spion yang benar-benar memantulkan scene, karena perlu render tambahan.

## Craftsman: urutan setelah hero

Font: Space Grotesk (judul), Inter (isi), JetBrains Mono (label). Latar hampir hitam, satu warna aksen, kartu bergaris tipis.

| Section referensi | Pola | Adaptasi |
|---|---|---|
| Ceramics | Judul tengah, daftar pilihan di kiri, gambar besar di kanan | "Cara mainnya": jalan, pesan, ambil |
| Consultation | Banner lebar dengan satu CTA | "Buka kios lo" untuk merchant |
| Underfloor heating | Dua kartu fitur | Untuk pemain / untuk merchant |
| References | Filter dan grid kartu | Kios di dunia, dibaca dari kontrak |
| Reviews | Testimoni | **Dihapus.** Tidak ada testimoni nyata |
| Instagram | Grid sosial | **Dihapus** |
| Contact | Info di kiri, form di kanan | Bukti on-chain: contract ID, transaksi, cara verifikasi |

Warna dan identitas dibuat sendiri; aksen cyan dan warna hitam referensi tidak ditiru.

## Landing dan layar loading (26 Des 2026)

Arahan pemilik: landing harus terasa seperti halaman game, bukan project biasa; layar loading memakai gambar kota yang berganti seperti GTA; gambar motor tidak boleh seperti yang lama (setang dan sarung tangan). Susunan Craftsman di atas tidak dipakai lagi untuk landing.

| Bagian | Isi | File |
|---|---|---|
| Pembuka | Kayutangan malam satu layar penuh, satu tombol main | `src/pages/Landing.tsx` |
| Pick a direction | Lima tempat, diganti lewat papan jalan hijau. Jarak garis lurus dari Kedai Mampir | `src/landing/scenes.ts` |
| Your bike is in the garage | Motor yang sedang dikendarai di Kayutangan dan tombol kontrol. Di layar sentuh: petunjuk sentuh | `Landing.tsx` |
| The shop waits for its money | Aturan uang sesuai kontrak, menu langsung dari testnet | `Landing.tsx` |
| Put your name over the door | Ajakan buka toko | `Landing.tsx` |
| What is real so far | Yang jalan, yang belum, asal data kota | `Landing.tsx` |
| Layar loading | Tujuh gambar bergantian tiap 6,5 detik, tips, progres, pesan kalau kartu grafis gagal | `src/landing/Loading.tsx` |

- Semua gambar diambil di dalam game pada 26 Des, tanpa HUD, dari posisi kamera yang diatur. Satu set dipakai landing dan loading: `kayutangan`, `tugu`, `balaikota`, `masjid`, `ijen`, `kedai`, `kedai-dalam`, `motor`, `motor-depan` di `public/shots/`. Diambil ulang sekitar 10:20 setelah jalan dilebarkan dan Balai Kota dibangun ulang.
- Warna: malam ungu `#130f27`, hijau papan jalan, kuning lampu. Gaya di `src/landing/landing.css` dan `loading.css`.
- Museum tidak ditampilkan karena masih ditutup.

**Dicek di browser (Edge, port 5173):** 1440×900, 1920×1080, 820×1180, 390×844, 360×640, dan 844×390. Tidak ada geser ke samping. Diperbaiki: judul menutupi lampu, teks menimpa motor, HP miring, dan menu yang turun baris di 360 px.
**Belum:** HP asli, Safari, Firefox, pembaca layar.

## Tiga foto acuan kota (25 Des 2026)

Dikirim pemilik project di chat. Fotonya tidak disimpan di repo.

| Foto | Yang diambil | Di game |
|---|---|---|
| Gedung siang | Dinding putih, kaca gelap, balkon, sudut toko, papan nama vertikal | `renovate.ts`, `facades.ts`, `buildings.ts` |
| Malam neon | Langit ungu, papan neon, garis lampu hangat, palem berlampu, jalan memantul | `neon.ts`, `light.ts`, `City.tsx` |
| Jalan | Trotoar merah, garis putih, tambalan aspal, kabel, palem | `City.tsx` |

Batas dari pemilik: gedung tinggi jangan banyak, dan tidak ada di Kayutangan. Bangunan tidak perlu menyalin gedung asli Malang.

Kamera jalan kaki sekarang dari belakang karakter; pandangan mata lewat `V`.

## Aset 3D

Model kedai dari pemilik project (`assets/source/coffee-shop.glb`, bertanggal 12 Des 2026) **tidak dipakai lagi**. Kedai Mampir sekarang dibuat dari kode project.
