# Toko baju

Status 26 Desember 2026, 11:40 WIB: **jadi dan jalan di testnet**, di build port 4173. Toko live kedua setelah Kedai Mampir. Nama "Toko Longgar" karangan dan belum dicek apakah sudah dipakai usaha lain.

## Alur pembeli
1. Peta kota (`M`) punya dua papan. Tekan **Toko Longgar** supaya papan hijau dan garis jalan mengarah ke sana. Tokonya di Jl. Basuki Rahmat, sekitar 90 m dari kedai.
2. Masuk lewat pintu tengah. `E` di depan gantungan, cermin, atau kasir.
3. **Try on:** pilih warna dan ukuran; baju langsung terpasang di karakter dan terlihat di cermin. Geser atau tekan tombol untuk memutar badan.
4. **Ukuran badan:** tinggi, berat, dada, pinggang. Game menyarankan ukuran dari tabel penjual dan menulis selisihnya dalam cm. Kalau tidak punya meteran, dada dan pinggang bisa ditebak dari tinggi dan berat; tampilannya bilang itu tebakan.
5. **Bag:** isi alamat, bayar USDC testnet. Uang ditahan kontrak.
6. **Parcels:** dibayar, dikemas, dikirim dengan resi, diterima. Baju yang dicoba tetap dipakai saat keluar toko.

## Dua cara membeli (permintaan pemilik, 26 Des 2026)
Setiap baju di **Try on** punya dua pilihan:

| | **Game only** | **The real one** |
|---|---|---|
| Harga di toko demo | 1 USDC testnet | 9 sampai 16 USDC testnet |
| Alamat | Tidak ada | Wajib, lewat Bag |
| Uang | Langsung ke penjual, tidak bisa dikembalikan | Ditahan kontrak Toko |
| Hasil | Langsung dipakai karakter, semua ukuran | Baju asli, dan versi gamenya |
| Kontrak | `contracts/lemari` | `contracts/toko` |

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
- Penjual di Toko Longgar adalah skrip (`npm run seller`). **Tidak ada barang yang dikirim**, dan resinya tertulis "DEMO, no real parcel".
- Kontrak tidak bisa memeriksa kurir. Sengketa tidak punya penengah, jadi uang bisa tertahan selama kedua pihak tidak sepakat.
- Baju di karakter menunjukkan model, warna, dan perkiraan longgarnya. Itu bukan jaminan pas di badan.
- Produk baru dari penjual tampil polos dengan salah satu dari empat potongan. Foto atau sablon sendiri belum bisa.
- Hanya empat produk pertama yang punya gantungan. Sisanya ada di daftar panel.
- Saat naik motor atau mobil, karakter kembali memakai baju awalnya.
- Karakter baru satu. Versi perempuan dan hijab untuk pemain belum ada.
- Kunci penjual hilang kalau data browser dihapus.

## File
| Bagian | Tempat |
|---|---|
| Kontrak dan panggilannya | `contracts/toko`, `src/chain/toko.ts`, `src/chain/slip.ts` |
| Ukuran, pesanan, penjual | `src/shop/fit.ts`, `wardrobe.ts`, `toko.ts`, `seller.ts`, `sealkey.ts`, `samples.ts` |
| Ruang, cermin, karakter | `src/game/distro.ts`, `Distro.tsx`, `distroLight.ts`, `Player.tsx` |
| Tampilan | `src/ui/Fitting.tsx`, `Parcels.tsx`, `src/pages/Seller.tsx` |
| Model | `scripts/blender/wardrobe.py`, `distro.py` |
