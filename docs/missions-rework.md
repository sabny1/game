# Rombak misi dan animasi: rencana versi 2

Status: **DISETUJUI pemilik 27 Des 2026, sedang dibangun.** Belum digabung ke `src/missions`; lihat checkpoint di bawah.
Batas waktu: fitur dibekukan 28 Des 20.00 WIB.

## Checkpoint 27 Des 2026, sekitar 17.55 WIB
Semua masih di salinan kerja, belum digabung ke folder utama. Cadangan: `assets/build/missions/wip-2026-12-27.tar.gz`.

- **Adegan 1** disetujui pemilik. Suara rolling door dipasang. Tidak direkam lagi, dan pemilik minta tidak dikirimi video preview.
- **Adegan 2, garis start, finish, pilih arah, malam, antar pesanan, dan foto** disusun ulang: wajah yang bicara menghadap kamera, telapak menempel di bodi mobil, waktu mengikuti panjang suara. Baru dicek lewat gambar diam. Belum dinilai pemilik.
- **Suara dialog** 23 kalimat sudah berupa file (`public/missions/voices/*.mp3`, 653 KB, dibuat dengan Kokoro di PC ini). Bibir mengikuti jam speaker. Diukur di game pada adegan 2 dan malam: beda tengahnya 8 sampai 11 milidetik, paling besar 0,3 detik saat gambar tersendat di awal.
- **Layar gelap sebelum adegan** turun dari sekitar 30 detik menjadi 6,8 detik pada browser yang masih kosong (RTX 3050), dan di bawah 1 detik kalau game sudah pernah dibuka. Penyebabnya lampu baru yang membuat semua material kota disusun ulang. Lampu adegan sekarang hanya menerangi orangnya (`films/lamp.ts`). Jangan menambah `PointLight`.
- **Bengkel pindah** atas permintaan pemilik: mundur, jauh dari lampu merah, dan ada halaman parkir yang menyatu dengan jalan. Usulan ke agent game: `SITE = { x: 186.8, z: 934.5, facing: 0.868 }`, sekitar 49 m dari garis henti (sekarang sekitar 9 m), halaman sekitar 13 m. Menunggu agent game.
- **Setelah bengkel pindah:** ganti `WORKSHOP_SITE` dan `WORKSHOP_MEET_SPOT` di `quests.ts`, isi `STREET` di `films/catalog.ts` (perkiraan 7,7), lalu cek ulang semua adegan bengkel.
- **Tes:** 43 tes misi lulus. `missions-film.test.ts` dan `Panel.tsx` masih versi lama dan belum cocok.
- **Ukuran HP landscape (844x390)** dilihat untuk adegan 1 dan 2 lewat browser PC: aman.
- **Belum dicek:** Intel UHD, HP asli, adegan lain di ukuran HP, dan alur misi utuh.

### Lanjut dari sini (disimpan 27 Des, token pemilik hampir habis)
1. **Buka salinan kerja.** Kalau folder sementara hilang, bongkar `assets/build/missions/wip-2026-12-27.tar.gz`: isinya `src/missions`, `tests`, `public/missions` (suara), dan `tools` (skrip foto, suara, server). Kode baru belum ada di folder utama.
2. **Bengkel.** Lihat `SITE` di `src/workshop/place.ts`. Masih `218.6, 908.5` berarti belum dipindah agent game. Permintaan pemilik: mundur, jauh dari lampu merah, parkiran aspal menyatu dengan jalan, tanpa pohon. Pohon yang harus hilang, lokal dari SITE baru: `(3.7, 9.4)` dan `(-8.5, 13.7)`. Kalau sudah pindah, ubah `WORKSHOP_SITE` dan `WORKSHOP_MEET_SPOT` di `quests.ts`, isi `STREET`, lalu cek mobil bisa parkir.
   - **Kesepakatan dengan agent game (27 Des malam):** agent game mengerjakan semuanya (`place.ts`, layout, halaman aspal, bake), belum mulai karena token habis. SITE rencana `186.8, 934.5, 0.868`, plot lokal z sampai 14.3, belum dicocokkan ke peta.
   - Jangan ubah `WORKSHOP_SITE` dan `WORKSHOP_MEET_SPOT` di folder utama sebelum agent game mengabari bake selesai.
   - Jangan gabungkan misi baru ke folder utama sebelum pemilik selesai push build sekarang. Setelah digabung, kabari agent game.
3. **Mesin misi.** Ubah `figures.tsx`, `Panel.tsx`, `engine.ts`, `store.ts`, `quests.ts` ke versi baru, buat `RunWorld.tsx` dan `RunHud.tsx`, lalu sesuaikan `missions-engine.test.ts` dan `missions-film.test.ts`. Setelah adegan 1 pintu bengkel jangan menutup lagi (`WorkshopSiteVisual`).
4. **Misi, berurutan:** balapan malam lawan Galang, kejar kurir (Sari), drift (Budi), antar barang rapuh (Lilis), lalu pintu macet dan pilih arah. Kalau sempat: konvoi, teka-teki, meter tumpah.
5. **Misi nyetir:** `live.duty = true` saat mulai, `false` saat selesai atau batal, supaya bensin tidak habis (permintaan agent game).
6. **Gabung:** salin hanya file misi, termasuk `public/missions/sounds` dan `voices`. Cek `npx tsc --noEmit`, semua tes, browser desktop dan HP. Jangan menjalankan `npm run build` bersamaan dengan agent game. Kabari agent game dan landing.

Batas: feature freeze 28 Des 20:00 WIB, target submit 29 Des 20:00.

## Checkpoint 27 Des 2026, sekitar 17.05 WIB
Permintaan tambahan pemilik: semua dialog bersuara, gerakan halus seperti manusia, dan cahaya, postur, serta cara tiap karakter menyampaikan pesan harus bagus. Tangan versi pertama dinilai seperti robot, jadi dirombak. Video v1: cara membuka kain, lipatan lengan, dan suara dinilai jelek; kain dan lengan sudah dirombak di v2. Di v2 pintu sudah terbuka sebelum diangkat dan tangan menembus pintu; keduanya dirombak di v3 (`assets/build/missions/review/adegan-1-v3.mp4`), bersama suara baru. Di v3 baju masih sobek saat lengan diangkat dan tangan masih masuk ke gulungan kain; keduanya dirombak di v4 (`adegan-1-v4.mp4`).

**Tempat kerja:** salinan bersih di folder sementara; cadangannya di `assets/build/missions/wip-2026-12-27.tar.gz` (tidak masuk git). Isi `src/` dan `tests/` di situ yang nanti digabung; `tools/` cuma alat uji dan perekam.

| Bagian | Keadaan |
|---|---|
| Aturan balapan, kejar, drift, muatan, pintu (`track.ts`, `run.ts`) | Tertulis, tes lolos. Belum ada tampilan dan belum dimainkan |
| Gerakan badan, tangan, jari (`acting.ts`, `hands.ts`, `gesture.ts`, `Puppet.tsx`) | Tertulis, tes lolos, dilihat di browser desktop |
| Suara dialog (`voice.ts`) | Tertulis. Di video review suaranya dibuat terpisah dari suara Windows yang sama; suara langsung di browser belum didengar |
| Pemutar adegan, lampu, kain penutup, mobil (`stage.ts`, `FilmPlayer.tsx`, `vehicles.tsx`, `cover.ts`) | Tertulis. Adegan 1 sudah direkam, tujuh lainnya belum dilihat |
| Jalan sepi selama adegan (`street.ts`) | Tertulis, belum diuji khusus |
| `Panel.tsx`, `figures.tsx`, `tests/missions-film.test.ts` | Masih bentuk lama, belum disesuaikan |
| Babak permainan, HP, FPS, rangkaian penuh | Belum |

**Keputusan:** NPC adegan memakai tulang tangan sendiri (satu pergelangan dan dua sendi per jari), karena figur kota kaku dari lengan bawah sampai ujung jari. Suara dari berkas audio buatan Kokoro (rencana; sekarang kodenya masih memakai suara perangkat), tanpa layanan luar.
**Kain mobil:** digulung dari buntut ke hidung sesuai permintaan pemilik, tangan bergantian (`cover.ts`: `rollAt`, `graspAt`). Rujukan: [YourMechanic](https://www.yourmechanic.com/article/how-to-cover-your-car-by-mark-vallet) (sisi dilipat ke atap dulu, lalu per bagian) dan [Carcover.com](https://www.carcover.com/car-cover-installation-guide) (digulung, tapi dari depan ke belakang), dibaca 27 Des 2026. Selama adegan, kain dan dongkrak bawaan model bengkel disembunyikan.
**Suara:** pemilik mengizinkan unduhan Kokoro-82M pada 27 Des 2026 ([bobot Apache-2.0](https://huggingface.co/hexgrad/Kokoro-82M)). Program itu cuma jalan di PC ini; yang masuk game hanya berkas audio, jadi pustaka fonem espeak-ng (GPLv3) tidak ikut. Contoh adegan 1: Pak Darmo `bm_george`, Galang `am_fenrir`, Raka `am_puck`. Belum dipasang di game, dan 19 baris lain menunggu pendapat pemilik.
**Mengangkat pintu:** pintu di layar dulu bergerak dengan jamnya sendiri; sekarang ikut hitungan adegan (`Doors` di `FilmPlayer.tsx`). Satu tangan memegang gagang besi dan satu menahan bibir bawah, lalu di dada keduanya ganti pegangan dan mendorong dengan telapak. Tes memastikan jari tidak masuk ke daun pintu lebih dari 8 mm. Rujukan: [Public Storage](https://help.publicstorage.com/facility-and-unit-access/doors-and-locks/roll-up-doors) (tangan selebar bahu, lutut ditekuk, tangan pindah ke bawah tiap dorongan) dan [University of Waterloo](https://uwaterloo.ca/centre-of-research-expertise-for-the-prevention-of-musculoskeletal-disorders/node/282) (gagang di lantai saat tertutup, 200 cm saat terbuka), hasil pencarian 27 Des 2026. Bentuk genggaman jari tidak dijelaskan sumber mana pun; itu tafsiran sendiri.
**Baju:** model badan dan baju dibuat sesi game (`scripts/blender/students.py`, `worn.py`). Di model itu badan baju dan dua lengannya satu kantong untuk tangan yang menggantung, tanpa sisi dalam lengan, jadi sobek saat lengan diangkat. `films/sleeves.ts` memotong lengan dari badan dan menutup kedua sisinya saat adegan dimuat. File model tidak diubah, jadi figur di jalan masih punya masalah yang sama. Tes: `tests/missions-sleeves.test.ts`.
**Tangan di kain:** telapak dan tiap jari dihitung sampai menyentuh permukaan kain dengan lipatannya (`clearOf` di `cover.ts`, `Contact` di `hands.ts`). Batas di tes: 95% waktu tangan memegang, jari masuk kurang dari 8 mm; paling dalam 18 mm saat memegang dan 20 mm saat pindah lewat udara; jarak antarlengan lebih dari 8 cm; lengan tidak masuk ke muka. Sesudah kamera pindah, tokoh langsung dalam posisinya (`move` di `stage.ts`), jadi tangan tidak lagi naik menembus kain. Tinggi mobil di tes itu perkiraan; di game dihitung dari model mobil.
**Peta baru (sesi game, 27 Des sore):** titik antar Jl. Jaksa Agung Suprapto dipindah ke (-385.1, 415.1), 1,34 m dari jalan. Rute balapan dan kejaran lolos 16 dari 16 tes di peta itu, belum dimainkan di browser. Yang mepet jalan: (111.6, -311.4) 1,05 m, stasiun 1,07 m, Kawi 1,10 m.
**Pemain:** di adegan digambar oleh `PlayerPuppet`, dengan tangan dan jari seperti tokoh lain.
**Mulut:** model tidak punya tulang mulut, jadi `films/mouth.ts` memotong garis bibir di wajah saat adegan dimuat, menggerakkan rahang lewat shader, dan menambah gigi, lidah, serta rongga gelap. File model tidak diubah. `films/lips.ts` memilih bentuk bibir dari huruf: A lebar, I melebar, U monyong, E setengah, O bulat, dan m/b/p menutup. Kalau ada kurva keras suara (`saying.loud`, 60 nilai per detik), bibir ikut suara dan menutup saat jeda; tanpa itu dipakai perkiraan waktu kata. Tes: `tests/missions-mouth.test.ts`.
**Kepala:** `films/head.ts`. Kepala tetap ke arah pandang walau dada bergerak, menoleh lebih dulu baru badan, sedikit menunduk saat menoleh, mengangguk/miring/menoleh kecil pada kata yang ditekan, dan pendengar mengangguk sesekali. Leher menekuk dari pangkal. Tes: `tests/missions-head.test.ts`.
**Orang lewat:** `keepClear` di `street.ts` menyingkirkan pejalan kaki dan gerobak dari sekitar kamera saat layar gelap, saat ganti potongan, atau di belakang kamera; yang mendekat di depan kamera putar balik. Tes: `tests/missions-street.test.ts`.
**Kamera adegan 1:** ditambah tiga potongan dekat supaya wajah Pak Darmo, Galang, dan Raka terlihat saat bicara.
**Keterbatasan:** orang dari kejadian khusus (pengamen dan sejenisnya) masih bisa ada di area adegan. Kelopak mata belum berkedip dan bola mata tidak bergerak sendiri. Memotong lengan sekitar 0,2 detik dan mulut sekitar 0,03 detik per tokoh di PC ini (total sekitar 1 detik saat layar gelap); beban saat adegan dimulai belum diukur di HP dan Intel UHD.
**Langkah berikut:** masukan pemilik atas video adegan 1 v5 dan suaranya, lalu tujuh adegan lain, babak permainan, uji browser, dan penggabungan.

## Kenapa sekarang kurang seru
Dicek dari kode commit `2c99372`. Adegan 1, 2, 3, dan 5 dilihat di browser (1280x720, sore). Adegan 4, 6a, dan 6b, serta rangkaian misi penuh, belum dimainkan.

| Temuan | Bukti |
|---|---|
| Tiga suku cadang intinya sama: datang, baca, pilih jawaban, ambil. Semua jawaban berakhir sama | `SPARE_PARTS` di `quests.ts` |
| Sekitar 9 km (garis lurus) perjalanan, hampir tanpa kejadian di jalan | Dihitung dari titik misi |
| Test drive cuma lewat lima lingkaran, tanpa lawan. Tidak bisa kalah | `gradeTestDrive` di `engine.ts` |
| Tidak ada taruhan: tidak ada lawan, batas waktu, atau yang hilang kalau gagal | Seluruh alur |
| Adegan isinya orang berdiri di depan rolling door sambil bicara ke kamera | Screenshot adegan 1, 2, 3, 5 |
| Mobil proyek, inti ceritanya, tidak muncul di adegan yang dilihat | Screenshot adegan 1, 2, 3, 5 |

## Hasil riset dan pemakaiannya
[F] tertulis di sumber yang dibaca. [R] hanya dari ringkasan hasil pencarian, halamannya tidak terbaca. [A] kesimpulan kami.

| Temuan | Dipakai untuk |
|---|---|
| [F] Pilihan harus punya taruhan, dan akibatnya boleh datang belakangan asal terlihat pemain. Rangkuman yang diulang tokoh lain dibuang ([Game Developer, 22 Mar 2023](https://gamedeveloper.com/gdc2023/10-key-takeaways-from-the-quest-design-of-cyberpunk-2077-and-the-witcher-3), dari ceramah GDC Paweł Sasko) | Orang yang dibantu muncul lagi di malam balapan dan memberi keuntungan nyata |
| [F] Kurangi urutan "A dulu baru B". Satu tujuan sederhana dengan banyak cara ([James Hague, 6 Apr 2010](https://www.gamedeveloper.com/design/embracing-the-chaos-freedom-as-the-cornerstone-for-open-world-mission-design)) | Tiga suku cadang bebas urutan, rute kejaran bebas |
| [F] Lawan yang selalu menempel terasa curang. Game Pure memberi tiap lawan titik sasaran di depan atau belakang pemain, membatasi penyesuaian, dan menghapus bantuannya di 20% akhir ([Eduardo Jimenez, 3 Feb 2009](https://gamedeveloper.com/design/the-pure-advantage-advanced-racing-game-ai)) | Cara Galang balapan |
| [R] Crazy Taxi memberi hadiah untuk nyaris menyerempet dan sisa waktu, bukan hukuman ([Wikipedia](https://en.wikipedia.org/wiki/Crazy_Taxi), [Automaton](https://automaton-media.com/en/interviews/what-are-the-indispensable-elements-crazy-taxi-world-tour-inherits-developers-talk-about-the-importance-of-music-balancing-freedom-map-design/)) | Antar barang |
| [R] Misi membuntuti sering disebut merusak tempo ([WhatCulture](https://whatculture.com/gaming/10-lazy-mission-types-every-gamer-hates?page=5)) | Tidak ada misi membuntuti diam-diam. Kurir dikejar terang-terangan |
| [F] Adegan sebaiknya sesudah tujuan pemain tercapai, dan bisa dilewati ([Martin Herink, 1 Jul 2008](https://www.gamedeveloper.com/game-platforms/opinion-the-problem-of-the-cutscene)) | Adegan jadi hadiah, bukan pembuka panjang |
| [F] Satu pembicara per gambar, hindari close-up wajah yang lemah, buang adegan jalan dari A ke B ([Adam Schnitzer, 6 Mar 2003](https://gamedeveloper.com/art/how-to-build-a-better-cutscene)) | Gaya kamera |
| [F] Februari 2026 warga membubarkan balap liar di Jl. Soekarno-Hatta, Malang ([Metro TV, 21 Feb 2026](https://www.metrotvnews.com/read/kqYCdo6Z-viral-balap-liar-di-suhat-malang-dibubarkan-warga-motor-dibuang-ke-sungai)) | Puncak cerita bukan balap liar |
| [F] Polresta Malang Kota mendukung road race resmi di Jl. Kertanegara sebagai jalan keluar ([Jatim TIMES, 1 Jun 2026](https://jatimtimes.com/amp/baca/3331344661/20260601/164100/privacy)). Artikel tidak menyebut apakah jalannya ditutup | Balapan jadi acara warga yang berizin |
| [F] Sekitar 500 motor antik berangkat dari Balai Kota Malang ([TIMES Indonesia, 15 Mei 2026](https://timesindonesia.co.id/peristiwa-daerah/590365/heritage-kota-malang-jadi-daya-tarik-ratusan-motor-antik-mancanegara-mengaspal)) | Konvoi penutup |
| [F] Boso walikan membalik kata: `oskab` bakso, `nakam` makan, `ladub` berangkat, `ebes` bapak ([detikJatim, 27 Mar 2022](https://www.detik.com/jatim/budaya/d-6003379/yuk-sam-belajar-boso-walikan-khas-malang)). Asal-usulnya berbeda antar sumber | Teka-teki pendek di babak kopi, tanpa klaim sejarah |

Tidak terbaca: isi ceramah GDC "360 Approach" (khusus anggota) dan isi wawancara Automaton.

## Yang tetap
Bengkel Roda Teduh, Pak Darmo, Raka, tiga suku cadang, kopi tanpa wajib belanja, test drive, tiga arah bengkel, dan kota yang berubah.

## Alur baru
Tujuan yang jelas sejak awal: **bengkel harus siap untuk Malam Roda Teduh**, balapan warga yang berizin di jalan yang ditutup. **Galang**, jagoan jalanan, yakin bengkel tua ini tidak akan sanggup. Ini menarik maju "Rival yang Bisa Jadi Partner" dari konsep pemilik.

| Babak | Yang dimainkan | Bisa gagal? |
|---|---|---|
| 1. Pintu macet | Angkat rolling door bareng Pak Darmo dengan tombol sesuai irama. Di dalam ada coupe tertutup terpal. Galang lewat dan meremehkan | Tidak |
| 2a. Manifold | **Kejar kurir** yang salah membawa kotak Mbak Sari. Rute bebas | Lolos, ulang dari dekat |
| 2b. Coilover | **Tantangan drift** dari Budi: skor sebelum waktu habis | Ya, langsung ulang |
| 2c. Kabel | **Antar barang rapuh** Tante Lilis: waktu, benturan, dan bonus nyaris menyerempet | Ya, langsung ulang |
| 3. Kopi | Pesanan Kedai Mampir, atau termos Bu Ratna dengan meter tumpah dan satu teka-teki boso walikan | Tidak |
| 4. Malam Roda Teduh | **Balapan lawan Galang**: hitung mundur, posisi, jarak, finis | Ya, ulang tanpa batas |
| 5. Arah bengkel | Pilih balap, restorasi, atau harian. Galang minta mobilnya dirawat di sini | Tidak |
| 6. Konvoi | Pimpin konvoi semua orang yang dibantu, dari bengkel lewat Kayutangan ke Kedai Mampir | Tidak |

**Akibat yang terlihat:** hasil bagus di babak 2 terbawa ke balapan.
- Mbak Sari memberi start lebih awal dua detik.
- Budi membuka jalan pintas.
- Tante Lilis memasang lampu penunjuk di tikungan.

Tanpa ketiganya balapan tetap bisa dimenangkan. Kalah pun memberi satu keuntungan di percobaan berikutnya.

Sampingan: antar barang memakai waktu dan bonus dari 2c. Foto landmark tetap.

## Animasi baru
- Aksi dulu, bicara belakangan: 6 sampai 12 detik, paling banyak dua kalimat. Angka ini pilihan kami, bukan dari sumber.
- Benda ikut bergerak: rolling door, terpal, mobil, kap, kotak, dan kunci pas.
- Kamera rendah dan mengikuti gerakan. Wajah yang bicara terlihat dari depan atau tiga perempat (bibir bergerak sejak 27 Des).
- Warga misi punya kegiatan sendiri, dan barang yang diserahkan terlihat di tangan.

| Adegan | Isi |
|---|---|
| 1 | Pintu terangkat, terpal ditarik, lampu mobil Galang menyorot dari belakang |
| 2 | Potongan cepat tiap suku cadang dipasang, satu setiap kali pemain kembali |
| 3 | Garis start malam hari: warga di pinggir jalan, dua mobil berdampingan, tangan Raka turun |
| 4 | Finis, beda untuk menang dan kalah |
| 5 | Lampu dan neon menyala, mobil proyek keluar dari bengkel |

## Teknis
- Hanya file misi: `src/missions/**`, `public/missions/**`, `tests/missions*`, `scripts/blender/missions*`, `scripts/missions-*`, `assets/build/missions/**`, dan `docs/missions*`. Agent game sedang mengubah `src/game/`, jadi uji di salinan terpisah dan gabungkan hanya file misi. Tanpa `git checkout`, `reset`, atau `stash` di folder utama.
- Lawan, kurir, dan pembatas jalan masuk `live.placed`, yang sudah dibaca fisika mobil dan motor.
- Skor drift membaca `live.car.slide` dan `live.car.scrub`.
- Adegan hanya bisa mulai saat pemain jalan kaki (`film.ts`), jadi adegan start diputar sebelum pemain masuk mobil.
- NFT memori: nomor 0 sampai 18 tetap, tidak ada nomor baru. Nomor 5 berarti "balapan penentu dimenangkan", dikirim hanya saat menang. Sudah dicocokkan dengan agent landing.
- `src/missions/index.ts`: ekspor yang ada tetap. Progres lokal tetap lewat `accountSlot("mampir.missions")`.
- Performa: tanpa lampu baru, tanpa bayangan tambahan, dan tanpa material yang dibuat ulang tiap frame.
- Port 4173, 4174, dan `dist/` tidak disentuh. Tanpa unduhan aset, tanpa pustaka baru, tanpa perubahan pembayaran.

## Risiko
| Risiko | Penanganan |
|---|---|
| Waktu mepet, isinya banyak | Ikuti urutan di bawah. Yang belum lulus tidak dipasang |
| Lalu lintas masuk jalur balap | Belum dipastikan bisa dikosongkan dari file misi. Diuji paling awal. Cadangannya, balapan berjalan dengan lalu lintas |
| Lawan tersangkut | Lawan punya jalur sendiri, dites untuk seluruh rute |
| FPS turun | Paling banyak tiga kendaraan misi sekaligus, diukur sebelum dan sesudah |

## Urutan
1. **Wajib:** mesin kejar, drift, dan balapan beserta tesnya. Lalu babak 4, 2a, 2b, dan 2c.
2. **Wajib:** adegan 1, 3, dan 5, serta babak 1 dan 5.
3. **Kalau sempat:** konvoi, teka-teki walikan, meter tumpah, adegan 2 dan 4.
4. **Selalu:** cek di browser desktop dan HP landscape, siang dan malam, menang dan kalah, simpanan lama, dan FPS.

## Tidak diambil
| Ide | Alasan |
|---|---|
| Balap liar dan kejar-kejaran dengan polisi | Masalah nyata di Malang, dan menjauh dari belanja barang asli |
| Membuntuti diam-diam | Sering dikeluhkan pemain |
| Bantengan dan sound horeg | Butuh model, animasi, dan suara baru |
