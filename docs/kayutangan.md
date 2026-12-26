# Kayutangan, Tugu, Balai Kota, dan Jalan Ijen

Dibuat 26 Desember 2026 dari foto yang dikirim pemilik project, data OpenStreetMap (ODbL), dan berita di bawah. Foto dipakai sebagai acuan bentuk saja, tidak disalin ke repository.

## Mana yang 1:1, mana yang perkiraan

| Bagian | Dari data peta | Perkiraan dari foto | Karangan |
|---|---|---|---|
| Kayutangan | garis jalan, tapak gedung, mulut gang | bentuk lampu, bangku, pola lantai, gapura, awning | jarak antar benda, muka tiap ruko, nama toko |
| Tugu | lingkar taman 61 m, kolam, jalan setapak ganda ke Balai Kota, tapak monumen | tinggi monumen 11,6 m, empat jalan setapak lain, bedeng bunga | letak tiap tanaman |
| Balai Kota | tapak dan sayap yang menekuk | lihat [tugu.md](tugu.md) | bagian belakang |
| Jalan Ijen | dua jalur dan median | pola semak median, dua baris palem, trotoar, kerb, lampu | jarak palem 7 m, letak huruf IDJEN BOULEVARD |
| Katedral Ijen | belum: letaknya sekitar 100 m di luar batas peta sekarang | model sudah jadi, belum dipasang | - |

## Foto dari pemilik project

39 foto Kayutangan dan Semeru, 28 foto Kahuripan sampai Tugu. Titik kamera tiap foto dihitung ulang supaya game bisa difoto dari tempat yang sama dan dibandingkan.

- **Sisi barat:** gereja, deretan ruko tua, jaring besi merah, tembok bata bercelah, pos batu kali di Gang 6, rumah kopi tua, vila putih berkolom, muka kuning, tembok mural, pojok putih di Semeru.
- **Jl. Semeru:** dua sisi, dua jalur terpisah, hotel sepuluh lantai dengan halaman depan, bedeng bunga bundar di pertemuan jalan.
- **Sisi timur:** bank berkaca cermin, ruko pojok berpenutup, tembok beton buta, parkir beratap hijau, jembatan penyeberangan, halte, dua mulut kampung lain.
- **Jl. Kahuripan:** masjid dan menara, sekolah, markas distrik, jembatan Brantas dengan tiang lampu.

Sengaja berbeda dari foto: nama usaha diganti, tidak ada mobil parkir di jalan, tidak ada macet. **Jalan dan trotoar lebih lebar dari aslinya** atas permintaan pemilik: jalur Basuki Rahmat 16 m, dan deret bangunan dimundurkan sampai 5 m supaya trotoarnya muat bangku, bedeng, dan lampu.

Beberapa gedung yang tidak terlihat di foto mana pun diisi ruko tua biasa. Sebagian besar titik foto belum dibandingkan ulang satu per satu setelah pelebaran terakhir.

Muka rumah dan ruko lain di seluruh kota tidak bisa 1:1, karena tidak ada data tinggi dan bentuk mukanya.

## Sumber

- Panjang ruas 643 m dan trotoar batu: [kumparan, 12 Nov 2020](https://kumparan.com/tugumalang/kawasan-kayutangan-di-malang-bakal-disulap-serupa-malioboro-jogja-1uZjeCmIpuU)
- Lampu klasik di dua sisi dan sekitar 30 tabebuya: [MalangVoice, 26 Des 2021](https://malangvoice.com/tiang-lampu-dan-tabebuya-percantik-kayutangan-heritage/)
- Sekitar 100 tiang tambahan, bangku, dan bola batu: [JatimTimes, 3 Des 2022](https://jatimtimes.com/baca/279133/20221203/012100/100-tiang-lampu-dipasang-untuk-percantik-kawasan-kayutangan-heritage-zona-tiga)
- Tiga lampu per tiang: [MalangTIMES, 14 Okt 2026](https://malangtimes.com/baca/3331351947/20261014/194000/dikeluhkan-wisatawan-ratusanlampu-hias-di-kayutangan-tak-nyala)
- Tiang hijau, bangku kayu, kotak telepon (opini): [Mojok, 15 Jan 2023](https://mojok.co/terminal/kayutangan-heritage-malioboro-kw-yang-begitu-mahal/)

Dari ringkasan hasil pencarian 26 Des 2026; halamannya sendiri tidak bisa dibuka alat riset, jadi belum diperiksa langsung:

- Balai Kota 1927 sampai 1929, arsitek H.F. Horn: [malanghoek](https://malanghoek.blogspot.com/2016/09/history-of-balaikota-malang-in-indonesia.html)
- Katedral Ijen selesai 28 Oktober 1934, menara 33 m menurut satu sumber yang tahunnya bertentangan: [detik](https://www.detik.com/jatim/berita/d-8271535/5-gereja-dengan-arsitektur-ala-eropa-di-jawa-timur), [TIMES Indonesia](https://timesindonesia.co.id/wisata/493006/gaya-arsitektur-gereja-ijen-malang-yang-jadi-bangunan-cagar-budaya)
- Tugu diresmikan ulang 20 Mei 1953, tinggi sekitar 10 m menurut satu sumber: [detik](https://www.detik.com/jatim/budaya/d-6325258/sejarah-dan-arti-tugu-kota-malang)
- Jalur sepeda hijau di Ijen: [JatimTimes, 22 Sep 2021](https://jatimtimes.com/amp/baca/250372/20210922/133600/privacy)

Tidak ditemukan: lebar median resmi, jumlah palem, tinggi tiang lampu, ukuran muka Balai Kota.

## Di kode

- `src/game/kayutangan.ts`: rencana benda di Kayutangan. `src/game/gardens.ts`: Tugu, halaman Balai Kota, Ijen. Keduanya tanpa gambar, jadi bisa diuji (`tests/furniture.test.ts`).
- `src/game/Furniture.tsx`: menggambar semuanya. Benda dekat lengkap, agak jauh sederhana, jauh tidak digambar.
- Model: `scripts/blender/kayutangan.py`, `gardens.py`, dan `malang.py` (Tugu, Balai Kota, katedral), lalu `node scripts/build-city-assets.mjs kayutangan gardens malang` satu per satu.
- `src/game/row.ts` dan `scripts/blender/row.py`: deretan gedung Kayutangan dan Semeru satu per satu. `src/game/kahuripan.ts` dan `kahuripan.py`: Jl. Kahuripan sampai jembatan dan Tugu.
- `src/game/barriers.ts`: pembatas jalan. `src/game/street.ts`: marka dan rambu.
- Isi kampung di balik gapura: [kampung-kajoetangan.md](kampung-kajoetangan.md).
- Lantai: `promenade` dan `avenue` di `src/game/materials.ts`. Strip kuning di sebelah utara x = 20, abu-abu di selatannya, karena foto menunjukkan dua-duanya.

## Hasil ukur, 26 Desember 2026, 10:23 WIB

Intel UHD, 1440×810, mode ringan (level 3), Edge headless, laptop hangat: Kayutangan 29, Tugu 30, Ijen 39, Kahuripan 44 FPS. Sebelum kota dirinci angkanya 61, 63, dan 56 pada 1920×1080, jadi kartu grafis bawaan sekarang lebih berat.
