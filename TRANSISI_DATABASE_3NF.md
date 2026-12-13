> **Catatan versi:** Dokumen ini mencatat tahap sebelumnya (14 view). Untuk finalisasi import_errors, skema 15 view, backup dan cara upgrade, gunakan `FINALISASI_3NF.md` dan `AUDIT_FUNCTIONAL_DEPENDENCY_3NF.md`. Jangan ikuti perintah lama jika bertentangan dengan panduan terbaru.

# Transisi Adzkia E-Budgeting ke 3NF

**Basis:** `AdzkiaBudgeting-main (2).zip`, commit `8b24acd73271c6503bb631476284e49f0a176022`, dan rancangan `Normalisasi 3NF Adzkia E-Budgeting.pdf`.

## Status dan batasan

Ini adalah versi implementasi **kandidat uji/staging**, bukan rilis produksi yang telah lolos pengujian MySQL. Source frontend dan backend lengkap ada dalam ZIP. Tidak ada data pada server pengguna yang diubah. Skema fisik berisi 32 tabel; 14 view kompatibilitas menyediakan nilai turunan bagi API. `normalizedQueries.js` adalah lapisan transisi yang memetakan query aplikasi lama ke penyimpanan relasional. Untuk pengembangan berikutnya, query baru sebaiknya menggunakan tabel/view 3NF secara eksplisit; lapisan ini bukan parser SQL umum.

## Cara menjalankan instalasi baru

1. Ekstrak ZIP ke folder baru. Jangan menimpa proyek lama. Pastikan Node.js 20+ dan MySQL 8 tersedia.
2. Dari folder `backend`, jalankan `npm ci` dan `cp .env.example .env` (macOS/Linux) atau `copy .env.example .env` (Windows). Isi `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, serta JWT secret sendiri.
3. Gunakan nama database kosong `DB_NAME=adzkia_ebudgeting_3nf`. Jalankan `npm run dev`. Backend otomatis membuat schema dan data contoh. Jangan menjalankan `seed --force` pada database produksi.
4. Dari root proyek, jalankan `npm ci`, lalu `npm run dev`. Buka URL yang ditampilkan Vite. Login dan data contoh sama seperti versi lama; untuk transaksi baru, buat periode aktif yang mencakup tanggal sekarang dan alokasi yang sesuai.

## Migrasi data MySQL yang sudah ada

**Jangan menjalankan server baru sebelum migrasi selesai.** Prosedur menggunakan salinan database terpisah. Sumber harus telah diinisialisasi dengan versi lama yang memiliki 24 tabel, termasuk migration substitusi dan pencairan pagu. Dump historis 20 tabel tidak langsung memenuhi prasyarat ini.

1. Hentikan backend lama dan seluruh penulisan database. Buat backup `mysqldump` dari database sumber (termasuk seluruh tabel), serta salin direktori `backend/uploads` atau `UPLOAD_DIR` yang dikonfigurasi. Pastikan file dapat dipulihkan. Jangan membagikan file backup ke publik.
2. Isi `.env` backend baru dengan koneksi MySQL yang sama dan `DB_NAME=adzkia_ebudgeting_3nf` (nama berbeda dari sumber). Bila sudah membuat database target dengan seed, gunakan nama target baru yang belum memiliki data transaksi.
3. Dari `backend`, jalankan:

   ```bash
   npm ci
   LEGACY_DB_NAME=adzkia_ebudgeting npm run migrate:3nf
   ```

   Pada PowerShell: `$env:LEGACY_DB_NAME='adzkia_ebudgeting'; npm run migrate:3nf`.

4. Script `src/database/migrate3nf.js` membaca sumber pada snapshot read-only, memeriksa nominal RAB, relasi LPJ/pencairan, dan kredit substitusi, lalu membuat target dan menyalin data dalam transaksi. Verifikasi jumlah baris, primary role, pagu, total RAB, realisasi, SILPA, dan saldo kredit sebelum commit. Data sumber tidak dihapus maupun ditulis. Jika nilai finansial tidak sama, migrasi dihentikan dan transaksi target di-rollback; DDL/master baru mungkin tetap ada. Periksa pesan error dan rekonsiliasi data sumber terlebih dahulu. Jangan mengubah nilai hanya untuk melewati validasi.
5. Salin folder upload lama ke lokasi `UPLOAD_DIR` baru tanpa mengganti nama/path file. Jalankan backend baru dan uji seluruh role. Gunakan database lama dan source lama untuk rollback jika uji gagal. Jangan menerima transaksi produksi di target sampai pengujian selesai, karena rollback setelah transaksi baru masuk perlu rekonsiliasi tambahan.

## Struktur implementasi

- `backend/src/database/schema3nf.sql`: 32 base table dan view proyeksi. File ini adalah schema utama yang dibaca saat startup. Salinan SQL tersedia di `database/adzkia_ebudgeting_3nf.sql` dan `backend/database/adzkia_ebudgeting_3nf.sql`.
- `schema.js`: inisialisasi 3NF, seed master roles, kategori, dan workflow. Database lama dikenali dari kolom `users.role` dan ditolak agar tidak tertimpa.
- `normalizedQueries.js`: adapter pembacaan dan penulisan; pemecahan role, kategori, approval, import Excel, dan notification actions; nilai API lama diproyeksikan tanpa kolom turunan fisik.
- `mysqlWorker.js`: integrasi adapter, transaksi atomik untuk operasi komposit, serta locking tabel fisik.
- `migrate3nf.js`: migrasi offline dengan validasi sumber dan target.
- `database/legacy/`: dump SQL lama dan migration lama, hanya sebagai arsip referensi. Jangan mengimpor dump ini ke database 3NF.
- `tests/normalizedQueries.test.js`: 15 unit test tambahan untuk pemetaan. `tests/financeWorkflow.test.js`: pengujian integrasi keuangan terisolasi, memerlukan MySQL.

## Delapan tabel tambahan

`roles`, `activity_categories`, `workflow_stages`, `disbursement_approvals`, `import_groups`, `import_items`, `import_errors`, `notification_actions`.

`users.role`, role permission surrogate key, nominal periode dan alokasi, subtotal RAB, total pengajuan, atribut workflow turunan, data approval berulang, JSON import, JSON notifikasi, dan nominal kredit substitusi tidak lagi disimpan sebagai kolom fisik lama. Rekening transaksi, nominal dana dicairkan pada LPJ, audit snapshot, dan tanggal transaksi tetap dipertahankan.

## Keputusan implementasi / perbedaan dari rancangan PDF

- LPJ historis non-itemized dapat memiliki total realisasi tanpa rincian pengeluaran. `lpjs.legacy_realization` menyimpan angka agregat asli tersebut sebagai fakta historis, bukan rincian yang direkayasa. Untuk LPJ baru atau yang sudah dirinci, nilai ini `NULL`; realisasi dihitung dari `lpj_item_realizations`. Ini satu pengecualian terhadap penghapusan nominal LPJ lama pada rancangan PDF.
- Import lama dapat menambahkan RAB beberapa kali ke pengajuan yang sama. Karena itu `import_groups.submission_id` tidak diberi unique constraint global; validasi bulk mencegah konfirmasi ulang per kelompok. `imported_code` dan `imported_status` menjaga hasil saat konfirmasi, bahkan bila pengajuan kemudian dihapus. `excel_imports.format_version` membedakan format lama dan format Pengajuan/RAB. `import_errors` memiliki relasi opsional ke group dan item agar pesan validasi baris tidak hilang.
- `period_unit_allocations.percentage` menggunakan DECIMAL berpresisi 10 angka desimal agar pembulatan nominal tetap dekat dengan perhitungan lama. Bila periode aktif lama sama sekali tidak mempunyai total pagu maupun alokasi, tetapi pagu unit tersimpan, script merekonstruksi total dan persentase dari nominal unit; hanya untuk kasus tunggal tersebut. Kasus lain yang berbeda dihentikan untuk rekonsiliasi.
- Atribut tampilan turunan (sumber pagu, label posisi, ringkasan/progres dokumen, dan judul LPJ) dihitung dari relasi sesuai rancangan. Teks tampilan dapat berbeda dari nilai lama yang pernah diketik manual; database sumber dan dump arsip tetap menjadi rujukan historis. Persetujuan lama dengan pelaku tak diketahui tidak diberi identitas palsu; `actor_id` dapat kosong.
- Role primer diprioritaskan; urutan role tambahan menjadi alfabetis. `approved` tetap memiliki proyeksi `locked` lama untuk pagu, tetapi perubahan RAB disetujui ditolak oleh endpoint untuk mencegah penghapusan realisasi yang menjadi sumber SILPA. Persetujuan ulang di luar tahap WR II/Yayasan ditolak dan fallback pembuatan pengajuan tanpa item RAB dihapus. Status pencairan tertunda yang lengkap diperiksa sebelum LPJ final. Perubahan ini diperlukan agar data finansial terhitung tidak rusak.
- Default pagu tersembunyi saat admin membuat unit diubah menjadi 0; pagu diperoleh melalui alokasi periode, bukan lagi nominal default 300 juta. Jika API lama memasok pagu unit, adapter mengubahnya menjadi persentase alokasi periode aktif dan menolak alokasi melebihi total distribusi. Layout frontend tidak dirombak.
- Sebagian tipe nominal tetap DOUBLE mengikuti source dan rancangan. Ini bukan konversi menyeluruh ke DECIMAL. Kesesuaian pembulatan, ketahanan concurrency, integritas relasi, dan performa view harus diuji pada MySQL aktual.

## Pengujian

```bash
cd backend
npm run test:unit
npm run test:finance
```

Hasil lingkungan pengerjaan: **46/46 unit test lulus** (31 lama, 15 baru). Pengujian baru mencakup jumlah tabel, penghilangan kolom fisik lama, view rewriting, parameter SQL, role, kategori, alokasi, workflow, approval, LPJ, kredit, import, notifikasi, dan locking dengan koneksi mock. Seluruh file JavaScript backend aktif diperiksa sintaks dengan `node --check`.

Belum dijalankan: instalasi dependency penuh, eksekusi DDL di MySQL, migrasi data aktual, integration test, dan build/UI frontend; lingkungan tidak memiliki MySQL server/dependency npm. `npm ci --offline` gagal karena dependency belum tersedia dalam cache. Suite API lama juga berisi pengujian endpoint LPJ yang sudah dinonaktifkan sejak source asal; suite itu perlu diperbarui sebelum dipakai sebagai bukti regression test penuh. Jangan menganggap lulus unit test sebagai bukti sistem siap produksi.

## Checklist sebelum production cutover

- [ ] Buat backup dan uji restore database + upload.
- [ ] Pastikan `SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'` menghasilkan 32.
- [ ] Uji login seluruh 7 role, switch role, role permission, reset password, dan user management.
- [ ] Buat unit dan periode; cocokkan belanja wajib, distribusi, dan sisa pagu.
- [ ] Uji draft, submit, revisi, penolakan, dan persetujuan RKAT.
- [ ] Uji pagu dua termin, BKPU, Yayasan per kategori, dan Bendahara.
- [ ] Uji LPJ sementara/final, revisi, unggah bukti, dan kredit substitusi.
- [ ] Uji pencairan substitusi, reservasi saldo, dan saldo setelah LPJ final.
- [ ] Uji import Excel satuan dan bulk, error, pemilihan sebagian, konfirmasi ulang, dan format RAB lama.
- [ ] Cocokkan nominal dan jumlah data dashboard setiap role sebelum/sesudah migrasi; pastikan dokumen lama dapat diakses.
