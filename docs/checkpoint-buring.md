# Checkpoint 27 Des 2026: Slamet Riyadi, Buring, pagar

Semua belum di-commit. Commit terakhir: 2c99372.

## Sudah dilihat di game (build uji, jam 9 pagi)
- Slamet Riyadi: toko tidak tembus lagi, jalan 11,5 m, toko sudut baru, sisi seberang.
- Pagar per jalan (`planWallsAndBars` di `src/game/cityplan.ts`, `WALLED` di `src/game/layout.ts`).
- Sudut Kayutangan (foto K17 sampai K34): kantor bermenara, deret toko genteng, bank, taman jam, papan iklan.
- Ujung Slamet Riyadi, Buring, Bromo (K84 sampai K110): bengkel, gudang, gedung beton, warung biru, sekolah bermain, rumah lampion, gedung sirip di sudut, pembatas oranye.
- Sekitar 86 vila tambahan di celah kosong (`villa: true` di `scripts/build-map.mjs`).
- Blok kosong di sekitar jalan yang ada fotonya diisi (`PHOTOGRAPHED` di `scripts/build-map.mjs`): 665 rumah dan toko kecil. Foto menunjukkan kawasannya padat, tapi bentuk tiap rumah di sini **tafsiran**, bukan tiruan foto. Deret toko di sebelah kantor bermenara (`tile-row-west`) dibuat dari K17 dan K22.

Semua nama usaha di gedung ini karangan. Bangunan yang tidak terlihat di foto tetap tafsiran.

## Urutan bangun ulang
1. `node scripts/ring-plan.mjs`, lalu avenue.py, gabung `plants.json` (baris node di `scripts/build-places.sh`), `node scripts/build-city-assets.mjs places`.
2. `node scripts/build-map.mjs`, `node scripts/find-parks.mjs`, `node scripts/build-map.mjs`, `npm run build`.

## Belum
- Cek foto jalan per jalan untuk yang masih kurang: kafe K150, kampus K119 sampai K126, rumah hijau putih K146, gedung hitam putih K148 dan K152, gedung kaca putih K63 dan K65, air mancur dan jam cokelat J364, restoran J336, gerbang Kawi J425 dan J426.
- Toko terbuka di Kayutangan setelah perbaikan dinding samping belum dilihat satu per satu.
- HP asli belum dicoba.
- Rencana fitur berikutnya: [systems-plan.md](systems-plan.md), menunggu persetujuan pemilik.
