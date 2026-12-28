# Spare part dan bore up di Bengkel Roda Teduh

Status 28 Des 2026. Part dibeli dengan OJIR lewat kontrak Griya (testnet), sekali beli jadi milik pemain dan boleh dipasang atau dilepas kapan saja. Daftarnya di `src/game/car-parts.ts`; angka di panel sama dengan yang dipakai fisika mobil.

## Yang benar menurut sumber
Dibaca lewat ringkasan hasil pencarian pada 28 Des 2026, halaman aslinya belum dibuka satu per satu.
- Bore up memperbesar diameter silinder supaya piston lebih besar bisa masuk, jadi cc naik tanpa mengubah panjang langkah. Isi mesin = pi/4 x diameter kuadrat x langkah x jumlah silinder ([Auto2000](https://auto2000.co.id/berita-dan-tips/bore-up-adalah), [Auto2000: bore up dan stroke up](https://auto2000.co.id/berita-dan-tips/perbedaan-bore-up-dan-stroke-up)).
- Tenaga dan torsi naik, terasa saat akselerasi. Hasilnya bergantung juga pada bahan bakar, pengapian, dan pendinginan ([Carmudi](https://www.carmudi.co.id/journal/apa-itu-bore-up-mesin-simak-dulu-kelebihan-dan-kekurangannya/)).
- Harganya: mesin lebih panas dan lebih boros. Batasnya jarak antarsilinder dan tebal dinding ([EngineLabs](https://www.enginelabs.com/news/video-bore-vs-stroke-which-one-is-worth-more-power/), [Jalopnik](https://www.jalopnik.com/2037288/bore-vs-stroke-explained/)).

## Yang dibuat untuk game (asumsi kami, bukan data mesin asli)
| Part | Harga | Efek |
|---|---|---|
| Mobil, Stage 1 | 45 OJIR | tarikan +10%, top speed +2%, bensin +10% |
| Mobil, Stage 2 | 85 OJIR | tarikan +20%, top speed +4%, bensin +25% |
| Mobil, Stage 3 | 150 OJIR | tarikan +32%, top speed +7%, bensin +45% |
| Motor, Stage 1 | 20 OJIR | tarikan +10%, top speed +3%, bensin +12% |
| Motor, Stage 2 | 45 OJIR | tarikan +20%, top speed +8%, bensin +30% |
| Motor, ban lembek | 15 OJIR | lebih cepat rebah, lebih aman saat hujan |
| Motor, cakram besar | 12 OJIR | rem +25% |

- Bisa digabung dengan part mesin yang lama. Mobil listrik tidak bisa di-bore up.
- Panas mesin belum disimulasikan; yang terasa hanya bensin yang lebih cepat habis.
- Kendaraan pinjaman selalu standar.
