# Misi dan bengkel: scope untuk disetujui

Status: **RENCANA, belum dibangun.** Konsep misi dan gambar acuan bengkel dari pemilik project, 25 Des 2026.

## Penilaian konsep
**Yang cocok:** jelajah, dapat tugas, hasilnya mengubah kota. Sekarang pemain punya kota yang luas tetapi hanya satu alasan untuk berkeliling, yaitu membeli kopi. Misi memberi alasan kedua dan membawa pemain melewati toko.

**Yang perlu dijaga:** inti project adalah belanja barang asli di dalam game. Kalau misinya berdiri sendiri sebagai game balap, juri melihat dua produk setengah jadi. Karena itu setiap misi versi pertama melewati toko atau membuka sesuatu yang dipakai di toko.

**Yang terlalu besar untuk hackathon:** enam rangkaian sekaligus, event buatan pemain, kalender kota, rival, reputasi, dan banyak mobil. Ini masuk roadmap.

## Versi pertama
Mengikuti catatan di dokumen konsep: satu rangkaian utama, dua aktivitas sampingan, satu perubahan dunia.

### Rangkaian utama: Bengkel Kolektif
1. Bengkel di pinggir jalan besar gelap, rolling door setengah tertutup. Pemilik bengkel bercerita bahwa pelanggannya hilang.
2. Pemain mengambil tiga suku cadang di tiga titik kota dengan motor.
3. Pemain mengantar kopi untuk mekanik. Satu pesanan di Kedai Mampir menyelesaikan langkah ini, tetapi **belanja tidak wajib**: ada jalan lain tanpa membeli.
4. Pemain memilih arah bengkel: balap, restorasi, atau harian. Pilihan menentukan warna neon dan mobil yang dipajang.
5. **Kota berubah:** pintu terbuka penuh, neon menyala, mekanik bekerja, mobil proyek terparkir di depan. Tetap begitu saat game dibuka lagi.

### Dua aktivitas sampingan
- **Antar barang:** dari kedai ke tujuan dengan motor. Bonus kalau tidak menabrak.
- **Foto landmark:** sembilan landmark yang sudah ada, dicari lewat petunjuk, bukan penanda lokasi.

### Hadiah
Cat motor, outfit untuk karakter pemain, dan dekorasi rumah. Semuanya barang di dalam game, disimpan di browser. Tidak ada hadiah uang atau token.

## Scene bengkel
Acuan: gambar dari pemilik project (coupe merah tua di depan bengkel malam hari).

| Bagian | Isi |
|---|---|
| Mobil | Coupe dua pintu, bodi lebar, merah tua metalik dan hitam, velg ringan, ban lebar, sayap besar, kap berventilasi, lampu LED |
| Bengkel | Rolling door, lift biru dua tiang, tool chest merah, rak ban, mesin di dudukan, papan perkakas, lampu gantung dan neon |
| Orang | Dua mekanik, model warga yang sudah ada dengan baju kerja baru |
| Halaman | Aspal basah, pantulan lampu, tiang kuning, palem, kabel, mobil lain di jauh |
| Kamera | Sudut rendah tiga perempat depan saat pemain pertama kali tiba, lalu kembali bebas |

- Gambar acuannya berlatar pesisir Florida. Usulan: bengkelnya berdiri di Malang, karena peta game Malang. Suasana, cahaya, dan mobilnya mengikuti gambar.
- Bentuk mobil dirancang sendiri. Tanpa merek, logo, atau tiruan mobil nyata.
- Mobil hanya dipajang di versi pertama. Menyetir mobil perlu fisika dan kokpit sendiri.
- Target kemiripan: susunan, cahaya, dan bahan. Gambar acuan adalah satu gambar diam, sedangkan game menggambar ulang puluhan kali per detik, jadi hasilnya tidak akan sama persis.

## Risiko
| Risiko | Penanganan |
|---|---|
| Waktu: fitur dibekukan 28 Des 20:00 WIB | Urutan di bawah. Yang belum lulus tes tidak ikut rilis |
| Toko baju dan misi berebut waktu | Toko baju dulu, karena itu belanja barang asli dan bukti Stellar |
| Hadiah dicurangi | Hadiah tidak bernilai uang, jadi cukup disimpan di browser |
| FPS turun karena mobil detail | Model detail hanya digambar dalam jarak dekat |

## Urutan kerja yang diusulkan
1. Toko baju versi kecil, lihat [clothes-shop.md](clothes-shop.md).
2. Scene bengkel dan mobil.
3. Rangkaian Bengkel Kolektif dan perubahan dunianya.
4. Foto landmark, lalu antar barang.
