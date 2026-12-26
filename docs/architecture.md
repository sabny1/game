# Arsitektur

Tidak ada server dan tidak ada database. Browser bicara langsung ke Stellar RPC testnet.

```mermaid
flowchart LR
  P[Pemain: /play] --> C[src/chain/kedai.ts]
  M[Penjual: /merchant] --> C
  B[scripts/merchant.mjs, barista demo] --> C
  P --> T[src/chain/toko.ts]
  J[Penjual baju: /seller] --> T
  S[scripts/seller.mjs, penjual demo] --> T
  T --> R
  R --> D[Kontrak toko baju]
  D --> U
  P -. slip alamat terkunci, lewat chat .-> J
  C --> R[Stellar RPC testnet]
  R --> K[Kontrak kedai]
  K --> U[USDC testnet, SAC]
  C --> F[Friendbot + DEX testnet, isi wallet tamu]
```

| Bagian | Isi |
|---|---|
| `contracts/kedai` | Toko, menu, stok, escrow, batas waktu |
| `contracts/toko` | Toko baju: warna dan ukuran, escrow, kirim, sengketa |
| `src/chain` | Panggilan kontrak, uang (bigint), kode ambil, wallet, penandatangan |
| `contracts/lemari`, `src/chain/lemari.ts` | Baju khusus game: harga per produk toko, bayar langsung ke penjual, catatan kepemilikan. Nama, warna, dan ukuran dibaca dari kontrak Toko |
| `src/memory`, `contracts/memori` | Simpanan game sebagai NFT di wallet pemain ([rincian](login-and-characters.md)) |
| `src/account` | Login, PIN, karakter, Privy, wallet sendiri ([rincian](login-and-characters.md)) |
| `src/shop` | State pembeli dan penjual, kunci tamu, polling |
| `src/game/layout.ts` | Jalan, rute, bangunan, lampu merah. Tanpa three.js, jadi bisa dites |
| `src/game/roads.ts` | Jarak ke tepi jalan dari titik mana pun |
| `src/game/walk.ts`, `ride.ts` | Gerak kaki dan motor, tabrakan |
| `src/game/City.tsx`, `Traffic.tsx`, `Kedai.tsx` | Gambar 3D |
| `src/pages`, `src/ui` | Halaman depan, permainan, dashboard |
| `src/game/renovate.ts`, `buildings.ts`, `facades.ts` | Memilih gedung modern, menyusun potongan muka, menggambarnya |
| `src/game/light.ts`, `Sky.tsx`, `neon.ts` | Cahaya per jam, langit, lampu malam. 1 jam game = 15 menit |
| `src/game/people.ts`, `Player.tsx` | Warga kota dan karakter pemain. Langkah kaki dihitung di shader, tanpa rangka |
| `src/game/tiles.ts`, `tiles.worker.ts`, `tileFormat.ts` | Memuat petak kota 160 m di sekitar pemain dan melepas yang jauh |
| `scripts/bake-city.mjs` | Menyiapkan petak itu sebelum build: gedung, benda, dan bayangan yang sudah dihitung |
| `src/game/car.ts`, `chase.ts`, `Rides.tsx` | Fisika mobil, kamera, kendaraan pemain ([rincian](drive-and-home.md)) |
| `src/game/engine.ts`, `engine.worklet.ts` | Suara mesin dan knalpot, dihitung di jalur audio terpisah |
| `src/game/sound.ts`, `Trails.tsx`, `Beams.tsx`, `Finish.tsx` | Suara, asap dan bekas ban, sorot lampu, sentuhan akhir gambar |
| `src/game/kayutangan.ts`, `row.ts`, `kahuripan.ts`, `ring.ts` | Tempat yang dibangun dari foto |
| `src/ui/Upright.tsx` | Layar penuh dan ajakan memutar HP |
| `scripts/blender` | Pembuat model |

## Keputusan penting

- **Kontrak menghitung total.** Browser hanya mengirim batas atas, yaitu total yang dilihat pembeli; kalau harga naik di tengah jalan, pembayaran ditolak.
- **Kode ambil** acak 80 bit dibuat di browser. Yang masuk kontrak hanya hash-nya.
- **Kode disimpan sebelum bayar**, jadi tab yang tertutup di tengah jalan tidak menghilangkannya.
- **Alamat kirim** tidak pernah masuk chain. Yang dicatat hanya sidik jari slip yang sudah dienkripsi ([rincian](clothes-shop.md)).
- **Kontrak toko baju terpisah** dari kedai karena hitungannya hari, bukan menit.
- **Muka bangunan** detail hanya di dekat pemain; yang jauh memakai gambar dari potongan yang sama, dibagi petak 160 m.
- **Mutu gambar mengikuti FPS** (`pace.ts`). Yang di luar pandangan atau terlalu jauh tidak digambar.
- **Kota dimuat per petak.** Judul muncul dulu, lalu petak terdekat; warga menyusul setelah Start.
- **HP** mendapat gambar lebih ringan: tanpa bayangan dan piksel lebih sedikit.
