# Kampung di balik gapura Kajoetangan

Status: **sudah bisa dijalani di game** sejak 26 Desember 2026.

## Yang ada di game
- Masuk lewat gapura Gang 4 (x 170) atau mulut Gang 6 (x 123). Keduanya tersambung, juga ke gang di tepi Kali Sukun.
- 81 rumah menempel di kiri kanan gang dan 45 rumah di belakangnya. Sepuluh di antaranya rumah tua dari daftar resmi, dibuat satu per satu dari [foto di situs kampung](https://kajoetanganheritagevillage.com/id/historical) (dilihat 26 Des 2026, tidak disimpan di repo).
- Lantai paving abu-abu dengan gelombang putih, lampu gantung, tiang dan kabel, papan arah, lima mural buatan sendiri, warung sachet, teras seng, pot, sangkar burung, jemuran, dan warga yang mengobrol.
- Baru dimuat kalau pemain sudah dalam 260 m, digambar sampai 170 m.

### Mana yang fakta, mana yang perkiraan
| Hal | Dasar |
|---|---|
| Garis gang | OpenStreetMap |
| Bentuk dan warna muka sepuluh rumah tua | foto di situs resmi |
| Gang dan sisi tempat rumah tua berdiri | peta resmi; titik persisnya perkiraan |
| Bagian rumah yang tidak kelihatan di foto | perkiraan |
| Lebar gang 2,7 m (Gang 4 dan 6) dan 2,1 m (lainnya) | perkiraan dari foto |
| Letak dan bentuk rumah lain | karangan kami dari ciri umum kampung |
| Nama di papan rumah dan mural | karangan kami; nama penghuni tidak ditulis |

### Belum dibuat
Selokan besar yang membelah kampung, Tangga Seribu, Pasar Krempyeng, loket tiket, makam (sengaja, hanya akan terlihat dari luar), langgar dan masjid, serta zona timur dan barat.

### Cara kerjanya
1. `src/game/kampung.ts`: batas kampung, lebar gang, warga. `scripts/build-map.mjs` menyempitkan gang di dalam batas itu dan tidak mengubah sisa kota.
2. `node scripts/kampung-plan.mjs [gambar.svg]`: menderetkan petak rumah ke `src/game/kampung-plan.json`.
3. `bash scripts/build-kampung.sh`: model (`scripts/blender/kampung.py`, alatnya di `housekit.py`), mural dan papan, lalu `public/models/kampung.glb`.
4. `npm run city:bake`, lalu build.

Cek satu rumah tanpa membuka game: `blender -b --factory-startup -P scripts/blender/kampung.py -- preview jengki ndut`.

## Tempat apa ini
Kampung warga yang masih dihuni, di Kelurahan Kauman, jadi kampung wisata sejak 22 April 2018 ([situs resmi kampung](https://kajoetanganheritagevillage.com/id)). Pengunjung bayar tiket Rp5.000 di loket, dapat peta rute dan kartu pos, lalu jalan kaki menyusuri lorong ([Info Malang, 4 Nov 2026](https://infomalang.com/kampoeng-heritage-kajoetangan-malang-menyusuri-rumah-1923-hingga-mergi-lepen/)).

## Tata letak, dari [peta resmi](https://kajoetanganheritagevillage.com/id/map)
Kampung ada di sebelah barat Jl. Basuki Rahmat. Batasnya Jl. Semeru di utara dan Jl. Arif Rahman Hakim di selatan. Ada tiga zona.

| Zona | Letak | Yang ada di sana |
|---|---|---|
| 1, utara (Semeru dan Latar Ombo) | dari Jl. Semeru sampai Gang 4 | Terowongan Semeru, Masjid Babussalam, Masjid Darussalam, Rumah Kartini, Rumah Penghulu, Rumah Jengki, Rumah 1870, Rumah Rindu, Langgar Al Muttaqin, Pasar Krempyeng |
| Timur | dari Gang 4 ke selatan sampai Jl. Arif Rahman Hakim | rumah rapat, dibelah selokan besar dari utara ke selatan |
| Barat (Talun) | tepi Kali Sukun sampai Jl. Kawi | Kali Sukun, Tangga Seribu, Langgar Tua, Rumah Punden, Rumah Jamu |

Masuk dari **Gang 4** ke barat: menyeberangi selokan, lalu Rumah Nyik Aisyah, makam Mbah Honggo, dan Rumah Mbah Ndut di sisi utara. Terus ke barat ada Kuburan Tandak, lalu Kali Sukun dan Tangga Seribu. Ke selatan ada Gubug Ningrat dan Rumah Jacoeb. Masuk dari **Gang 6**: Rumah Penghulu dan Rumah Jengki bersebelahan, lalu Rumah 1870.

Dua label di zona 1 terlalu kabur di gambar petanya: mana Pasar Krempyeng dan mana Langgar Al Muttaqin belum pasti.

## Rumah yang datanya ada, dari [daftar resmi](https://kajoetanganheritagevillage.com/id/historical)

| Rumah | Tahun | Ukuran | Ciri |
|---|---|---|---|
| 1870 | 1870 | 8 × 11 m | atap perisai, teras kecil bertembok, ukiran kayu di tepi atap teras, jendela besar di kiri kanan pintu, menghadap selatan |
| Penghulu | 1920-an | 80 m² | atap pelana, memanjang ke belakang, kursi di depan |
| Jengki | diubah 1968 | sekitar 160 m² | atap miring sebelah, kerawang, jendela tidak simetris, pagar bambu, sekarang kedai kopi |
| Nyik Aisyah | 1920-an | 85 m² | limasan dengan pelana di tengah, teras berpagar tembok |
| Mbah Ndut | 1923 | 8,5 × 17,5 m | pelana runcing, halaman depan jadi kedai |
| Gubug Ningrat | 1964 | - | jengki, fondasi batu terlihat, mahkota lima tingkat, kedai di lantai 1 |
| Jacoeb | sekitar 1920 | - | kusen cokelat, bangku semen di depan |
| Jamu | 1945 | - | pintu ganda, jendela berkisi |
| Kartini | sekitar 1940 | 6 × 13 m | tembok bata |

Ciri umum: tegel hitam dan kuning, pintu tinggi, regol di depan, pagar berlapis teraso ([Wiradesa, 26 Nov 2022](https://www.wiradesa.co/susur-kampoeng-heritage-kajoetangan-belajar-sejarah-berburu-barang-antik-dan-menikmati-kuliner-jadul-di-kota-malang/)).

## Suasana
- Mural di banyak tembok, papan arah di sudut gang, papan keterangan di depan rumah tua. Tangga Seribu sebenarnya puluhan anak tangga bercat motif ([IDN Times, 25 Mar 2019](https://www.idntimes.com/travel/journal/jelajah-kampoeng-heritage-malang-kompleks-vintage-yang-instagramable-00-r2xpr-9wccwg)).
- Mergi Lepen: jalan kampung yang dibelah kali kecil, bermural (Info Malang).
- Dari foto pemilik: lampu gantung di atas gang, warung dan pot tanaman tepat di balik gapura.

## Belum ditemukan
Lebar gang, lebar kali, dan letak Mergi Lepen di peta. Buku ITN tentang kampung wisata dan artikel jurnal ATRIUM belum bisa dibaca (berkas terlalu besar, akses ditolak).
