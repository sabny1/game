# Alur pengguna

## Pembeli
1. Halaman depan `/`, tekan **Play in your browser**.
2. Selagi kota dimuat: login Google, hubungkan wallet Stellar, atau main sebagai tamu. Login Google membuat wallet dan meminta PIN 6 angka. Lalu pilih karakter. Yang pernah main tidak memilih lagi: karakter, baju, dan tempatnya dipulihkan dari NFT memori di wallet-nya, juga di perangkat lain. Kunjungan berikutnya langsung ke layar judul ([rincian](login-and-characters.md)).
   Layar judul: **Start** (mulai di rumah sendiri di Jl. Besar Ijen; motor dan mobil ada di garasi) atau **Go straight to the shop**.
3. Ikuti papan hijau, sekitar 1,7 km, jadi enaknya naik motor atau mobil. Klik gambarnya lalu gerakkan mouse untuk melihat (`Esc` melepas mouse). `W A S D` jalan, `Space` sekali lompat, `Space` ditekan berulang (spam) lari dan kalau diteruskan sprint, `F` naik atau turun motor dan mobil, `Space` di mobil untuk drift, `N` suara, `M` peta kota, `V` ganti pandangan (dari belakang karakter atau dari matanya). Di HP: posisi miring (landscape), stik untuk jalan (didorong penuh = lari), geser gambar untuk melihat, Jump, dan pedal saat berkendara. HP yang tegak diminta diputar, tapi tetap bisa main.
4. Masuk kedai, di depan kasir tekan `E`. Dari motor: parkir di halaman kedai. Menu, harga, dan stok dibaca dari kontrak.
5. Pilih, bayar. Yang login Google mengisi PIN, yang memakai wallet sendiri menyetujui di wallet-nya. Uang ditahan kontrak, kode ambil muncul.
6. Status berubah sendiri: Paid, Making, Ready.
7. **I have my coffee** mencairkan uang ke kedai. Atau penjual memasukkan kode ambil.

Jalan keluar: batal sebelum diterima, ambil uang kembali kalau penjual telat, uang kembali otomatis kalau ditolak.

## Penjual
1. `/merchant`, isi nama, **Open my shop**. Wallet testnet dibuat di browser.
2. Atur harga dan stok, bagikan link `/play?shop=N`. Nama toko muncul di papan kedai.
3. Pesanan masuk: terima, tandai siap, masukkan kode pembeli, dibayar. Atau tolak.

## Toko baju
Pembeli: peta, pilih Toko Longgar, coba baju di cermin. **Game only:** bayar, langsung dipakai karakter, tanpa alamat. **The real one:** masuk Bag, isi alamat, bayar, pantau paket. Penjual: `/seller`. Langkah lengkapnya di [clothes-shop.md](clothes-shop.md).
