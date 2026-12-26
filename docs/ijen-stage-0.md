# Ijen, Tahap 0: ukuran awal

26 Desember 2026. Tahap ini hanya mengukur. Gameplay, gedung, dan alur transaksi tidak diubah.

## Rute uji
Mobil pemain digerakkan otomatis sepanjang Jl. Besar Ijen: naik di satu sisi, memutar di ujung, balik di sisi lain. 1.211 meter, 60 detik, 1920×1080, jam 16.00 di game, kualitas gambar dikunci di yang terbaik.

```powershell
npm run bench:ijen -- --name tahap0
```
```powershell
npm run bench:ijen -- --name tahap0 --shots
```
```powershell
npm run bench:ijen -- --name tahap0 --loads
```
Tambahkan `--gpu low` untuk Intel, dan `--free` supaya game memilih kualitas sendiri. Hasil masuk ke `docs/bench/`. Skrip membangun game versi uji di folder sementara, jadi `dist/` tidak tersentuh.

Rute dan titik kamera selalu sama. Posisi kendaraan dan orang lain tidak persis sama tiap kali.

## Hasil
| | RTX 3050, kualitas terbaik | Intel UHD, kualitas pilihan game |
|---|---|---|
| FPS rata-rata | 32,9 (tiga kali jalan: 32,9 / 34,4 / 32,9) | 25,5 |
| 1% terendah | 19,5 (16,2 / 13,0 / 19,5) | 4,2 |
| Draw call rata-rata / tertinggi | 326 / 699 | 190 / 389 |
| Segitiga rata-rata / tertinggi | 1,38 juta / 2,50 juta | 0,76 juta / 1,44 juta |
| Memori skrip, awal ke akhir | 413 ke 462 MB | 416 ke 448 MB |
| Memori seluruh proses browser | 3,7 GB | 2,5 GB |

Di Intel, game memakai tingkat kualitas 3 selama rute (0 terbaik, 3 paling ringan). Memori seluruh proses menghitung bagian yang dipakai bersama lebih dari sekali, jadi angka aslinya lebih kecil.

### Angka RTX ini angka laptop yang kepanasan
Selama rute, kartu grafis bekerja 100% tetapi hanya di 223 MHz dari maksimal 2.100 MHz, pada 89°C. Driver melaporkan "thermal slowdown". Saat kecepatannya sempat 514 MHz, satu frame di titik 2 selesai dalam sekitar 14 ms, setara 70 FPS. Saat 256 MHz di titik 5 butuh 26 ms.

Artinya target 60 FPS harus dicapai dengan meringankan game **dan** mendinginkan laptop. Pengukuran berikutnya selalu mencatat kecepatan dan suhu kartu, supaya perbandingan sebelum dan sesudah tidak menipu.

### Edge pemilik memakai Intel, bukan RTX
Pukul 12.33 Edge biasa sedang memakai 94% kemampuan 3D Intel UHD, sementara RTX menganggur. Isi tabnya tidak dilihat, tetapi kemungkinan besar itu game ini. Game sudah meminta kartu yang cepat, tetapi Windows yang memutuskan.

## Lima titik pembanding
| Titik | Gambar | Koordinat |
|---|---|---|
| 1 | [1.jpg](bench/tahap0/1.jpg) | -740, 1253 |
| 2 | [2.jpg](bench/tahap0/2.jpg) | -572, 1347 |
| 3 | [3.jpg](bench/tahap0/3.jpg) | -365, 1417 |
| 4 | [4.jpg](bench/tahap0/4.jpg) | -377, 1436 |
| 5 | [5.jpg](bench/tahap0/5.jpg) | -649, 1337 |

Di titik 2 bus menutupi sepertiga layar. Kamera memang belum menghindari kendaraan.

## Tiga beban terbesar
Diukur dengan pengukur waktu kartu grafis. Tiap bagian dimunculkan dan disembunyikan bergantian setiap dua frame, supaya panas laptop tidak memihak. Bagian saling menutupi, jadi persennya tidak berjumlah 100.

| Bagian | Titik 2 | Titik 5 | Kenapa |
|---|---|---|---|
| **1. Permukaan aspal dan tanah** | 25% | 31% | Cuma 2 draw call, tetapi tiap piksel membaca tekstur berkali-kali dan menghitung noda basah. Aspal memenuhi separuh layar. |
| **2. Pohon, tanaman, dan perabot jalan** | 27% | 20% | Sekitar 400 ribu segitiga, dan daun tembus pandang digambar bertumpuk. |
| **3. Sudut gelap dan pantulan basah** | 18% | 21% | Efek satu layar penuh yang dihitung di setiap frame. |
| Penghalus tepi (MSAA 4×) | 13% | 13% | |
| Gedung dan jalan lain | 14% | 9% | Beban draw call terbesar: 123 sampai 136. |
| Orang | 7% | 8% | |
| Bayangan | 3% | 5% | |
| Kendaraan | 4% | 1% | |

Prosesor menganggur 62% saat menyetir. Pekerjaan skrip terbesar adalah simulasi lalu lintas (sekitar 4,5% bersama pencarian posisinya). Jadi **menambah kendaraan dan orang masih muat, asalkan tiga beban di atas dipangkas dulu**.

## Peta sistem
| Sistem | File | Cara kerja sekarang |
|---|---|---|
| Jalan | `malang-map.json`, `layout.ts` | 2.220 potong jalan dari OpenStreetMap. Kota digambar per petak lewat `tiles.ts` dan `scripts/bake-city.mjs`. |
| Kendaraan | `drive.ts`, `Traffic.tsx` | 217 kendaraan di 16 rute sepanjang 51 km, satu per 165 meter. **Semua disimulasikan tiap frame**, juga yang jauh. Hanya yang di bawah 210 meter digambar, dengan InstancedMesh. Posisi dan jumlahnya tetap, belum ada pool. |
| Orang | `Traffic.tsx` (Pedestrians), `walk.ts` (`stroll`) | Sekitar 2.840 orang bolak-balik di 476 potong trotoar. Semua dihitung tiap frame, digambar di bawah 110 meter. Belum punya kegiatan lain. |
| Kamera | `chase.ts`, `Rider.tsx` | Mundur saat ada tembok (`clearWay`). Tiang, pohon, dan kendaraan **tidak** ikut dicek. |
| Gedung | `buildings.ts`, `massing.ts`, `facades.ts` | Bentuk dari denah OSM, gaya dari aturan. Dekat memakai muka 3D, di atas 42 meter memakai foto muka gedung. |
| Taman dan median | `gardens.ts`, `cityplan.ts` | Palem, tanaman, lampu kuning, dan kerb Ijen. |
| Waktu | `clock.ts`, `light.ts`, `Sky.tsx` | Satu jam game 15 menit, mulai 16.00. |
| Kualitas gambar | `pace.ts` | Empat tingkat, turun kalau di bawah 40 FPS. Belum ada pilihan kepadatan. |

## Tujuh masalah di rekaman
| Masalah | Temuan di kode |
|---|---|
| 1. Sepi kendaraan | Benar. Rata-rata 2,8 kendaraan dalam 80 meter. Jaraknya sama di seluruh kota, dan hanya 4 dari 16 rute lewat Ijen. |
| 2. Tiang menutupi kamera | Benar. Kamera cuma tahu tembok. |
| 3. Gedung panjang dan berulang | Muka gedung disusun dari 29 potongan jendela yang diulang. Dua gedung lebih panjang dari 40 meter. |
| 4. Halaman kosong | Dalam 25 meter dari Ijen hanya ada 9 dari 663 pagar. Tanah halaman satu bahan polos. |
| 5. Muka gedung jauh ramai | Tiap jendela difoto 256 piksel lalu diperkecil. Tekstur sudah punya mipmap, tetapi arah permukaan dan kilap kaca tetap tajam dari jauh. Ini dugaan dari kode, belum dibuktikan. |
| 6. Terasa ruko modern | Dari 62 gedung dalam 40 meter, 16 bergaya modern dan 1 ruko. Rumah lama (`house`, `villa`) cuma 8. |
| 7. Pejalan kaki tidak bereaksi | **Ada, tapi hampir tidak terlihat.** Mereka bergeser paling jauh 0,75 meter, dan hanya kalau mobil sudah kurang dari 1,7 meter. Tidak melihat kecepatan, tidak menoleh, tidak lari. |

Temuan tambahan: mobil pemain ditahan oleh tepi jalan, jadi tidak pernah bisa naik ke trotoar.

## Usul Tahap 1
Brief belum menulis isi Tahap 1. Ini usul saya: **ringankan dulu, lalu bikin jalan hidup.** Gedung dan halaman (masalah 3 sampai 6) masuk tahap berikutnya.

| Urutan | File | Perubahan |
|---|---|---|
| 1. Ringankan | `materials.ts`, `light.ts` | Aspal jauh memakai perhitungan sederhana |
| | `foliage.ts`, `trees.ts`, `City.tsx` | Pohon jauh lebih ringan, tumpukan daun dikurangi |
| | `Finish.tsx`, `pace.ts` | Pantulan dilewati saat jalan kering; penghalus tepi lebih murah |
| 2. Kendaraan | `drive.ts`, `Traffic.tsx` | Pool kendaraan, simulasi penuh hanya di sekitar pemain, kepadatan per jalan |
| 3. Orang | `walk.ts`, `Traffic.tsx`, file baru `crowd.ts` | Pool orang, kegiatan, serta kaget dan menghindar sesuai kecepatan mobil |
| 4. Kejadian kecil | file baru `moments.ts`, `Sound.tsx` | Misalnya angkot berhenti, orang menyeberang, klakson |
| 5. Kamera | `chase.ts`, `Rider.tsx` | Menghindari tiang, pohon, dan kendaraan |
| 6. Pengaturan | `pace.ts`, `world.ts`, `Hud.tsx` | Kepadatan rendah, sedang, tinggi |
| Tes | `tests/` | Pool, reaksi orang, kamera, dan macet |

Risiko terbesar: kendaraan lebih banyak bisa memunculkan macet lagi seperti di Tugu. Tes sembilan menit lalu lintas dijalankan ulang dengan kepadatan baru.

## Belum diuji
- RTX dalam keadaan dingin sepanjang rute.
- Layar asli dan Edge biasa. Semua angka dari browser tanpa jendela.
- Malam hari, kecepatan di atas 73 km/jam, dan main lebih dari satu menit.
- Angka memori kartu grafis. Browser tidak memberikannya.
