# Riset dan sumber

Semua sumber diakses **25 Desember 2026**. Label: **[F]** fakta yang dibuka langsung, **[S]** hanya dari ringkasan hasil pencarian atau sumber sekunder, **[A]** asumsi, **[H]** hipotesis yang belum diuji.

## 1. Hackathon

Sumber: [Detail](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail), [Rules](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules), [Ideas](https://dorahacks.io/hackathon/stellar-hacks-full-orbit/ideas).

- [F] Deadline **30 Des 2026 03:00 WIB (UTC+7)**. Hitungan mundur DoraHacks adalah jam resminya.
- [F] Tanpa tema atau teknologi wajib. Testnet boleh.
- [F] Wajib: repo publik dengan README, sesuatu yang jalan di Stellar disertai contract ID atau tx hash, dan instruksi run (README "How to run" atau AGENTS.md; live link juga boleh). Video opsional.
- [F] Skor: working product 30, innovation 25, market fit 25, code quality 20. Seri dimenangkan skor working product.
- [F] **Hanya pekerjaan selama periode submission (mulai 14 Des) yang dinilai.** Klaim yang tidak bisa dikonfirmasi dianggap belum dikerjakan. Bagian mock harus disebut.
- [F] Hadiah untuk 10 besar: $3.000, $2.000, $1.250, $1.000, $750, lalu 5 × $400, dibayar dalam XLM. Payee wajib berusia 18+ dan lolos verifikasi identitas.
- [F] Yang disebut "already built (a lot)": mixer, paywall x402, marketplace agent, ZK KYC, proof-of-reserves, klon Battleship/poker. Game belanja tidak ada di daftar itu.

## 2. Kompetitor dan pengganti

| Produk | Yang sudah ada | Batas yang terbukti |
|---|---|---|
| [Roblox commerce products](https://create.roblox.com/docs/production/monetization/commerce-products) | [F] Jual barang fisik di dalam game lewat Shopify | [F] Pembeli hanya di AS. Penjual harus punya toko Shopify. Bundel benefit digital butuh rata-rata >100 ribu DAU dan >1 juta Robux per bulan, atau komitmen iklan ≥$50.000 per tahun |
| [NYELIP!](https://insyntive.com/kopo/) | [F] Game motor 3D di browser, memakai three.js r188 | [F] Tidak ada pembelian di halaman yang dibuka; monetisasinya iklan |
| [Iklan NYELIP!](https://insyntive.com/tbsimatupangendorse/) | [F] Menjual baliho, truk, dan running text Rp750 ribu–25 juta per minggu. Halaman itu mengklaim 126.873 pemain dan 4 brand per 24 Des 2026 (angka penerbit, tidak diaudit) | [F] Interaksi yang dijual adalah tayangan dan link keluar, bukan pesanan |
| [Walmart Realm / Emperia](https://www.retaildive.com/news/walmart-realm-immersive-virtual-store/717218/) | [S] Toko imersif berbasis web | [S] Angka konversi berasal dari vendor. Status akhir 2026 tidak terkonfirmasi |
| [Duo Duo Orchard, Pinduoduo](https://cityperspectives.smu.edu.sg/article/pinduoduo-empowering-farmers-e-commerce-platform) | [S] Game yang berujung kiriman buah sungguhan | [S] Terkunci di satu platform. Tidak ada studi yang mengisolasi efeknya ke retensi |
| E-commerce biasa | Cepat untuk pembeli yang sudah tahu mau apa | Game akan **kalah cepat** untuk kebutuhan ini |

Penelitian: [Papagiannidis dkk. 2017](https://eprints.ncl.ac.uk/219166) [S] mengaitkan lingkungan ritel 3D dengan enjoyment dan engagement, lalu purchase intention. Eksperimennya memakai kacamata khusus dan data glove, jadi tidak otomatis berlaku untuk browser HP.

### Entri Stellar yang berdekatan

Dicari lewat GitHub search dan README, **bukan daftar lengkap** (DoraHacks menampilkan 1.059 builds).

- Checkout merchant sudah ramai: [Waybill](https://github.com/Adriankf59/waybill), [Orbit Checkout](https://github.com/njuraevforce-sketch/orbit-checkout), [Rivelle](https://github.com/thisishaidee/rivelle).
- Kopi: [Lelang Kopi](https://github.com/AsepXy10/lelang-kopi-stellar) (escrow lelang), [Street Stamps](https://github.com/dnxcore/street-stamps) (kartu stempel bersama).
- Game: [Stellar Game Hub](https://github.com/Bitcoindefi/stellar-game-hub) (launcher, bukan toko barang).
- Tidak ditemukan dunia 3D yang menerima pesanan barang fisik. Artinya "tidak ditemukan dalam pencarian ini", bukan "belum pernah ada".

### Celah

Merchant sudah membayar untuk **terlihat** di game browser, tetapi pemain harus keluar dari game untuk membeli. Platform yang mendukung pembelian barang fisik di dalam game membatasi negara dan jenis toko. Celahnya: **kios yang bisa dibuka merchant kecil mana pun dan menerima pesanan di dalam dunia game**. Checkout Stellar atau tampilan 3D saja bukan celah.

- [H] Pemain mau memesan saat sedang bermain.
- [H] Merchant menilai pesanan lebih berharga daripada tayangan.

## 3. Sumber barang nyata

| Opsi | Hasil pemeriksaan | Kesimpulan |
|---|---|---|
| [Terminal API](https://www.terminal.shop/api) (kopi biji) | [F] Ada sandbox dan produksi. Sandbox tidak di-fulfill. Order butuh kartu Stripe. [FAQ](https://www.terminal.shop/faq): kirim hanya ke AS. Dari sini katalog produksi menjawab `{"data":[]}`, sandbox berisi 1 produk ($22) | Bisa membuktikan order sandbox, tidak menerima Stellar, dan butuh token akun lo |
| [Shopify Storefront API](https://shopify.dev/docs/api/storefront) | [F] Akses tanpa token mencakup produk dan cart. Diuji baca-saja ke 4 roaster: harga dan stok live terbaca, 3 di antaranya mencantumkan kirim ke Indonesia | Katalog nyata bisa dibaca, tetapi pembayarannya di checkout toko itu. Memajang brand mereka butuh izin |
| [Printful API](https://developers.printful.com/docs/) (pakaian) | [F] Ada order draft, estimasi biaya, ongkir, dan webhook | Butuh varian ukuran, alamat, ongkir, dan retur |
| [Crossmint](https://docs.crossmint.com/payments/headless/guides/physical-good-purchases) | [S] Beli Amazon/Shopify dengan kripto, alamat AS saja, produksi perlu akses sales | Dukungan Stellar tidak ditemukan |
| Merchant lokal, ambil di tempat | Tanpa ongkir dan alamat | Butuh satu merchant yang setuju. **Belum ada** |

## 4. Stellar

- [F] [Testnet](https://developers.stellar.org/docs/networks) memakai Protocol 30. Friendbot memberi 10.000 XLM ke alamat G atau C. Tidak ada reset lagi yang dijadwalkan di 2026; jadwal 2027 belum diumumkan.
- [F] [Stellar Asset Contract](https://developers.stellar.org/docs/tokens/stellar-asset-contract) membuat kontrak bisa memegang dan mengirim aset Stellar seperti USDC.
- [F] USDC testnet (issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`) punya likuiditas di DEX testnet: saat dicek, 100 USDC ≈ 53,5 XLM. Jadi wallet baru bisa mengisi diri tanpa faucet manual. Likuiditas ini bisa berubah. Issuer masih perlu dicocokkan dengan halaman Circle, yang gagal terbaca.
- [F] RPC publik testnet menyimpan riwayat 120.960 ledger (sekitar 7 hari). Status pesanan harus disimpan di storage kontrak, bukan mengandalkan event.
- [F] [Smart Account Kit](https://github.com/stellar/smart-account-kit) v0.11.1 (9 Des 2026) mendukung passkey, tetapi README-nya menyatakan software ini **belum diaudit**.
- [F] [Privy](https://docs.privy.io/wallets/wallets/export) dan Stellar Wallets Kit untuk login dan wallet, dicek 26 Des 2026: [catatan lengkap](login-and-characters.md).
- [F] [SEP-50, Non-Fungible Tokens](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0050.md) v0.2.0, status Draft, diperbarui 11 Des 2026 (dibaca 26 Des 2026). Dipakai kontrak memori. Penyimpangan kita: transfer dan persetujuan selalu ditolak, karena memori milik pemainnya.
- [F] [Relayer proxy](https://github.com/stellar/smart-account-kit/tree/main/relayer-proxy) punya allowlist (panggilan wallet, transfer token, deployment), CORS eksplisit, dan rate limit. Panggilan langsung ke kontrak kita belum tentu diterima. **Harus diuji dulu.**
- [S] [Trustless Work](https://docs.trustlesswork.com/trustless-work) menyediakan escrow siap pakai di Stellar. Katalog, stok, dan kode ambil tetap harus dibuat sendiri.

## 5. Hukum dan privasi

Bukan nasihat hukum.

- [S] UU 7/2011 Pasal 21 mewajibkan rupiah untuk transaksi pembayaran di Indonesia, dengan pengecualian ([Hukumonline](https://www.hukumonline.com/berita/a/bi-keluarkan-aturan-kewajiban-penggunaan-rupiah-lt5527bdc671422/)).
- [S] BI menyatakan virtual currency dilarang sebagai alat pembayaran ([siaran pers 2018](https://www.bi.go.id/id/publikasi/ruang-media/news-release/Pages/sp_200418.aspx)). Laporan 2026 menyebut stablecoin tetap tidak boleh jadi alat bayar langsung ([contoh](https://pintu.co.id/en/academy/post/complete-guide-to-crypto-asset-regulation-in-indonesia-2026)). Naskah aturan 2026 belum dibaca.
- Dampak: **jangan mengklaim siap dipakai kafe Indonesia dengan USDC.** Demo memakai testnet. Pasar produksi harus yurisdiksi yang mengizinkan.
- Ambil di tempat membuat alamat, telepon, dan email tidak perlu dikumpulkan. Yang terlihat publik on-chain: alamat wallet, item, jumlah, dan waktu.

## 6. Cara membangun kota, 26 Desember 2026

Rockstar tidak menerbitkan cara mereka membuat gedung, jadi yang di bawah ini analisis pihak ketiga atau contoh studio lain.

- [Studi gambar GTA V](https://www.adriancourreges.com/blog/2015/11/02/gta-v-graphics-study/): kota dimuat bertahap, benda jauh disederhanakan.
- Potongan muka gedung dan tekstur yang dipakai ulang: [80.lv, Sanxia Street](https://80.lv/articles/005cg-001agt-sanxia-street-1940-modular-approach-trim-sheets-decals).
- Contoh Three.js untuk benda jauh: [batch LOD](https://threejs.org/examples/webgl_batch_lod_bvh.html), [diskusi manfaat LOD](https://discourse.threejs.org/t/when-is-it-actually-beneficial-to-use-lod-in-three-js-for-performance/87697).

## 7. Keterbatasan riset

- Tidak ada wawancara pengguna atau merchant.
- Telegram, Discord, X, dan komentar TikTok tidak ditelusuri.
- Asal game di video TikTok tidak diketahui. Mirip NYELIP!, tetapi tidak terkonfirmasi sama.
