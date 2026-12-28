# Rencana: main bareng, kantor properti, balap liar, HP

Status: **disetujui pemilik, 27 Desember 2026**. Sedang dikerjakan; yang sudah dan belum dicek ada di bagian Hasil.

## Permintaan pemilik
- Pemain yang login bisa saling ketemu di kota.
- Titik muncul bukan di satu rumah, dan dekat kendaraan.
- Bisa ngajak pemain lain balap liar.
- Satu kantor untuk beli rumah. Harga beda menurut luas tanah, daerah, dan besar bangunan.
- Sementara ini duit didapat dari misi dan balap liar.
- Semua pemain baru dapat satu HP.

## Tambahan pemilik setelah persetujuan (27 Desember 2026)
- Nama project **Ngalamverse**, koin **OJIR** (dibaca Ojir). "Kedai Mampir" tetap nama kedainya.
- Barang asli dibayar USDC testnet. OJIR buat rumah: 200 sekali per akun (50 sampai 28 Desember 2026; pemain lama bisa mengambil 150 sisanya sekali, `top_up`), 1 OJIR dihitung $1 di dalam game, tidak bisa dikirim atau ditukar.
- Akte rumah berupa **NFT** (SEP-50), kontrak `contracts/akte`. Isi dan gambarnya ada di kontrak. Paling banyak 3 rumah per pemain.
- **Fee 1%** dari semua transaksi, dipotong dari bagian penjual. Refund kembali utuh. Misi dan balap tidak dipotong. Kode: `contracts/kas`.

## Keputusan saat dibangun
- Titik muncul jadi **halaman parkir Kedai Mampir**, bukan lahan kosong: mobil dan motor sendiri sudah menunggu di sana, dan pemain baru langsung lihat kedainya.
- Kantor properti = rumah tua dua lantai di sebelah kiri kedai, papan "KANTOR PROPERTI".
- 76 rumah dijual, 210 sampai 875 OJIR: Jl. Besar Ijen, Jl. Ijen, Puncak, Dempo, Semeru, Tangkuban Perahu, Bromo, Lawu. Rumah di Kampung Kayutangan Heritage **tidak dijual** (keputusan pemilik, 28 Desember 2026). Daftarnya di `src/online/homes.ts`.

## Alur pemain
1. Masuk, pilih karakter dan nama panggilan, lalu muncul di titik kumpul Kayutangan. Kendaraan sendiri sudah terparkir di sebelahnya.
2. HP (tombol P, atau ikon di layar sentuh): peta, misi, pemain online, properti, uang.
3. Dekati pemain lain, atau pilih namanya di HP, lalu ajak balap. Kalau diterima, dua-duanya ke garis start dan hitung mundur bareng.
4. Hadiah masuk ke saldo koin.
5. Beli rumah di kantor properti. Papan nama pemilik muncul dan terlihat oleh semua pemain. Rumah itu bisa jadi titik muncul.

## Keputusan yang diusulkan
| Hal | Usulan | Alasan |
|---|---|---|
| Titik muncul | Lahan kosong sekitar 46 m dari Kedai Mampir (dicek di peta: sekitar x 73, z 460, bebas bangunan dalam kotak 20 m) | Ramai, dekat kedai yang jadi inti ide, dan muat parkiran |
| Kantor properti | Di titik kumpul yang sama | Pemain baru langsung lihat |
| Uang | Koin game sendiri di Stellar testnet, terpisah dari USDC testnet | Duit misi tidak bisa dipakai beli barang asli |
| Hadiah balap | Dari game, tanpa taruhan antar pemain | Taruhan uang antar pemain itu judi |
| Obrolan | Awalnya pesan cepat saja. Sejak 28 Des ada nomor HP, chat ketik bebas, dan telepon, atas permintaan pemilik | Tidak ada moderator |
| Yang disiarkan | Nama panggilan, karakter, baju, posisi, kendaraan. Tidak ada email. Alamat wallet cuma muncul sebagai pemilik rumah, dan itu memang publik di blockchain | Privasi |
| Tamu | Boleh terlihat dan balapan. Koin dan rumah wajib login | Sama dengan aturan bayar yang sudah ada |

## Teknologi
- **Server:** Cloudflare Workers dengan satu Durable Object dan WebSocket. Dites lokal dulu.
- **Pemilik rumah dan koin:** kontrak Stellar testnet baru. Satu rumah cuma bisa punya satu pemilik.
- **Hasil balap:** server yang menentukan dan menandatangani. Kuncinya dibuat khusus testnet dan disimpan sebagai secret di Cloudflare, tidak pernah masuk repository.

Batas yang dibaca 27 Desember 2026:
- [Cloudflare Durable Objects, paket gratis](https://developers.cloudflare.com/durable-objects/platform/pricing/): 100.000 request dan 13.000 GB-detik per hari. 20 pesan WebSocket masuk dihitung satu request, pesan keluar tidak dihitung.
- Hitungan sendiri, belum diuji: kalau tiap pemain mengirim 8 pesan per detik, itu cukup untuk sekitar 69 jam-pemain per hari.
- [Supabase Realtime, paket gratis](https://supabase.com/docs/guides/realtime/limits): 100 pesan per detik. Terlalu sempit untuk posisi pemain.
- [WebSocket di Vercel](https://vercel.com/changelog/websocket-support-is-now-in-public-beta): koneksi putus saat batas waktu fungsi habis, dan butuh Redis supaya antar pemain nyambung.

## Tahap
1. Titik muncul, HP, dan ketemu pemain lain (jalan kaki, motor, mobil).
2. Ajak balap, hitung mundur bareng, hasil dari server. Lintasannya pakai yang sudah ada di misi.
3. Kontrak koin dan rumah, kantor properti, papan nama pemilik.
4. Tes dua sampai empat browser sekaligus, FPS, build, dokumen.

## Batas versi pertama
- Satu kota berisi paling banyak 70 pemain (pilihan pemilik 28 Des, supaya jatah gratis Cloudflare lebih awet; sebelumnya 24, lalu 100). Yang datang saat penuh menunggu di layar "The town is full right now", dan 8 yang terdekat digambar penuh.
- Mobil pemain lain tembus, tidak tabrakan. Jeda internet bikin tabrakan terasa ngaco.
- Rumah yang dibeli belum punya isi dan pintunya belum bisa dibuka. Dapatnya halaman berpagar yang cuma bisa dibuka pemegang akta, papan nama, dan titik muncul. Yang punya isi baru vila (nomor 900).
- Hadiah misi dilaporkan oleh browser pemain, jadi bisa dicurangi. Dibatasi sekali per misi per akun.
- NPC dan lalu lintas dihitung di tiap browser, jadi tidak sama persis antar pemain.

## Risiko
- Fitur dibekukan 28 Desember 20:00, submit terakhir 30 Desember 03:00 WIB. Kalau waktu mepet, tahap 3 diperkecil lebih dulu.
- Login Google belum jalan karena Privy App ID belum ada. Sementara itu cuma wallet yang bisa login.
- Kalau server mati atau kuota habis, game balik ke main sendiri tanpa rusak.
- FPS di laptop Intel sudah mepet (40 saat ngebut), jadi pemain lain harus ringan.

## Hasil, 28 Desember 2026
Sudah jadi dan dites lokal dengan dua browser. Server dipasang pemilik di Cloudflare pada 28 Desember: `wss://ngalamverse-online.tapdrop.workers.dev`, tertulis di `src/config/online.ts`. `VITE_ONLINE_URL` menggantikannya untuk tes lokal.

- **Nomor HP:** 8 angka, dihitung dari alamat publik wallet. Wallet tanda tangan sekali, berlaku 30 hari.
- **Chat dan telepon:** chat lewat server dan tidak disimpan di sana. Telepon pakai WebRTC langsung antar browser dengan STUN, tanpa TURN. Artinya dua penelepon bisa melihat alamat IP satu sama lain, dan sebagian jaringan bisa gagal tersambung.
- **Akun developer:** diatur di kontrak Griya lewat `node scripts/developer.mjs G...`. Rumah, bensin, dan part gratis, darah dan stamina tidak habis, dan tombol ulang misi cuma muncul di akun itu.
- **Bengkel:** 12 part di `src/game/car-parts.ts`, dibayar OJIR sekali di kontrak. Balapan online memakai spek standar untuk dua pihak.
- **Rumah kampung heritage** tidak dijual. Sisanya 76 rumah.

Dicek 28 Desember: suara telepon antara dua browser, dan balapan sampai hadiahnya masuk ([hasil](testing.md)). Belum: dua perangkat asli di jaringan berbeda, dan HP asli.

Rencana balap malam dengan taruhan dan penonton: [race-plan.md](race-plan.md), menunggu persetujuan pemilik.

## Yang dibutuhkan dari pemilik
- Persetujuan rencana ini, termasuk memasang paket `wrangler` dari npm.
- Akun Cloudflare gratis. Login dan deploy dijalankan sendiri oleh pemilik.
- Privy App ID (bukan App Secret).

## Usulan: open mic di jalan (28 Desember 2026, menunggu persetujuan)
Ide pemilik: pemain bisa bicara di jalan dan terdengar pemain lain dalam 20 meter.

- WebRTC langsung antar browser, seperti telepon. Server hanya meneruskan pesan penyambung. Perkiraan 30 sampai 40 kbps per orang yang terdengar, belum diukur.
- Paling banyak 6 orang terdekat. Suara mengecil dengan jarak dan putus lewat 20 meter (sambungannya dilepas sekitar 26 meter supaya tidak putus-sambung di tepi).
- Mikrofon mati dari awal, ada tanda di atas kepala yang bicara, tombol bisukan per orang, hanya untuk yang sudah login.
- Risiko: alamat IP saling terlihat antar pemain yang tersambung, sebagian jaringan gagal tanpa TURN, dan tidak ada moderator.
- Chat dan telepon tetap ada.

## Chat dan privasi di Stellar (28 Desember 2026)
Sekarang chat hanya lewat server tanpa disimpan, dan riwayatnya tinggal di browser pemain, **belum dienkripsi**.

- Data di kontrak Stellar bisa dibaca siapa saja. Yang ditaruh di sana harus sudah dienkripsi lebih dulu, dan pengirim serta waktunya tetap terlihat.
- Confidential token (OpenZeppelin) menyembunyikan saldo dan jumlah transfer, bukan pesan. Alamat pengirim dan penerima tetap terlihat. Catatan pertemuan developer 3 September 2026 menyebutnya developer preview, hanya testnet. ([dokumen](https://developers.stellar.org/docs/tools/openzeppelin-contracts), [pertemuan](https://developers.stellar.org/meetings/2026/09/03))
- Alat ZK di protokol adalah bahan dasar. Privasi lengkap harus dibuat di aplikasinya. ([dokumen](https://developers.stellar.org/docs/build/apps/zk))
- Sumber dibaca lewat ringkasan pencarian, halaman lengkapnya belum dibuka.
- Usulan, belum dibangun: riwayat dienkripsi di browser dengan kunci dari wallet, dan cadangan ke chain sebagai tombol opsional.

## Usulan: mulai tanpa kendaraan, cari uang dari ojek (28 Desember 2026, menunggu persetujuan)
Ide pemilik: pemain baru tidak langsung punya mobil dan motor. Ia bisa pesan ojek, dan misi pertamanya mencari uang dengan narik ojek.

- Nama ojeknya karangan, bukan merek yang sudah ada. Kayutangan Express di game bisa dipakai, sekarang isinya antar paket.
- **Sebagai penumpang:** pesan lewat HP, pilih tujuan di peta, sopir menjemput, ongkos dari uang main. Perjalanan bisa dilewati supaya tidak menunggu.
- **Sebagai pengemudi:** motor dipinjami pangkalan, jadi pemain tanpa motor tetap bisa bekerja. Antar penumpang atau paket, dapat uang main dan sedikit OJIR dengan batas per hari.
- **Antar pemain:** pesanan ditawarkan dulu ke pemain yang sedang narik di dekat situ. Kalau tidak ada yang mengambil dalam beberapa detik, NPC yang menjemput. Ongkosnya masuk ke pengemudi. Penghasilan dibatasi per hari supaya dua akun tidak saling pesan untuk memindahkan uang.
- **Escrow ongkos:** ongkos antar pemain memakai OJIR dan ditahan kontrak saat pesanan diambil. Cair ke pengemudi setelah server menandatangani bahwa penumpang sampai, dan kembali ke penumpang kalau batal atau lewat batas waktu. Fee 1% seperti transaksi lain. Escrow yang sama dipakai untuk taruhan balap ([race-plan.md](race-plan.md)), jadi kontraknya cukup dipasang ulang sekali. Ongkos ke sopir NPC memakai uang main.
- **Milik sendiri:** motor dulu, lalu mobil, dibeli dari hasil kerja. Kepemilikan bisa dicatat di kontrak seperti part bengkel.
- Pemain lama tetap memegang kendaraannya.
- Risiko: juri hanya punya beberapa menit. Karena itu motor pinjaman harus bisa dipakai sejak menit pertama, dan misi yang butuh mobil meminjamkan mobil.
