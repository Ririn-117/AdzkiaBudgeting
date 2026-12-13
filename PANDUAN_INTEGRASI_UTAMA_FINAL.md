# Integrasi paket lengkap ke project utama

Arsip `AdzkiaBudgeting-3NF-Lengkap.zip` adalah full source code (entry langsung `src/`, `backend/`, `package.json`, dll). Tidak perlu memasang patch-patch lama lagi. Jangan mengganti folder `.git` atau menghapus folder percobaan. Tidak ada database aktual dalam ZIP; database XAMPP tetap berada di luar project.

## 1. Persiapan
Hentikan kedua frontend/backend yang sedang berjalan (Ctrl+C), biarkan XAMPP hidup. Backup perubahan lokal dan dokumen upload. Buka folder **AdzkiaBudgeting** (project utama, bukan AdzkiaBudgeting-3nf). Jalankan:

```bash
pwd
git status --short
git fetch origin
git switch main
git pull --ff-only origin main
git rev-parse HEAD
```

Lanjutkan hanya bila working tree bersih dan HEAD sesuai snapshot main terbaru yang digabungkan, `3747f3baf53ea230185caf0565f8786c6f16bed3`. Jika HEAD berbeda (ada pembaruan tambahan teman), jangan langsung overlay: periksa diff dan lakukan merge ulang terhadap source terbaru. Tidak ada akses remote terautentikasi pada pembuat paket.

```bash
git switch -c integrasi-3nf-lengkap
unzip -o ~/Downloads/AdzkiaBudgeting-3NF-Lengkap.zip -d .
```

Unzip tidak menghapus file yang tidak ada di ZIP. Empat file lama yang sudah diarsipkan di `database/legacy/` harus dikeluarkan dari source aktif:

```bash
git rm --ignore-unmatch -- \
  backend/database/adzkia_ebudgeting.sql \
  database/adzkia_ebudgeting.sql \
  backend/src/database/paguDisbursementMigration.js \
  backend/src/database/substitutionMigration.js
```

Perintah itu hanya menghapus file source yang ter-track, bukan tabel database. Jika branch sudah ada, pilih nama branch baru; jangan force switch. Review `git status`, `git diff` dan `DAFTAR_FILE_INTEGRASI.tsv`.

## 2. Gunakan database dan dokumen dari versi uji
- Backup `.env` project utama lama di luar repository. Salin `backend/.env` dari folder percobaan 3NF secara lokal. Pertahankan JWT secret, kredensial, port, host, nama DB dan pengaturan lainnya; pastikan DB_NAME menunjuk database 3NF aktual (biasanya `adzkia_ebudgeting_3nf`). Jangan memakai .env.example untuk menimpa konfigurasi yang sudah berjalan.
- Jika `UPLOAD_DIR` di versi uji relatif terhadap backend, arahkan `UPLOAD_DIR` di project utama ke lokasi absolut upload yang sama (misalnya path folder percobaan `.../AdzkiaBudgeting-3nf/backend/uploads`), atau salin dokumen ke lokasi baru setelah memeriksa konflik nama. Jangan menimpa dokumen lain tanpa pemeriksaan. Biarkan folder percobaan tersedia selama masih dirujuk. Jangan commit .env/berkas upload/dump transaksi.
- Pastikan dependensi terpasang di project utama. `npm ci` di root dan `backend` bila belum terpasang. Gunakan versi Node yang kompatibel dengan Vite dalam lockfile.

## 3. Verifikasi/backup database
Dari backend project utama (server aplikasi belum berjalan):

```bash
npm run upgrade:3nf -- --check
```

Pastikan Target benar dan `already: true` jika finalisasi sudah dikerjakan sebelumnya. Backup baru disarankan karena mungkin ada transaksi baru sejak uji. Skrip ini melakukan backup aktual (SQL, upload, metadata checksum) dan memverifikasi/menjalankan upgrade bila diperlukan:

```bash
npm run upgrade:3nf -- --backup-dir "$HOME/AdzkiaBackup-3NF-$(date +%Y%m%d-%H%M%S)"
```

Jika gagal, berhenti dan periksa error; jangan pakai backup parsial. Jangan menjalankan migrate:3nf, force seed, import SQL legacy, atau menghapus database yang sudah 3NF. Karena menggunakan XAMPP dan database yang sama, tidak perlu memindah tabel ke database baru. Jika perlu backup-only tanpa memanggil upgrade, lakukan export SQL lengkap di phpMyAdmin dan backup upload, lalu verifikasi dapat dipulihkan ke database uji terpisah.

## 4. Pengujian

```bash
# folder backend
npm run test:unit
cd ..
node --test tests/*.test.js
npm run build
```

Target 99 backend + 18 frontend unit tests. Integration test SQL tersedia di backend: `npm run test:upgrade`, `UPLOAD_DIR="$HOME/AdzkiaUploadTest" npm run test:finance`, `UPLOAD_DIR="$HOME/AdzkiaUploadTest" npm test`. `npm test` memakai DB uji tetap `adzkia_ebudgeting_3nf_test` dan force seed; pastikan DB ini tidak berisi data penting. Dua suite lainnya membuat DB uji terpisah. Lihat `FINALISASI_3NF.md`.

Jalankan backend dari backend `npm run dev`, frontend dari root `npm run dev` pada terminal berbeda. Uji akun Perpustakaan, akun baru Yayasan/ACC Admin, draft Excel, input Rupiah, substitusi multi-item + lampiran, pagu dua termin, LPJ/SILPA, pelaporan dan grafik semua role. Cek transaksi historis tetap muncul dan dokumen lama terbuka. Di phpMyAdmin jalankan SQL audit read-only (`database/audit_3nf_readonly.sql`) dengan DB target dipilih; harapan 32 base tables dan 15 views. Uji data produksi dengan baca-saja bila memungkinkan; transaksi pengujian baru sebaiknya di database uji.

## 5. GitHub setelah uji berhasil

```bash
git status --short
git diff --stat
git diff --check
```

Review semua perubahan, file legacy SQL dan file hasil pengujian. Pastikan tidak ada `.env`, dump aktual, dokumen keuangan, token, credential atau node_modules pada staged changes. Bila aman:

```bash
git add -A
git diff --cached --stat
git diff --cached --check
git status
git commit -m "Integrate complete 3NF budgeting updates and team fixes"
git push -u origin integrasi-3nf-lengkap
```

Buat Pull Request ke main, lakukan review/CI dengan tim, baru merge. Jangan force push. Project percobaan dapat tetap sebagai fallback; jangan rollback database begitu saja setelah transaksi baru. Tidak ada merge/push remote atau backup data XAMPP yang dilakukan oleh pembuat ZIP ini.
