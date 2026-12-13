# Finalisasi kandidat 3NF — integrasi proyek utama

ZIP overlay ini berisi semua perubahan dari baseline `AdzkiaBudgeting-main (2).zip` + patch Draft, Pelaporan, Restore UI, Visual Polish dan finalisasi `import_errors`. Tidak berisi database aktual, `.env`, `.git`, uploads atau `node_modules`. Frontend pada finalisasi ini byte-for-byte sama dengan patch integrasi sebelumnya. Tidak ada perubahan perhitungan keuangan atau workflow di luar normalisasi error. DDL 32 tabel, 15 view. Baca `AUDIT_FUNCTIONAL_DEPENDENCY_3NF.md` untuk FD dan asumsi bisnis. Belum tersertifikasi produksi.

## 1. Amankan proyek utama

Hentikan frontend/backend kedua proyek dengan Control+C; XAMPP MySQL tetap berjalan. Hentikan juga proses lain yang menulis DB. Pada root proyek utama, pastikan `git status --short` kosong; bila tidak kosong, simpan perubahanmu dengan commit/stash yang sudah direview. Jangan timpa pekerjaan tim. ZIP didasarkan pada snapshot awal, bukan remote main terbaru. Periksa `git fetch origin` dan `git log --oneline --left-right main...origin/main` jika repo main sudah berubah; selesaikan konflik secara manual, jangan overwrite perubahan anggota tim. Buat branch staging dari main yang sesuai:

```sh
git switch main
git switch -c integrasi-3nf-final
unzip -o ~/Downloads/AdzkiaBudgeting-3NF-Patch-Finalisasi.zip -d .
```

Unzip tidak menghapus empat file lama. File legacy sudah diarsipkan dalam `database/legacy/`. Setelah memastikan versi lama tidak memiliki perubahan tim, hapus file aktif lama (bukan database server):

```sh
git rm --ignore-unmatch -- backend/database/adzkia_ebudgeting.sql database/adzkia_ebudgeting.sql backend/src/database/paguDisbursementMigration.js backend/src/database/substitutionMigration.js
```

Salin `backend/.env` dari proyek 3NF yang sedang digunakan ke backend proyek utama secara lokal (jangan commit), pastikan DB_NAME adalah database 3NF **yang berisi transaksi terbaru**. Pertahankan host/port/password/JWT/UPLOAD_DIR. Pastikan dokumen pada UPLOAD_DIR tersedia di proyek utama: jika path relatif, salin folder upload dari proyek 3NF sebelum upgrade, atau arahkan konfigurasi ke lokasi yang sama. Jangan menimpa berkas upload berbeda tanpa pemeriksaan. Jangan import SQL kosong ke database transaksi. Database 24 tabel lama tidak diubah. Jika dependensi belum terpasang, jalankan `npm ci` di root dan backend.

## 2. Backup aktual dan upgrade (jalankan hanya saat kedua backend berhenti)

Dari root proyek utama:

```sh
cd backend
npm run upgrade:3nf -- --check
```

Pastikan keluaran Target menunjukkan database 3NF yang benar. Perintah check read-only. Jika data lama tidak konsisten, jangan lanjutkan; laporkan ID yang ditampilkan untuk rekonsiliasi. Selanjutnya, buat backup aktual dan upgrade sekaligus:

```sh
npm run upgrade:3nf -- --backup-dir "$HOME/AdzkiaBackup-3NF-$(date +%Y%m%d-%H%M%S)"
```

Skrip membaca backend/.env, mencari mysqldump XAMPP di `/Applications/XAMPP/xamppfiles/bin/mysqldump` atau PATH. Jika XAMPP ada di lokasi lain, set `MYSQLDUMP_BIN=/path/to/mysqldump` sebelum perintah. Backup directory harus baru, di luar repo, dan parent sudah ada. Isi `database.sql`, salinan uploads jika tersedia, `BACKUP_INFO.json` berisi checksum SHA-256 dan nama DB. Backup meliputi tabel/view, trigger, routine dan event. Kredensial hanya berada sementara di file konfigurasi mode 0600 dan dihapus setelah backup. Jangan commit backup atau file .env. Jika mysqldump atau salin uploads gagal, tidak ada upgrade; backup parsial jangan digunakan. Periksa ukuran dump, checksum, daftar berkas upload, dan simpan secara aman. Backup belum diuji restore dalam lingkungan pembuat; lakukan restore ke DB uji terpisah sebelum menyatakan siap produksi.

Upgrade menyalin seluruh error ke staging, memeriksa jumlah dan kesamaan field kompatibilitas (ID, parent, sheet, row, severity, message), menukar tabel dengan RENAME TABLE atomik, membuat `v_import_errors`, lalu menghapus tabel previous setelah verifikasi. Tidak mengubah tabel transaksi lain. FK error memakai default RESTRICT; CHECK mewajibkan satu parent; aplikasi menghapus error sebelum mengganti kelompok import. Dibutuhkan MySQL 8.0.16+ atau MariaDB dengan CHECK yang benar-benar enforced. Bila DB sudah final, proses backup tetap dilakukan dan view dipastikan tersedia. `npm run migrate:3nf` berbeda: hanya untuk migrasi 24 tabel lama menuju target kosong; jangan dipakai untuk database 3NF yang berisi transaksi.

## 3. Pemulihan bila terhenti

Jika preflight gagal, jangan jalankan backend baru atau mengubah data secara sembarangan. Bila ada tabel `import_errors_3nf_next` dan tabel aktif masih versi lama (memiliki sheet_name), atau `import_errors_3nf_previous` setelah swap, startup sengaja diblokir. Jangan hapus tabel lama secara buta. Pastikan backup dump lengkap, lalu periksa `SHOW CREATE TABLE import_errors` dan kedua tabel staging/previous. Bila berhenti sebelum swap dan sudah dipastikan tabel aktif masih asli, hapus hanya staging (`DROP TABLE import_errors_3nf_next;`), jalankan upgrade kembali dengan folder backup baru. Bila berhenti setelah swap dengan previous masih utuh dan backend belum menulis, untuk rollback: `DROP VIEW IF EXISTS v_import_errors;` lalu `RENAME TABLE import_errors TO import_errors_3nf_next, import_errors_3nf_previous TO import_errors;` kemudian setelah memverifikasi tabel asli, `DROP TABLE import_errors_3nf_next;`. Jika backend pernah menulis atau kondisi meragukan, jangan rollback langsung; restore dump ke database **terpisah**, bandingkan transaksi dan rekonsiliasi. Jangan restore menimpa database aktif. Untuk pemulihan source lama, gunakan branch asli dan database yang sesuai versi lama. Simpan dump dan uploads; database baru tidak otomatis kompatibel dengan source sebelum finalisasi.

## 4. Pengujian

Dari backend (XAMPP MySQL aktif, server aplikasi belum berjalan):

```sh
npm run test:unit
npm run test:upgrade
npm run test:finance
npm test
```

`test:upgrade` membuat database tes acak dan menghapus hanya database tes tersebut; `test:finance` menggunakan nama DB tes acak; `npm test` menggunakan database tes bernama `adzkia_ebudgeting_3nf_test` dengan force seed, JANGAN jalankan bila nama itu dipakai untuk data penting. Uji integrasi lama dapat menulis file uji di upload dir: gunakan lokasi upload uji terpisah misalnya `UPLOAD_DIR="$HOME/AdzkiaUploadTest" npm run test:finance` dan `UPLOAD_DIR="$HOME/AdzkiaUploadTest" npm test` (pastikan direktori tidak berisi data penting). Jangan gunakan force seed pada database transaksi. Dari root: `npm run build`. Jalankan `npm run dev` di backend dan root, lalu uji UI dari browser. SQL audit dapat dijalankan via phpMyAdmin setelah memilih database 3NF. Harapan: 32 base tables, 15 views, query pelanggaran kosong (jika ada, evaluasi data aktual), jumlah dan nominal transaksi sama seperti sebelum upgrade. Uji seluruh tujuh role dan tiga kategori Yayasan, import valid/invalid/parsial, lanjut draft, approval, pencairan 2 termin, LPJ dan substitusi, laporan dan ekspor, cek grafik. Uji backup dengan restore ke database uji baru, bukan produksi.

Status di lingkungan pembuat: unit test 80/80 lulus; integrasi SQL tidak dapat dimulai karena mysql2 belum tersedia, npm cache kosong, jaringan npm tidak tersedia, dan server MySQL/MariaDB tidak ada. Build Vite belum dapat dijalankan. Tidak ada hasil uji aktual MacBook yang diklaim. Lihat `HASIL_FINALISASI_3NF.txt`.

## 5. Git (sesudah pengujian berhasil)

Dari root, review `git status --short`, `git diff --stat`, `git diff` dan `git diff --check`. Jangan stage `.env`, dump SQL transaksi, folder upload, output build, credential, atau dependency. Pastikan `git status` sebelumnya bersih dan hanya perubahan yang dimaksud terlihat. `database/adzkia_ebudgeting_3nf.sql` dan `backend/database/adzkia_ebudgeting_3nf.sql` adalah DDL skema, bukan dump transaksi aktual. File legacy adalah SQL yang sudah ada pada source awal (review sebelum publikasi). Jika tidak boleh dipublikasikan, jangan stage file legacy. Setelah review:

```sh
git add -A
git diff --cached --stat
git diff --cached --check
git status
git commit -m "Finalize 3NF schema and integrate budgeting updates"
git push -u origin integrasi-3nf-final
```

Buat Pull Request branch tersebut ke main di GitHub, lakukan review/CI, lalu merge hanya setelah lulus. Tidak menggunakan force push. Jika memang memiliki wewenang merge lokal, setelah koordinasi tim dan memastikan remote terbaru: `git switch main`, `git pull --ff-only origin main`, `git merge --no-ff integrasi-3nf-final`, `git push origin main`. Jangan jalankan bila ada konflik atau pengujian gagal. ZIP tidak menyertakan `.git` dan tidak pernah mengubah remote asli; penggabungan yang diuji hanya pada repo lokal sementara dari snapshot. Tidak ada akses GitHub aktif atau XAMPP pengguna dari lingkungan pembuatan.
