# Rombak misi dan animasi: rencana versi 2

Status: **DISETUJUI pemilik 27 Des 2026, sedang dibangun.** Belum digabung ke `src/missions`; lihat checkpoint di bawah.
Batas waktu: fitur dibekukan 28 Des 20.00 WIB.

## Checkpoint 28 Des 2026, 18.15 WIB: The Night Job

Tiga misi sesudah Pak Darmo diganti cerita dan caranya, disetujui pemilik 28 Des. **Belum di-commit.**

**Cerita.** Mesin mobil Pak Darmo diambil Bos Rudi, rentenir yang mengatur balap malam, untuk utang yang sudah lunas. Besok mesin itu masuk mobil Galang. Pemain punya satu malam untuk mengambilnya kembali.

| Bagian | Adegan | Yang dimainkan |
|---|---|---|
| Rencana | `night-0-plan`, bengkel | |
| 1. Mbak Sari, stasiun lama | `night-1-spy`, lalu `night-1-key` | Kejar kurir yang bawa kunci |
| 2. Budi, Jl. Merdeka Utara | `night-2-decoy`, lalu `night-2-galang` | Drift 60 detik supaya penjaga pergi |
| 3. Tante Lilis, gudang pintu biru | `night-3-dark`, lalu `night-3-mercy` | Lampu kota mati, bawa mesin pulang 1,4 km lewat Kayutangan sambil dikejar Galang |
| Balapan | `scene-3-startline`, `scene-3-finish` | Tetap. Rudi mempertaruhkan bengkel, nomor mesin membuktikan pemiliknya |

- Urutannya sekarang tetap: Sari, Budi, Lilis (`nextPart` di `quests.ts`). Nama bagian di simpanan, bit NFT, bonus balapan, dan hadiah OJIR **tidak berubah**. "Papers" di cerita hanya kertas, bukan NFT.
- Adegannya data di `films/night.ts`. Mesin, kotak listrik, pintu gulung, senter, dan peta di `films/props.tsx`, modelnya `public/models/night.glb` dari `scripts/blender/night.py` (karya sendiri).
- Mati lampu: `setPower` di `src/game/light.ts`. Lampu jalan, jendela, dan neon padam bergantian. Kendaraan dan senter ikut `onNight`, jadi tetap menyala.
- Malam ditahan dari rencana sampai mesin pulang, hanya untuk pemain itu. Sesudahnya kembali ke jam kota.
- Selama misi dan adegan, pemain lain disembunyikan di layar pemain itu saja (`live.alone`, diatur `stepPlay`). HP memakai jam kota untuk balapan malam (`townHour`).
- Rute pulang lewat Jl. Semeru, karena rute terpendek masuk gang selebar 2 meter.
- Bos Rudi, kurir, dan dua penjaga memakai model warga yang sudah ada.

**Sudah dicek.** Semua tes, `tsc`, dan build produksi. Dimainkan di browser dengan supir otomatis: rencana sampai kunci dan penjaga dalam satu jalan, lalu kabur sampai mesin di rumah dalam jalan kedua. Adegan dilihat lewat gambar diam di 960x540, dan tiga adegan malam juga di 844x390 mode sentuh.
**Belum dicek.** Suara belum didengarkan orang, drift di browser dimenangkan dengan mengisi skor, dan belum dimainkan orang dari awal sampai akhir atau di HP asli.

## Checkpoint 27 Des 2026, malam: misi baru sudah di folder utama

Misi baru sudah di-commit dan di-push (`10dbdd4`). Rumah yang menembus bengkel dan dua lampu adegan diperbaiki di `77f37af`.

**28 Des 2026, belum di-commit:**
- Kejar kurir: dulu titik di peta tertinggal sampai 59 m di belakang kurir, jadi pemain sampai di titik dan tidak menemukan siapa-siapa. Sekarang titiknya ikut kurir (paling jauh sekitar 8 m). Kurir menunggu sampai pemain berkendaraan tinggal 24 m di belakangnya, melambat kalau pemain jauh, dan makin lelah, jadi 29 km/jam pun cukup untuk menangkapnya. Selama dikejar tidak ada perbaikan jalan (`live.clear`), karena bisa menutupi kurir. Kode peta tidak diubah.
- Misi hanya menurunkan `live.duty` dan `live.clear` yang dinaikkannya sendiri, supaya balapan antar pemain tidak terganggu.
- Reset misi menghentikan misi yang sedang berjalan.
- Balapan lawan Galang dengan mobil tuning mentok, disimulasikan dengan supir otomatis tanpa bantuan misi: batas menang turun sedikit saja, dari gaya nyetir 74% ke 70% dari batas tikungan. Supir pelan (66% ke bawah) tetap kalah. Tidak ada yang perlu diubah di misi.

### Alur yang bisa dimainkan
| Babak | Yang dimainkan | Berhasil jika | Bonus untuk balapan |
|---|---|---|---|
| 1. Pintu macet | Tarik pas lingkaran menutup (G atau tombol Pull) | 5 tarikan pas | |
| 2a. Mbak Sari | Kejar kurir motor yang salah bawa kotak | Terus menempel sampai penuh | Mulai 2 detik lebih dulu kalau di bawah 75 detik |
| 2b. Budi | Drift 60 detik, hanya dengan mobil | 3000 poin | Jalan pintas Jl. Arjuno kalau 4500 poin |
| 2c. Tante Lilis | Antar kabel yang gampang rusak, melawan waktu | Sampai di halaman bengkel | Lampu di tikungan kalau kabel masih 70% |
| 3. Kopi | Pesan di Kedai Mampir atau bantu Bu Ratna, tanpa wajib belanja | | |
| 4. Malam Roda Teduh | Balapan satu putaran lawan Galang, sekitar 1,9 km | Finis duluan. Boleh diulang terus, dan makin mudah tiap kalah | |
| 5. Pilih arah bengkel | Tiga pilihan, lalu pembukaan malam | | |
| Sampingan | Antar pesanan dengan waktu, foto sembilan tempat | | |

### Letak kode
- `src/missions/run.ts` dan `track.ts`: aturan dan jalur, tanpa React.
- `src/missions/play.ts`: misi yang sedang dimainkan. Tidak ada yang disimpan dari sini.
- `RunWorld.tsx` dan `RunHud.tsx`: lawan, kurir, panah, palang, papan skor, dan kartu hasil.
- `films/`: adegan. Semua dialog bersuara (`public/missions/voices`).
- Lokasi ikut `SITE` di `src/workshop/place.ts`. Jarak ke jalan (`STREET`) dihitung sendiri.
- Garis start di depan bengkel, garis finis (`FINISH`) di ujung Jl. Kawi.

### Sudah dicek
- `tsc` bersih dan semua tes misi lulus, termasuk `missions-play.test.ts` yang memainkan tiap misi dengan fisika mobil asli.
- Di browser, dengan supir otomatis: pintu, kejar kurir, kabel, satu putaran balapan penuh, menang, kalah, kopi, pilih arah, dan antar pesanan.
- Drift di browser hanya dilihat sebentar. Menangnya dibuktikan lewat tes.
- Semua adegan dilihat lewat gambar diam. Adegan bengkel dilihat di lokasi baru.
- Ukuran HP mendatar 844x390 dengan mode sentuh, hanya emulasi.
- Suara: di adegan 1, suara pintu dan tiga kalimat pertama terdengar di game setelah klik asli. Suara di adegan lain belum didengarkan ulang di folder utama.
- Waktu per gambar di Intel UHD (headless Edge, malam, titik tengah / 1% terburuk): 17,2 / 41,1 ms tanpa balapan dan 18,0 / 43,9 ms saat balapan. Di kartu RTX saat balapan: 11,6 / 31,0 ms.
- Tes lain di repo: dijalankan pukul 21.52 WIB, empat tes peta kota gagal (`furniture`, `movement` dua, `places`). Diulang sekitar 22.20 WIB setelah peta diperbarui agent game, ketiga file itu lulus.

### Belum dicek
- HP asli, dan dimainkan orang dari awal sampai akhir tanpa bantuan skrip.

### Tambahan dari agent game, sudah dicek
- `live.clear`: galian yang sudah berdiri hilang saat balapan mulai, dan tidak ada yang muncul selama satu lap (788 kali cek). Setelah menyerah, sakelarnya mati lagi.
- Tiang lampu baru (`YARD_LAMP`) tidak menghalangi kamera atau orang di adegan mana pun.
- Lampu adegan sekarang langsung di tempatnya tiap ganti gambar. Sebelumnya wajah gelap satu sampai dua detik di awal adegan.

### Rumah yang menembus bengkel (dilaporkan pemilik, sudah dibuang)
- Gedung peta di belakang masuk sekitar 5 m ke dalam hall. `cutsInto` sekarang juga mengecek `WORKSHOP_PLOT`, dan pemilik memutuskan rumahnya dihapus.
- Dicek di browser dari depan, belakang, dan di semua adegan bengkel. Di belakang bengkel sekarang tanah kosong berumput.
- Video preview: `assets/build/missions/review/preview-misi-2.mp4` (tidak masuk git).

### Cadangan (tidak masuk git)
- `assets/build/missions/old-missions-before-merge-2026-12-27.tar.gz`: misi lama, termasuk animasi GLB yang sudah dihapus.
- `assets/build/missions/voice-tools.tar.gz`: skrip pembuat suara.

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
