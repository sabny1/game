# Toko baju

Diperbarui 28 Desember 2026. Toko live kedua setelah Kedai Mampir, di Stellar testnet. Sejak 28 Desember namanya **Baselo** (keputusan pemilik). Sebelumnya "Toko Longgar".

## Alur pembeli
1. Peta kota (`M`) punya dua papan. Tekan **Baselo** supaya papan hijau dan garis jalan mengarah ke sana. Tokonya di Jl. Basuki Rahmat, sekitar 90 m dari kedai.
2. **Gantungan:** `E` di depan gantungan. Karakter mengambil satu baju beserta gantungannya, lalu berbalik memegangnya. Warna bisa diganti di sini. **Try it on** atau **Put it back**.
3. **Cermin:** karakter memakai bajunya sambil berputar. Pilih ukuran dan warna, geser untuk memutar badan, isi ukuran badan. Game menyarankan ukuran dari tabel penjual dan menulis selisihnya dalam cm. Kalau tidak punya meteran, dada dan pinggang bisa ditebak dari tinggi dan berat; tampilannya bilang itu tebakan.
4. **Take it to the till:** baju lama terpasang lagi, baju baru ditaruh di meja kasir, dan penjaga toko melipatnya.
5. **Bayar:** baru di sini menu pembayaran keluar. Tamu diminta masuk akun dulu.
6. **Terima kasih:** baju masuk tas, tas diserahkan, penjaga toko melambai dan bilang "Thank you for shopping at Baselo!". Baju langsung terpakai.

Baju hanya bisa dipakai di luar toko sesudah dibayar. Keluar di langkah mana pun mengembalikan baju lama. Semua animasi bisa dilewati (**Skip** atau `Esc`), dan langsung dilewati kalau perangkat meminta gerakan dikurangi. Kalau pembayaran gagal, pemain tetap di kasir dan tidak ada ucapan terima kasih.

## Kaus karya pemilik (28 Des 2026)
Tiga desain dari pemilik project, digantung di rak tengah:

| Produk | Warna | Harga asli |
|---|---|---|
| Favourite Thing Tee | Black, White, Blue | 11 USDC testnet |
| Morning News Tee | White, Black, Blue | 11 USDC testnet |
| Handstand Dream Tee | White saja | 12 USDC testnet |

- Tulisan merek contoh pada dua desain diganti **BASELO** atas permintaan pemilik.
- `scripts/prints.py` membuat gambarnya dari tangkapan layar pemilik. Hasilnya di `public/prints/`. File desain asli beresolusi penuh belum ada.
- Kontrak tidak menyimpan gambar. Sablon dikenali dari jenis baju dan warna yang persis (`src/shop/prints.ts`), jadi baju yang tersimpan di NFT memori ikut membawa sablonnya.

## Toko di chain
Nama toko dan warna produk tidak bisa diubah di kontrak. Karena itu Baselo dibuka sebagai toko baru, **nomor 2**, di kontrak Toko yang sama dengan `node scripts/open-shop.mjs` ([transaksi pembukaan](https://stellar.expert/explorer/testnet/tx/5cdef91e6564540742d46c3078c1dd3a97ab87de6831dd8e493e3f3bab047a39)). Toko nomor 0 masih ada di chain, tapi game tidak lagi mengarah ke sana. Pesanan lama tetap di toko lama.

## Dua cara membeli (permintaan pemilik, 26 Des 2026)
Di **Till**, setiap baju punya dua pilihan:

| | **Game only** | **The real one** |
|---|---|---|
| Harga di toko demo | 1 USDC testnet | 9 sampai 16 USDC testnet |
| Alamat | Tidak ada | Wajib, lewat Bag |
| Uang | Langsung ke penjual, tidak bisa dikembalikan | Ditahan kontrak Toko |
| Hasil | Langsung dipakai karakter, semua ukuran | Baju asli, dan versi gamenya |
| Kontrak | `contracts/lemari` | `contracts/toko` |

Dari tiap penjualan yang dibayarkan, Ngalamverse mengambil 1% dari bagian penjual (`contracts/kas`). Harga pembeli tetap, dan pesanan yang dikembalikan tidak kena potongan.

Satu warna dibeli sekali. Bukti beli ada di kontrak Lemari; NFT memori hanya mengingat apa yang dipakai. Kalau NFT-nya tertinggal, game mengambil daftar baju dari kontrak Lemari. Harga 0 berarti tidak dijual untuk game. Halaman penjual belum bisa mengatur harga ini, jadi toko lain hanya menampilkan **The real one**.

## Alur penjual (`/seller`)
1. Isi nama, **Open my shop**. Wallet testnet dan kunci pembaca alamat dibuat di browser itu.
2. Atur harga dan stok per warna dan ukuran, atau tambah produk baru (4 potongan, sampai 6 warna).
3. Bagikan link `/play?toko=N`. Rak di dalam game berisi barang, warna, dan harga toko itu.
4. Tempel slip dari pembeli untuk melihat alamat, tandai dikemas, isi resi, tandai dikirim. Bisa mengembalikan uang kapan saja sebelum selesai.

## Alamat (cara A)
Alamat dienkripsi di browser pembeli untuk kunci penjual. Hasilnya berupa slip `MAMPIR1…` yang dikirim sendiri oleh pembeli lewat chat. Ke chain hanya masuk sidik jari slip itu. Browser pembeli menyimpan slip yang sudah terkunci, bukan alamatnya. Kunci penjual disimpan browser dan tidak bisa diekspor. Slip yang diubah atau tidak cocok dengan pesanan mana pun ditolak.

## Batas waktu di kontrak
| Kejadian | Akibat |
|---|---|
| Penjual tidak mengemas dalam 2 hari, atau tidak mengirim dalam 3 hari | Pembeli bisa ambil uangnya |
| Pembeli batal sebelum dikemas | Uang kembali penuh |
| Barang sampai dan dikonfirmasi | Penjual dibayar |
| Pembeli diam 14 hari setelah dikirim | Penjual bisa mengambil uangnya |
| Pembeli menekan "Something is wrong with it" | Uang ditahan sampai pembeli menerima atau penjual mengembalikan |

## Yang belum nyata
- Penjual di Baselo adalah skrip (`npm run seller`). **Tidak ada barang yang dikirim**, dan resinya tertulis "DEMO, no real parcel".
- Kontrak tidak bisa memeriksa kurir. Sengketa tidak punya penengah, jadi uang bisa tertahan selama kedua pihak tidak sepakat.
- Baju di karakter menunjukkan model, warna, dan perkiraan longgarnya. Itu bukan jaminan pas di badan.
- Produk baru dari penjual tampil polos dengan salah satu dari empat potongan. Sablon baru hanya ada untuk tiga kaus pemilik.
- Hanya tujuh produk pertama yang punya gantungan. Sisanya ada di daftar panel depan cermin.
- Saat naik motor atau mobil, karakter kembali memakai baju awalnya.
- Karakter baru satu. Versi perempuan dan hijab untuk pemain belum ada.
- Kunci penjual hilang kalau data browser dihapus.

## File
| Bagian | Tempat |
|---|---|
| Kontrak dan panggilannya | `contracts/toko`, `src/chain/toko.ts`, `src/chain/slip.ts` |
| Langkah belanja dan kamera | `src/game/shopping.ts` |
| Baju di tangan, lipatan, tas, penjaga toko | `src/game/Shopping.tsx` |
| Sablon | `src/shop/prints.ts`, `src/game/print.ts`, `scripts/prints.py` |
| Panel | `src/ui/Fitting.tsx` |
| Ukuran, pesanan, penjual | `src/shop/fit.ts`, `wardrobe.ts`, `toko.ts`, `seller.ts`, `sealkey.ts`, `samples.ts` |
| Ruang, cermin, karakter | `src/game/distro.ts`, `Distro.tsx`, `distroLight.ts`, `Player.tsx` |
| Tampilan | `src/ui/Fitting.tsx`, `Parcels.tsx`, `src/pages/Seller.tsx` |
| Model | `scripts/blender/wardrobe.py`, `distro.py` |
