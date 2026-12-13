# Pemulihan desain pelaporan Adzkia E-Budgeting 3NF

Pasang setelah Patch-Pelaporan (dan Patch-Draft). Ekstrak dari folder utama proyek:

```sh
unzip -o ~/Downloads/AdzkiaBudgeting-3NF-Patch-Restore-UI.zip -d .
```

Tidak ada perubahan schema, SQL, konfigurasi, dependensi, backend API, stylesheet atau data database. Halaman kembali menggunakan struktur JSX dan class CSS asli dari versi sebelum Patch-Pelaporan, dengan data dari `/api/reports` dan endpoint dashboard yang sudah ada. Halaman rektor (5), yayasan (5), BKPU (2), WR II (4), dan rekap bendahara (1) dipulihkan. Halaman admin/unit dan fungsi transaksi lainnya tidak ditimpa oleh patch ini. Akses kategori dan cakupan sumber pendanaan tetap mengikuti backend.

Grafik, tabel, filter, kartu KPI dan beberapa ekspor disesuaikan dengan data aktual. Indikator yang tidak didukung API seperti saldo bank, integrasi perpajakan, sertifikat TTE, dan efisiensi SBM tidak ditampilkan sebagai angka contoh; sebagian detail modal disederhanakan, fitur simulasi tidak dianggap transaksi nyata. Tampilan tidak dijamin identik piksel demi piksel. Beberapa aksi lama yang hanya simulasi tetap bukan integrasi layanan eksternal.

Pengujian: 61 unit test lama dan 5 unit test adapter baru berhasil. Pemeriksaan sintaks dan referensi nama TypeScript pada halaman terkait tidak menemukan kesalahan. Belum ada build Vite, render browser aktual atau integrasi MySQL/MariaDB dalam lingkungan pengerjaan ini. Jalankan kedua server seperti biasa dan periksa tampilan serta transaksi aktual per role.

Jalankan pengujian tambahan dari backend: `node --test tests/originalReportData.test.js`.
