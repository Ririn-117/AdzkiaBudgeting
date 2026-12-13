# Perbaikan Import dan Lanjut Draft — 3NF

- Tombol Daftar Pengajuan adalah navigasi; simpan/ajukan Excel terlebih dahulu. Ada konfirmasi sebelum meninggalkan pratinjau yang masih memuat kegiatan valid belum diimpor.
- Tombol Lanjut dan Perbaiki Usulan membawa kode pengajuan pada `?draft=...`; formulir membaca data dan RAB dari API detail, bukan cache draft baru.
- Simpan kembali menggunakan PUT terhadap kode yang sama. Ajukan menggunakan PUT lalu POST /submit pada kode yang sama. Jika submit gagal setelah PUT berhasil, perubahan tetap tersimpan dan pesan error menjelaskan kondisi tersebut.
- Daftar memuat semua halaman API, urutan terbaru stabil dan kegagalan API ditampilkan. Backend memeriksa pagu tersedia pada pengajuan draft dan membatasi edit ke Unit/Administrator.
- Tidak ada perubahan schema, migrasi, seed, atau konfigurasi .env. Jangan hapus database atau jalankan seed paksa.
- 52 unit test lulus. Pengujian integrasi baru pada backend/tests/api.test.js belum dijalankan (MySQL/dependensi tidak tersedia). Build frontend belum dijalankan. Pemeriksaan sintaks JS/JSX berhasil.

## Pemasangan patch
Hentikan frontend dan backend. Ekstrak ZIP patch ke folder proyek yang berisi `src/`, `backend/`, dan `package.json`, timpa file dengan path sama. Pertahankan backend/.env, backend/uploads, database yang ada. Jalankan kembali kedua terminal npm run dev seperti sebelumnya. XAMPP boleh tetap berjalan.

## Uji manual
Buka Daftar Pengajuan, cari kode IMP yang sudah tersimpan; klik Lanjut. Cocokkan semua data dan RAB dengan Excel. Simpan tanpa perubahan, cek kode dan jumlah pengajuan tidak berubah. Buka lagi, ajukan ke BKPU, pastikan kode yang sama berstatus Verifikasi dan tampil pada BKPU. Uji juga import parsial, lalu klik Daftar Pengajuan sebelum menyimpan sisanya: harus tampil peringatan.
