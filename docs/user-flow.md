# Alur pengguna

## Pembeli
1. Halaman depan `/`, tekan **Play in your browser**.
2. Selagi kota dimuat: login Google, hubungkan wallet Stellar, atau main sebagai tamu. Login Google membuat wallet dan meminta PIN 6 angka. Lalu pilih karakter. Yang pernah main tidak memilih lagi: karakter, baju, dan tempatnya dipulihkan dari NFT memori di wallet-nya, juga di perangkat lain. Kunjungan berikutnya langsung ke layar judul ([rincian](login-and-characters.md)).
   Layar judul: **Start** (mulai di halaman Kedai Mampir. Pemain baru mulai jalan kaki: pesan ojek Kera Ride, pinjam motor di pangkalan sesudah daftar jadi driver, atau beli di showroom. Yang masuk lagi dengan akun dan browser yang sama kembali ke tempat terakhirnya bersama kendaraannya, juga setelah logout. Yang punya rumah boleh memilih mulai di depan rumahnya) atau **Go straight to the shop**.
3. Kedai ada di depan mata. Papan hijau di atas layar menunjukkan arah ke sana dari mana saja. Klik gambarnya lalu gerakkan mouse untuk melihat (`Esc` melepas mouse). `W A S D` jalan, `Space` sekali lompat, `Space` ditekan berulang (spam) lari dan kalau diteruskan sprint, `F` naik atau turun motor dan mobil, `Space` di mobil untuk drift, `N` suara, `M` peta kota, `V` ganti pandangan (dari belakang karakter atau dari matanya). Di HP: posisi miring (landscape), stik untuk jalan (didorong penuh = lari), geser gambar untuk melihat, Jump, dan pedal saat berkendara. HP yang tegak diminta diputar, tapi tetap bisa main.
4. Masuk kedai, di depan kasir tekan `E`. Dari motor: parkir di halaman kedai. Menu, harga, dan stok dibaca dari kontrak.
5. Pilih, bayar. Yang login Google mengisi PIN, yang memakai wallet sendiri menyetujui di wallet-nya. Uang ditahan kontrak, kode ambil muncul.
6. Status berubah sendiri: Paid, Making, Ready.
7. **I have my coffee** mencairkan uang ke kedai. Atau penjual memasukkan kode ambil.

Jalan keluar: batal sebelum diterima, ambil uang kembali kalau penjual telat, uang kembali otomatis kalau ditolak.

## Penjual
1. `/merchant`, isi nama, **Open my shop**. Wallet testnet dibuat di browser.
2. Atur harga dan stok, bagikan link `/play?shop=N`. Nama toko muncul di papan kedai. Pembeli melihat tanda "Shop N from a link, not checked by Ngalamverse" di bawah nama toko, juga untuk toko baju dari `?toko=N`.
3. Pesanan masuk: terima, tandai siap, masukkan kode pembeli, dibayar. Atau tolak.

## Toko baju
Pembeli: peta, pilih Baselo, ambil baju dari gantungan, coba di cermin, bawa ke kasir. Menu bayar baru keluar di kasir. **Game only:** bayar, dibungkus, langsung dipakai karakter, tanpa alamat. **The real one:** masuk Bag, isi alamat, bayar, pantau paket. Penjual: `/seller`. Langkah lengkapnya di [clothes-shop.md](clothes-shop.md).

## HP di dalam game
Tombol `P`, atau **Phone** di layar. Isinya peta, misi, pemain online, properti, dan OJIR. Untuk chat dan telepon, tekan **Switch on** dan tanda tangani sekali dengan wallet (berlaku 30 hari); nomor 8 angkanya dihitung dari alamat publik wallet. Tamu harus login dulu.

## Balapan dan rumah
- **Balap:** dekati pemain lain atau pilih namanya di HP, ajak, dan yang diajak menerima. Dua-duanya pindah ke garis start. Hasilnya dari server, hadiahnya diambil dengan tombol di layar hasil.
- **Rumah:** kantor properti di sebelah kiri kedai. Pilih rumah, bayar OJIR, aktenya jadi NFT di wallet. Paling banyak tiga rumah.

## Showroom
**Garasi Satu Motors** di Jl. Brawijaya: titik merah di peta, atau **Way to the showroom** di HP game. Masuk jalan kaki, dekati kendaraan, tekan `E`. Panelnya menampilkan tenaga, top speed, 0 to 60 km/h, watak di tikungan, dan harga OJIR; `‹ ›` atau tombol panah untuk kendaraan lain, `Esc` untuk menutup. Tamu boleh melihat, membeli harus login. Sesudah **Buy for N OJIR**, kendaraan menunggu di tepi jalan depan pintu dan surat kendaraannya menjadi NFT di wallet pembeli ([rincian](showroom.md)).

## Bengkel, bensin, dan cas
- **Bengkel** di Jl. Kawi: parkir di halaman, tekan `E`, pilih part ([rincian](workshop.md)).
- **SPBU** (tiga) dan **tempat cas** (dua): berhenti di samping pompa, `E` untuk turun, ambil selang, colok, tunggu penuh, cabut, gantung lagi. Dibayar uang mainan, bukan USDC. Tamu harus login dulu.

## Setelan
Tombol `O`: suara, goyangan kamera, keramaian jalan, dan kualitas gambar (Auto, Low, Medium, High). Auto mengikuti kekuatan perangkat.
