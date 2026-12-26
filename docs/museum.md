# Museum, bengkel, toko baju: satu rencana untuk disetujui

Status: **SUDAH DIBANGUN, DITUTUP SEMENTARA** atas permintaan pemilik, 26 Desember 2026. Bagian depan mengikuti foto. Patung, topeng, dan tata ruang di dalamnya rancangan sendiri, bukan salinan koleksi asli, dan sumber keterangannya baru dibaca lewat ringkasan pencarian. Peta di game menulis "Museum closed for now". Modelnya tidak ikut dipublikasikan; teks keterangannya masih ada di dalam kode, tetapi tidak ditampilkan. Untuk membuka: periksa tiap benda ke sumbernya, ubah `MUSEUM_OPEN` di `src/game/museum.ts`, lalu jalankan `node scripts/build-city-assets.mjs museum`.

Rencana awal, ditulis 26 Desember 2026. Rincian lain: [bengkel dan misi](missions.md), [toko baju](clothes-shop.md).

## Yang diketahui tentang Museum Ganesya
Dibaca 26 Des 2026. Dua artikel Jakarta Post dan Beritajatim hanya terbaca lewat ringkasan hasil pencarian, bukan artikelnya.

| Hal | Isi | Sumber |
|---|---|---|
| Lokasi | Kompleks Hawai Waterpark, Jl. Graha Kencana Raya / Jl. Raya Karanglo, Banjararum, **Singosari, Kabupaten Malang**, kira-kira -7.9232, 112.6571. Good News menulisnya "Jl. Balearjosari" | [Wanderlog](https://wanderlog.com/place/details/1716113), [Good News 14 Nov 2019](https://ceritakawan.goodnewsfromindonesia.id/nasional/ganesya-museum-budaya-terbesar-di-malang-raya) |
| Diresmikan | 12 Juli 2019, milik Hawai Group | Good News |
| Gong | Diameter 3,5 m, hampir 1 ton, dudukan beton dengan dua naga, di gerbang | [TIMES Indonesia](https://timesindonesia.co.id/wisata/216031/wow-gong-raksasa-seberat-1-ton-ada-di-museum-ganesya-hawai-waterparkmnp-malang) |
| Lantai 1 | Pintu masuk dan loket | Ulasan pengunjung 13 Mar 2026 di Wanderlog |
| Lantai 2 | Sejarah dan arkeologi: arca, prasasti, terakota, perunggu, manik-manik, tosan aji, pataka, koin kuno, batu permata, boneka presiden, alat dapur | Good News, ulasan yang sama |
| Lantai 3 | Topeng (panji, majapahit, menak), wayang kulit, wayang golek Wali Songo, wayang potehi Cheng Ho, senjata | Good News, ulasan yang sama |
| Diorama | Wali Songo dan Bima Ruci, juga tempat foto | Good News |
| Bisa dicoba | Gamelan dan topeng | Ulasan Jan 2020 di Wanderlog |
| Bertentangan | Good News menulis dua lantai, ulasan 2026 menulis tiga. Tiket Rp25.000 sampai Rp40.000 | |

**Tidak ditemukan:** denah ruang, ukuran, urutan jalan pengunjung, warna dan lampu di dalam. Semua itu di bawah adalah rancangan kami.

**Permintaan pemilik project, 26 Des 2026: museumnya harus mirip aslinya, 1:1.** Yang bisa ditiru sekarang hanya bagian depan, dari fotonya. Denah, ukuran, dan warna di dalam tidak ada di sumber yang terbaca, jadi 1:1 di dalam butuh foto atau video ruangannya. Tanpa itu, bagian dalam tetap rancangan kami dan ditulis begitu.

## Museum di dalam game
- **Tempat.** Lokasi aslinya sekitar 6 km di utara Tugu, di luar peta game (peta kira-kira 2,1 x 2,6 km). Usulan: halte angkot di dekat stasiun, naik "ke Karanglo", layar gelap sebentar, lalu pemain turun di halaman museum. Letaknya tetap jujur, dan kotanya tidak ikut digambar selama di sana, jadi ringan.
- **Nama.** Museum ini milik swasta, dan aturan project menyamarkan nama usaha. Papan di game memakai nama karangan. README menyebut tempat aslinya sebagai inspirasi.
- **Halaman** (dari foto pemilik project): gong besar dengan dudukan merah emas dan naga, menara bulat dengan jendela kaca patri menyala, atap lancip berlampu biru, kanopi gelap, gapura putih berkubah kecil.
- **Lantai 1, 14 x 10 m:** loket, peta lantai, tangga.
- **Lantai 2, 22 x 14 m:** arca batu di tengah, lemari kaca keris, terakota, perunggu, manik-manik di dinding, pataka di ujung, satu miniatur candi.
- **Lantai 3, 22 x 14 m:** dinding topeng, layar wayang kulit yang menyala dari belakang, wayang golek dan potehi di rak, gamelan di panggung kecil.
- **Interaksi:** `E` membaca keterangan benda, memukul gong, dan memainkan gamelan (suara dibuat di browser). Keterangan hanya memuat hal yang ada sumbernya.
- Benda pajangan dibuat sendiri di Blender, bukan salinan koleksi asli.

## Bengkel dan mobil
Sama seperti di [missions.md](missions.md): bengkel malam di Malang, coupe merah tua bodi lebar rancangan sendiri, dua mekanik, lift, rak ban, neon. Mobilnya dipajang dulu, belum bisa disetir.

## Toko baju
Sama seperti di [clothes-shop.md](clothes-shop.md), dengan slip alamat terenkripsi (cara A). Ini satu-satunya dari tiga yang menambah transaksi Stellar.

## Urutan
1. **Toko baju.** Belanja barang asli adalah inti ide, dan juri menilai produk yang jalan (30 poin) serta kecocokan pasar (25 poin).
2. **Museum.** Tempat yang bisa dijelajahi, tanpa kontrak baru.
3. **Bengkel dan coupe.**
4. Rangkaian misi, kalau masih ada waktu.

Setiap bagian diuji dan masuk rilis sendiri. Yang belum lolos tes saat fitur dibekukan (28 Des 20:00 WIB) tidak ikut.

## Risiko
| Risiko | Penanganan |
|---|---|
| Waktu tinggal sampai 28 Des malam | Urutan di atas. Museum boleh rilis dengan satu lantai pameran dulu |
| Makin berat | Museum dan bengkel hanya dimuat saat didatangi |
| Salah menulis sejarah | Hanya memakai yang ada sumbernya. Benda karangan tidak diberi asal-usul palsu |
| Hak atas nama dan logo | Nama karangan, tanpa logo pemilik |

## Jl. Veteran
Belum ada, dan tidak ada di data yang diunduh. Letaknya di luar batas barat laut peta. Memasukkannya berarti mengunduh data OpenStreetMap untuk area yang lebih besar dan membangun ulang kota, yang juga menambah beban. Usulan: setelah hackathon.
