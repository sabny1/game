# Bengkel Roda Teduh

Bengkel di Jl. Kawi, dipakai misi dan tempat merombak mobil. Bentuknya dari `scripts/blender/workshop.py`, digambar `src/workshop/Workshop.tsx`.

## Letak dan bagian
| Hal | Nilai |
|---|---|
| Titik tengah | `SITE` di `src/workshop/place.ts`: x 186,8, z 934,5, menghadap 0,868 rad |
| Halaman | `APRON`: aspal dari pintu sampai jalan, tempat mobil masuk dan parkir. Tidak ada pohon atau tiang di jalur masuk |
| Pintu gulung | Dua. Di bawah sekitar dua meter, pintu menahan orang (`toObstacles`) |
| Keadaan | `src/workshop/state.ts`: `open` (dua pintu), `look` (`before` = terbengkalai, `after` = sudah dibenahi), `style`. Diubah oleh misi |
| Bahan | `src/workshop/materials.ts`: kotor, karat, dan cat terkelupas dihitung dari letaknya di bangunan |
| Tulisan | `src/workshop/signs.ts`: papan nama, kalender, pengumuman |

Model dimuat selagi layar judul tampil, jadi tidak ada jeda saat pertama mendekat.

## Lampu
Sebelum dibenahi, listriknya mati dan cahayanya redup. Sesudahnya, lima lampu tabung menyala penuh. 28 Desember 2026 lampunya dibuat lebih terang dan cat terkelupas diperhalus, sesuai catatan lama di [checkpoint-cabin.md](checkpoint-cabin.md).

## Rombak mobil
1. Parkir di halaman, berhenti, tekan `E` ("Work on the car"). Tidak bisa saat misi berjalan.
2. Pilih part. Bayar sekali pakai OJIR, dicatat di kontrak Griya (`buy_part`). Akun developer gratis.
3. Part yang sudah dibeli boleh dipasang dan dilepas kapan saja.

| Bagian | Pilihan | Harga (OJIR) | Pengaruh |
|---|---|---|---|
| Mesin | Sport | 40 | 5% lebih cepat, tarikan +14% |
| Mesin | Race | 90 | 11% lebih cepat, tarikan +28% |
| Ban | Sport | 25 | Cengkeraman +5%, lebih baik saat hujan |
| Ban | Race | 60 | Cengkeraman +11% di jalan kering |
| Ban | Drift | 25 | Roda belakang lebih gampang lepas |
| Rem | Big discs | 20 | Rem sampai 25% lebih kuat |
| Suspensi | Low and stiff | 30 | Badan mobil tidak banyak miring |
| Cat | Lima warna | 10 | Warna saja, terlihat pemain lain |

Angkanya di `src/game/car-parts.ts`. Nomor part tidak boleh diubah karena kontrak mengenalinya dari nomor. Balapan online selalu memakai spek standar untuk dua pihak.

## Membuat ulang
Jalankan `scripts/blender/workshop.py` di Blender, lalu `node scripts/build-city-assets.mjs workshop`, `npm run city:bake`, dan `npm run build`.
