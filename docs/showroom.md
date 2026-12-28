# Showroom motor dan mobil

Status 28 Des 2026, 07.15 WIB: **sudah jadi dan tersambung ke game, belum di-commit.** Ide pemilik, dikerjakan lewat agent game ([next-plan.md](next-plan.md)).

Nama di game: **Garasi Satu Motors**. Karangan, belum dicek apakah sudah dipakai usaha lain. Kalau mau ganti: `SHOWROOM_NAME` di `src/showroom/place.ts`, dan tulisan "GARASI SATU" di `paintLogo` (`Showroom.tsx`).

## Tempat
Jl. Brawijaya, x 30,94 z 293,91 (`facing` -0,307). Tanah kosong di peta, 26 x 18 m, tidak ada rumah yang dihapus. Rute dari Kedai Mampir sekitar 565 m. Ada titik merah di peta kota dan tombol "Way to the showroom" di HP game.

## Isi aula
- 21 kendaraan: 11 motor, 10 mobil. Semuanya dari `SALE` di `src/game/fleet.ts`. Kendaraan baru di `SALE` muncul sendiri, paling banyak 11 motor dan 10 mobil.
- Mobil sport dapat tempat terbaik: Kelud dan Coupe Volt di luar mengapit pintu; Kutilang, Coupe, dan Brantas di tengah barisan, lurus dari pintu.
- Motor berjajar di belakang kaca, dari murah ke mahal.
- Bangunan dari bentuk sederhana di kode. Tidak ada unduhan baru, tidak ada file Blender.
- Tidak ada penjual, dan pintu mobil pajangan tidak bisa dibuka.

## Alur pemain
1. Masuk jalan kaki lewat pintu tengah, dekati kendaraan, tekan `E` ("Look at the Brantas").
2. Panel: tenaga, top speed, 0 to 60 km/h, watak di tikungan, jalan basah, jarak satu tangki, harga. `‹ ›` atau tombol panah untuk kendaraan lain, `Esc` untuk menutup.
3. Tombol mengikuti keadaan:

| Keadaan | Yang tampil |
|---|---|
| Tamu | Sign in to buy |
| Belum punya dompet OJIR | Take your first 200 OJIR |
| OJIR kurang | You need N more OJIR |
| Cukup | Buy for N OJIR |
| Sudah punya, belum keluar | Bring it to the door |
| Sudah punya, sedang di luar | Tempatnya sekarang: di depan pintu atau di kota |
| Akun developer | Free for you |
| Sedang misi | Not now. Finish your mission first. |

4. Sesudah dibayar, kendaraan menunggu di tepi jalan depan pintu.

Pembayaran lewat `buyVehicle` (`src/online/purse.ts`) ke kontrak Griya di Stellar **testnet**. Menurut agent game (28 Des, pagi), `buy_part` untuk kendaraan sekarang juga mencetak NFT surat kendaraan ke pembeli lewat `contracts/bpkb` (alamat: `bpkbId` di `src/config/griya.json`). Nomor suratnya tampil di My vehicles di HP game, belum di panel showroom.

## Dari mana angkanya
Harga dari `SALE`. Tenaga, top speed, 0-60, dan watak dihitung `figuresOf` dari spesifikasi yang sama dengan yang menggerakkan kendaraan (`vehicles.ts`). Angkanya standar pabrik, tanpa part dari bengkel. Tes membandingkannya dengan fisika mobil.

## File
| File | Isi |
|---|---|
| `src/showroom/place.ts` | Letak, ukuran, tempat kendaraan, penghalang |
| `src/showroom/sale.ts` | Apa berdiri di mana, tawaran `E`, angka panel, mengeluarkan kendaraan |
| `src/showroom/Showroom.tsx` | Aula, lampu, papan nama, kartu harga, kamera |
| `src/showroom/SalePanel.tsx`, `showroom.css` | Panel |
| `tests/showroom.test.ts` | 11 tes |

Sambungan di file agent game: `layout.ts`, `spots.ts`, `errands.ts`, `input.ts`, `Scene.tsx`, `Rider.tsx`, `Online.tsx`, `CityMap.tsx`, `Phone.tsx`, `bake-city.mjs`. **Kalau `place.ts` berubah, jalankan `node scripts/bake-city.mjs`** (sekitar satu menit).

## Yang sudah dicek
- 11 dari 11 tes showroom lolos, 28 Des 07.03, dengan 10 mobil.
- Di browser, 1280x720 dan 844x390: aula dari jalan siang dan malam, bagian dalam, panel, tombol `E`, panah, `Esc`, peta.
- Satu pembelian sungguhan di testnet memakai dompet tes: ambil 50 OJIR, beli Pecel 100 seharga 20 OJIR, panel jadi "Yours". Status login disimulasikan di salinan tes. Ini **sebelum** NFT surat kendaraan dipasang.
- Sesudah NFT dipasang, agent game mengulangnya di browser dengan akun baru: Pecel 100 terbeli, sisa 30 OJIR, My vehicles menulis "Paper no. 23".
- FPS di Intel UHD, 1280x720, di dalam aula:

| Gambar | Dengan aula | Aula disembunyikan |
|---|---|---|
| Rendah | 53 sampai 55 | 70 sampai 74 |
| Tinggi | 14 | 17 sampai 18 |

## Yang belum dicek
- HP sungguhan, akun Google sungguhan dengan PIN, pengambilan gratis oleh developer, keadaan OJIR kurang di browser.
- Membeli mobil (yang dicoba baru motor).
- Tampilan di browser sesudah pohon di depan pintu dibuang dan kota dipanggang ulang, pukul 08:03. Menurut denah pohon terdekat sekarang 11,3 m dari pintu.
