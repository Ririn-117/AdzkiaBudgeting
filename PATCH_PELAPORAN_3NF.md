# Patch Pelaporan & Riwayat — AdzkiaBudgeting 3NF

Baseline: `AdzkiaBudgeting-3NF-Fix-Draft.zip` / patch draft sebelumnya. Patch ini tidak mengubah schema, migration, seed, file .env, folder uploads atau data transaksi. Endpoint `/api/reports` bersifat baca saja (GET), mengambil data dari view dan tabel 3NF; `/api/reports/active-period` membaca periode aktif.

## Instalasi
Hentikan frontend/backend (Ctrl+C), biarkan XAMPP MySQL dan Apache berjalan. Dari direktori utama proyek jalankan:

```bash
unzip -o ~/Downloads/AdzkiaBudgeting-3NF-Patch-Pelaporan.zip -d .
```

Jalankan backend `cd backend && npm run dev` dan frontend `npm run dev` dari root di terminal terpisah. Tidak diperlukan npm install baru, migrasi ulang, penghapusan database atau perubahan .env. Reload browser.

## Cakupan
- Rektor: dashboard, monitoring, laporan anggaran per unit, pencairan dan LPJ.
- Yayasan: dashboard, monitoring, laporan, riwayat keputusan, semua permintaan; antrean tetap menggunakan API yang ada. Cakupan disbursement mengikuti kategori aktual routing BKPU, bukan hanya kategori pengajuan; keputusan Yayasan tidak tercampur antara akun Akademik, Non Akademik, Internal.
- BKPU: dashboard dan riwayat pemeriksaan (timeline pengajuan, persetujuan pencairan, audit keputusan LPJ). Daftar pengajuan dan LPJ operasional tetap pada route lama.
- WR II: dashboard, laporan, detail unit, riwayat dan daftar pengajuan; daftar tidak lagi digabung dengan data contoh. Keputusan tetap lewat route lama.
- Bendahara: rekap pencairan, termasuk semua status dan sumber yang diizinkan; proses ACC tetap pada route lama.
- Unit: daftar pengajuan, pencairan, LPJ dan substitusi sudah menggunakan API; dashboard dibatasi periode aktif dan unit; tenggat dan badge periode mengikuti database.
- Administrator: audit log aktual, pencarian, filter, pagination dan ekspor; tidak lagi menampilkan klaim hash/anomali simulasi.

Cakupan existing pagu pada Rektor/WR II/Yayasan dipertahankan; dana substitusi tampil untuk unit terkait, BKPU, Bendahara dan administrator pada API pelaporan. Tidak ada perubahan kebijakan akses substitusi. Data historis yang tidak mempunyai catatan persetujuan tidak direkayasa. LPJ historis tanpa tanda final tetap tercantum, tidak masuk agregat final. Nominal dalam laporan merupakan nilai yang tersedia di database saat laporan dibuat, bukan snapshot historis nominal jika snapshot tidak tersedia. Agregat dana cair hanya status cair, LPJ final sah dihitung satu kali per kegiatan; gabungan sumber bukan tambahan pagu. Filter periode menggunakan periode anggaran pada pengajuan, bukan tanggal transaksi.

Halaman laporan menggunakan komponen UI bersama yang mengikuti warna dan layout aplikasi; grafik simulasi, angka statis, klaim sinkronisasi bank dan indikator audit tanpa sumber dihapus dari halaman yang diganti. Beberapa tampilan dashboard disederhanakan menjadi ringkasan, tabel, filter, ekspor, dan tautan ke antrean asli. Tampilan/proses operasional lain tidak ditulis ulang; masih mungkin ada teks contoh pada formulir/profil/layar lain yang bukan bagian laporan. Ekspor mengikuti data tabel yang difilter.

## Pengujian
`cd backend && npm run test:unit` (61 unit test lulus pada lingkungan pengerjaan; 9 test baru pelaporan). Parser JS/JSX memeriksa sintaks source aktif. Pengujian integrasi diperluas pada `tests/financeWorkflow.test.js`, tetapi belum dijalankan: lingkungan pengerjaan tidak memiliki server MySQL/MariaDB dan dependensi aplikasi terpasang. Jalankan `npm run test:finance` hanya jika ingin menguji pada database uji terisolasi yang dibuat skrip. Skrip tidak memakai database produksi, tetapi meninggalkan database `adzkia_finance_test_*` untuk pemeriksaan manual. Build frontend belum dijalankan.

## Uji penerimaan di MacBook
1. Login Unit, ajukan data baru. Login BKPU, verifikasi; periksa riwayat BKPU. Login WR II, setujui; periksa riwayat dan laporan WR II. Login Rektor, cari kode pengajuan pada Monitoring Anggaran.
2. Ajukan pencairan. BKPU verifikasi dan tetapkan kategori Yayasan. Login kategori yang tepat; data harus muncul di Semua Permintaan, dan tidak pada kategori lain. ACC Yayasan, cek Riwayat Keputusan. ACC Bendahara, cek Rekap Pencairan serta Laporan Pencairan Rektor.
3. Kirim LPJ dan sahkan BKPU. Periksa Riwayat BKPU, Laporan LPJ Rektor, laporan Yayasan sesuai kategori. Bandingkan nominal pada phpMyAdmin (`v_submissions`, `v_disbursements`, `v_lpjs`, `disbursement_approvals`, `submission_timelines`, `audit_logs`).
4. Pilih filter periode/unit/kategori/sumber/status, coba pencarian dan ekspor. Tidak perlu memasukkan ulang transaksi lama.
5. Login Admin dan buka Audit Log; periksa filter dan aktivitas terakhir. Bila data kosong, lihat error pada halaman dan terminal backend, pastikan `.env` menunjuk database 3NF yang benar.
