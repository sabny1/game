# Checkpoint 27 Des 2026, 18:00 WIB

## Sudah jadi
- Cuaca, setelan kendaraan, mobil listrik, bensin dan baterai, 3 SPBU, 2 tempat cas, minimarket.
- Tangan baru pemain (`hand.py`, `hand.ts`, `hands.ts`, `Player.tsx`): minum dan makan ciki sudah dilihat di game.
- Bayar dulu baru bisa makan atau minum. Guest ditahan di semua pembayaran (`src/game/paying.ts`, `src/ui/SignInFirst.tsx`). Yang sudah dilihat di layar: kasir minimarket, ukuran HP 844x390.
- Tingkat gambar kelima untuk perangkat lemah (`pace.ts`), bayangan dipersempit (`Sky.tsx`).
- FPS terukur: Intel UHD dekat SPBU 25 jadi 36 (median satu ukuran lain 21,8 ms); RTX ukuran HP 103-117. HP asli belum dites.

> **28 Des 2026:** nomor 1, 2, dan 5 selesai, begitu juga suara mobil listrik dan pilihan kualitas gambar. Posisi terbaru ada di [handoff.md](handoff.md).

## Belum
1. Bengkel sudah pindah ke SITE { x: 186.8, z: 934.5 } dengan halaman aspal sampai jalan (`APRON` di `src/workshop/place.ts`). Agent 4 masih harus mengubah WORKSHOP_SITE dan WORKSHOP_MEET_SPOT di `src/missions/quests.ts`.
2. Adegan dan misi baru agent 4 belum digabung ke folder ini. `live.duty` juga dipasang di sana.
3. Jempol masih renggang dari keripik; cokelat dan roti belum rapi.
4. Keringat sudah ada di kode tapi belum dilihat di game. Suara mobil listrik dan menu pilihan kualitas gambar belum dibuat.
5. Belum dicek: menggantung nozzle, cas mobil listrik, SPBU malam, dua SPBU lain, guest di kedai dan toko baju.
6. FPS setelah 119 gedung baru perlu diukur di HP asli.

## Malam 27 Des: 119 gedung dari foto
Museum Brawijaya, Ijen, Terusan Ijen, Semeru, Bromo, Arjuno, Lawu. Daftar dan nomor fotonya: [photo-checklist.md](photo-checklist.md). Bentuk di `scripts/blender/ijen.py`, letak di `src/game/photo-houses.ts`. Urutan membangun: `bash scripts/build-places.sh`, `node scripts/build-map.mjs`, `npm run city:bake`, `npm run build`.
Nama gedung harus unik: `yellow-kiosk` dan `old-corner` pernah kembar sehingga satu gedung hilang; `ring-plan.mjs` sekarang menolak nama kembar.
