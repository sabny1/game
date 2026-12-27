# Tahap 4: cahaya siang, malam, dan hujan

Diukur 26 Desember 2026 di rute uji Ijen yang sama dengan [Tahap 0](ijen-stage-0.md): 1.211 m, 60 detik, 1920x1080, RTX 3050. Laporan ini ditulis 28 Desember dari file ukur yang tersimpan.

| | Siang (jam 12) | Malam (jam 20) | Hujan (jam 16) |
|---|---|---|---|
| FPS rata-rata | 47,5 | 57,2 | 47,8 |
| 1% terendah | 5,7 | 4,4 | 14,7 |
| Frame terlama | 733 ms | 1.687 ms | 209 ms |
| Kartu grafis | 1.500 MHz, 85 °C | 1.386 MHz, 78 °C | 718 MHz, 87 °C |

Rata-ratanya di atas batas 45 FPS, tapi frame terlamanya buruk: ada jeda saat barang baru pertama kali digambar.

## Setelah itu
Penyebab jedanya dikerjakan 28 Desember: model jauh lebih ringan, dan shader disiapkan sebelum dipakai. Angkanya di Intel UHD ada di [testing.md](testing.md). Rute 60 detik di RTX **belum diukur ulang** sesudah itu.

## Bukti
- [Gambar sebelum dan sesudah](bench/cahaya/sebelum-sesudah.jpg)
- Data: [siang](bench/ijen-tahap4-siang.json), [malam](bench/ijen-tahap4-malam.json), [hujan](bench/ijen-tahap4-hujan.json)

Kode: `src/game/light.ts`, `Sky.tsx`, `ambient.ts`, `weather.ts`, `neon.ts`. Hujan turun nol sampai dua kali per minggu game.
