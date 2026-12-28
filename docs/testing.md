# Testing

Last run on 29 December 2026 on a Windows 11 laptop. The dated log below is in Indonesian.

| Check | Result |
|---|---|
| `npm run judge` | Passed: seven contracts match `src/config`, 33 transactions of real orders and saved games |
| `npm test` | 518 passed |
| `npm run test:contract` | 87 passed |
| `npm run build` | Passed, on Windows and on Ubuntu |
| A guest without a wallet buys coffee, phone size 844x390 | Passed in 69 s: [paid](https://stellar.expert/explorer/testnet/tx/7fed7128a7afa72944e6f480b6fdaec2cf32a99bb10eddd9a6ddd406c4d553d0), [picked up](https://stellar.expert/explorer/testnet/tx/326762e85a6745734df0eec3ebef5259f59cf0f794897a0b64b5a4ab21068d0b) |
| A guest buys clothes, desktop 1440x810 | Passed in 70 s: paid, sent, received. Nothing is shipped |
| Open a shop, order from it, accept, get paid | Passed in 77 s |

The three runs in the browser were done by a script that presses the buttons, on a local copy of the game with the real testnet contracts.

**Not tested:** Google sign-in on the public site all the way through, real phones of every kind, real shops and their customers, and an outside audit of the contracts.

# Catatan pengujian

Terakhir dijalankan 27 Desember 2026 di laptop Windows 11 (RTX 3050 dan Intel UHD), Edge.

## Otomatis

| Tes | Hasil |
|---|---|
| `npm test` | 350 lolos (27 Des 2026, 22:15) |
| `npm run test:contract` | 15 lolos untuk kedai, 12 lolos untuk toko baju. Keduanya sudah dipasang di testnet |
| `npm run build` | Lolos. Dari salinan bersih dengan `npm ci` terakhir dicoba sebelum kota diperbarui |
| `npm run e2e:testnet -- refund` | Hasil di [proof.json](proof.json) |
| `npm run e2e:toko` | Lolos: diterima, disengketakan lalu dikembalikan, dan dibatalkan. Hasil di [proof-toko.json](proof-toko.json) |

## Lewat tampilan, transaksi testnet asli

Dijalankan skrip yang menekan tombol di browser, bukan orang.

| Alur | Bukti |
|---|---|
| Bayar, lalu konfirmasi (desktop, build produksi) | [bayar](https://stellar.expert/explorer/testnet/tx/f0e0cde3043fe34f5c9f4f8e5055b5522948f57948143313b3262f97ff11dcc8), [cair](https://stellar.expert/explorer/testnet/tx/5bbff7cbdfe27417e31184b2bc9ac0ca255632825ff9e8b7e2ab480681636d89) |
| Sama, ukuran HP 390x844 | [bayar](https://stellar.expert/explorer/testnet/tx/d9aa9a072e2bcda4acf77463a321eb874628c06a54ebb5cce6467834566d08c9), [cair](https://stellar.expert/explorer/testnet/tx/2e5281599d87150858ff03c09c4359f2fd4d8bd437e61c040538b87866761d7e) |
| Kota dan kedai baru, desktop 1440x810 | [bayar](https://stellar.expert/explorer/testnet/tx/f7f065038116ec842cc0d1196bccbd2f71ec4082622b67c39fc7c6030d9b376c), [cair](https://stellar.expert/explorer/testnet/tx/27a9863350e09a22fd182afca74f7970eac7516b01662bde104fee3c5fa2dab1) |
| Kota dan kedai baru, emulasi HP 390x844 | [bayar](https://stellar.expert/explorer/testnet/tx/b3802432fc6b8fa2874c0e12d84194aaddb04480f75dd52c288aeb76d69f1a9b). Tiket menunjukkan "Picked up"; tautan cair tidak sempat tercatat |
| Setelah perbaikan 26 Des, desktop 1440x810 | [bayar](https://stellar.expert/explorer/testnet/tx/5bfe50a70301d185bbbebe490cf78547ddeaf9a31ba2a4d46cdf56a1ef2e9c52), [cair](https://stellar.expert/explorer/testnet/tx/164081b07af26771f4e4f417f9c43bffdc5202e9cf5ef6b11a6b1c77454d8734) |
| Pembeli batal | [bayar](https://stellar.expert/explorer/testnet/tx/948d7a0fc0e76370a83e509699ed858d847db07d39c1a336cb6d1bc91a3de8c5), [kembali](https://stellar.expert/explorer/testnet/tx/b29e7f734ddde428d8fc4ad894ffdb633db2606b8489cd39df0e66b06d7e77f8) |
| Buka toko sendiri, lalu tolak pesanan | [buka](https://stellar.expert/explorer/testnet/tx/38b451f8a4c19129cde086da48f37a389b7a8b367238172dde896771d2d2562b), [tolak](https://stellar.expert/explorer/testnet/tx/94ee261da96d6587c7120e1b0c4dba5bf57f3ae549332a3931dfb65fbd26b283) |
| Kode salah ditolak, kode benar dibayar | [cair](https://stellar.expert/explorer/testnet/tx/4a6b4d2befdad0c01e53252b584730572e8aa353ca6d07b96206d357fdc682c9) |
| Tidak dijawab 30 menit, pembeli ambil uangnya | Lewat tampilan: [bayar](https://stellar.expert/explorer/testnet/tx/e0c9dd13f7b564afbe775200cfed6da7f6ddd8725c1299952b1a0de87090acc0), [kembali](https://stellar.expert/explorer/testnet/tx/b76f3b5a2d9477a81e3512139e39c71e6a8133d8c58be4a1950f0900f244fd50). Lewat skrip: [kembali](https://stellar.expert/explorer/testnet/tx/bc88acfcb631d9cb29aa4d987e4381bfbf56ea1257858ba0678952ab46bee39d) |

## Performa

Versi pengembangan, 1920x1080, Kayutangan jam 16.00, 26 Desember.

| Kartu grafis | FPS | Tingkat gambar |
|---|---|---|
| RTX 3050 | 104 | Paling bagus |
| Intel UHD | 6,7 di awal, lalu 32 setelah game menurunkan gambarnya sendiri | Paling ringan |

- Browser di laptop dengan dua kartu bisa memakai Intel. Angka lama (141 dan 146 FPS) semuanya diukur dengan RTX yang dipaksa.
- Kunjungan pertama dengan browser kosong, build produksi, RTX: judul muncul 0,6 detik, tombol Start 20 detik. Sebelumnya 30 sampai 45 detik. Di Intel, versi pengembangan butuh 57 detik.
- 217 mobil disimulasikan 4 menit: dua pasang sempat bersentuhan saat pindah jalur, tidak ada yang macet.
- Ukuran HP hanya **emulasi di laptop yang sama**. Kecepatannya bukan bukti untuk HP asli.

### 27 Desember 2026, sore, setelah gedung baru

Build uji, jam 10 pagi di game, laptop panas: kartu RTX 81 sampai 87 derajat dan menurunkan kecepatannya sendiri ke 382 sampai 622 MHz. Angka RTX di sini jadi batas bawah, bukan angka normal.

| Perangkat | Tempat | FPS | Tingkat gambar (0 paling bagus, 3 paling ringan) |
|---|---|---|---|
| RTX | Jl. Buring | 61, lalu 127 pada ukuran ulang | 2, lalu 1 |
| RTX | Kayutangan | 52, lalu 67 pada ukuran ulang | 3, lalu 2 |
| Intel UHD | Jl. Buring | 40, sebelum 665 rumah kecil ditambahkan | 3 |
| Emulasi HP 844x390 | Jl. Buring | 98, sebelum rumah ditambahkan | 1 |
| Emulasi HP 844x390 | Kayutangan | 88 | 2 |

Intel UHD di Kayutangan setelah rumah ditambahkan: pengukuran habis waktu, belum ada angka. HP asli belum diuji.
Seluruh tes 27 Des: 216, satu gagal (`missions-engine`, satu titik antar terlalu dekat jalan, milik agent misi).

### 27 Desember 2026, 22:10, setelah 119 gedung dari foto

Build uji, jam 10 pagi di game. Tingkat gambar: 0 paling bagus, 4 paling ringan.

| Perangkat | Museum | Ngebut di Ijen | Semeru |
|---|---|---|---|
| RTX | 122 | 93 | 97 |
| RTX, ukuran HP 844x390 (emulasi, layar judul masih terbuka saat diukur) | 129 | 110 | 119 |
| Intel UHD, tingkat 4 | 49 | 40, dengan satu macet 0,4 detik | 57 |

HP asli belum diukur.

### 28 Desember 2026, 03:00, setelah dibuat lebih ringan

Build uji, Intel UHD, tingkat gambar 4 (paling ringan), 1440x810, ngebut otomatis satu rute. Angka "sebelum" diukur waktu browser agent lain kadang ikut jalan, jadi bandingannya kasar.

| Yang diukur | Sebelum | Sesudah |
|---|---|---|
| Ngebut di Jl. Besar Ijen | 38 FPS, macet terlama 0,44 detik | 50 FPS, macet terlama 0,13 detik |
| Ngebut di Kayutangan | 32 FPS, macet terlama 5,5 detik | 41 FPS, macet terlama 0,16 detik |
| Kerja kartu grafis per gambar, Ijen | 34 ms | 19 ms |
| Kerja kartu grafis per gambar, Kayutangan | 61 ms | 23 ms |
| Segitiga per gambar di Kayutangan | 1,81 juta | 0,90 juta |

Adegan misi di emulasi HP 844x390 dengan Intel UHD: 53 FPS (pintu), 54 (malam), 63 (garis start, enam orang dan dua mobil), 60 (mobil terpasang), 58 (antar paket). Angka "sebelum" tidak sempat diukur.

### 28 Desember 2026, dini hari: sisa checkpoint, di browser lokal
Build uji, RTX 3050. Server main bareng jalan di komputer ini, belum di Cloudflare.

| Yang dicoba | Hasil |
|---|---|
| Isi bensin di Jl. KH Hasyim Asy'ari, malam: turun, ambil selang, colok, penuh, cabut, gantung | Jalan sampai selesai |
| Cas mobil listrik di Jl. Urip Sumoharjo, malam, urutan yang sama | Jalan sampai selesai |
| Balapan online pemain lawan bot: ajakan, garis start, tiga gerbang, menang | Hadiah 20 OJIR masuk, saldo 50 jadi 70 di testnet |
| Telepon antara dua browser dengan mikrofon tiruan | Tersambung, suara sampai di sisi lawan, bisu dan tutup jalan |
| Muat ulang halaman saat menyetir di Ijen | Mobil di tempat semula, pemain berdiri di sampingnya |
| Logout di Kayutangan, lalu masuk lagi | Pemain dan mobil di titik yang sama persis |
| Tamu di kasir minimarket | Diminta masuk dulu, tidak bisa bayar |
| Keluar minimarket tanpa membayar | Barangnya tinggal di toko |
| Pilihan kualitas gambar | Low memakai tingkat 4, High tingkat 0 |

Belum: dua orang sungguhan yang balapan, telepon di dua jaringan berbeda, SPBU Jl. Panglima Sudirman, dan HP asli.

Yang diubah:
- Gedung foto, kampung, dan kendaraan punya salinan ringan untuk jarak jauh (`scripts/lod.mjs`, `src/game/lod.ts`). Salinan dipakai kalau bedanya di bawah satu titik layar, jadi kartu kencang tetap menggambar bentuk penuh lebih jauh. **Jalankan `node scripts/lod.mjs` lagi setiap model-model itu dibuat ulang.**
- Benda yang shader-nya belum siap menunggu, bukan pemainnya (`src/game/patient.ts`). Adegan misi baru dibuka setelah semuanya siap.
- Langit dan cahayanya dihitung sedikit per gambar (`Sky.tsx`, `ambient.ts`).
- Bengkel dan kampung disiapkan selagi layar judul masih tampil.
- Cuma salinan yang dipakai yang dikirim ke kartu grafis (`sendFirst`).

HP asli belum diuji.

## Keamanan

- Tidak ada secret key, email, atau nama pribadi di file yang akan masuk repo (dicari dengan pola).
- Nama toko dari chain ditampilkan sebagai teks biasa, tidak pernah sebagai HTML.
- `npm audit` (26 Des 2026): 0 tinggi, 4 sedang, 14 rendah, dari 41 sebelumnya. Sisanya tidak ikut ke build browser ([rincian](login-and-characters.md)).
- Kontrak belum diaudit.

## Karakter utama (26 Des 2026, 16:20)
- `tests/characters.test.ts`: Rangga dan Nadia punya bagian, ukuran, dan bobot yang sama dengan `player.glb`.
- Digambar dengan material dan kerangka game: baju sendiri, kaos, kemeja, dan celana toko. Hanya berdiri, belum berjalan di dalam game.
- Kekurangan yang terlihat: garis tipis di lengan Rangga dekat ujung kaos, kelihatan hanya dari dekat.
- Layar pilih karakter dengan foto baru: 1440x900, 390x844, 844x390.
- Seluruh tes: 123 lolos, 6 gagal (`life`, `movement`, `places`), semuanya di bagian yang sedang diubah sesi game.

## Belum diuji

- Penguncian mouse di jendela browser biasa. Edge tanpa jendela menolaknya, jadi yang diuji hanya reaksi game terhadap gerak mouse.
- HP asli, Safari, dan Firefox.
- Klaim 24 jam (pembeli tidak datang) di testnet. Baru lolos di tes kontrak.
- Orang sungguhan memainkan tanpa dibantu.

## 26 Desember 2026, 03:00 WIB
- 56 tes lulus, `tsc` bersih, build produksi jalan di port 4173.
- **Macet di Tugu** (laporan pemilik): terulang di simulasi, 29 dari 217 kendaraan diam setelah 7 menit. Setelah perbaikan, simulasi 12 dan 14 menit (yang kedua dengan pemain berdiri di jalan selama 140 detik) hanya menyisakan antrean yang bubar sendiri. Tes baru memutar 9 menit lalu lintas.
- **Boks telepon menembus bangku** (laporan pemilik): dipindah, dan ada tes untuk semua benda di Kayutangan.
- **Pesanan kopi di build produksi**: bayar 3,7 detik, siap 24 detik, diambil 5,6 detik. [Bayar](https://stellar.expert/explorer/testnet/tx/19cf5cd53bb0628f423b97529fe99c451bd3d7dcd00c1520f1017676f461a856), [ambil](https://stellar.expert/explorer/testnet/tx/ac4ac4118221681da20fac4503711081edf9657e46cfd86ef9682796310197b3). Dua percobaan sebelumnya gagal karena skrip tes masih membuka struk lama; satu lagi terbayar tetapi baristanya terlambat karena koneksi ke testnet putus-putus.
- Museum tertutup di desktop dan ukuran HP 390 × 844.
- Belum: HP asli, dan pengukuran FPS di Intel setelah mobil parkir ditambahkan.

## 26 Desember 2026, 07:45 WIB: landing dan layar loading
- **Landing di 5173:** link menu menuju bagian yang benar, kelima papan tempat mengganti gambar, fokus keyboard terlihat, gerak berhenti saat `prefers-reduced-motion`, menu terbaca dari testnet. Saat testnet diblokir, halaman tetap jalan dan menampilkan pesan.
- **Layar loading di salinan terpisah:** gambar dan tips berganti di desktop dan ukuran HP. Kartu grafis yang sengaja dimatikan memunculkan pesan dan tombol muat ulang.
- 63 tes lulus pada 07:49 dan `tsc` bersih.
- **Build di 4173** berisi kode per 07:49. Dibuat dengan `vite build` ke folder percobaan, dites, lalu disalin ke `dist/`; `city:bake` tidak dijalankan ulang. Dari landing, tekan main, siap dalam 20 detik (RTX 3050, tanpa cache), lalu masuk game. Saat prosesor 100% karena Blender, 52 detik belum cukup.
- Layar loading dipasang di `/play` pada 09:32 dan dicek di 5173: gambar dan tips berganti, lalu layar judul muncul sekitar 22 detik setelah dibuka, tanpa error di konsol. Di 375×812 tampil rapi; tips yang telat muncul diperbaiki. Belum ada di build 4173.

## 26 Desember 2026, 10:30 WIB
- 68 tes lulus, `tsc` bersih. Tes baru untuk fisika mobil: tarikan, rem, tikungan, drift, keluar dari drift, dan menabrak tembok.
- **Build 4173** jam 10:15: halaman depan, layar judul 8,5 detik setelah dibuka, Start, lalu berdiri di rumah baru. Server lokal dan RTX 3050.
- **Dilihat di browser, siang dan malam:** Balai Kota dari 5 titik, trotoar Kayutangan dari 6 titik, rumah, naik tangga sampai lantai dua, dan mengemudi malam. Garis hitam di aspal malam hari hilang; penyebabnya angka tidak sah di sorot lampu.
- **Ukuran HP** (emulasi, 844×390, 667×375, 390×844): judul, stik jalan, lari, mobil, menu kasir, dan peta. Tidak ada tombol yang saling menutupi.
- **Belum:** HP asli, suara didengar orang, Safari, Firefox, memori saat main lama, dan ngebut melewati banyak petak kota.

## 26 Desember 2026, 10:35 WIB: gambar baru dan build 4173
- Sembilan gambar diambil ulang dari game versi 10:14. Landing dicek di 5173 pada 1440×900, 820×1180, 390×844, dan 844×390; layar loading pada 844×390. Tidak ada geser ke samping.
- 68 tes lulus dan `tsc` bersih pada 10:29. Build dibuat di folder percobaan, dites, lalu disalin ke `dist/`.
- Di 4173: landing, tekan main, siap dalam 7 detik (RTX 3050), lalu masuk rumah di Jl. Besar Ijen. Layar loading ikut di build ini.
- Kampung, 26 Des 10:50: jalan kaki dari mulut Gang 6 sampai rumah 1870 tanpa tersangkut, siang dan malam. FPS malam 1440×810: RTX 3050 122 sampai 145, Intel UHD mode ringan 41 sampai 45. Naik motor di dalam gang belum dicek di browser.

## 26 Desember 2026, 11:40 WIB: toko baju
- 88 tes lulus, `tsc` bersih, `e2e:toko` lulus di testnet. Tes baru: saran ukuran, isi tas, penyimpanan pesanan, jalan kaki dari pintu ke cermin dan kasir, tembok dan kaca tidak tembus, dan rute dari seluruh kota.
- **Beli lewat tampilan** (versi uji, desktop): coba dua baju, isi ulang wallet, alamat kosong ditolak, [bayar](https://stellar.expert/explorer/testnet/tx/733871594469a42071018025f94eae1160d5ae8e887fca224bd9a1bb0d3d9f36), [dikemas](https://stellar.expert/explorer/testnet/tx/99b63df29a8bc46196cf8606bda2e95459c37007c6b40809697bba529a980fd9), [dikirim](https://stellar.expert/explorer/testnet/tx/c7f8cc7487bfafc0927d6afd8269af4703968237340279e286efbec6436174fd), [diterima](https://stellar.expert/explorer/testnet/tx/5adb0e6c89164386b65882b132bc88934e2376842553a30c4e210afabe61c366).
- **Jual lewat tampilan:** buka toko, tambah produk, pembeli masuk lewat link dan memesan, slip yang diubah ditolak, slip asli menampilkan alamat, kemas, kirim, lalu kembalikan uang.
- **Bug yang ditemukan dan diperbaiki:** panel error saat dibuka karena `scrollTo` mengembalikan promise; celana menembus hoodie; bintik putih di jahitan; papan toko terpilih di peta putih di atas putih; form buka toko di `/merchant` dan `/seller` berantakan karena nama gaya yang sama dengan layar loading.
- **FPS** 1440×810: RTX 3050 140 di dalam toko dan 111 di cermin. Intel UHD mode paling ringan 31 dan 26.
- **Build 4173:** Start dalam 11 detik, kopi [dibayar](https://stellar.expert/explorer/testnet/tx/1babd13ec694018508811267ab256ac3346ab52b105bcfbfa68f16cdfd893bf0) dan [diambil](https://stellar.expert/explorer/testnet/tx/454fb5f150b9ac71472d44bb628b14649d2acec8d713a907eaf5ff110e22cce8). Model toko baju termuat dan `/seller` terbuka; belanja baju sampai selesai baru dites di versi uji dengan kode yang sama.
- **HP landscape** (emulasi 844×390): coba baju dan tas, tidak ada geser ke samping. Membayar baju di ukuran HP belum dites.
- **Belum:** batas waktu 2, 3, dan 14 hari di testnet (baru di tes kontrak), HP asli, Safari, Firefox.
- Skrip tes sempat mencetak kunci satu wallet tamu testnet ke log lokal. Wallet itu dibuang dan bagian itu dihapus dari skrip.

## 26 Desember 2026, 12:50 WIB: suara mesin dan rute uji Ijen
- 91 tes lulus, `tsc` bersih, build 4173 berisi suara mesin baru.
- **Suara mobil dan motor** direkam dari game saat menyetir di Jl. Besar Ijen: nada naik di tiap gigi, ada jeda saat ganti gigi, tidak ada klik. Di 4173 ketujuh mesin menyala tanpa error. Belum dinilai telinga orang.
- **Rute uji Ijen** 60 detik dan lima gambar pembanding ([laporan](ijen-stage-0.md)). RTX 3050 33 FPS karena kepanasan, Intel UHD 25,5 FPS di kualitas paling ringan.
- **Pengukuran yang dibuang:** cara pertama mengukur beban per bagian kacau karena laptop makin panas di tengah jalan. Diganti dengan perbandingan selang-seling.

## Login, PIN, dan akun (26 Des 2026, 15:50)
- `tests/account.test.ts`: tanda tangan lewat hash sama persis dengan kunci biasa, tanda tangan kunci lain ditolak, PIN mudah ditolak, PIN hangus sesudah 5 kali salah, catatan pesanan tiap akun terpisah.
- Di 5173 dengan wallet uji: buat PIN, isi saldo, PIN salah, batal, bayar kopi dan baju di testnet. Rincian dan tautan di [login-and-characters.md](login-and-characters.md).
- Build ke folder uji berhasil. App ID karangan ditolak Privy dan pesannya tampil tanpa merusak game.
- Seluruh tes: 118 lolos, 6 gagal. Yang gagal memeriksa jalan kaki (`movement`, `life`) dan gerbang di sekitar Tugu (`places`), yang filenya sedang diubah sesi game; tidak satu pun memakai kode login.
- Belum dites: Google dan Privy sungguhan, jendela private key, wallet Stellar sungguhan, HP asli, Safari, Firefox.

## NFT memori (26 Des 2026, 17:00)
- Kontrak: 8 tes lolos. `npm run e2e:memori` lolos di testnet: simpan, simpan ulang dengan token yang sama, baca, transfer ditolak, hapus. Tautan di [proof-memori.json](proof-memori.json).
- `tests/memory.test.ts`: 11 lolos. Pulih di browser baru, simpan otomatis digabung, baju yang cuma dicoba tidak ikut, menunggu pembayaran, wallet sendiri tidak disimpan otomatis, tidak pernah menulis sebelum membaca, simpanan yang gagal dikirim dilanjutkan di kunjungan berikutnya.
- Dua browser terpisah dengan wallet uji yang sama, transaksi testnet asli: browser pertama memilih Nadia, membeli kaus, dan mendatangi Tugu. Browser kedua yang kosong mendapat semuanya kembali tanpa memilih karakter. Tes ini memakai kode asli tanpa adegan 3D, karena komputernya sedang dipakai tes lain.
- Ganti akun di browser yang sama: karakter dan baju akun lama tidak terbawa.
- Panel di Settings: 1440x900, 390x844, 844x390.
- **Belum diuji:** akun Google asli (menunggu App ID Privy), tombol **Save to my wallet** dengan wallet Stellar asli, HP asli, dan memulihkan misi dari NFT di browser.
- Pukul 17:43, build lengkap dengan kota 3D di browser kosong, 1280x720: Nadia muncul memakai sweater dan celana dari NFT yang dibuat di luar browser, lalu berjalan. Build uji ini terpisah dari `dist/`.
- Seluruh tes pukul 17:00: 157 lolos, 1 gagal (`motion.test.ts`, gerakan jalan kaki yang sedang dikerjakan sesi game). Cek tipe dan build percobaan lolos.

## Baju khusus game (26 Des 2026, 19:45)
- Kontrak: 8 tes lolos, dijalankan melawan kontrak Toko yang asli. `npm run e2e:lemari` lolos di testnet: beli, penjual langsung dibayar, tidak ada kiriman, beli dua kali ditolak, harga lama ditolak, orang lain tidak bisa mengubah harga. Bukti di [proof-lemari.json](proof-lemari.json).
- `tests/gameclothes.test.ts`: 6 lolos, termasuk balasan jaringan yang hilang dan baju asli yang dikembalikan.
- Lewat layar toko di browser, transaksi testnet asli sebagai tamu: beli kaus 1 USDC tanpa alamat, langsung dipakai, ganti ukuran gratis, tersimpan di NFT memori. Baju asli tetap masuk Bag dan meminta alamat. Tanpa adegan 3D.
- Panel: 1440x900, 390x844, 844x390.
- **Belum diuji:** membayar dengan PIN akun Google dan dengan wallet Stellar asli, HP asli.
- Seluruh tes pukul 19:42: 181 lolos, 1 gagal (`missions-engine.test.ts`, lokasi bengkel, sedang dikerjakan agent lain). Cek tipe lolos.

## Menang balapan sampai NFT testnet (27 Des 2026)

- Tamu baru di testnet, adegan 3D dimatikan, langkah misi dipanggil lewat fungsi yang sama dengan yang dipakai game (`meet` sampai `returnThermos`, lalu `raceLost`, lalu `raceWon`).
- Sesudah kalah, kontrak Memori menyimpan 31 (nomor 0 sampai 4). Sesudah menang, 63 (nomor 5 ikut). Token nomor 36.
- Wallet yang sama dibuka di browser kedua yang kosong: cerita kembali ke tahap memilih arah bengkel.
- Belum diuji dalam satu jalan: menyetir balapannya sendiri di kota 3D sampai tersimpan, akun Google, wallet Stellar sendiri, dan HP asli.

## Fee 1% di halaman penjual, dan App ID Privy (27 Des 2026)

- Toko kopi baru di testnet lewat `/merchant`: pesanan 4.50 USDC, layar menulis "You get 4.455 USDC", saldo penjual sesudah diserahkan 4.455 USDC.
- `/seller` dilihat dengan data contoh (bukan pesanan asli); pembagian uangnya diperiksa `npm run e2e:toko`.
- `tests/money.test.ts` memastikan angka fee di web sama dengan `contracts/kas`.
- App ID Privy terpasang di `.env` (tidak ikut git). Google dinyalakan di dashboard; 28 Des 00:00 tombolnya sampai ke halaman masuk Google. Login Google, wallet otomatis, dan PIN dengan akun Google asli belum teruji.

## Toko Baselo: alur belanja dan kaus pemilik (28 Des 2026)

- Toko nomor 2 dibuka di testnet dengan `node scripts/open-shop.mjs`: tujuh produk, harga khusus game 1 USDC.
- `tests/shopping.test.ts`: 6 lolos. Gantungan, cermin, kasir, terima kasih, kembalikan baju, keluar di tengah jalan (baju lama kembali), toko dengan produk lebih sedikit atau lebih banyak dari gantungan.
- Di browser dengan kota 3D dan data toko asli dari testnet: ambil baju, coba, bawa ke kasir, bayar 1 USDC testnet (transaksi asli, saldo 20.00 menjadi 19.00), dibungkus, terima kasih, keluar dengan baju terpakai. Wallet uji dipakai sebagai pengganti akun; layar masuk akun dilewati untuk tes ini.
- HP dites di landscape 844x390 sesuai permintaan pemilik; panel, tombol, dan form alamat muat tanpa geser ke samping. Laptop: 1120x665. Portrait 390x844 juga dilihat sekali.
- Landscape, transaksi testnet asli: batalkan pesanan (11 USDC kembali), beli **The real one** 14 USDC dengan alamat karangan, muncul di **Parcels** sebagai "Paid, waiting to be packed".
- Saldo kurang: tombolnya menawarkan 20 USDC testnet lagi, tidak ada ucapan terima kasih.
- Internet diputus saat membayar: pesan galat muncul, baju tetap di kasir dan belum jadi milik. Sesudah tersambung, bayar lagi berhasil.
- FPS di kasir, Intel UHD, browser tes 844x390, sekali ukur sambil laptop dipakai: 50 di kualitas terendah (pilihan otomatis), 18 di kualitas tertinggi.
- **Belum diuji:** akun Google dengan PIN, wallet Stellar asli, dan HP asli.

### 28 Desember 2026, dini hari: muncul lagi di tempat terakhir
- Logout dan masuk lagi sebagai tamu lewat tombol aslinya: posisi pemain dan mobil sama.
- Pilihan mulai di rumah: dicoba dengan daftar kepemilikan tiruan di build uji, di laptop dan emulasi HP 844x390. Pemain berdiri di depan gerbang, motor di sampingnya. Belum dicoba dengan akun yang benar-benar membeli rumah.
- Kota penuh, dengan 24 pemain bot di server lokal: pemain berikutnya melihat "The town is full right now", tidak bisa bergerak, `Esc` tidak menutupnya, dan **Try again** langsung memasukkannya begitu satu pemain keluar. Dicek di laptop dan emulasi HP 844x390.

## Showroom Garasi Satu Motors (28 Des 2026, 07:00 sampai 08:05 WIB)

| Yang dicek | Hasil |
|---|---|
| `tests/showroom.test.ts` | 11 lolos, terakhir pukul 08:04 di peta yang jalannya sudah dilebarkan |
| Delapan file tes yang terkait, pukul 07:26 | 112 lolos, cek tipe bersih |
| Browser, skrip yang menekan tombol: tawaran `E`, panah, `Esc`, titik di peta | Jalan |
| Panel di 1280x720 dan 844x390 | Terbaca, tidak perlu digulir |
| Beli motor di testnet, dompet tes, status login disimulasikan di salinan tes | Berhasil: 50 OJIR jadi 30, panel "Yours". Tautan transaksinya tidak dicatat |
| Beli lewat panel sesudah surat kendaraan jadi NFT: browser, testnet, akun baru. Dites agent game | Berhasil: Take your first 50 OJIR, Pecel 100 seharga 20 OJIR, sisa 30, panel "Yours", My vehicles menulis "Paper no. 23". Tautan transaksinya tidak dicatat di sini |
| Pohon di depan pintu | Dibuang. Yang terdekat 11,3 m, dihitung dari denah |

FPS di Intel UHD, 1280x720, di dalam aula: gambar rendah 53 sampai 55 (70 sampai 74 kalau aula disembunyikan), gambar tinggi 14 (17 sampai 18).

Belum dicek: membeli mobil, HP sungguhan, login Google dengan PIN, gratis untuk developer, OJIR kurang di browser, dan tampilan di browser sesudah kota dipanggang ulang pukul 08:03.

## Login ulang untuk PIN dan private key, tanda toko dari link (28 Des 2026, 13:17 WIB)
- `tests/account.test.ts` (9), `tests/shopping.test.ts` (8), `tests/from-link.test.tsx` (2): lolos. Sepuluh file tes lain yang memakai akun atau toko: 78 lolos. Cek tipe bersih.
- Browser (Edge headless, server lokal, 1280x720 dan 844x390), 28 Des siang: layar "Is it still you?", kembali ke login Google sesudah halaman dimuat ulang, membuat PIN, tombol private key sebelum dan sesudah lima menit, dan tanda toko dari link di kedai dan toko baju. Semua jalan. Toko demo tidak diberi tanda.
- Tesnya memakai pengganti untuk Privy. **Belum dicek:** akun Google sungguhan dari awal sampai jendela private key.

## Pengamanan server dan taruhan (28 Des 2026, 13:20 WIB)
- Di salinan server lokal: 12 koneksi dari satu alamat diterima dan yang ke-13 ditolak. Koneksi yang tidak menyapa ditutup setelah 15 detik. Situs lain dan salinan di Vercel ditolak, sedangkan `ngalamverse.web.id`, `www`, dan alamat Vercel kita diterima.
- Balapan bertaruh yang terlalu lama antre dibatalkan, dan taruhannya kembali ke dua-duanya. Ongkos ojek tidak cair kalau driver sampai lebih cepat daripada yang mungkin. Baju dan tanda mic paling sering disiarkan sekali per detik. Semuanya lewat tes unit.
- Balapan 10 OJIR per orang dijalankan penuh di testnet lewat browser: kemenangannya cair, dan pemain yang "meloncat" 480 m dianggap berhenti. Balapan ini memakai kode sebelum pengamanan dipasang.
- `npx vitest run`: 466 tes lulus. `tsc` bersih untuk game dan server.
- Lawan yang bilang sudah menaruh taruhan padahal belum, dicoba di browser dengan kontrak testnet: balapannya batal setelah sekitar 14 detik, dan 10 OJIR pemain kembali (50, 40, lalu 50).
- `https://www.ngalamverse.web.id/` dibuka di browser lewat alamat dari DNS publik: halaman depan dan layar login tampil (versi yang sudah di-push sebelumnya).
- Belum dicek: header situs di Vercel, batas per alamat di Cloudflare, dan login Google di domain baru.

## Masuk bengkel dan adegan pertama Pak Darmo (28 Des 2026, 14.00-15.00 WIB)

**Mobil ketahan di mulut halaman bengkel.** Area jalan dan area halaman (`keepOnApron` di `src/workshop/place.ts`) tidak bertemu untuk benda selebar mobil. Di simulasi, 80 sampai 102 dari 189 cara masuk tertahan. Sesudah diperbaiki 17 sampai 33, yang datang terlalu miring sampai kena tepi halaman. Motor tidak pernah kena. Dicoba juga di game dengan tombol W dari tiga arah. Tes tetap: `tests/exits.test.ts`.

**Adegan pertama macet di HP.** Diukur di 844x390, Intel UHD, prosesor diperlambat 4 kali, kualitas paling ringan. Ini tiruan HP lambat, bukan HP sungguhan.

| | Sebelum | Sesudah |
|---|---|---|
| Layar macet sebelum adegan | 15 detik | 1,5 sampai 4 detik, layar hitam |
| FPS selama adegan | 6 sampai 18 | 11 sampai 36, paling sering 12 sampai 20 |

FPS naik turun antar putaran sekitar 5, karena laptop juga dipakai hal lain. Kota biasa di tempat yang sama: 17 sampai 24.

- `useFigures` dan `useActorShapes` mengolah file yang sama dari awal di setiap pemakai. Sekarang hasilnya dipakai bersama, jadi **salin dulu sebelum mengubah**.
- Potongan lengan, tangan, dan mulut tiga kali lebih cepat, dan titik per badan turun dari sekitar 60.000 jadi 21.000. Bentuknya dibandingkan titik per titik dengan yang lama: sama.
- `src/missions/films/Ready.tsx` menyiapkan pemain adegan sedikit demi sedikit saat pemain masih dalam 160 meter.
- Di kualitas ringan, kain penutup dihitung tiap dua gambar dan jarak pandang dipendekkan selama adegan.
- Belum dicek: HP sungguhan.

**Ongkos ojek tertahan.** Kalau driver bilang sudah menerima ongkos padahal belum, penumpang sekarang bisa menariknya begitu perjalanan selesai, tidak menunggu 20 menit. Dites di `tests/stakes.test.ts` dengan kontrak tiruan, belum di testnet.

**Kunci rumah (28 Des, 14.30 WIB).** Gerbang rumah nomor 5 dicoba di game dengan data kepemilikan tiruan: orang lain melihat "This house is private" dan tetap di luar walau lari dan lompat, pemilik masuk dengan E. Belum dicoba dengan NFT asli di wallet.

Yang bocor: 75 dari 76 halaman bisa dimasuki dengan berjalan 16 sampai 47 meter memutar lewat samping rumah. Celahnya ditutup tembok pendek (`yardSides` di `src/game/photo-houses.ts`). Sesudahnya tidak ada jalan masuk ke 76 halaman itu. Tes tetap: `tests/house-key.test.ts`.

## iPhone tertutup sendiri dan isi rumah (28 Des 2026, 15.15 WIB)

**Laporan.** iPhone teman pemilik: berat saat pembukaan, lalu Safari menutup `/play` ("Terjadi masalah berulang kali"). Safari tidak memberi alasan. Yang diduga adalah memori, karena angkanya memang besar. Diukur di Edge 844x390 dengan identitas iPhone, bukan di iPhone sungguhan:

| | Sebelum | Sesudah |
|---|---|---|
| Puncak data di halaman | 870 MB | 568 MB |
| Puncak di kartu grafis | 423 MB | 256 MB |
| Sampai layar awal | 28 detik | 10,5 detik |

- Rumah (`compact` di `src/game/shapes.ts`): arah dan warna satu byte per angka, 24 byte per titik, tadinya 44.
- File mentah model dilepas sesudah dibaca (`src/game/model.ts`). Pakai `useModel`, jangan `useGLTF` langsung.
- Di HP, gambar permukaan dan baju paling lebar 512, papan nama 1024, dan salinannya dilepas sesudah masuk kartu grafis.
- Kalau HP mencabut kartu grafis, game terbuka lagi sendiri di tempat terakhir, paling banyak sekali per menit. Dicoba dengan `forceContextLoss`.
- **Belum dicek: iPhone sungguhan, dan masuk dengan Google di sana.**

**Isi rumah.** Tiga jenis: `small`, `family`, `tall` (dua lantai), dipilih dari ukuran rumah (`kindOf` di `src/game/interiors.ts`). Dicoba di game untuk rumah 5, 1, dan 12, desktop dan 844x390, dengan kepemilikan tiruan: orang lain tetap di luar, pemilik masuk dengan E, keluar di tempat semula. Pintu terbuka dalam 0,7 sampai 1,3 detik karena isinya disiapkan saat pemilik sudah dekat. Kuncinya diperiksa di browser, dan belum dicoba dengan NFT asli. Tes tetap: `tests/interiors.test.ts`, `tests/compact.test.ts`. Seluruh tes: 489 lolos.

## iPhone: "The ground of the town could not be loaded" (28 Des 2026, 15.35 WIB)

**Laporan.** Sesudah perbaikan memori, Safari di iPhone teman pemilik tidak lagi menutup halaman, tapi game berhenti dengan pesan itu. File `base.bin` di situs ada dan bisa diambil (200). `street.bin` dari folder yang sama berhasil, jadi yang gagal adalah jalur worker. **Sebab pastinya belum diketahui**, karena worker membuang alasannya dan tidak mencoba lagi.

- File kota dicoba tiga kali, sesudah yang pertama tanpa cache browser (`src/game/unzip.ts`).
- Kalau worker gagal, diam 15 detik, atau tidak bisa jalan, halaman mengerjakannya sendiri, juga untuk potongan kota di sekitar pemain (`src/game/tiles.ts`).
- Kalau pembuka zip bawaan browser tidak ada atau gagal, dipakai fflate dari three.
- Kalau tetap gagal, layar menampilkan alasan aslinya.

Dicoba di Edge 844x390 dengan kerusakan buatan: worker mati, worker menjawab gagal, tanpa `DecompressionStream`: ketiganya sampai layar awal, dan dengan worker mati masuk kota juga normal. Dengan `base.bin` 404 terus, pesannya menyebut file dan 404. Tes tetap: `tests/unzip.test.ts`. **Belum dicek di iPhone sungguhan.**

**Spion melayang.** Jam dan kaca spion motor pertama tadinya ikut tampil di semua motor. Sekarang hanya di motor itu (`src/game/Rider.tsx`).

## iPhone masih tertutup beberapa detik sesudah masuk kota (28 Des 2026, 16.00 WIB)

**Laporan.** Dengan commit c1e78fd, game terbuka dan bisa dimainkan beberapa detik, lalu Safari menutup halaman. Tamu juga kena, jadi bukan dari login Google. Dugaannya tetap memori. Safari tidak memberi alasan, jadi ini **belum terbukti**.

Diukur di Edge 844x390 dengan layar sentuh, bukan di iPhone. Angkanya memori skrip, data bentuk, dan gambar yang sudah dibongkar:

| | Sebelum | Sesudah |
|---|---|---|
| Puncak saat memuat | 785 MB | 594 MB |
| Di dalam kota | 816 MB | 460 MB |

- Peta zona dimuat 15 kali dan peta lampu 7 kali, dan salinannya tidak pernah dilepas. Sebabnya, React membangun ulang kota setiap kali satu file di dalamnya masih ditunggu. Sekarang semua model awal ditunggu dulu (`useFirstModels`), dan gambar yang sama dipakai bersama (`loadTexture`).
- HP mendapat rumah dan kendaraan tanpa bentuk paling rinci: `node scripts/phone-models.mjs`, dijalankan sesudah `scripts/lod.mjs`. Unduhannya 28,3 MB menjadi 13,7 MB.
- Angka mentah dari file dibuang sesudah dibaca (`dropRaw`), dan di HP salinan di halaman dibuang begitu kartu grafis punya (`letGo`, `src/game/letGo.ts`). Bentuk yang sudah dilepas tidak bisa disalin lagi.
- Pengukuran jam 15.15 tidak menghitung gambar yang dibongkar, jadi kebocoran ini terlewat waktu itu.

Dilihat di Kayutangan, kampung, Ijen, dan di atas motor, versi HP dan desktop: tidak ada yang hilang. Seluruh tes: 497 lolos. **Belum dicek di iPhone sungguhan.**

## 28 Desember 17.10, setir di HP
- Di HP, mobil sekarang disetir dengan setir bulat yang diputar jempol, dan motor dengan stang. Dilepas, setirnya kembali ke tengah. Hitungannya di `src/ui/wheel.ts`, tesnya di `tests/wheel.test.ts`.
- Dicoba dengan sentuhan tiruan di layar 844 x 390, mobil dan motor: diputar 105 derajat berarti belok penuh, gas bisa ditahan sambil memutar, dan melepas satu jari tidak melepas yang lain. Tampilannya juga dilihat di 667 x 330.
- Bensin dan kesehatan dipindah ke samping setir supaya tidak saling menutupi.
- **Belum dicoba dengan jari sungguhan di HP sungguhan.**

## 28 Desember 18.15, The Night Job
- Tiga misi sesudah Pak Darmo diganti: ambil kunci, pancing penjaga, bawa mesin pulang saat kota mati lampu ([rincian](missions-rework.md)).
- Tes misi diperbarui: urutan rencana, kunci, penjaga, lalu kabur. Supir otomatis membawa mesin pulang lewat Jl. Semeru dengan lampu kota mati, dan Galang tidak pernah lebih dekat dari 8 m lalu menyerah.
- Temuan: rute terpendek masuk gang 2 meter, jadi dibelokkan ke jalan besar. Tombol "Give up" di HP menimpa setir, jadi dipindah ke samping peta kecil. Dilihat lagi di 844x390 saat kabur dan saat balapan.
- FPS di laptop pengembangan, tampilan HP 844x390: sekitar 145 di adegan dan 97 saat kabur. Ini **bukan** angka HP asli.
- Simpanan dari misi lama: delapan kombinasi bagian yang sudah selesai dites (`tests/missions-old-saves.test.ts`). Yang selesai tetap selesai, dan hanya sisanya yang diminta.
- Temuan: selama The Night Job, HP di game mengira balapan malam sudah buka padahal di kota masih siang, lalu server menolak taruhannya. Sekarang HP memakai jam kota (`townHour`).
- Selama misi cerita dan adegan film, pemain lain tidak digambar, tidak ada di peta, dan suara open mic mereka nol, hanya di layar pemain itu (`live.alone`). Pengiriman posisi ke server tidak diubah. Antar pesanan, ojek, dan balapan antar pemain tidak ikut.
- Dicoba di browser dengan server lokal dan enam pemain tiruan: terlihat sebelum misi, hilang saat adegan dan saat kabur, muncul lagi sesudah menyerah. Suara open mic **belum** dicoba dengan orang sungguhan.

## 28 Desember 18.30, saldo awal 200 OJIR
- Permintaan pemilik, karena masih masa uji. Pemain baru mulai dengan 200 OJIR. Yang sudah punya dompet OJIR bisa mengambil 150 lagi di app OJIR, sekali per dompet, dijaga kontrak Griya (`top_up`, `is_full`).
- Tes kontrak: 24 lolos, termasuk ambil dua kali, orang yang belum bergabung, dan tanpa tanda tangan pemiliknya.
- Harga ikut naik supaya rumah pertama tetap harus dicari: rumah +150 (sekarang 210 sampai 875), mobil +100 (170 sampai 550), motor +20 sampai +50 (40 sampai 270). Part bengkel tetap.
- Kontrak di testnet di-upgrade 18.32 WIB, alamatnya sama. Dompet tes yang bergabung sebelum upgrade ([50](https://stellar.expert/explorer/testnet/tx/edc8a86f376ec584b994f6dbd0266d7369e60b9387bb49e62d97ae99a898b936)) menjadi [200](https://stellar.expert/explorer/testnet/tx/3b38dea1b8ea1f9971f60bcd36d540438360b665edf1001721b50b2eb708c956), dan percobaan kedua ditolak. `scripts/e2e-griya.mjs` lolos seluruhnya ([bukti](proof-griya.json)).
- Di browser 844x390, dompet tes lama menekan Collect di app OJIR. Status loginnya disimulasikan. Login Google sungguhan belum dicoba.

## 29 Desember 2026, 02:55 WIB: penjaga toko 24 jam

- `server/src/shops.ts` dijalankan di komputer (`wrangler dev`) dengan kunci sekali pakai dan dua toko percobaan di testnet. Pesanan kopi [diterima](https://stellar.expert/explorer/testnet/tx/6f38c312218947b5beb6ceb93a39512b485009fa45f3be33f94d7457cb8432a2) lalu [siap](https://stellar.expert/explorer/testnet/tx/9d4af319eec1916ace89dbaf6e4c764807d894084621503e4c0f94ea9a9e1157), sekitar 50 detik setelah dipesan. Pesanan baju [dikemas](https://stellar.expert/explorer/testnet/tx/182c5c55b8ddc0f1088d89bcdf5e1ddb169d352362cdb672df356a50941ab858) lalu [ditandai terkirim](https://stellar.expert/explorer/testnet/tx/b7d4adeca58e801bae975823c8c7f4f446bd29fe8cfaa8241afcc32dc35bd6f1), sekitar 50 detik.
- `tests/counter.test.ts`: urutan, jeda, batas per putaran, pesanan lewat tenggat, dan satu pesanan gagal yang tidak menahan yang lain. Seluruh tes: 518 lolos.
- **Versi yang terpasang di Cloudflare, toko asli (03:05 WIB):** kopi [dipesan](https://stellar.expert/explorer/testnet/tx/bcc3212b8a43f52542fc861f90fa6948484126a8097fdcaf84ad54f8ddf2c443), diterima 6 detik dan siap 25 detik setelah dibayar, lalu [dikonfirmasi pembeli](https://stellar.expert/explorer/testnet/tx/089bbc961d22d03297326d8e498425560c2020d81615048368ae6b29e0bda184). Tidak ada script penjual yang jalan di laptop.
- **Baju "The real one" lewat tampilan game (desktop, 1440x810):** ambil, coba, kasir, alamat contoh, bayar 9 USDC, ditandai terkirim 28 detik kemudian, lalu diterima. Tulisannya sekarang jelas bahwa ini demo dan alamat boleh dikarang; isi otomatis alamat dari browser dimatikan. Akun wallet disetel lewat alat tes, jadi login Google di situs asli tetap belum diuji.
