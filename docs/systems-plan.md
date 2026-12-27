# Rencana: cuaca, kendaraan, kondisi tubuh, keringat, animasi

Status: **menunggu persetujuan pemilik** (27 Des 2026). Belum ada kode dari rencana ini.
Batas: fitur dibekukan 28 Des 20.00 WIB, batas resmi submit 30 Des 03.00 WIB.

## Yang sudah ada (dibaca dari kode, 27 Des 2026)

| Bagian brief | Sudah ada | Belum ada |
|---|---|---|
| 1. Rendering | Pantulan jalan basah di layar, bayangan sudut (AO), bloom (`Finish.tsx`). Foto keliling jalan untuk pantulan kaca (`StreetMirror.tsx`). Cahaya lampu dipanggang. Empat tingkat kualitas yang naik turun sendiri (`pace.ts`) | Pilihan Low, Medium, High, Ultra di menu |
| 2. Cuaca dan air | Hujan 0 sampai 2 kali seminggu waktu game, jalan basah lalu kering pelan (`weather.ts`), daun bergoyang (`foliage.ts`), riak sungai dan kolam (`water.ts`) | Mendung, gerimis, badai, suhu, angin yang ikut cuaca, warna air yang berbeda |
| 3. Kendaraan | Mobil: slip ban per poros, rem tangan, body roll, angguk saat gas dan rem (`car.ts`). Motor: lebih sederhana (`ride.ts`) | Hujan belum mengurangi grip. Setelan per kendaraan, perpindahan bobot ke grip, bensin, baterai, SPBU |
| 4. Kondisi tubuh | Tidak ada | Semuanya |
| 5. Keringat | Tidak ada | Semuanya |
| 6. Animasi | 14 keadaan gerak, langkah mengikuti jarak supaya kaki tidak meluncur, kaki menyesuaikan tinggi tanah, condong saat belok dan ngebut, naik turun kendaraan, duduk (`motion.ts`, `clips.ts`, `body.ts`, `stage.ts`) | Lelah, cedera, mabuk, bawa barang, tanjakan, licin, menyapa, menari. Putar balik masih `standIn` |

## Batas yang nyata

- **Ray tracing hardware tidak bisa dipakai di game ini.** Game berjalan di browser lewat WebGL, yang tidak punya fungsi ray tracing. Untuk WebGPU, pencarian 27 Des 2026 juga tidak menemukan ekstensi resmi; yang ada percobaan tidak resmi seperti [WebRTX](https://github.com/codedhead/webrtx), yang menghitung di compute shader. Halaman spesifikasi terbaru belum dibaca langsung.
- SSR dan SSGI bawaan Three.js di versi terpasang (0.188) hanya ada sebagai node di `tsl/display` (dicek di `node_modules`). [Pelacakan resminya](https://github.com/mrdoob/three.js/issues/29295) mencatatnya untuk `WebGPURenderer`. Pindah renderer berarti menulis ulang hampir semua material kota, jadi tidak diusulkan sebelum submit.
- Tidak ada motion capture di proyek. Semua gerakan ditulis tangan, jadi dipakai state machine dan pencampuran pose, bukan motion matching.
- Malang tidak punya laut, kanal, atau rawa. Yang dibedakan: sungai, kolam, dan genangan.
- Beban di HP sudah berat. Setiap efek baru harus bisa mati, dan FPS diukur sebelum dan sesudah.

## Urutan yang diusulkan

| Tahap | Isi | File utama |
|---|---|---|
| 1. Cuaca dan jalan licin | Cerah, mendung, gerimis, hujan deras, badai. Suhu. Angin ikut cuaca. Grip mobil dan motor turun saat basah, di tanah, dan di rumput | `weather.ts`, `light.ts`, `car.ts`, `ride.ts` |
| 2. Karakter kendaraan | Satu berkas setelan: massa, bobot depan belakang, tenaga, rem, suspensi, ban, tangki. Mobil sport, motor, dan satu EV terasa beda | `vehicles.ts` (baru), `car.ts`, `ride.ts` |
| 3. Bensin dan baterai | Meter di HUD, SPBU dan charging station bernama karangan. Kehabisan berarti jalan pelan ke titik terdekat, bukan macet total | `fuel.ts` (baru), HUD |
| 4. Kondisi tubuh dan keringat | Stamina, health, lelah, pulih lewat duduk, makan di kedai, dan tidur di rumah. Keringat jadi kilap halus di kulit dan baju, mati di Low | `condition.ts` (baru), material pemain |
| 5. Pilihan kualitas | Auto, Low, Medium, High, Ultra | `pace.ts`, `Settings.tsx` (milik agent landing, perlu serah terima) |
| 6. Animasi | Dikerjakan agent khusus, bersamaan dengan tahap 1 sampai 4 | `body.ts`, `clips.ts`, `motion.ts`, `stage.ts`, `boarding.ts` |

Bensin dan makan di sini **uang mainan di game**, bukan transaksi Stellar. Alur transaksi yang ada tidak diubah.

## Antarmuka dengan agent animasi

Agent game mengisi, agent animasi hanya membaca:

`speed`, `heading`, `surface` (asphalt, paving, grass, mud, wet), `slope`, `stamina` 0..1, `tired` 0..1, `hurt` 0..1, `dizzy` 0..1, `carrying` (none, bag, box), `wind` 0..1, `rain` 0..1.

Nama keadaan sosial: `greet`, `talk`, `dance`, `carry`. Mabuk memakai `dizzy`; belum ada pemicunya di game.
Agent misi sudah punya tangan dan gerak adegan sendiri (`src/missions/`); agent animasi tidak menyentuhnya.

## Risiko

1. Waktu ke pembekuan fitur pendek, dan gedung dari foto serta misi masih berjalan. Kalau mepet, tahap 5 dan bagian sosial animasi dikorbankan dulu.
2. Stamina yang ketat bikin belanja jadi menyebalkan. Lari tidak pernah dikunci, hanya melambat sedikit.
3. Bensin bisa menggagalkan misi. Selama misi berjalan bensin tidak habis.
4. Mengubah fisika mobil bisa merusak drift yang sudah disukai. Setelan mobil sekarang disimpan sebagai bawaan dan dijaga tes.
