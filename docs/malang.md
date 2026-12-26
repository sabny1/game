# Peta Malang

Dibuat 25 Desember 2026. Gambar pengecekan: [malang-map.png](malang-map.png) (utara di atas, hijau = rute stasiun ke kedai, merah = lampu lalu lintas, ungu = landmark).

## Dari data OpenStreetMap (skala 1:1)

- 1.912 potong jalan dengan nama, lebar, dan arah satu jalur.
- 7.147 denah bangunan, 24 tiang lampu merah di 7 persimpangan, 59 penyeberangan, 237 pohon, taman, sungai, dan rel.
- Titik nol di Tugu. Kota diputar 86,3° supaya Jl. Basuki Rahmat lurus di depan kedai; panah utara di langit ikut disesuaikan.

## Perkiraan kami, bukan data

- **Jalan dilebarkan dari aslinya** di mana tapak bangunan memberi ruang, atas permintaan pemilik project, supaya enak dipakai mengemudi. Garis jalannya tetap 1:1.

- **Muka bangunan adalah karangan**, kecuali tempat yang ada fotonya: [Kayutangan, Semeru, Kahuripan](kayutangan.md) dan [sekitar Tugu](tugu.md). Di tempat lain, sebagian besar ruko dan rumah di jalan utama diganti gedung putih modern 2 sampai 4 lantai (`src/game/renovate.ts`). Denah dan posisinya tetap dari OSM.
- Lima menara 7 sampai 12 lantai juga karangan: empat di Jl. Kawi, satu di Jl. Jaksa Agung Suprapto. Kayutangan sengaja tanpa menara.
- Palem di Jl. Kawi, Suprapto, Sudirman, Basuki Rahmat, Agus Salim, Merdeka, dan Slamet Riyadi karangan. Hanya palem Jl. Ijen yang ciri aslinya.
- Sekitar 3.500 rumah pengisi di area yang kosong di OSM.
- Taman, lapangan, dan taman bermain di lahan yang kosong di OSM.
- Dalam dan tembok sungai. Alurnya dari OSM, lebarnya 7 m kalau OSM hanya punya garis.
- Sebagian besar pohon jalan, tiang listrik, pagar. Tanah dibuat datar.
- 193 potong gang yang menembus bangunan dihapus, 3 bangunan yang menutupi jalan dihapus.

## Landmark

Dimodelkan sendiri di `scripts/blender/malang.py`, dipasang di titik dan ukuran denah OSM. Bentuknya disederhanakan dari foto. Foto hanya dilihat, tidak diunduh atau dipakai sebagai tekstur.

| Landmark | Foto acuan di Wikimedia Commons |
|---|---|
| Tugu | Dimodelkan pada tahap sebelumnya |
| Stasiun lama, Jl. Trunojoyo | Stasiun Malang.jpg, Stasiun Malang 2020.jpg |
| Stasiun baru (2021) | Stasiun Malang 2022.jpg |
| Balai Kota | Balai Kota Malang.jpg |
| Masjid Agung Jami' | Masjid Agung Jami' Malang.jpg |
| Gereja Immanuel | 03 270925 Gereja immanuel Alun-Alun Malang.jpg |
| Gereja Kayutangan | Gereja Kayutangan Malang -classic.jpg |
| Gedung kembar Kahuripan–Semeru | Denah OSM dan ciri umum; detail muka perkiraan |

Balai Kota sekarang punya halaman sendiri: [tugu.md](tugu.md). Penyederhanaan: stasiun baru direntangkan dari model yang lebih kecil.

## Nama

Nama jalan dan tempat umum asli. Nama toko, kafe, bank, dan hotel tidak ikut masuk ke data game; papan toko memakai kata umum seperti "TOKO ROTI". Ada tes otomatis yang membandingkannya dengan data OSM. Lokasi kedai adalah lahan kosong di Jl. Basuki Rahmat dan namanya karangan.

## Membangun ulang

```powershell
npm run map:fetch
npm run map:build
npm run map:draw
```

Data mentah OSM tidak masuk repo karena memuat nama usaha asli.
