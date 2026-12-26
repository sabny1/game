# Rencana MVP

Status: **disetujui dengan perubahan scope, 25 Desember 2026.** Bukti ada di [research-and-sources.md](research-and-sources.md).

> **Perubahan scope dari pemilik project:** dunianya bukan satu blok, tetapi kota kecil beberapa blok dengan banyak gedung dan jalan. Tetap hanya **satu kedai kopi** yang benar-benar berfungsi. Gedung lain adalah dekorasi dan tidak boleh terlihat seolah bisa dipakai belanja. Bila bagian lain di dokumen ini menyebut "satu blok", keputusan ini yang berlaku.

> **Perubahan kedua (25 Des 2026 malam):** dunianya sekarang pusat Kota Malang skala 1:1 dari OpenStreetMap, pemain mulai berjalan kaki, dan kedai live ada di Jl. Basuki Rahmat (Kayutangan). Nama toko semuanya karangan. Detail di [malang.md](malang.md). Target "di bawah 100 draw call" tidak tercapai (286 sampai 387), tetapi laptop uji tetap di atas 100 FPS.

Nama kerja: **Mampir** (bisa diganti).

> Naik skuter keliling satu blok kota di browser, mampir ke kios kopi, dan pesan. Harga, stok, dan status pesanan di dunia game dibaca dari kontrak Stellar. Uang ditahan kontrak dan baru cair saat kopinya diambil.

## Opsi yang dibandingkan

| | A. Kopi, ambil di kios | B. Kopi biji, dikirim | C. Pakaian print-on-demand |
|---|---|---|---|
| Merchant/data | Merchant buka kios sendiri on-chain | Terminal atau Shopify, API nyata | Printful, API nyata |
| Aset 3D | Kios kopi sudah ada | Kios sama, tambah kemasan | Butik, baju, display baru |
| Varian/stok | 3–4 menu, stok sederhana | Ukuran dan gilingan | Ukuran, warna, desain |
| Fulfillment | Serah terima dengan kode | Alamat, ongkir, negara | Alamat, ongkir, retur |
| Pembayaran Stellar | Dari pesan sampai cair | Terputus: merchant minta kartu | Terputus: saldo/kartu Printful |
| Data pribadi | Tidak ada | Nama, alamat, email | Nama, alamat, email |
| Risiko deadline | Rendah–sedang | Tinggi | Tertinggi |

**Rekomendasi: A.** Hanya di opsi ini Stellar memegang seluruh transaksi, bukan cuma struk tambahan di sebelah pembayaran kartu.

## Alur

**Pemain**
1. Buka web, tekan main. Tidak perlu wallet untuk berkeliling.
2. Naik skuter mengikuti papan tujuan ke kios (sekitar satu menit).
3. Parkir. Kamera pindah ke konter; menu, harga, dan stok berasal dari kontrak.
4. Pilih item, isi cart, cek total dan aturan refund.
5. Bayar. Wallet testnet dibuat di browser dan diisi otomatis, atau pakai wallet sendiri.
6. Kontrak menghitung total, mengurangi stok, dan menahan USDC testnet.
7. Status di dunia berubah: diterima, disiapkan, siap (gelas muncul di konter).
8. Pemain menunjukkan kode ambil. Merchant memasukkannya, dana cair, dan struk berisi link transaksi muncul.

**Merchant:** buka kios, isi harga dan stok, terima atau tolak, tandai siap, masukkan kode ambil.

**Gagal/pulih**

| Kejadian | Hasil |
|---|---|
| Merchant menolak | Refund otomatis, stok kembali |
| Tidak diterima atau tidak siap sampai batas waktu | Siapa pun bisa memicu refund ke pembeli |
| Sudah siap tetapi tidak diambil | Merchant bisa klaim setelah batas waktu; aturan ditampilkan sebelum bayar |
| Harga naik saat checkout | Transaksi gagal karena melewati batas total pembeli |
| Stok habis bersamaan | Transaksi kedua gagal, dana tidak berpindah |
| Tab ditutup atau RPC mati | Status dibaca ulang dari kontrak |
| Kode ambil hilang | Pembeli bisa konfirmasi dengan tanda tangan wallet |

## Apa yang nyata dan apa yang tidak

| Hal | Status di MVP |
|---|---|
| Kontrak, escrow, stok, refund | Nyata di Stellar **testnet** |
| Pembayaran | USDC testnet, **tanpa nilai**, tidak membeli barang |
| Pesanan | Tercatat on-chain dan diproses lewat dashboard merchant |
| Merchant | Kios demo yang kita operasikan, diberi label "demo" |
| Penyerahan kopi fisik | **Belum ada** sampai ada kafe yang ikut pilot |

Hambatan utama: merchant tidak akan memberi barang untuk uang testnet, dan aturan rupiah membatasi USDC di Indonesia. Pilot jujur yang mungkin: satu kafe memproses beberapa pesanan lewat dashboard dan menyerahkan kopi, sementara pembayaran aslinya dalam rupiah di luar aplikasi. Hasilnya ditulis persis begitu, dengan izin kafe.

## Peran Stellar

Kontrak adalah backend toko, bukan tombol wallet tambahan:

- `open_shop`, `set_item`: siapa pun bisa membuka kios; harga dan stok on-chain.
- `place`: total dihitung kontrak, bukan browser. Dana ditahan.
- `accept`, `reject`, `ready`.
- `complete(kode)`: cair ke merchant bila hash kode cocok. `confirm`: cadangan oleh pembeli.
- `refund`, `claim_no_show`: berdasarkan batas waktu.

Tanpa kontrak, pemain harus percaya pada operator game yang memegang uang, stok, dan refund.

**Bukti untuk juri:** contract ID, tx hash untuk alur sukses, tolak, dan refund, script yang mengulang alur itu dari nol, serta demo langsung: ubah harga di dashboard dan papan harga di dunia 3D ikut berubah.

## Arsitektur

```mermaid
flowchart LR
  P[Dunia 3D pemain] --> C[Client kontrak TypeScript]
  M[Dashboard merchant] --> C
  C -->|simulasi, kirim, baca ulang| R[Stellar RPC testnet]
  R --> K[Kontrak kios dan pesanan]
  K --> U[USDC testnet SAC]
  C -->|isi wallet demo| F[Friendbot + DEX testnet]
```

| Bagian | Pilihan | Alasan |
|---|---|---|
| Web | Vite, React, TypeScript | Tidak perlu server, jadi Next.js tidak memberi manfaat. Satu perintah untuk juri |
| 3D | three.js + React Three Fiber, drei | Game browser sejenis terbukti memakai three.js |
| Aset | Blender 5.3 (terpasang) | Merapikan GLB yang ada, membuat skuter dan blok jalan |
| Fisika | Tabrakan kotak sederhana | Cukup untuk satu blok datar |
| Kontrak | Rust, Soroban SDK | Toolchain sudah terpasang |
| Wallet | Wallet testnet di browser + Stellar Wallets Kit | Passkey hanya masuk bila uji relayer lolos |
| Data | Storage kontrak; cart dan kode ambil di browser | Tidak ada database atau data pribadi |

**Batas visual:** satu blok, satu kios utama, stylized dan bukan fotorealistis. Target yang akan **diukur**: di bawah 100 draw call, unduhan awal di bawah 6 MB, 60 fps di laptop, minimal 30 fps di HP. Emulasi mobile bukan bukti performa HP; butuh tes di HP asli. Ada tampilan toko 2D bila WebGL gagal.

## Risiko

| Risiko | Penanganan |
|---|---|
| Relayer passkey menolak kontrak kita | Wallet browser jadi jalur utama; passkey opsional |
| Likuiditas DEX testnet hilang | Cadangan: kontrak kedua dengan token uji sendiri, diberi label |
| Merchant berbohong "siap" lalu klaim no-show | Batasan yang ditulis terbuka; batas waktu panjang; sengketa ditunda |
| Kunci wallet demo di browser dicuri | Testnet saja, peringatan jelas, tidak pernah dipakai di mainnet |
| Mirip entri checkout lain | Demo berfokus pada dunia yang digerakkan status kontrak |
| Testnet reset setelah submit | Script deploy ulang satu perintah |

## Lima perspektif (simulasi, bukan wawancara)

| Peran | Dukungan terkuat | Keberatan terkuat | Bukti | Tes berikutnya |
|---|---|---|---|---|
| Developer | Tanpa server; satu sumber kebenaran | Scene 3D dan kontrak sama-sama memakan waktu | Toolchain dan aset ada | Kontrak dan pembayaran dulu, baru polish |
| Juri | Bisa dijalankan dan dicek on-chain | "Checkout biasa dengan kulit 3D?" | Entri checkout sudah ramai | Tunjukkan harga/stok/status mengubah dunia |
| Founder | Merchant sudah beli iklan di game sejenis | Belum ada merchant yang setuju | Halaman iklan NYELIP! | Tawarkan ke satu kafe |
| Investor | Kios terbuka bisa bertambah tanpa integrasi per toko | Retensi dan regulasi belum terbukti | Batas Roblox; aturan rupiah | Ukur kunjungan kios menjadi pesanan |
| Calon pengguna | Seru dan tidak perlu daftar | "Pesan lewat aplikasi lebih cepat" | Studi 3D hanya mendukung enjoyment | 5 orang main tanpa dibantu, catat di mana berhenti |

## Fitur

| Fitur | Kelas | Selesai bila |
|---|---|---|
| Berkendara dan parkir di kios | Inti | Bisa dari spawn sampai konter dengan keyboard dan sentuh |
| Menu, cart, checkout | Inti | Total di layar sama dengan yang dihitung kontrak |
| Escrow, kode ambil, refund | Inti | Tes kontrak lulus dan ada tx testnet untuk tiap jalur |
| Dashboard merchant | Inti | Orang baru bisa buka kios dan menyelesaikan pesanan |
| Status pesanan mengubah dunia | Pembeda | Perubahan on-chain terlihat di 3D tanpa reload |
| Kios milik siapa pun via link | Pembeda | Juri membuka kios sendiri dan mengunjunginya |
| Landing page | Inti | Rapi di desktop dan mobile |
| Passkey | Opsional | Uji relayer lolos |
| Order sandbox Terminal | Opsional | Lo menyediakan token sandbox sendiri |

**Sengaja ditunda:** kota besar, multiplayer, jalan kaki, karakter, pakaian, pengiriman, mainnet, off-ramp, sengketa, reward atau diskon dari skor game (mudah dicurangi), mode demo, dan video.

## Jadwal

| Phase | Batas | Isi |
|---|---|---|
| 1. MVP | Sab 26 Des malam | Uji wallet dan DEX, kontrak + tes, deploy testnet, dunia dasar, landing |
| 2. Integrasi | Min 27 Des malam | Pesanan end-to-end, dashboard, semua jalur gagal |
| 3. Tambahan | Sen 28 Des 20:00 | Kios via link, passkey bila lolos, lalu **feature freeze** |
| 4. Rilis | Sel 29 Des 20:00 | Polish, security review, clone bersih, tes HP, submit |

Deadline resmi 30 Des 03:00 WIB, jadi ada cadangan 7 jam.

## Kriteria selesai

1. Clone bersih, install, dan satu perintah menjalankan game di `localhost`.
2. Orang baru bisa main, memesan, dan menyelesaikan pesanan tanpa key dari kita.
3. Alur sukses, tolak, refund, dan no-show lulus tes; sukses, tolak, dan refund punya tx testnet.
4. Klaim README cocok dengan yang jalan; bagian demo dan aset lama disebut.
5. Dicek di browser pada ukuran desktop dan mobile. Tidak ada secret di repo.
