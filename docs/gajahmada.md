# DPRD dan Jl. Gajah Mada

Dibangun 26 Desember 2026, dari kantor dewan di Alun-Alun Tugu sampai Jl. Sultan Agung.

## Sumber
- 23 foto milik pemilik project di `D:\foto2-aset-kotamalang`. Hanya dilihat. Tidak ada foto yang masuk ke game.
- Street View, dilihat 26 Desember 2026 untuk bagian yang tidak ada fotonya. Tidak ada gambar atau bentuk yang disimpan.
- Denah gedung dan jalan: OpenStreetMap, dengan atribusi di peta game.
- Latar: [JatimTimes](https://jatimtimes.com/baca/304080/20240116/152900/) dan [detikJatim](https://www.detik.com/jatim/berita/d-7494968/tambah-rth-pemkot-malang-bangun-monumen-bola). Keduanya baru dibaca dari ringkasan pencarian, bukan isi artikelnya.

## Isi
| Bagian | Yang dibuat | Dasar |
|---|---|---|
| Kantor dewan | Gedung, gerbang, pagar, dan halaman | Foto |
| Sisi kiri dari Tugu | Rumah villa, rumah kuning, rumah merah muda, hotel | Foto dan Street View |
| Sisi kanan | Lima kantor kecil, depo, deretan rumah abu, cokelat, seng, putih, bertiang, dan merah | Foto dan Street View |
| Ujung Jl. Sultan Agung | Rumah kayu dan rumah genteng | Foto dan Street View |
| Tepi jalan | 16 ruas pagar dan tembok, pos jaga, dua tenda makan, lima ikatan tiang kabel, pohon tinggi | Foto |

**Perkiraan, belum ada gambarnya:** dua bangunan di belakang (`gm-long` dan `gm-end`, ditandai `guess: true` di `src/game/gajahmada.ts`) serta sisi belakang semua rumah. Semua tulisan papan nama karangan.

Gambar sebelum dan sesudah dari titik yang sama: [sebelum-sesudah.jpg](bench/gajahmada/sebelum-sesudah.jpg).

## Dibetulkan setelah tes
- Sudut depo menonjol ke jalan. Digeser masuk.
- Satu ikatan tiang kabel berdiri di gerbang dewan. Dipindah.

## Mengubah
Data di `src/game/gajahmada.ts`, model di `scripts/blender/`. Setelah diubah: `bash scripts/build-places.sh`, `npm run city:bake`, lalu `npx vitest run tests/places.test.ts`.
