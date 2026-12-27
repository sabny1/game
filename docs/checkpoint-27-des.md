# Checkpoint 27 Des 2026, 18:00 WIB

## Sudah jadi
- Cuaca, setelan kendaraan, mobil listrik, bensin dan baterai, 3 SPBU, 2 tempat cas, minimarket.
- Tangan baru pemain (`hand.py`, `hand.ts`, `hands.ts`, `Player.tsx`): minum dan makan ciki sudah dilihat di game.
- Bayar dulu baru bisa makan atau minum. Guest ditahan di semua pembayaran (`src/game/paying.ts`, `src/ui/SignInFirst.tsx`). Yang sudah dilihat di layar: kasir minimarket, ukuran HP 844x390.
- Tingkat gambar kelima untuk perangkat lemah (`pace.ts`), bayangan dipersempit (`Sky.tsx`).
- FPS terukur: Intel UHD dekat SPBU 25 jadi 36 (median satu ukuran lain 21,8 ms); RTX ukuran HP 103-117. HP asli belum dites.

## Belum
1. **Pindah bengkel** (dikerjakan sesi game): `src/workshop/place.ts` SITE = { x: 186.8, z: 934.5, facing: 0.868 }, WORKSHOP_PLOT lokal x -9..7.4, z -9.4..14.3. Halaman x -9..7.4, z 0 sampai tepi jalan (13.5): aspal, tanpa kerb, pohon, atau tiang; `groundAt` ikut; mobil boleh masuk. Hapus bangunan "hall" yang menimpa bagian belakang. Pohon lokal (3.7, 9.4) dan (-8.5, 13.7) harus hilang. Lalu `npm run city:bake`, kabari agent 4 supaya mengubah WORKSHOP_SITE dan WORKSHOP_MEET_SPOT di `src/missions/quests.ts` sebelum build.
2. Adegan dan misi baru agent 4 belum digabung ke folder ini. `live.duty` juga dipasang di sana.
3. Jempol masih renggang dari keripik; cokelat dan roti belum rapi.
4. Keringat sudah ada di kode tapi belum dilihat di game. Suara mobil listrik dan menu pilihan kualitas gambar belum dibuat.
5. Belum dicek: menggantung nozzle, cas mobil listrik, SPBU malam, dua SPBU lain, guest di kedai dan toko baju.
6. Lalu bangunan Jl. Bromo.
