# Rencana berikutnya: mulai dari nol, showroom, ojek, balap malam

Status: **disetujui dan dibangun 28 Desember 2026**. Yang jadi: [showroom.md](showroom.md), [ojek.md](ojek.md), [race-night.md](race-night.md). Angka di bawah ini dari sebelum dibangun; batas pemain sekarang 100.

## Alur pemain baru
1. Muncul di halaman Kedai Mampir, tanpa motor dan mobil.
2. Pesan ojek untuk pergi jauh, atau pinjam motor pangkalan dan narik ojek untuk cari uang.
3. Beli motor pertama di showroom, lalu mobil.
4. Punya mobil: bengkel, balap malam di Kayutangan, beli rumah.
5. Masuk lagi: di tempat terakhir, atau di depan rumah sendiri. **Sudah jadi.**

## Bagian
| Bagian | Isi | Yang sudah ada | Yang belum |
|---|---|---|---|
| Showroom | Motor jelek sampai bagus, mobil biasa sampai sport, dibayar OJIR | Model mobil dan motor NPC, semuanya desain sendiri. Kontrak Griya bisa mencatat pembelian lewat daftar part (nomor 13 sampai 31 masih kosong), jadi tidak perlu dipasang ulang | Gedung, layar pilih, kabin dan rasa menyetir tiap jenis. Model NPC tidak punya interior |
| NPC campuran | Motor dan mobil jelek sampai bagus di jalan | Banyak jenis sudah jalan | Versi kusam dan karatan |
| Ojek | Penumpang, pengemudi, dan antar pemain dengan escrow | Antar paket Kayutangan Express | Lihat [online-plan.md](online-plan.md) |
| Balap malam | Satu tempat satu balapan, taruhan escrow, penonton, jalan dilebarkan | Balap online satu lawan satu, hadiah OJIR | Lihat [race-plan.md](race-plan.md) |
| Open mic 20 meter | Suara antar pemain di jalan | Telepon antar pemain | Lihat [online-plan.md](online-plan.md) |

## Berapa pemain sekaligus
Pemilik mau 100 sampai 200 pemain online bersamaan. Siapa pun tetap boleh membuat akun; yang dibatasi jumlah yang online di satu kota.

- Batas yang terpasang sekarang **24** (`MOST` di `src/online/protocol.ts`). Baru dicoba dengan dua pemain sungguhan.
- Yang datang saat penuh **tidak bisa main**: muncul "The town is full right now" dengan tombol coba lagi, dan game bertanya sendiri tiap 20 detik. Sudah jadi (`Full` di `src/ui/Online.tsx`). Pemain yang sudah di kota lalu sambungannya putus tetap main sambil disambungkan lagi. Kalau servernya mati, semua orang tetap bisa main sendiri.
- **Risiko:** juri yang datang saat penuh ikut tertahan. Batasnya perlu dinaikkan sebelum linknya disebar.
- Tiap pemain yang bergerak mengirim sampai 8 posisi per detik. Paket gratis Cloudflare: 100.000 request per hari, 20 pesan dihitung satu ([sumber](https://developers.cloudflare.com/durable-objects/platform/pricing/)). Hitungannya sekitar **69 jam pemain per hari**: 24 pemain nonstop hampir 3 jam, 100 pemain sekitar 40 menit. Perkiraan paling boros, karena pemain yang diam tidak mengirim.
- Untuk 100: kirim posisi hanya ke pemain di sekitar, kurangi laju kiriman kalau tidak ada orang dekat, lalu uji dengan 100 pemain bot. Setelah lulus, batasnya dinaikkan.
- 200: dua kota berisi sama, masing-masing 100. Jatah gratisnya tetap satu, jadi habis dua kali lebih cepat.

## Keputusan yang diambil di rencana ini
- Akun developer punya semua kendaraan gratis.
- Pemain lama tetap memegang motor dan mobilnya.
- Misi yang butuh mobil meminjamkan mobil, supaya cerita bengkel tidak buntu. Drift Budi dan balapan wajib mobil; kejar kurir, kabel Tante Lilis, dan Kayutangan Express butuh mobil atau motor. Jadi peminjaman harus ada sejak babak 2.
- Tamu tidak bisa membeli, tapi boleh meminjam motor pangkalan.
- Ojek antar pemain dan taruhan balap memakai escrow yang sama, jadi kontrak dipasang ulang sekali saja.

## Urutan
Fitur dibekukan 28 Desember 20.00 WIB, kirim 29 Desember. Yang paling terasa buat juri didahulukan.

1. Mulai tanpa kendaraan, motor pinjaman, showroom.
2. Ojek dengan NPC, sebagai penumpang dan pengemudi.
3. Balap malam: jam bersama, pemberitahuan, satu tempat satu balapan, escrow, pembatas.
4. Pelebaran Kayutangan dan bundaran Tugu.
5. Ojek antar pemain, open mic, dan batas 100 pemain.

Nomor 4 dan 5 boleh jatuh ke sesudah lomba kalau waktunya habis. Tiap nomor harus lulus tes dan bisa dipush sendiri sebelum lanjut.
