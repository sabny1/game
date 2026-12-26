# Panduan bangunan realistis

Untuk semua agent yang membuat bangunan atau benda 3D di Mampir. Isinya dirangkum dari permintaan dan koreksi pemilik project selama kota ini dibuat. Contoh jadinya: `scripts/blender/workshop.py` (bengkel), `scripts/blender/gajahmada.py` (kantor dan toko), `scripts/blender/kampung.py` (rumah gang).

## Yang diminta pemilik project
- **Mirip Malang yang asli.** Bentuk, cat, trotoar, dan suasananya harus dikenali orang Malang. Kalau ada foto acuannya, hasilnya harus sama dengan foto itu.
- **Realistis seperti foto**, bukan mainan. Benda kotak polos dan tabung polos selalu ditolak.
- **Gedung rendah.** Kebanyakan satu atau dua lantai.
- **Nama toko karangan**, nama jalan dan tempat umum asli. Tanpa merek nyata.
- **Tidak ada mobil parkir di jalan** dan tidak ada macet yang dibuat-buat.
- Bentuk buatan sendiri. Jangan meniru aset game lain.

## Aturan nomor satu: pakai yang sudah ada
Cari dulu sebelum membuat apa pun. Versi baru yang lebih kasar dari yang sudah ada akan dikembalikan.

| Butuh | Ambil dari |
|---|---|
| Tanaman, semak, pagar hidup | `useBushes()` dan `leafMaterial("leaves")` di `src/game/foliage.ts`: tuft, croton, shrub, bush, hedge |
| Pohon | `useTrees()` di file yang sama |
| Pot, kursi plastik, jemuran, pagar besi, roster, nako, seng | `scripts/blender/kampung.py` |
| Kursi, meja, tanaman dalam ruangan, pintu, kusen | `scripts/blender/rooms.py` |
| Dinding rumah, jendela, atap genteng | `scripts/blender/housekit.py`, `solid.py` |
| Noda, AC, pipa, benda di atap | `scripts/blender/worn.py` |
| Atap seng gelombang | `sheets()` di `workshop.py`, `sheet()` di `gajahmada.py` |
| Mobil dan motor | `public/models/vehicles.glb`, lewat `src/game/` |
| Orang | `public/models/townsfolk.glb`, `cast.glb`. Jangan pernah membuat orang dari kotak |
| Bahan dinding, beton, logam | `surface()` di `src/game/materials.ts`, `painted()` dan kawan-kawan di `src/game/rooms.ts` |
| Cahaya ruangan | `createRooms()` di `src/game/rooms.ts` |

File di `src/game/` dan `scripts/blender/` yang bukan `missions*` hanya dibaca dan dipakai, tidak diubah.

## Urutan kerja
1. **Lihat dulu.** Buka foto acuan, lalu jalan kaki di game ke bangunan sekitar lokasi. Tulis 10 ciri yang terlihat: jumlah lantai, bentuk atap, warna, bukaan, bagian yang rusak.
2. **Tentukan ceritanya.** Tahun berapa dibangun, siapa pemiliknya, apa yang pernah ditambal. Semua noda dan perbaikan harus punya sebab.
3. **Ukuran asli.** Pintu 2,05 sampai 2,2 m, plafon 2,8 sampai 3,6 m, ambang jendela 0,9 sampai 1 m, anak tangga 17 sampai 18 cm, tebal dinding 15 cm. Orang 1,55 sampai 1,8 m.
4. **Bentuk besar** (siluet), cocokkan dengan foto. Jangan lanjut kalau siluetnya belum benar.
5. **Kedalaman.** Lihat bagian di bawah.
6. **Benda kecil**, lalu **bahan dan noda**, lalu **lampu malam**.
7. **Periksa di dalam game** dari tinggi mata orang, siang dan malam. Render Blender hanya untuk mengecek bentuk.

## Yang membedakan gedung sungguhan dan kotak
**Kedalaman.** Dinding datar terlihat palsu dari sudut mana pun.
- Kaca dan pintu mundur 8 sampai 15 cm dari muka dinding.
- Ada tiang pilaster, lis, ambang jendela, dan plin yang menonjol 3 sampai 10 cm.
- Atap punya tebal dan menjorok 40 sampai 80 cm. Puncak dinding ditutup lis penahan air.
- Tepi tidak setajam pisau: beri bevel 3 sampai 14 mm supaya menangkap cahaya.

**Bentuk benda yang benar.**
- Seng punya gelombang sungguhan (jarak 7,6 cm, dalam sekitar 2 cm), lembarnya bertumpuk dan tidak rata.
- Rolling door terbuat dari bilah, punya rel, gulungan, gembok, dan pegangan.
- Roster dan nako dibuat bilah demi bilah, bukan gambar.
- Ban punya alur dan dinding samping. Drum punya dua gelang. Mesin punya puli, sabuk, dan pipa.
- Perkakas dikenali dari siluetnya. Kunci pas makin kecil berurutan, tidak semua sama.

**Ketidakteraturan yang masuk akal.** Dua lembar seng berkarat, bukan semua. Satu tutup selokan miring satu derajat. Benda bersandar, bertumpuk, dan bergeser dari garis. Jangan mengulang benda dengan jarak yang sama persis.

**Jejak pemakaian yang ada sebabnya.**

| Noda | Tempatnya |
|---|---|
| Garis air hitam | Di bawah lis, ujung ambang jendela, dan talang bocor |
| Cat pudar | Bagian yang kena matahari |
| Tanah dan lumut | 30 sampai 50 cm paling bawah dinding luar |
| Karat | Sambungan, paku, dan ujung bawah besi |
| Minyak | Di bawah lift, di depan meja kerja, jalur roda |
| Tangan kotor | Sekitar gagang pintu dan sakelar |

**Sambungan dengan kota.** Kabel dari tiang, meteran, pipa air hujan, toren di menara, pompa, selokan bertutup, landaian ke trotoar. Tanpa ini bangunan terlihat ditempel.

## Warna dan bahan
- Cat Malang yang menua: krem `#ecd59a`, abu hangat `#cfcbc0`, hijau `#8fb0a0`, biru muda. Jangan putih bersih, jangan warna jenuh di bidang luas.
- Bagian bawah dinding sering dicat gelap setinggi 0,9 m.
- Warna jenuh hanya untuk benda kecil: tabung, lemari perkakas, kursi plastik.
- Tidak ada satu pun bidang lebih besar dari 1 m² yang warnanya rata. Pakai tekstur kita dengan butir, bercak besar, dan garis air.
- Kekasaran beda-beda: plester 0,9, besi cat 0,35 sampai 0,5, lantai berminyak 0,3 sampai 0,5, kaca 0,05.

## Malam
- Malam di kota kita terbaca jelas, tidak hitam. Sumbernya lampu jalan, lampu ruangan, dan neon kecil.
- Lampu panjang ruangan putih agak hangat. Neon hanya menerangi 1 sampai 2 m di sekitarnya, tidak mewarnai seluruh dinding.
- Bagian dalam lebih terang dari luar.

## Yang selalu ditolak
Mobil dari dua kotak. Orang dari tabung. Tanaman dari tabung hijau. Dinding satu warna. Tulisan yang melayang rapi seperti hasil ketikan. Lampu yang membakar seluruh dinding. Halaman bersih tanpa bekas pakai. Benda yang menembus benda lain.

## Batas supaya tetap ringan
- Satu bangunan yang bisa dimasuki: maksimal 60 ribu segitiga di dekatnya, file maksimal 3 MB. Isi ruangan disembunyikan kalau pemain lebih dari 60 m.
- Bahan yang sama digabung. Benda yang sama banyak memakai InstancedMesh.
- Detail di bawah 1 cm tidak perlu dibuat, kecuali tepat di depan mata.

## Sebelum bilang selesai
- [ ] Sudah dibandingkan berdampingan dengan foto acuan atau bangunan di sebelahnya.
- [ ] Dilihat di game dari 2 m, 10 m, dan 40 m, siang dan malam.
- [ ] Tidak ada bidang besar yang polos, tidak ada benda dari kotak atau tabung polos.
- [ ] Semua tanaman, kendaraan, dan orang memakai aset kota.
- [ ] Tidak ada yang melayang, tenggelam, berkedip, atau saling menembus.
- [ ] Pemain bisa lewat pintunya dan tidak menembus dinding.
- [ ] Jumlah segitiga dan ukuran file dicatat.
- [ ] Gambar dari game dikirim ke pemilik project. Arah visual diputuskan olehnya.
