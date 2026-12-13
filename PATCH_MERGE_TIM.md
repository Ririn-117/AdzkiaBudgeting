# Integrasi pembaruan main (3) dengan kandidat 3NF final

## Baseline
- Snapshot awal: `AdzkiaBudgeting-main (2).zip`.
- Snapshot pembaruan tim: `AdzkiaBudgeting-main (3).zip`.
- Versi 3NF: ZIP awal + patch kumulatif Finalisasi (termasuk Draft, Pelaporan, Restore UI, Visual Polish).
- Ini overlay kumulatif, bukan checkout Git atau dump DB aktual. Tidak mengubah remote.

## Hasil perbandingan
191 file berbeda antara main (2) dan main (3), tanpa penambahan/penghapusan file. Perubahan fungsional registrasi berada di `src/components/auth/RegisterForm.jsx` dan `backend/src/routes/auth.routes.js`. Perubahan lain adalah penghapusan komentar, perubahan format/empty block tanpa efek bisnis yang teridentifikasi, serta pemadatan README. 134 file upstream yang tidak berbenturan disalin, 21 digabung otomatis, 30 digabung selektif hanya pada penghapusan komentar yang cocok, 1 schema 3NF dipertahankan, 2 migrasi lama tetap tidak aktif, 3 file (README dan registrasi) diproses khusus. Komentar baru 3NF dan komentar yang berbenturan tidak dipaksa dihapus. Audit parser TypeScript atas sumber selain registrasi, test dan dokumentasi tidak menemukan perbedaan kode tercetak setelah komentar dan whitespace terkait dinormalisasi; ini bukan jaminan uji runtime. Penghapusan directive ESLint dari main terbaru dapat memunculkan lint warning/error yang sebelumnya disembunyikan. Lint belum dijalankan.

## Registrasi
- Form registrasi persis dari main (3): unit wajib hanya pada role Unit/Prodi; pilihan Yayasan dibagi 3; nilai unit dikosongkan saat beralih ke non-unit.
- Backend menyimpan label jabatan dan employment status seperti perubahan tim, tetapi juga menyimpan `yayasan_category` melalui adapter 3NF menjadi FK `users.yayasan_category_id`. Role tetap `yayasan` di `user_roles` dan tidak dibuat role baru.
- Registrasi self-service Yayasan tanpa bidang ditolak agar akun tidak terbentuk tanpa kewenangan kategori. Administrator tetap tidak dapat mendaftar mandiri. Unit/Prodi tetap langsung aktif, role lain pending seperti versi awal. Unit opsional yang valid dari klien lama non-unit tetap diterima seperti upstream; unit tidak dikenal pada non-unit diabaikan.
- Tidak ada backfill otomatis kategori akun lama berdasarkan nama/jabatan. Akun lama dengan kategori kosong perlu diperiksa oleh admin; tidak ditebak.
- Tidak mengubah pembuatan akun manual pada halaman Administrator (tidak ada perubahan fungsional pada fitur tersebut di upstream), login, pengajuan, pencairan, LPJ, substitusi, pelaporan atau CSS aktif selain pembersihan komentar upstream.

## Pasang di folder uji AdzkiaBudgeting-3nf (bukan project utama)
Hentikan backend dan frontend, XAMPP tetap berjalan. Dari folder utama **AdzkiaBudgeting-3nf**:

```sh
pwd
unzip -o ~/Downloads/AdzkiaBudgeting-3NF-Patch-Merge-Tim.zip -d .
cd backend
npm run upgrade:3nf -- --check
```
Pastikan target adalah DB 3NF yang benar. Jika preflight `already: true`, tidak perlu upgrade ulang. Jika `already: false`, kedua backend harus berhenti dan jalankan backup+upgrade final:

```sh
npm run upgrade:3nf -- --backup-dir "$HOME/AdzkiaBackup-3NF-$(date +%Y%m%d-%H%M%S)"
```
Jika preflight gagal, berhenti; jangan menimpa atau menghapus database. Baca FINALISASI_3NF.md. Jika patch final telah dipasang dan database final, merge akun ini tidak menambah tabel/kolom atau memerlukan upgrade baru. `.env`, `.git`, uploads, node_modules dan dump aktual tidak disertakan. Jangan menjalankan seeder force atau migrasi 24-ke-32 lagi pada DB yang sudah dipakai. Pastikan tidak ada perubahan lokal lain yang belum dibackup sebelum unzip.

```sh
npm run test:unit
npm run dev
```
Terminal kedua dari root: `npm run dev`. Bila dependency belum terpasang, gunakan `npm ci` di root/backend sesuai kebutuhan. Tidak ada dependency baru. Refresh browser. Uji registrasi Unit/Prodi (unit wajib), BKPU, WR II, Bendahara, Rektor (tanpa unit), tiga bidang Yayasan, persetujuan Administrator, login dan laporan sesuai kategori. Jangan gunakan email pengguna nyata untuk tes; buat akun uji dan gunakan DB uji jika tidak ingin menambah akun di DB transaksi.

## Verifikasi tambahan
Dari backend `npm test` (database uji bernama `adzkia_ebudgeting_3nf_test`, force seed; jangan dijalankan jika database itu berisi data penting; pisahkan UPLOAD_DIR sesuai FINALISASI_3NF.md). `npm run build` dari root. Unit 90/90 lulus, termasuk 10 test baru registrasi; 226 file JS/JSX/MJS diparsing tanpa syntax error. Build belum berjalan (Vite tidak terpasang); integration test API berhenti sebelum mulai (xlsx tidak terpasang), MySQL/MariaDB tidak tersedia di lingkungan pembuat. Lihat HASIL_MERGE_TIM.txt. DDL dan tiga salinan SQL 3NF tidak berubah dari patch finalisasi. 32 tabel, 15 view.

## Pindah ke main setelah uji lokal lulus
Paket ini juga kumulatif terhadap snapshot main (3). Jangan unzip ke checkout yang memiliki perubahan yang belum diamankan atau commit lebih baru yang belum diaudit. Jangan langsung push. Ikuti FINALISASI_3NF.md dan tinjau diff terhadap main terbaru. Unzip tidak menghapus file lama: empat file aktif lama (`backend/database/adzkia_ebudgeting.sql`, `database/adzkia_ebudgeting.sql`, `backend/src/database/paguDisbursementMigration.js`, `backend/src/database/substitutionMigration.js`) harus ditangani sesuai panduan ketika mengintegrasikan ke main, bukan dengan menghapus DB XAMPP. Jika kedua proyek memakai database 3NF yang sama, cukup arahkan konfigurasi lokal dan lokasi dokumen; backup dahulu. File legacy yang diarsipkan berasal dari source awal, bukan dump terbaru. Jangan commit .env, dump transaksi, upload, atau kredensial. Tidak ada push/merge remote yang dilakukan.
