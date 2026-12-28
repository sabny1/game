# Handoff, 28 Des 2026, 13:30 WIB

**29 Desember, dini hari.** Form DoraHacks sudah dikirim (salinan teksnya di `docs/agents/submit-description.md`). Lisensi MIT sudah masuk GitHub (`6a8a4e7`). Diagram alur ada di `docs/flows` dan README, belum di-push.

- **Submission sudah masuk** ("Your Build: Ngalamverse" di halaman hackathon).
- **Barista dan penjual baju 24 jam** sudah ditulis dan dites di komputer: Worker terpisah `ngalamverse-shops` (`server/src/shops.ts`, `server/wrangler.shops.jsonc`), tanpa alamat publik. Jam tiap menit membangunkannya, lalu alarm memeriksa pesanan tiap 20 detik, atau 5 detik kalau ada pesanan. Logikanya dipakai bersama dengan `npm run merchant` dan `npm run seller` (`src/shop/counter.ts`).
- **Sudah terpasang dan jalan sejak 29 Desember 03:00 WIB.** Pemilik yang memasang dan mengirim kuncinya. Bukti pesanan ada di `docs/testing.md`. Memasang ulang: `npx wrangler deploy -c wrangler.shops.jsonc` di folder `server`.
- Baju "The real one" tetap bisa dibeli untuk demo escrow, dengan tulisan demo yang lebih jelas dan alamat karangan.
- Teks form DoraHacks ditambah: 15 adegan misi, animasi sehari-hari, toko 24 jam, roadmap 7 (animasi), dan panduan mulai main. Menunggu pemilik menekan Save.
- Jangan jalankan script di laptop bersamaan dengan versi online: keduanya memakai kunci yang sama.

**28 Desember, 19:00 WIB.** Push `75c7658` sudah hidup di dua alamat. Tiga hal baru:

- **Dashboard pemilik** ada di project terpisah, `D:\ngalamverse-dashboard`, dengan repo GitHub sendiri. Hanya membaca testnet. Pintunya bertanya ke kontrak Griya apakah alamat itu developer. Belum di-push dan belum online. Login Google di sana baru jalan setelah alamatnya didaftarkan di Privy.
- **`grant_coins` di kontrak Griya** (kantor memberi OJIR, hanya untuk developer yang sudah bergabung) sudah ditulis dan dites, 25/25. **Belum dipasang di testnet**, menunggu izin pemilik. Urutannya: `stellar contract build --package griya --optimize`, `node scripts/upgrade-griya.mjs`, lalu `node scripts/coins.mjs G... 100000`.
- **Submit DoraHacks:** syarat dibaca ulang 28 Desember, batasnya 30 Desember 03:00 WIB. Repo belum punya file lisensi, sedangkan syaratnya "open-source repo".

**Terbaru:** alamat resmi `https://ngalamverse.web.id/` sudah hidup (dialihkan ke `www`). README ditulis ulang, ada logo dan banner. Server diperketat: batas koneksi per alamat, koneksi diam ditutup, taruhan yang terlalu lama antre dibatalkan, dan browser memeriksa taruhan lawan di chain sebelum balapan. `vercel.json` memuat header keamanan; CSP penuh masih `Report-Only` sampai login Google dicoba dengan header itu.

**Pasang server dulu (`cd server`, `npx wrangler deploy`), baru push situs.** Pemilik juga perlu menambahkan domain baru di Privy.

**Ditunda, aman selama testnet:** bukti alamat wallet untuk mic dan ajakan balap, penanda deal yang sudah selesai di kontrak Griya, dan server TURN untuk menyembunyikan IP.

**Posisi sekarang:** mulai tanpa kendaraan, showroom, surat kendaraan dan rumah sebagai NFT, gerbang rumah pakai akta, balap malam dengan taruhan, jalan rutenya dilebarkan, open mic 20 m, dan batas 70 pemain sudah jadi ([balap malam dan lainnya](race-night.md), [showroom](showroom.md)). Ojek antar pemain juga jadi, dari pesan sampai ongkos cair di testnet ([ojek](ojek.md)). Semua sejak commit 0a2aee5 belum di-commit.

**Vila dan 21 kendaraan** sudah dikirim sebagai NFT ke wallet developer di testnet (`node scripts/grant.mjs G...`, bisa diulang). Kontrak baru `contracts/bpkb` mencetak surat tiap kendaraan yang dibeli. Alamatnya di `src/config/griya.json`.

**Gerbang:** `src/online/gates.ts`. Gerbang vila dan rumah foto terbuka hanya untuk wallet pemegang akta.

**Protokol server versi 5:** game lama tidak bisa bicara dengan server baru, jadi pasang server dan situs bersamaan.

**Akun developer** sudah terdaftar di kontrak Griya testnet. Kalau kontraknya dipasang ulang, daftarkan lagi dengan `node scripts/developer.mjs G...`.

**Menunggu pemilik:** akun Cloudflare gratis lalu `cd server`, `npx wrangler login`, `npx wrangler deploy`, `node scripts/referee.mjs --deployed`, dan `VITE_ONLINE_URL` di Vercel. Juga tes di HP asli.

**Langkah berikutnya:** tes dua orang sungguhan, lalu submit. Perluasan peta ke barat ditunda pemilik; datanya sudah di `assets/source/osm/west.json` (tidak ikut git). Dokumen baru: [bengkel](workshop.md), [Ijen Tahap 4](ijen-stage-4.md).

**Terbaru: baca [checkpoint-buring.md](checkpoint-buring.md) dulu (gedung dari foto), lalu [systems-plan.md](systems-plan.md) (rencana cuaca, kendaraan, kondisi tubuh, animasi; menunggu persetujuan). Kabin dan duduk: [checkpoint-cabin.md](checkpoint-cabin.md). Bagian di bawah ini dari 26 Des.**

## 28 Des 2026, 15.00 WIB

- Server dan situs sudah di-deploy pemilik (commit cc39c24). Dicek: domain baru diterima server, `fake.vercel.app` ditolak, header keamanan tampil di kedua alamat.
- Belum di-push: mobil bisa masuk halaman bengkel, dan adegan pertama Pak Darmo tidak macet lama lagi. Rinciannya di [testing.md](testing.md). Server tidak berubah.
- Menunggu pemilik: login Google di domain baru, coba adegan Pak Darmo di HP sungguhan.

## 28 Des 2026, 15.20 WIB

Selesai: isi rumah tiga jenis di balik pintu depan (`src/online/doors.ts`, `src/game/Interior.tsx`, model dari `scripts/blender/interiors.py` lalu `node scripts/build-city-assets.mjs interiors`), dan memori HP yang dipangkas karena iPhone menutup halaman. Angka dan yang belum dicek ada di `docs/testing.md` bagian terakhir. Tidak perlu deploy server.

Berikutnya: tes di iPhone sungguhan, rekam ulang motor di video, video demo minimal 3 menit, dua video tegak untuk IG, banner X.

## 28 Des 2026, 15.35 WIB

- iPhone: file kota sekarang dicoba ulang dan punya jalur cadangan tanpa worker. Belum di-push, belum dicek di iPhone sungguhan. Rinciannya di akhir [testing.md](testing.md). Server tidak berubah.
- Berikutnya: logo baru (pemilik minta yang elegan), rekam ulang motor dengan jalan kosong, video demo minimal 3 menit, video Instagram.

## 28 Des 2026, 16.00 WIB

- c1e78fd sudah di-push. iPhone teman pemilik bisa masuk kota, lalu tertutup lagi beberapa detik kemudian.
- Belum di-push: memori HP dipangkas lagi, dan logo baru (N satu garis, `public/logo.svg` dan `public/icon.svg`). Rinciannya di akhir [testing.md](testing.md). Server tidak berubah.
- Kalau rumah atau kendaraan dibuat ulang, jalankan juga `node scripts/phone-models.mjs`.
- Video: rekam ulang motor, demo 3 menit 5 detik, dan satu film Instagram (sinematik lalu balapan) dibuat 28 Desember sore. File ada di `D:\ngalamverse-tes\sosmed`, bukan di repo. Rincian di [demo-video.md](demo-video.md).
- Setir di HP: bulat untuk mobil, stang untuk motor (`src/ui/wheel.ts`, `Wheel` di `src/ui/Hud.tsx`). Belum dicoba di HP sungguhan.
- Berikutnya: laporan pemilik soal iPhone temannya, tes login Google di domain baru, lalu submit.

## Posisi
Game di pusat Kota Malang dengan denah jalan 1:1. Alur pesanan kopi jalan di testnet. `dist/` (port 4173) berisi versi 26 Des 12:27, termasuk toko baju dan suara mesin baru. Toko baju juga jalan di testnet. Repo git lokal sudah ada (cabang main, remote sabny1/game), siap deploy ke Vercel lewat vercel.json. Pemilik yang push.

## Baru selesai
- **Toko Baselo** (28 Des): nama toko baru, tiga kaus karya pemilik, alur gantungan, cermin, kasir, bayar, terima kasih dengan animasinya. Toko nomor 2 di testnet. Kode jadi dan lolos tes, belum di-commit ([rincian](clothes-shop.md), [pengujian](testing.md)).
- **Login, PIN, dan pilih karakter** dikerjakan sesi landing ([rincian dan status](login-and-characters.md)). Butuh App ID Privy dari pemilik. `dist/` belum memuat bagian ini. Model Rangga dan Nadia sudah terpasang di game.
- **Baju khusus game**: kontrak `contracts/lemari` hidup di testnet, tombolnya di `src/ui/Fitting.tsx`, alurnya di [user-flow.md](user-flow.md). Kalau kontrak Toko dipasang ulang, jalankan juga `npm run deploy:lemari`. Halaman penjual belum bisa mengatur harganya.
- **NFT memori**: kontrak `contracts/memori` hidup di testnet, game menyimpan dan memulihkan karakter, baju, dan tempat ([rincian](login-and-characters.md)).
- **Suara knalpot** mobil, motor, dan kendaraan lewat dibuat ulang ([rincian](drive-and-home.md)). Menunggu penilaian pemilik.
- **Ijen Tahap 0**: rute uji, angka awal, dan usul Tahap 1 ([laporan](ijen-stage-0.md)). Gameplay belum diubah.
- **Toko baju** dari coba baju sampai barang diterima, plus halaman penjual `/seller` ([rincian](clothes-shop.md)). Tes sekarang 91.
- **Balai Kota, pagarnya, dan sekitar Tugu** dibangun ulang dari foto ([rincian](tugu.md)).
- **Kayutangan, Semeru, Kahuripan** satu gedung per satu gedung dari 67 foto; jalan dan trotoar dilebarkan ([rincian](kayutangan.md)). Tidak ada mobil parkir di jalan.
- **Rumah baru** dua lantai dengan garasi dan kolam di Jl. Besar Ijen; **mobil** yang bisa disetir dan drift; motor sendiri; 10 warga baru; suara ([rincian](drive-and-home.md)).
- **Kampung di balik gapura Kajoetangan:** 126 rumah, sepuluh rumah tua dari foto, gang paving ([rincian](kampung-kajoetangan.md)).
- **HP landscape:** stik jalan, pedal, ajakan memutar HP, layar penuh saat Start (`Upright.tsx`, `Hud.tsx`, `play.css`).
- **Kota dimuat per petak** (`tiles.ts`, `scripts/bake-city.mjs`). Kalau tata kota berubah, jalankan `npm run city:bake` sebelum build.
- **Landing dan layar loading** dikerjakan sesi lain ([rincian](ui-references.md)): `src/pages/Landing.tsx`, `src/landing/`, `public/shots/`. Jangan diubah dari sini.
- **Museum** dibangun lalu ditutup sementara atas permintaan pemilik ([status](museum.md)).

- **The Night Job** (28 Des): tiga misi baru dengan adegan film, mati lampu, dan kejar-kejaran ([rincian](missions-rework.md)). Belum dimainkan orang dari awal sampai akhir.

## Berikutnya
1. Katedral Ijen: model jadi, tunggu izin mengunduh potongan peta di utara.
2. FPS di Intel UHD turun ke 26 sampai 44; perlu diringankan kalau pemain tanpa kartu grafis terpisah jadi sasaran.

## Menunggu persetujuan pemilik
- Usul Tahap 1 untuk Ijen.
- [Misi dan scene bengkel](missions.md).

## Butuh keputusan pemilik
- Hosting, dan siapa yang menjalankan `npm run merchant` dan `npm run seller` selama penjurian. Tanpa itu pesanan di Kedai Mampir tidak dijawab dan pembeli mengambil uangnya setelah 30 menit.
- `assets/source/coffee-shop.glb` tidak dipakai lagi. Hapus sebelum repo dipublikasikan, atau simpan.

## Belum
- Jl. Veteran dan area lain di luar batas peta.
- HP asli, Safari, Firefox, klaim 24 jam di testnet, dan pemain sungguhan.
- Rilis: git init, repo publik, submit di DoraHacks. Dijalankan pemilik project.

## Membuat ulang karakter
```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P scripts/blender/students.py -- player dress
node scripts/build-city-assets.mjs people
```
Urutannya `dress`, `photo` (gambar pengecekan), lalu `bake`. Sekitar 9 menit per orang. Jalankan paling banyak tiga sekaligus.

## Aturan yang harus dijaga
- Nama usaha asli tidak boleh muncul di game. Ada tesnya.
- `.secrets/` tidak boleh dibaca, dicetak, atau masuk repo.
- Jadwal: feature freeze 28 Des 20:00, target submit 29 Des 20:00, batas resmi 30 Des 03:00 WIB.
