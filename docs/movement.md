# Gerakan karakter

> Tombol yang berlaku sekarang ada di bagian Tombol lari di bawah.

Brief pemilik: gerakan jalan kaki terasa mulus, berbobot, dan responsif, tanpa menyalin animasi atau aset GTA. Selesai diukur 26 Desember 2026 di laptop Windows 11, RTX 3050, Edge.

## Yang ditemukan sebelum diubah

- Render: three 0.188 lewat @react-three/fiber 9. **Tidak ada mesin fisika.** Gerak dan tabrakan ditulis sendiri di `walk.ts`, `ride.ts`, dan `car.ts`. Tidak diganti: jarak tembok, kerb, dan tangga sudah dihitung dari denah, dan menambah Rapier akan menduplikasi semuanya.
- Karakter: GLB tanpa rangka dan **tanpa satu pun klip animasi**. Anggota badan digoyang di shader.
- Kaki meluncur 84 cm saat jalan dan 87 cm saat lari. Kamera melonjak 46 mm per frame di kerb. Masuk dan keluar mobil terjadi seketika.

## Cara kerjanya sekarang

Urutan tiap frame di `Rider.tsx`: input, fisika, animasi, IK, kamera, render.

| File | Isi |
|---|---|
| `tuning.ts` | Semua angka. Panel untuk mengubahnya saat game jalan: `/play?tune` |
| `motion.ts` | Satu state machine: idle, walk, run, sprint, stop, pivot, jump, fall, land, enter, drive, leave |
| `steady.ts` | Fisika 60 langkah per detik, gambar diinterpolasi di antaranya |
| `clips.ts` | Klip, dan campurannya menurut kecepatan sebenarnya |
| `body.ts` | Rangka 16 tulang, fase kaki, IK, pinggul, condong badan |
| `mend.ts` | Menutup celah di samping lengan baju pada model |

## Klip

Semua klip ditulis sendiri sebagai kode. Tidak ada klip dari Mixamo atau motion capture, jadi tidak ada lisensi pihak lain.

| Klip | Durasi | Gerak | Status |
|---|---|---|---|
| Diam | 8 dtk, berulang | Di tempat | Jadi |
| Jalan, lari, sprint | 0,85 / 0,64 / 0,55 dtk, berulang | Di tempat, diputar sesuai jarak yang ditempuh | Jadi |
| Berhenti | 0,45 dtk | Di tempat | Jadi |
| Putar balik | 0,45 dtk | Arah badan ikut klip | **SEMENTARA** |
| Lompat, jatuh, mendarat | 0,33 / 0,6 / 0,26 dtk | Di tempat | Jadi |
| Masuk dan keluar mobil | 1 / 0,7 dtk | Posisi ikut klip | **SEMENTARA.** Pintu mobil belum terbuka |
| Naik dan turun motor | 0,85 / 0,7 dtk | Posisi ikut klip | **SEMENTARA** |

Kalau nanti mau memakai Mixamo: boleh untuk game komersial, tetapi berkas mentahnya tidak boleh disebarkan, dan game browser mengirim berkas ke pemain. **Perlu dicek pemilik** sebelum dipakai. Jangan menaruh FBX aslinya di folder publik.

## Hasil ukur

Diukur dari posisi tulang kaki di dunia, di game yang berjalan, dengan tombol acak.

| | 30 FPS | 60 FPS | 120 FPS |
|---|---|---|---|
| FPS yang benar-benar tercapai | 23 | 55 | 93 |
| Lama | 60 dtk | 60 dtk | 60 dtk |
| Geseran telapak terbesar | 0,8 cm | 0,8 cm | 0,8 cm |
| Pose T | 0 | 0 | 0 |
| Tulang tercepat terhadap pinggul | 8,8 m/dtk | 10,5 m/dtk | 11,8 m/dtk |

- Laptop sedang menjalankan tiga agent, jadi batas 30 dan 120 FPS tidak tercapai penuh di browser. `tests/motion.test.ts` mengulang 60 detik tombol acak tepat di 30, 60, 120, dan 144 FPS, dengan tiga urutan tombol. Geseran terbesar di bawah 1,2 cm.
- Posisi akhir setelah tombol yang sama berbeda kurang dari 25 cm di keempat FPS.
- Kerb: badan naik 15 cm, kamera naik paling cepat sekitar 1 m/dtk. Tangga rumah: 3,3 m naik dan turun tanpa sentakan dari anak tangga.
- Kamera masih bergerak cepat, sampai 5 cm dalam satu frame, saat ada kendaraan atau tembok menghalangi dari belakang. Itu disengaja supaya badan tidak tertutup.
- Hitungan badan: 0,02 ms per frame. Rute jalan yang sama di 1920x1080: versi lama 51 sampai 80 FPS, versi baru 107 sampai 113 FPS setelah pemanasan. Kartu grafis 82 sampai 89 °C dan melambat sendiri, jadi angka ini hanya membuktikan **tidak ada penurunan**, bukan kenaikan.

## Bug yang ditemukan dan dibetulkan

- Lubang di samping lengan baju, dan celana yang menembus baju.
- Kaki melompat saat berhenti di ujung langkah.
- Badan terlempar sampai 65 cm saat melewati ujung tembok.
- Pinggul naik 15 cm seketika saat mulai melompat.
- Lutut berbalik arah saat sprint menuruni kerb.

## Belum diuji

HP asli, layar 144 Hz, Safari, Firefox, dan penilaian rasa oleh orang selain agent.

## Tombol lari (26 Des 2026)
Atas permintaan pemilik, `Shift` dan `W` dua kali dihapus. `Space` sekali = loncat, `Space` berulang dengan jeda di bawah 0,38 detik = lari, mulai tekanan ke-6 = sprint. Lari berhenti 0,75 detik setelah tekanan terakhir; menekan sesudah jeda pendek = loncat sambil lari. Menahan tekanan terakhir juga tetap lari. Kode: `src/game/taps.ts`, tes: `tests/taps.test.ts`.
