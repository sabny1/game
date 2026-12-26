# Rumah, kendaraan, warga, dan suara

Diperbarui 26 Desember 2026.

## Rumah pemain
Rumah dua lantai di Jl. Besar Ijen dengan garasi, ruang keluarga, tangga, kamar atas, dan kolam renang. Letak dan bentuknya karangan; jalannya asli. Kolam belum bisa direnangi. Kode: `scripts/blender/home.py`, `src/game/home.ts`, `rooms.ts`, `water.ts`; lantai dua lewat `storey` di `walk.ts`.

## Kendaraan
- Yang bisa dinaiki: satu motor dan satu mobil coupe, dua-duanya di garasi. Desainnya sendiri, tanpa merek, logo, atau bentuk khas pabrikan.
- Lalu lintas memakai beberapa jenis motor, mobil, dan angkot rancangan sendiri. Ukurannya mengikuti kendaraan yang umum di Indonesia (sumber di bawah).
- Fisika mobil ada di `car.ts`: tiap gandar punya batas cengkeram, jadi mobil benar-benar meluncur kalau rem tangan ditarik (`Space`) atau gas dibuka di tikungan. Tesnya `tests/car.test.ts`.
- Efek: asap dan bekas ban (`Trails.tsx`), sorot lampu (`Beams.tsx`), buram gerak dan bloom (`Finish.tsx`), kamera yang tertinggal saat ngebut (`chase.ts`).
- Belum ada: garis angin, percikan, api knalpot, balapan malam.

## Warga
18 model warga, ditambah barista dan pemain. Baju, rambut, dan kerudung dari `scripts/blender/students.py` dan `worn.py`. Dipisah dua file: `cast.glb` (pemain dan barista, dimuat dulu) dan `townsfolk.glb` (warga, dimuat setelah game terbuka).

## Suara
Semua suara dihitung browser, tidak ada rekaman. Bisa dimatikan dengan `N`.

- **Mesin dan knalpot** (`engine.ts`, dijalankan `engine.worklet.ts`): tiap silinder meledak satu per satu, tekanannya merambat lewat pipa, memantul di ujung, lalu lewat peredam. Mobil pemain enam silinder dengan dua pipa yang panjangnya beda. Ada jeda gas saat ganti gigi dan letupan kecil saat gas dilepas. Motor, mobil lewat, dan truk punya mesin masing-masing.
- **Lainnya** (`sound.ts`): angin, ban, pantulan jalan, klakson, dan gumam orang tanpa kata.
- Sudah dicek dari rekaman di game: nada naik di tiap gigi dan tidak ada klik. **Belum dinilai telinga orang.** Browser tanpa AudioWorklet memakai putaran suara pendek sebagai cadangan.

## Sumber ukuran, 26 Desember 2026
- Honda BeAT: [astra-honda.com](https://www.astra-honda.com/product/beat), [autofun](https://www.autofun.co.id/berita-motor/kelebihankekurangan-dimensi-honda-beat-2022-ramping-sih-tapi-32853)
- Vario 125 dan NMAX: [oto.com](https://www.oto.com/bandingkan-motor/honda-vario-125-esp-and-yamaha-nmax-connected), [autofun](https://www.autofun.co.id/berita-motor/ini-sebab-yamaha-nmax-155-2021-lebih-mudah-dikendarai-dibandingkan-model-lamanya-29988)
- XSR155: [carmudi](https://www.carmudi.co.id/journal/harga-motor-yamaha-xsr-155-terbaru/)
- Motor pemain, proporsi umum saja: [Harley-Davidson Sportster S](https://www.harley-davidson.com/ap/en/motorcycles/2025/sportster-s.html)

## Mobil yang ditinggal (26 Des 2026)
Mobil tetap di tempat terakhir diparkir, sejauh apa pun pemain pergi. Aturan lama yang memindahkannya ke garasi atau kedai setelah 90 meter (`fetchCar`) dihapus. Kendaraan lain memutar melewatinya (`swerve` di `src/game/drive.ts`), diuji di `tests/leftcar.test.ts`. Posisi belum disimpan antar sesi: sesudah halaman dimuat ulang, mobil kembali ke garasi.
