# Tahap 2: pejalan kaki dan kejadian kota

26 Desember 2026. Kode: `crowd.ts`, `spots.ts`, `poses.ts`, `moments.ts`, `market.ts`, dan `Life.tsx`.

## Yang berubah
| Permintaan | Hasil |
|---|---|
| Kegiatan sesuai tempat | Olahraga dan duduk di taman, menunggu di tepi jalan, belanja, menyapu, makan, mengobrol berdua atau bertiga |
| Reaksi bertingkat ke mobil | Menoleh, mundur, lalu melompat ke samping. Mobil pelan tidak membuat panik |
| Menyeberang | Lewat zebra cross. Kendaraan berhenti dan memberi jalan |
| Tidak kembar | 18 model warga dengan warna baju, warna celana, tinggi, dan kecepatan berbeda. Tidak ada yang sama dalam 12 meter saat muncul |
| Kepadatan menurut jam | Pagi olahraga, siang sepi, sore ramai, malam kuliner |
| Minggu pagi Ijen | Jalan ditutup dan jadi pasar, terjadwal jam 6 sampai 10 |
| Minimal 8 kejadian | 12: motor mogok, penjual keliling, saling klakson, parkir dipandu, hujan dan berteduh, pengamen, kucing menyeberang, perbaikan jalan, main bola, penjemputan, merpati, dan foto bersama |
| Tidak berulang | Kejadian yang sama menunggu minimal 5 menit |

Keputusan: jumlah orang tetap (pool). Orang yang tertinggal di belakang dipakai lagi di depan, di luar pandangan. Susunan lapak pasar adalah rancangan sendiri, bukan salinan.

## Bukti
Diam 60 detik di tiga tempat: [Ijen](bench/tahap2/diam-ijen.jpg), [Tugu](bench/tahap2/diam-tugu.jpg), [Kayutangan](bench/tahap2/diam-kayutangan.jpg). Aturan di atas dijaga `tests/life.test.ts`.

## Rute uji, RTX 3050, 1920x1080, jam 16
| | Tahap 0 | Tahap 2 |
|---|---|---|
| FPS rata-rata | 32,9 | 33,2 |
| 1% terendah | 19,5 | 14,7 |

Dua pengukuran itu terjadi saat kartu grafis 89 sampai 90 °C dan berjalan di 223 sampai 228 MHz dari 2.100 MHz.

## Jam pasar
Hari bebas kendaraan di Ijen berlangsung Minggu 06.00 sampai 10.00 WIB: [JatimTimes, 13 Juni 2025](https://jatimtimes.com/baca/339304/20250613/200400/) dan [JatimTimes, 3 Agustus 2025](https://jatimtimes.com/baca/342961/20250803/165800/). Jadwal akhir 2026 **belum terverifikasi**.

## Belum
- Parkir dipandu dan penjemputan baru dites lewat kode, belum dilihat di layar.
- Tahap 1 tidak pernah disetujui, jadi peringanan tanah dan jalan belum dikerjakan. Isi Tahap 3 belum pernah dikirim.
- Kepadatan di HP asli belum diuji.
