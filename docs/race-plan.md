# Rencana: malam balap liar di Kayutangan

Status: **sudah dibangun 28 Desember 2026.** Yang jadi dan yang sudah dicek ada di [race-night.md](race-night.md). Halaman ini rencana awalnya.

## Keputusan pemilik
- Satu tempat, satu balapan. Pasangan lain menunggu sampai selesai. Bukan "dimensi" terpisah.
- Rute: Kayutangan, Bundaran Tugu, balik ke Kayutangan. Jalan di situ dilebarkan.
- Hanya malam, jam 20.00 sampai 03.00.
- Ajakan punya tombol setuju atau tidak. Setelah setuju, taruhan ditahan kontrak (escrow).
- Sebelum mulai ada jeda, dan semua pemain online dapat pemberitahuan.
- Pemain lain boleh menonton dari balik pembatas, tidak boleh masuk jalan. Hanya polisi yang boleh masuk.
- NPC di jalan itu berkurang selama balapan.

## Alur
1. **Ajak.** Dekati pemain lain atau pilih namanya di HP, pilih taruhan (0, 5, 10, atau 25 OJIR). Lawan dapat pesan dengan **Setuju** dan **Tidak**.
2. **Escrow.** Dua-duanya menandatangani. Kontrak menahan taruhan keduanya.
3. **Pemberitahuan, 1 menit.** Semua pemain online melihat "Kayutangan mau dipakai balapan" dengan hitung mundur dan tombol **Nonton**.
4. **Jalan disterilkan.** Kendaraan NPC keluar dari rute, pejalan kaki tinggal di trotoar, pembatas muncul, mobil polisi menjaga ujung jalan. Pemain yang masih di jalan digeser pelan ke trotoar. Yang bawa kendaraan diarahkan lewat jalan lain.
5. **Balapan.** Statusnya "Kayutangan sedang dipakai balapan". Ajakan lain masuk antrean dan melihat perkiraan sisa waktunya.
6. **Selesai.** Server menandatangani hasilnya, kontrak membayar pemenang dikurangi fee 1%, dan jalan dibuka lagi.

Kedai Mampir, toko baju, dan kantor properti tetap bisa dicapai lewat trotoar selama jalan ditutup.

## Ukuran rute (diukur dari denah game, 28 Desember)
Arahnya sudah searah semua dan menyambung jadi satu putaran: Jl. Jend. Basuki Rahmat, Jl. Kahuripan, Bundaran Tugu, Jl. Majapahit, lalu kembali.

| Ruas | Lebar jalan sekarang | Jarak antar tembok, tersempit dan umumnya | Bisa dilebarkan |
|---|---|---|---|
| Jl. Jend. Basuki Rahmat (Kayutangan) | 10,7 sampai 19 m, umumnya 14,6 m | 21 m dan 36,7 m | Bagian sempitnya, jadi sekitar 15 m |
| Jl. Kahuripan | 7,4 sampai 10,4 m, umumnya 9,6 m | 7,9 m dan 21,6 m | Sekitar 12 m, kecuali ruas dekat x -75, z 261 yang ruangnya cuma 13 m |
| Bundaran Tugu | 8 sampai 10 m | 29,4 m dan 43,7 m | Sekitar 12 m |
| Jl. Majapahit | 11,5 m | 16,3 m dan 34,1 m | Sekitar 13 m |

Setelah dilebarkan, kota harus dipanggang ulang (`npm run city:bake`), lalu trotoar, pohon, lampu, dan pembatas dicek di browser.

## Yang diubah
| Bagian | File |
|---|---|
| Jam kota yang sama untuk semua pemain | `server/src/room.ts`, `src/online/protocol.ts`, `src/game/clock.ts` |
| Kunci tempat, antrean, pemberitahuan, penonton | `server/src/room.ts`, `src/online/race.ts`, `src/ui/Online.tsx` |
| Rute dan gerbang baru | `src/online/course.ts` |
| Pembatas, polisi, jalan steril | `src/game/market.ts` sudah bisa menutup Jl. Besar Ijen tiap Minggu pagi. Caranya dipakai lagi |
| Escrow taruhan | `contracts/griya`, dipasang ulang di testnet |
| Lebar jalan | `scripts/build-map.mjs` |

## Risiko
- **Judi:** taruhan hanya OJIR, yang tidak bisa dikirim atau diuangkan. USDC tidak dipakai.
- **Uang tertahan:** kalau balapan batal, seri, atau server mati, taruhan bisa diambil kembali utuh setelah batas waktu.
- **Curang:** sengaja kalah supaya OJIR pindah akun. Dibatasi jumlah taruhan dan jumlah balapan per hari.
- **Juri datang siang:** sehari di game itu 6 jam asli, dan jam 20.00 sampai 03.00 berlangsung sekitar 1 jam 45 menit. Di luar itu tombolnya menunjukkan kapan dibuka lagi. Balap yang sekarang (tanpa taruhan) bisa tetap dibuka siang hari. **Perlu keputusan pemilik.**
- **Jam bersama:** pemain baru tidak selalu mulai sore lagi.
- **Kontrak baru:** akun developer harus didaftarkan lagi. OJIR, rumah, dan part di kontrak lama tidak ikut.
- **Waktu:** fitur dibekukan 28 Desember 20.00 WIB.

## Urutan
1. Jam bersama, kunci tempat, antrean, dan pemberitahuan.
2. Pelebaran jalan dan rute baru.
3. Escrow dan ajakan dengan taruhan.
4. Pembatas, penonton, dan mobil polisi yang menjaga.
5. Polisi yang mengejar hanya kalau masih ada waktu.
