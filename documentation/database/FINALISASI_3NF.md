# Pemeliharaan dan pemulihan database

Panduan ini berlaku untuk skema aktif 3NF. Selalu gunakan database uji terpisah untuk pengujian migrasi dan pemulihan. Jangan mengimpor DDL kosong ke database yang berisi transaksi.

## Pemeriksaan dan upgrade

Hentikan backend dan proses lain yang menulis ke database. Pertahankan `backend/.env`, konfigurasi `UPLOAD_DIR`, dan semua dokumen upload. Buat serta verifikasi backup MySQL dan upload sebelum perubahan skema. Dari `backend/`:

```sh
npm run upgrade:3nf -- --check
```

Perintah tersebut bersifat read-only. Pastikan nama database target benar dan tidak ada pelanggaran integritas. Jika upgrade memang dibutuhkan, jalankan dengan direktori backup baru di luar repository (parent harus sudah ada):

```sh
npm run upgrade:3nf -- --backup-dir "$HOME/AdzkiaBackup-3NF-$(date +%Y%m%d-%H%M%S)"
```

Skrip mencari `mysqldump` pada XAMPP macOS atau PATH; gunakan `MYSQLDUMP_BIN` bila diperlukan. Backup mencakup dump database dan upload. Verifikasi backup dan uji restore ke database terpisah. Jangan menggunakan force seed pada database yang berisi data penting. Dibutuhkan MySQL 8.0.16+ atau MariaDB yang menegakkan CHECK constraint.

## Pemulihan bila terhenti

Jika preflight gagal, jangan jalankan backend baru atau mengubah data secara sembarangan. Bila ada tabel `import_errors_3nf_next` dan tabel aktif masih versi lama (memiliki sheet_name), atau `import_errors_3nf_previous` setelah swap, startup sengaja diblokir. Jangan hapus tabel lama secara buta. Pastikan backup dump lengkap, lalu periksa `SHOW CREATE TABLE import_errors` dan kedua tabel staging/previous. Bila berhenti sebelum swap dan sudah dipastikan tabel aktif masih asli, hapus hanya staging (`DROP TABLE import_errors_3nf_next;`), jalankan upgrade kembali dengan folder backup baru. Bila berhenti setelah swap dengan previous masih utuh dan backend belum menulis, untuk rollback: `DROP VIEW IF EXISTS v_import_errors;` lalu `RENAME TABLE import_errors TO import_errors_3nf_next, import_errors_3nf_previous TO import_errors;` kemudian setelah memverifikasi tabel asli, `DROP TABLE import_errors_3nf_next;`. Jika backend pernah menulis atau kondisi meragukan, jangan rollback langsung; restore dump ke database **terpisah**, bandingkan transaksi dan rekonsiliasi. Jangan restore menimpa database aktif. Untuk pemulihan source lama, gunakan branch asli dan database yang sesuai versi lama. Simpan dump dan uploads; database baru tidak otomatis kompatibel dengan source sebelum finalisasi.

## Migrasi database legacy

`npm run migrate:3nf` hanya untuk memindahkan database lama (24 tabel dengan migrasi substitusi dan pencairan pagu) ke database target 3NF yang kosong, bukan untuk upgrade database 3NF aktif. Hentikan penulisan, cadangkan sumber dan upload, pastikan `DB_NAME` berbeda dari nama database sumber, lalu jalankan dari `backend/`:

```sh
LEGACY_DB_NAME=adzkia_ebudgeting npm run migrate:3nf
```

Skrip membaca sumber secara read-only dan memvalidasi data sebelum commit. Jangan menjalankan server baru sebelum migrasi selesai. Jika gagal, periksa pesan error dan rekonsiliasi data; jangan memaksa validasi. Pertahankan sumber dan backup untuk pemulihan.

## Pengujian

Gunakan database dan direktori upload khusus pengujian. `npm test` memakai database `adzkia_ebudgeting_3nf_test` dengan force seed; jangan gunakan nama itu untuk data penting. Jalankan `npm run test:unit`, `npm run test:upgrade`, `npm run test:finance`, dan `npm test` dari backend. Dari root jalankan `npm run build`. `database/audit_3nf_readonly.sql` dapat digunakan untuk memeriksa integritas database aktif tanpa menulis data.
