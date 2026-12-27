# Animasi karakter: kondisi, tanah, cuaca, sosial, dan baju

Lanjutan dari `docs/movement.md`. Ditulis 27 Desember 2026 oleh agent animasi.

**Status: belum pernah dilihat di game.** Yang sudah dicek cuma tes angka dan gambar orang-orangan garis (stick figure) dari tulangnya. Model aslinya, baju, dan shader kain belum dilihat di browser sama sekali. Jadi anggap ini "siap dipasang dan dicek mata", bukan "selesai".

Semua gerakan **ditulis tangan sebagai kode**. Tidak ada motion capture, motion matching, atau klip dari luar. Yang dipakai: state machine, pencampuran pose, pegas (spring), dan IK untuk kaki dan tangan.

## Alur tiap frame

1. `motion.ts` memilih satu keadaan.
2. `clips.ts` memberi pose dasar untuk keadaan itu.
3. `mood.ts` membengkokkan pose dan langkah menurut `feel`.
4. `body.ts` menaruh kaki di tanah, menekuk lutut, dan membawa tangan ke pegangan.
5. `drape.ts` menghitung seberapa jauh kain tertinggal.

## Keadaan (`State`)

| Keadaan | Kapan | Catatan |
|---|---|---|
| `idle` `walk` `run` `sprint` `stop` | Menurut kecepatan sebenarnya | Langkah sekarang bervariasi beberapa persen. Mulai jalan ada pindah berat badan. Sesudah berhenti badan terayun sedikit lalu diam |
| `pivot` | Balik arah saat lari | **Baru**, tidak lagi `standIn`: langkah rem, berat di kaki luar, pinggul duluan, lalu mendorong. Dicerminkan untuk kiri dan kanan |
| `coil` `jump` `fall` `land` | Loncat | Pose tetap. Bug pendaratan dibetulkan, lihat bawah |
| `enter` `drive` `leave` `sit` | Kendaraan dan kursi | Tidak diubah |
| `greet` | `feel.social = "greet"` sambil berdiri | Sekali, 2,6 detik (`GREET` di `motion.ts`), lalu `idle` |
| `talk` | `feel.social = "talk"` | Berulang tiap 12 detik |
| `dance` | `feel.social = "dance"` | 4 bar, 100 bpm (9,6 detik), kaki melangkah di tiap ketukan. Gerakan karangan sendiri |

Jalan membatalkan ketiga keadaan sosial. `motion.over` memberi tahu mana yang sudah selesai supaya game bisa mengosongkan `feel.social`.

## Lapisan kondisi (`mood.ts`)

Semua membaca `Feel` dan masuk pelan lewat pegas, 0,2 sampai 0,9 detik. Di kendaraan, di kursi, dan di depan cermin toko, semuanya mati.

| Lapisan | Dari | Yang berubah |
|---|---|---|
| Ngos-ngosan | `stamina` di bawah 0,65 | Dada naik turun, bahu dan kepala turun, langkah pendek dan berat, ayunan tangan mengecil |
| Tangan di lutut | `stamina` di bawah 0,16 sambil diam | Bertahan sampai stamina 0,42, punggung tegak pelan-pelan. Tidak dipakai saat bawa kotak |
| Capek | `tired` | Punggung bungkuk, gerak diam melambat, kaki kurang terangkat |
| Cedera | `hurt` | Pincang di **kaki kanan**. Di atas 0,45 tangan kanan memegang rusuk |
| Pusing | `dizzy` | Badan goyang pelan, langkah melenceng. Belum ada pemicunya di game |
| Bawa tas | `carrying: "bag"` | Lengan **kiri** menekuk memegang tas, cuma tangan kanan yang berayun |
| Bawa kotak | `carrying: "box"` | Dua tangan di depan perut lewat IK, punggung agak ke belakang |
| Hati-hati | `wet`, `surface` | Langkah pendek, kaki lebih datar, tangan melebar kalau cepat |
| Terpeleset | Basah atau lumpur, di atas 5,25 m/dtk | Jarang. Satu kaki meluncur 7,5 cm lalu badan menahan. Hanya tampilan, kecepatan tidak berubah |
| Tanjakan | `slope` | Naik: condong dan langkah pendek. Turun: lutut lebih menekuk |
| Hujan | `rain` di atas 0,45 | Kepala dan bahu menunduk |
| Angin | `wind` di atas 0,35 | Condong tipis melawan angin. Arah angin ke +x, sama dengan hujan dan pohon |

Kota Malang di game ini **datar**. `slope` cuma berarti di tangga. Kaki tidak miring mengikuti lereng, karena anak tangga memang rata.

## Pegangan dan meraih (untuk isi bensin)

Di `Wish` milik `stepBody`, semuanya boleh tidak diisi:

- `holds: [kanan, kiri]` berisi `Grip` atau `null`. Ukurannya meter dari kaki pemain: `x` ke kanan, `y` ke atas, `z` ke belakang menurut arah badan. Bisa sambil jalan, dan satu tangan bebas tetap berayun.
- `reach` 0 sampai 1 membungkukkan punggung dan lutut ke arah pegangan. `reachLow` adalah tinggi bendanya dalam meter.

Batas yang dites sambil berdiri dengan `reach` 1: sekitar 0,7 m ke depan (0,62 m kalau setinggi 0,7 m) dan sekitar 0,65 m ke samping. Lebih jauh dari itu tangan tidak sampai, pemain harus maju dulu.

## Kain (`drape.ts`)

Ujung baju, ujung lengan, dan kaki celana tertinggal saat badan bergerak, paling jauh 2,5 cm. Ini satu pegas untuk semua kain, bukan simulasi kain. `drape.uniforms.drape.value = 0` mematikan semuanya. **Shader-nya belum pernah dikompilasi**, dan belum dipasang di `Player.tsx`.

## Bug yang ketemu dan dibetulkan

- Mendarat dari loncatan sambil lari: kaki yang masih di udara langsung ditempel ke tanah dalam satu frame. Di 144 FPS itu 38 m/dtk, sekarang paling cepat sekitar 15 m/dtk.
- Lengan bisa terbalik dalam satu frame saat pegangan muncul atau hilang. Sekarang ada batas kecepatan putar saat berjalan kaki.

## Hasil tes

`tests/mood.test.ts`: 12 kondisi, masing-masing 40 detik tombol acak di 30, 60, dan 144 FPS.

| Yang diukur | Hasil terburuk | Batas tes |
|---|---|---|
| Geseran telapak saat menapak | 0,8 cm | 1,2 cm |
| Geseran kaki yang memang terpeleset | 7,5 cm | 8,7 cm |
| Tekukan lutut paling kecil | 0,31 rad, jadi tidak pernah terbalik | 0,2 rad |
| Sendi tercepat terhadap pinggul | sekitar 15 m/dtk | 17 m/dtk |
| Biaya semua lapisan plus kain | sekitar 0,01 ms per langkah | 0,1 ms |

## Cara menyetel

- Buka `/play?tune`. Yang baru: `vary`, `shortSpent`, `shortTired`, `shortBox`, `shortCare`, `shortClimb`, `limp`, `stray`, `slipOnce`, `slipFar`.
- Besar tiap pose ada di `bendPose` di `mood.ts`, satu blok per kondisi.
- Isi `feel` langsung untuk mencoba kondisi, misalnya `feel.hurt = 1`.
- Kain: `PULL`, `AIR`, `HZ`, `CALM`, dan `FAR` di `drape.ts`. Batas longgar tiap baju ada di `LOOSE`.

## Yang belum atau masih lemah

- Belum dilihat di browser: semua yang ada di halaman ini.
- Naik dan turun kendaraan masih seperti sebelumnya.
- Kotak bisa tersentuh paha saat lari, karena tidak ada pengecekan tabrakan antara badan dan barang.
- Lengan kain di lengan yang terangkat bergeser menurut arah tangan, bukan arah dunia. Bedanya paling banyak 2,5 cm.
- Wajah tidak bergerak, model tidak punya tulang wajah.
