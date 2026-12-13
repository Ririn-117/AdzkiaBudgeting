# Changelog lengkap — AdzkiaBudgeting 3NF, integrasi utama

Paket full source code berdasarkan snapshot main terbaru yang diberikan pengguna (`AdzkiaBudgeting-main (3).zip`, commit `3747f3baf53ea230185caf0565f8786c6f16bed3`) serta versi percobaan 3NF yang dibentuk dari ZIP dan seluruh patch terakhir yang dikirim. Panduan utama untuk pemindahan adalah `PANDUAN_INTEGRASI_UTAMA_FINAL.md`. Dokumen patch lama dipertahankan sebagai riwayat, bukan instruksi untuk memasang ulang patch.

## 1. Normalisasi database dan kompatibilitas program
- Mengubah 24 tabel menjadi 32 tabel fisik; menambah `roles`, `activity_categories`, `workflow_stages`, `disbursement_approvals`, `import_groups`, `import_items`, `import_errors`, dan `notification_actions`.
- Memisahkan role dan role primer pada `user_roles`, kategori kegiatan/Yayasan melalui foreign key, serta acuan workflow. Menggunakan composite key pada relasi yang relevan.
- Menghitung subtotal RAB, total pengajuan, nominal belanja wajib, pagu distribusi, alokasi unit, status/progres turunan, realisasi dan SILPA melalui relasi/view. Menyederhanakan kredit substitusi.
- Memisahkan riwayat persetujuan pencairan, kelompok dan item import Excel, pesan validasi, serta tindakan notifikasi. Menjaga snapshot historis yang diperlukan (rekening transaksi, dana dicairkan LPJ, nama/role pada audit, waktu transaksi). `legacy_realization` mempertahankan fakta LPJ lama tanpa mengarang item.
- Menyediakan 15 SQL view kompatibilitas, adapter query `normalizedQueries.js`, integrasi worker database, transaksi komposit/locking, master data dan seed 3NF. Skema SQL disalin identik di tiga lokasi yang digunakan proyek.
- Migrasi offline 24-ke-32 ke database target terpisah, pemeriksaan nominal dan relasi, perlindungan terhadap inisialisasi yang keliru pada database lama. Empat file database lama dipindahkan ke arsip referensi, bukan dipakai saat startup.
- Finalisasi `import_errors`: tepat satu FK induk terisi dengan CHECK; sheet/nomor baris berasal dari `v_import_errors`, bukan tersimpan berulang. Script upgrade memeriksa data, backup, staging, swap dan verifikasi; skema tetap 32 tabel dan view bertambah dari 14 menjadi 15.
- Audit functional dependency seluruh tabel berdasarkan asumsi bisnis terdokumentasi; bukan sertifikasi mutlak tanpa audit data nyata. SQL audit read-only disediakan.
- Backup XAMPP: menangani MariaDB event scheduler error 1577 hanya setelah katalog `mysql.event` membuktikan database tidak memiliki event. Backup routines/triggers tetap dipertahankan. Bila backup gagal, tidak melanjutkan migrasi. Perbaikan `mysql.proc` dengan mysql_upgrade adalah tindakan lingkungan XAMPP pengguna, bukan perubahan source aplikasi.

## 2. Pengajuan dan import Excel
- Mempertahankan template import satuan/bulk dan sheet Pengajuan/RAB; penyimpanan preview, grup, item, error/warning dan konfirmasi menggunakan tabel relasional.
- Tombol Daftar Pengajuan memperingatkan sebelum meninggalkan preview valid yang belum disimpan; navigasi bukan tindakan simpan.
- Tombol Lanjut/Perbaiki Usulan membawa kode draft (`?draft=...`) dan memuat kembali informasi kegiatan dan seluruh item RAB dari API.
- Simpan ulang dan submit menggunakan pengajuan yang sama, bukan membuat duplikat. Jika simpan berhasil tetapi submit gagal, data tetap tersimpan dan pesan menjelaskan kondisi.
- Daftar pengajuan memuat semua halaman API, urutan terbaru, pesan error eksplisit; validasi pagu dan pembatasan edit draft.

## 3. Pelaporan, dashboard, dan riwayat aktual
- Endpoint baca-saja `/api/reports` dan `/api/reports/active-period`; filter periode, unit, kategori, sumber, status, pencarian dan agregasi keuangan sesuai cakupan.
- Rektor: dashboard eksekutif, monitoring, laporan anggaran, pencairan, LPJ; tabel dan grafik dari data aktual.
- Yayasan (Akademik, Non Akademik, Internal): dashboard, semua permintaan, monitoring, laporan keuangan, riwayat keputusan; pembatasan kategori berdasarkan routing pencairan aktual, antrean persetujuan tetap memakai API operasional.
- BKPU: dashboard dan riwayat pemeriksaan dari timeline pengajuan, persetujuan pencairan, dan audit LPJ.
- WR II: dashboard, semua pengajuan, detail anggaran unit, laporan, riwayat keputusan; tidak mencampur data contoh.
- Bendahara: rekap pencairan aktual dan ekspor; ACC memakai jalur sebelumnya.
- Administrator: audit log aktual, filter, pagination dan ekspor. Unit/Prodi: dashboard, tenggat dan pagu berdasarkan periode aktif/unit.
- Tidak menggandakan nominal anggaran karena beberapa termin; hanya dana berstatus cair dihitung sebagai pencairan; LPJ final sah dihitung satu kali. LPJ historis tanpa penanda final tetap ditampilkan, tidak dianggap LPJ final. Cakupan pagu Rektor/WR II/Yayasan dan akses substitusi tetap sesuai kebijakan versi yang diuji.
- Ekspor mengikuti data yang difilter; tidak mengarang riwayat yang belum pernah tersimpan.

## 4. Pemulihan desain dan kerapian visual
- Mengembalikan 17 halaman berdesain asli (5 Rektor, 5 Yayasan, 2 BKPU, 4 WR II, 1 Bendahara), bukan layout laporan seragam.
- Menghubungkan grafik donat, batang, arus dana, distribusi status, matriks anggaran, tren bulanan, kartu KPI dan tabel asli ke data aktual. Indikator tanpa data (saldo bank langsung, DJP/TTE dan simulasi sejenis) ditandai/tidak disajikan sebagai fakta.
- Memperbaiki sumbu nominal dengan satu skala, kode unit singkat dan tooltip, posisi label di bawah grafik, jarak batang, warna legenda, nilai nol tanpa batang palsu.
- Merapikan tabel LPJ/pencairan/monitoring, lebar kolom, tinggi baris, area scroll, daftar plafon, grid KPI, filter dan overflow responsif. CSS bersama membantu ketujuh role tanpa mengganti desain masing-masing.

## 5. Pembaruan tim (main terbaru)
- Menggabungkan pembersihan komentar dan perapian source dari pembaruan teman (191 file berbeda antara main (2) dan main (3)); mempertahankan komentar/implementasi baru 3NF yang bertentangan. Empat file database lama tetap tidak aktif.
- Mempertahankan form registrasi upstream: unit wajib untuk Unit/Prodi, role lain tidak wajib memilih unit, tiga pilihan bidang Yayasan, reset pilihan unit saat pindah role.
- Menyesuaikan validasi backend, jabatan, employment status dan kategori Yayasan agar tersimpan pada FK `users.yayasan_category_id`; role tetap `yayasan`. Registrasi Yayasan tanpa bidang ditolak. Unit/Prodi tetap langsung aktif; role non-unit menunggu persetujuan sesuai implementasi sebelumnya. Tidak menebak kategori akun historis kosong.

## 6. Identitas Unit/Prodi
- Header, sidebar, dashboard, profil dan metadata import mengikuti pengguna terautentikasi dan unit aktual, bukan data contoh PGMI.
- Sumber anggaran, rekening dan referensi LPJ/pencairan memakai data unit/transaksi aktual, dengan fallback netral. Riwayat audit contoh di profil dihilangkan (riwayat yang belum tersedia tidak direkayasa).

## 7. RAB pencairan substitusi
- Memperluas modal pengajuan; menambahkan PIC, kategori belanja, volume, satuan, harga satuan, subtotal otomatis, tambah/hapus item, serta satu PDF pendukung opsional (maks. 10 MB). Maks. 100 item.
- Memakai tabel `submissions`, `submission_items`, `submission_documents` tanpa tabel/kolom baru. Backend memvalidasi nominal bulat, saldo dan menghitung ulang total dalam transaksi dengan lock unit. Request lama amount-only tetap didukung sebagai 1 Paket.
- Rincian RAB tampil pada detail Unit, pemeriksaan BKPU, Bendahara dan LPJ per item. Jalur tetap Unit → BKPU → Bendahara, tanpa Yayasan. Tidak mengubah jalur pencairan pagu atau ledger LPJ. Lampiran masih mengikuti kebijakan `/uploads` lama yang belum melindungi unduhan per pengguna; perlu penguatan sebelum deployment publik.

## 8. Persetujuan akun Administrator
- Mengganti ikon mata dengan tombol Setujui Akun, Aktifkan atau Nonaktifkan sesuai status; dialog konfirmasi, status Indonesia, pembaruan UI setelah sukses.
- Filter role/status berfungsi, kategori Yayasan terlihat, perubahan status tercatat pada audit log, mencegah admin menonaktifkan dirinya sendiri.

## 9. Format input Rupiah
- Komponen `RupiahInput.jsx` dan helper `rupiahInput.js`: titik ribuan real-time, edit/caret, paste Rupiah berformat Indonesia, nilai kosong, validasi dan koma desimal jika diizinkan. Paste ambigu ditolak. Nilai mentah untuk API dan perhitungan tetap tanpa titik ribuan.
- Tujuh jenis nominal: harga satuan RAB manual/draft, harga satuan substitusi, pencairan pagu, realisasi LPJ per item, total pagu periode, plafon kategori, batas nominal konfigurasi 2FA. Input volume, persentase, OTP, rekening, NIP/kode akun, file Excel tidak diubah.

## 10. Hasil pemeriksaan paket gabungan
- 294 file source/aset/dokumentasi/tes hasil overlay (sebelum penambahan dokumen rilis ini). Dibanding main (3): 172 identik, 66 berubah, 56 tambahan, 4 file lama tidak ada pada source aktif. Lihat `DAFTAR_FILE_INTEGRASI.tsv` untuk daftar path, status, sumber terakhir dan SHA-256.
- 99 unit test backend dan 18 unit test frontend (13 format Rupiah + 5 identitas) lulus pada paket gabungan. 234 JS/JSX/MJS diperiksa sintaks dengan parser TypeScript (203 di luar direktori backup/legacy); tidak ditemukan import/export relatif statis yang hilang pada source aktif. Dependensi di package.json cocok dengan package-lock.json masing-masing.
- Ketiga salinan DDL identik: 32 CREATE TABLE dan 15 CREATE VIEW. Pemeriksaan ini tidak membuktikan keadaan DB aktual.
- Build Vite tidak dapat dimulai karena `vite` tidak terpasang; test upgrade integrasi tidak dapat dimuat karena `mysql2` tidak terpasang. Tidak tersedia server MySQL/MariaDB di lingkungan pembuat. Tidak ada klaim pengujian aplikasi penuh, migration aktual, backup MacBook, atau push GitHub.
- Penggabungan mempertahankan isi byte source dari patch terakhir yang menyentuh masing-masing file. Tidak ada perubahan kode aplikasi baru pada tahap pengemasan ini. Paket tidak menyertakan perubahan lokal pengguna yang belum pernah dikirim, `.git`, `.env`, node_modules, upload aktual atau dump database aktual. Aset, lockfile, SQL schema, seed, pengujian dan arsip referensi tetap ada. Data aktual masih di XAMPP. Review dump legacy bawaan sebelum publikasi; bukan backup produksi.

## Riwayat detail
`TRANSISI_DATABASE_3NF.md`, `PATCH_IMPORT_DRAFT.md`, `PATCH_PELAPORAN_3NF.md`, `PATCH_RESTORE_UI_PELAPORAN.md`, `PATCH_VISUAL_POLISH.md`, `AUDIT_DAN_INTEGRASI_3NF.md`, `FINALISASI_3NF.md`, `AUDIT_FUNCTIONAL_DEPENDENCY_3NF.md`, `PATCH_MERGE_TIM.md`, `PATCH_SUBSTITUSI_DAN_AKUN.md`, `PATCH_FORMAT_RUPIAH.md`. Dokumen ini dan panduan integrasi final lebih diprioritaskan untuk pemasangan paket lengkap.
