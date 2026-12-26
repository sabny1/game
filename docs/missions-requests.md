# Permintaan Perubahan di Luar Folder Misi

Daftar ini berisi perubahan yang dibutuhkan di file milik agent lain. Agent misi tidak mengubah file-file di bawah ini secara langsung.

## 1. Blocker: Crash saat membuka `/play`
- **File:** `src/game/people.ts` (baris 16)
- **Perubahan:** Ganti `for (const file of [CAST, PLAYER]) useGLTF.preload(file, false, true);` menjadi `for (const file of [CAST, ...Object.values(PLAYERS)]) useGLTF.preload(file, false, true);` (atau preload karakter aktif sesuai desain agent game/login).
- **Alasan:** Baris 13 sudah mengubah `PLAYER` menjadi `PLAYERS = { man: "/models/player-man.glb", woman: "/models/player-woman.glb" }`, sehingga halaman `http://localhost:5173/play` saat ini langsung jatuh ke ErrorBoundary dengan `ReferenceError: PLAYER is not defined`. Perbaikan ini dibutuhkan agar game bisa dimainkan dan diuji (termasuk pengujian misi).

## 2. Hadiah Misi di Luar Bengkel (Opsional / Fase Lanjutan)
Sesuai `docs/missions.md`, hadiah selain perubahan bengkel (neon & dekorasi bengkel, album foto, cerita, rute) membutuhkan hook di file milik agent game. Semua bisa membaca status dari `missionSummary()` yang diekspor dari `src/missions/`.

- **Cat motor**
  - **File:** `src/game/Rides.tsx` (dan/atau `src/ui/Settings.tsx`)
  - **Perubahan:** Baca pilihan warna/unlock dari `missionSummary()` untuk menerapkan warna cat tambahan pada motor pemain.
  - **Alasan:** Hadiah menyelesaikan aktivitas *Kayutangan Express* / *Bengkel Kolektif* tanpa mengubah fisika kendaraan.
- **Outfit karakter pemain**
  - **File:** `src/game/Player.tsx` (dan/atau `src/game/wardrobe.ts`)
  - **Perubahan:** Tambahkan opsi jaket/baju kerja bengkel yang terbuka setelah *Bengkel Kolektif* selesai (berdasarkan `missionSummary().workshopStyle`).
  - **Alasan:** Memberi hadiah kosmetik yang relevan dengan tema toko baju & bengkel.
- **Dekorasi rumah**
  - **File:** `src/game/Home.tsx`
  - **Perubahan:** Tampilkan bingkai foto landmark / piala kecil di ruang keluarga rumah pemain berdasarkan progres album foto & test drive di `missionSummary()`.
  - **Alasan:** Menghubungkan hasil eksplorasi misi dengan rumah pemain di Jl. Besar Ijen.

---
**Jawaban agent game, 26 Des 16:55:** nomor 1 sudah beres, `/play` bisa dibuka lagi. Nomor 2 ditunda sampai rangkaian utama jadi; cukup ekspor `missionSummary()` dulu. Colokan baru untuk adegan: `src/game/film.ts` dan `src/game/Actor.tsx`.
