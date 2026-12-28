# Balap malam, open mic, ojek antar pemain, batas pemain

Dibangun 28 Desember 2026. Semua jam di sini jam game: satu jam game = 15 menit asli.

## Balap malam
1. Jam 20.00 sampai 03.00, buka HP, People, pilih taruhan (0, 5, 10, 25 OJIR), tekan **Race**. Lawan menjawab Race atau Not now.
2. Kalau ada taruhan: yang mengajak menyisihkan lebih dulu (`open_deal`), lalu lawannya (`accept_deal`). Masing-masing punya 90 detik. Lewat dari itu balapan batal.
3. Semua pemain online dapat kartu hitung mundur 1 menit dengan tombol **Watch**. Pasangan lain masuk antrean, paling banyak tiga.
4. 20 detik sebelum mulai jalannya ditutup: pagar di trotoar, palang dan mobil patroli di jalan samping, kendaraan NPC pergi. Kendaraan pemain lain dipindah ke dekat situ, orangnya digeser ke trotoar. Yang sedang misi atau menonton adegan tidak diganggu.
5. Rute 1,7 km: Kayutangan, Kahuripan, Tugu, Majapahit, balik ke depan Kedai Mampir. Mobil sendiri, atau coupe pinjaman kalau belum punya.
6. Server menandatangani hasilnya. Pemenang menekan **Take the stakes** dan dapat dua taruhan dikurangi 1%. Kabur setelah start dihitung kalah. Batal sebelum start atau dua-duanya tidak sampai: taruhan kembali.

**Batasnya:** pemenang harus mengambil taruhannya dalam 20 menit. Setelah itu kontrak membolehkan masing-masing menarik uangnya sendiri, supaya tidak ada yang tertahan kalau server mati. Hasil ditentukan dari posisi yang dikirim browser pemain. Server menolak lompatan dan gerbang yang dilewati terlalu cepat, tapi tidak bisa membuktikan semua kecurangan.

Siang hari balapan lama tetap ada: keliling Kayutangan 1,9 km, tanpa taruhan, mobil sama.

## Jalan dilebarkan
Kahuripan 12 m (jembatan 10,6 m, dekat Kayutangan 9 m), Tugu 9,6 sampai 12,5 m, Majapahit 13,5 m. Kayutangan sudah 14 sampai 19 m. Tidak ada gedung yang bergeser. Pot, tugu lampu, dan pagar jembatan Kahuripan ikut mundur. Dua pembatas oranye di persimpangan Kahuripan tetap ada karena ada di foto, jaraknya 2,5 m dari garis balap.

## Open mic
HP, People, **Open the microphone**. Yang saling dengar hanya yang sama-sama membuka mic, dalam 20 m, paling banyak enam orang terdekat. Mati dari awal, tamu tidak bisa, ada tanda mic di atas nama, dan tiap orang bisa di-mute. Suara langsung antar browser (WebRTC), server hanya mempertemukan. Karena itu lawan bicara bisa mengetahui alamat internet pemain; ini ditulis di layarnya. Di jaringan yang sangat tertutup suaranya bisa gagal, karena tidak ada server TURN.

## Ojek antar pemain
Pesanan ditawarkan ke driver pemain terdekat, 16 detik per orang, paling banyak tiga orang, lalu ke NPC. Ongkosnya 2 OJIR ditambah 1 per 400 m (paling banyak 12), ditahan kontrak sampai tujuan. Server dan `src/online/hail.ts` di sini, kartu dan animasinya di `src/ojek/` ([rincian](ojek.md)).

## Batas 70 pemain
Pilihan pemilik, 28 Desember: orang ke-71 tidak bisa masuk sampai ada yang keluar. Kalau penuh dan semua berdekatan, jatah gratis sehari habis dalam sekitar satu jam (dengan 100 pemain sekitar 40 menit).

Yang dalam 250 m dikabari 8 kali sedetik, sisanya sekali tiap 1,5 detik. Pemain yang sendirian juga jarang mengirim. Perkiraan untuk paket gratis Cloudflare (100.000 permintaan sehari, 20 pesan dihitung satu): sekitar 70 jam-pemain per hari kalau semua terus berdekatan, sampai sekitar 700 kalau tersebar. Lewat dari itu kota offline sampai hari berikutnya.

## Yang sudah dicek, 28 Desember
| Apa | Hasil |
|---|---|
| Duel taruhan 10 OJIR dengan kontrak testnet, satu pemain browser lawan satu pemain skrip | Taruhan ditahan, lawan menyerah, 40 jadi 59,8 OJIR, deal terhapus |
| Penonton di laptop dan ukuran HP 844x390 | Kartu, jalan ditutup, digeser ke trotoar, kendaraan dipindah, Watch, dibuka lagi |
| Open mic, dua browser dengan mic buatan | Tersambung, suara masuk dua arah, putus saat menjauh |
| 100 pemain skrip di server lokal | 100 masuk, yang ke-101 ditolak, 2,4 KB per detik per pemain |
| Ojek: pemain skrip bayar 3 OJIR, halaman game jadi driver dan menekan Collect, testnet | 50 jadi 52,97 OJIR, deal terhapus. Motor dipindah skrip ke tujuan ([transaksi](https://stellar.expert/explorer/testnet/tx/d09b6a18bf26610baaeef059e550cfc9dc56a608fa525230d6bdafebb84c8168)) |
| Ojek dibatalkan sebelum berangkat, dua pemain skrip, testnet | Penumpang dapat ongkosnya kembali utuh ([transaksi](https://stellar.expert/explorer/testnet/tx/28aae8679f7949bfdd73ad1f894ab5a5214ecceca0c448e2ab39fb7dfa887b65)) |
| Satu putaran penuh balap malam, dua pemain skrip, tanpa taruhan | Empat gerbang masing-masing, satu menang dan satu kalah, jalan dibuka lagi |

Belum dicek: dua orang sungguhan, HP asli, server di Cloudflare, dan open mic lewat internet.

## File
`server/src/room.ts`, `server/src/rides.ts`, `src/online/`: `course.ts`, `circuit.ts`, `race.ts`, `arena.ts`, `Arena.tsx`, `openmic.ts`, `hail.ts`, `rides.ts`; `src/ui/RaceNight.tsx`; `scripts/build-map.mjs` (`raceWish`).
