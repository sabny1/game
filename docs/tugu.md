# Tugu dan Balai Kota

Diperbarui 26 Desember 2026. Acuannya foto dan tangkapan Street View dari pemilik project, plus denah OpenStreetMap. Foto hanya dilihat, tidak disalin ke repository.

## Yang mengelilingi Tugu di game

| Tempat | Dari denah peta | Dari foto | Perkiraan |
|---|---|---|---|
| Balai Kota | tapak, dua sayap yang menekuk | atap genteng bertingkat dengan bubungan, teluk bundar, galeri di ujung sayap, perisai hijau, jendela kayu gelap | tinggi tiap lantai, bagian belakang |
| Pagar dan gerbang Balai Kota | garis tepi halaman | jeruji besi, tiang batu, tembok bertingkat di sisi Majapahit | jarak antar tiang |
| Halaman Balai Kota | letak | rumput, bedeng, pohon hujan, tiang bendera, lampu bola, dua pos jaga, papan besar | letak tiap tanaman, gambar di papan (karya kami) |
| Pojok hotel di Jl. Majapahit | tapak | pot panjang bertingkat, tiang tinggi, marka serong | ukuran pot |
| DPRD, SMA 1, SMA 4, aula Skodam dan kafenya | tapak | bentuk muka, warna, pagar | bagian yang tertutup pohon di foto |

Nama kafe diganti dan logo instansi tidak ditiru: perisai di Balai Kota polos.

## Berita dan sumber, dibuka 26 Desember 2026

- Pembangunan gedung DPRD: [Antara, 9 Des 2011](https://jatim.antaranews.com/berita/78046/pembangunan-gedung-dprd-kota-malang-berlanjut)
- Cagar budaya kota: [Republika, 14 Jan 2019](https://news.republika.co.id/berita/plbs9s423/kota-malang-targetkan-lebih-banyak-lagi-cagar-budaya), [JatimTIMES, 20 Mei 2022](https://jatimtimes.com/baca/266285/20220520/165200/momentum-hari-kebangkitan-nasional-ke-114-pemkot-malang-tetapkan-47-cagar-budaya)
- Taman Tugu: [detik, taman peninggalan Belanda](https://www.detik.com/jatim/wisata/d-8189269/3-taman-peninggalan-belanda-di-malang-yang-masih-eksis-hingga-kini), [detik, desain baru alun-alun](https://www.detik.com/jatim/berita/d-6789489/desain-baru-alun-alun-tugu-malang-disoal)

Ukuran muka Balai Kota tidak ditemukan di sumber mana pun, jadi tingginya diukur dari foto.

## Di kode

- `src/game/ring.ts`: pagar, gerbang, pos jaga, rumah di sekeliling lingkar. `src/game/gardens.ts` (`cityHall`): tanaman dan benda di halaman.
- `scripts/ring-plan.mjs` menulis rencananya, `scripts/blender/ring.py` membangunnya. Gedung Balai Kota ada di `scripts/blender/malang.py` (`city_hall`).
- Cek cepat: `ring.py -- preview balai` dan `malang.py -- sites hall`.
