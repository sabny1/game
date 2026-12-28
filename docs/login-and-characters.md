# Rencana: login Google, wallet otomatis, PIN, dan pilih karakter

Disusun 26 Des 2026, 15:30 WIB, disetujui dan dikerjakan sore itu. Permintaan pemilik: setelah loading, pemain login Google atau menghubungkan wallet Stellar; login Google otomatis membuat wallet; ada menu lihat private key yang tidak bisa dilihat developer; pembayaran cukup dengan kata sandi buatan pemain, tanpa popup web3; lalu pilih karakter cowok atau cewek.

## Alur
1. Layar loading dengan kartu login di atasnya: **Continue with Google**, **Connect Stellar wallet**, dan tamu (usulan).
2. Login Google pertama kali: wallet Stellar testnet dibuat dan diisi, lalu pemain membuat PIN 6 angka.
3. Pilih karakter, lalu masuk game. Kunjungan berikutnya langsung ke game.
4. Bayar: isi PIN, selesai.
5. Menu akun: alamat, saldo, ganti karakter, lihat private key (Google memastikan ulang dulu), keluar.

## Fakta yang dicek (26 Des 2026)
- [F] Privy: "neither you nor Privy can ever access your user's private key"; kunci dirakit di domain terpisah. [Export](https://docs.privy.io/wallets/wallets/export)
- [F] `@privy-io/react-auth` 3.54.0, modul `extended-chains`: `useCreateWallet`, `useSignRawHash`, `useExportWallet`. Catatan rilis menyebut ekspor Stellar dalam format StrKey (`S...`). [Changelog](https://docs.privy.io/changelogs/react-auth)
- [F] Popup konfirmasi bisa dimatikan dengan `showWalletUIs: false`. [Dokumen](https://docs.privy.io/recipes/react/manage-wallet-UIs)
- [F] Pengaman tambahan Privy hanya passkey, TOTP, dan SMS. Tidak ada PIN buatan sendiri. [MFA](https://docs.privy.io/authentication/user-authentication/mfa/overview)
- [F] Google bisa dipakai dengan kredensial bawaan Privy selama pengembangan. Login Google bisa gagal di browser dalam aplikasi. `http://localhost:port` didukung.
- [F] Situs Privy menyebut 50 ribu tanda tangan per bulan gratis. [Harga](https://www.privy.io/pricing)
- [F] `@creit.tech/stellar-wallets-kit` 2.8.0 untuk Freighter dan wallet lain.
- [F] MetaMask Embedded Wallets menyerahkan kunci ke aplikasi, jadi tidak cocok dengan syarat "developer tidak bisa melihat".

## Asumsi dan yang belum terbukti
- Popup benar-benar tidak muncul untuk tanda tangan Stellar. Halaman Privy hanya memberi contoh Ethereum dan Solana.
- Login Google mengalihkan halaman, sehingga game dimuat ulang. Karena itu kartu login ditaruh di layar loading.
- Pembuatan wallet, tanda tangan ke kontrak kita, dan ekspor kunci di testnet.

## Batas keamanan PIN
Sejak 28 Des 2026: membuat PIN baru hanya bisa sesudah login Google yang baru saja terjadi, dan private key hanya terbuka kalau login Google-nya kurang dari lima menit lalu, ditambah PIN. Kalau belum, tombolnya mengantar ke Google lalu kembali ke game; PIN, karakter, dan tempat terakhir tetap ada. Batasnya: kalau akun Google masih terbuka di perangkat itu, Google bisa meloloskannya tanpa kata sandi. Belum dites dengan akun Google sungguhan.

PIN adalah kunci di game, bukan kunci wallet. Orang yang memegang perangkat dengan sesi masih terbuka dan paham teknis bisa melewatinya. PIN disimpan sebagai hash di perangkat itu, jadi perangkat baru membuat PIN baru; lupa PIN berarti login Google ulang. Untuk uang sungguhan perlu passkey.

## Karakter
- Cowok: dasar `rangga` (wajah paling bersih), baju jalanan.
- Cewek: dasar `nadia`, rambut dibuka dari wajah dan raut dihaluskan.
- Keduanya dibuat sebagai model baru dengan baju terpisah, supaya baju dari toko tetap bisa dipakai, dan tidak kembar dengan warga kota.

## Dibutuhkan dari pemilik
Akun Privy, aplikasi baru dengan login Google aktif, dan **App ID** (bukan rahasia). App Secret tidak dibutuhkan dan jangan dikirim.

## Pembagian dengan sesi game (26 Des 2026)
- Sesi landing: login, wallet, PIN, dan pilih karakter.
- Sesi game: gerakan karakter di `src/game/Player.tsx` dan `src/game/people.ts`. Dua file itu tidak disentuh sesi landing sampai gerakannya selesai.
- Wajah, rambut, dan baju bisa dikerjakan lebih dulu. Model akhir baru di-bake setelah format rangkanya pasti.

## Status, 26 Des 2026 15:50 WIB
| Bagian | Status |
|---|---|
| Layar login, PIN, pilih karakter, menu akun | Jadi. Dicek di 1440x900, 820x1180, 390x844, 360x640, 844x390 |
| Tamu: masuk, isi saldo, masuk ulang, keluar | Jadi, dites di testnet |
| Bayar kopi dan baju dengan PIN | Jadi, dites di testnet dengan **wallet uji yang hanya menandatangani hash**, meniru cara Privy |
| Login Google lewat Privy | Kode terpasang. **Belum pernah dites**, karena App ID belum ada |
| Lihat private key | Tombol dan PIN jalan. Jendela Privy **belum dites**, alasan yang sama |
| Connect wallet Stellar | Pemilih wallet terbuka. **Belum dites dengan wallet sungguhan** |
| Karakter di dalam game | Model `public/models/player-man.glb` dan `player-woman.glb`, dipasang di `Player.tsx` lewat `useAccount((s) => s.character)`. Rangga dan Nadia sudah tampil dan berjalan di game (26 Des 2026) |
| Foto karakter | Jadi, dirender dari model yang sama |

Bukti testnet: [kopi 2,50 USDC](https://stellar.expert/explorer/testnet/tx/d2d3a5309c0dd0920ff8fce0e8c5d0b650bf3d55ab5233274d01dffa1ee55d02), [baju 9,00 USDC](https://stellar.expert/explorer/testnet/tx/087e95387f0012d5839ea4264fe8fe418fe2b87ad9db989597ec9f71ad42d0e7).

## Kode
| File | Isi |
|---|---|
| `src/chain/signer.ts` | Satu bentuk penandatangan untuk kunci tamu, Privy, dan wallet sendiri |
| `src/account/account.ts` | Siapa yang main, langkah masuk, minta PIN, keluar |
| `src/account/pin.ts` | PIN 6 angka: PBKDF2 310 ribu putaran, 5 kali salah lalu PIN dibuang dan harus login ulang |
| `src/account/Google.tsx` | Privy, dimuat hanya saat dipakai |
| `src/account/own-wallet.ts` | Stellar Wallets Kit, dimuat hanya saat dipakai |
| `src/account/Gate.tsx`, `PinDialog.tsx`, `AccountPanel.tsx` | Tampilan |

App ID ditaruh di `.env` sebagai `VITE_PRIVY_APP_ID` (contoh di `.env.example`). Wallet sendiri tidak otomatis diisi, karena itu akan memunculkan permintaan tanda tangan; pemain menekan tombol isi saldo di kasir. Tiap akun punya catatan pesanan sendiri.

## Model Rangga dan Nadia
Dibuat oleh `scripts/blender/mains.py` dengan alat dari `students.py`, tanpa mengubah warga kota. Isinya sama dengan `player.glb`: `self`, `own-top`, `own-bottom`, menghadap -z, bobot lengan dan kaki di UV kedua. `tests/characters.test.ts` menjaga itu.
- Kulit keduanya `warm`, karena lengan ikut model baju dan baju toko dibuat dengan kulit itu.
- Kaos Rangga ditenun pucat dan diwarnai gelap oleh game (`PLAIN` di `Player.tsx`), supaya hitamnya tidak merembes ke kulit di tekstur.
- `face.py` dapat tiga pilihan baru: `eyes`, `cheeks`, `smile`. Nilai bawaannya tidak mengubah wajah lama.

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P scripts/blender/mains.py -- woman dress photo
```
Lalu `woman bake` dan `woman card`, kemudian `node scripts/build-city-assets.mjs mains cards`. Ganti kepala saja: `woman head`, lalu `woman bake self`.

## Peringatan paket (`npm audit`, 26 Des 2026)
Dua paket login membawa ratusan paket turunan. Peringatan sempat naik dari 2 menjadi 41 dan sekarang tinggal **18: 0 tinggi, 4 sedang, 14 rendah**. Versi yang sudah diperbaiki dipaksa lewat `overrides` di `package.json`: `axios` 1.23.0, `es-toolkit` 1.54.0, `semver` 7.8.6, `ws` 8.23.4, `zod` 4.6.7, `uuid` 11.1.1.

Yang tersisa berasal dari `elliptic` (belum ada versi perbaikannya) dan `stream-json` (versi barunya merusak `jayson`, sudah dicoba). Isi build browser sudah diperiksa lewat source map: `elliptic`, `secp256k1`, `jayson`, `stream-json`, `@hot-wallet/sdk`, dan `@solana/web3.js` tidak ikut terkirim ke pemain.

## Koreksi soal private key
Kalimat Privy "neither you nor Privy can ever access" berlaku untuk **jendela ekspor**. Paketnya juga punya fungsi eksperimental `useGetWalletPrivateKey` yang memberi kunci ke aplikasi; tipenya hanya menyebut Ethereum dan Solana. Kode kita tidak memakainya dan tidak boleh memakainya. Jadi jaminannya: kunci tidak pernah masuk kode kita, dan itu bisa diperiksa di repo.

## NFT memori sebagai simpanan game (26 Des 2026)
Usul pemilik: setelah login, game memanggil NFT memori di wallet pemain dan mengembalikan keadaannya. Disetujui dan dibangun 26 Des 2026.

| Isi | Kapan dicatat |
|---|---|
| Karakter | Saat dipilih atau diganti |
| Baju yang dibeli, dan mana yang dipakai | Sesudah pembayaran masuk. Baju yang cuma dicoba tidak ikut. Pesanan yang dibatalkan atau dikembalikan menghapusnya |
| Tempat yang pernah dikunjungi | 12 tempat di `src/memory/places.ts`, satu bit per tempat. Urutannya tidak boleh berubah |
| Misi selesai | Terisi dari misi di `src/missions/` lewat `finishMission(nomor)` di `src/memory/memory.ts`, daftar nomor di bawah |

**Nomor misi** (disepakati dengan agent game 26 Des 2026, artinya tidak boleh berubah): 0 bertemu Pak Darmo dan Raka; 1 sampai 3 suku cadang (Forged Manifold, Custom Coilovers, Hand-Wired Harness); 4 kopi atau bantuan Bu Ratna; 5 menang balapan malam lawan Galang, "Malam Roda Teduh" (sampai 26 Des 2026: test drive); 6, 7, 8 arah bengkel (race, restore, daily; yang terkecil dipakai kalau lebih dari satu); 9 antar barang pertama; 10 sampai 18 foto landmark; 19 sampai 31 kosong.

- **Kontrak** `contracts/memori`: satu NFT per wallet, hanya pemiliknya yang bisa menulis, tidak bisa dipindahtangankan. Mengikuti [SEP-50](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0050.md) v0.2.0 (diperbarui 11 Des 2026, status Draft). Gambar dan keterangannya dibuat kontrak sendiri, tanpa hosting.
- **Testnet:** `CBA6NOWN3JP4VZRYMOD5ALOPSAZBEESX6OSNKFJP3U2SP7X5NUFPJDKL`. Bukti di [proof-memori.json](proof-memori.json).
- **Google dan tamu:** tersimpan sendiri, 4 detik sesudah perubahan, menunggu kalau sedang membayar. **Wallet sendiri:** lewat tombol **Save to my wallet** di Settings, karena wallet-nya selalu bertanya.
- **Membaca** tidak butuh transaksi. Kalau testnet tidak menjawab dalam 6 detik, pemain memilih karakter seperti biasa dan game bertanya lagi. Game tidak pernah menulis sebelum tahu isi yang lama.
- **Isinya publik.** Nama, email, alamat rumah, dan ukuran badan tidak pernah ikut.
- **Ini simpanan game, bukan bukti beli.** Pemilik wallet bisa menulis apa saja ke memorinya sendiri.
- **Transaksi satu akun sekarang antre** (`src/chain/turns.ts`), supaya simpanan dan pembayaran tidak berebut nomor urut.
- Fungsi `forget` di kontrak menghapus memori. Belum ada tombolnya di game.
- Penjual yang mengembalikan uang saat game pemain tertutup: bajunya tetap ada di memori.
