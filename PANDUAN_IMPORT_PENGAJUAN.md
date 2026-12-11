# Import Pengajuan Excel — Adzkia E-Budgeting

## Instalasi
Patch ini dibuat dari ZIP asli `AdzkiaBudgeting-main(1).zip` + `AdzkiaBudgeting_revisi_aman.zip` + `AdzkiaBudgeting_LPJ_final_lebih_awal.zip` + `Perbaikan_ACC_Bendahara.zip`. Ekstrak dari root repo, bukan dari folder backend. Tidak perlu migrasi baru atau dependency baru. Patch memerlukan migrasi `funding_source` dari revisi substitusi yang sudah terpasang.

```bash
unzip -o ~/Downloads/AdzkiaBudgeting_import_pengajuan.zip -d .
node --test backend/tests/submission-import.test.js
```
Restart backend (`cd backend && npm run dev`); jalankan frontend dari root (`npm run dev`). Login sebagai Unit/Prodi. Gunakan periode berstatus aktif, sama seperti form Buat Pengajuan. Tidak ada push otomatis.

## Cara pakai
1. Buka Pengajuan Anggaran → Import Excel → Import Pengajuan Lengkap.
2. Unduh template Excel (tersimpan di `public/templates/`). Sheet `Pengajuan` dan `RAB` kosong; contoh ada di sheet `Panduan` dan tidak dibaca oleh parser.
3. Satu baris `Pengajuan` = satu kegiatan. Isi ID unik (misalnya P001), nama kegiatan, kategori anggaran, PIC, tanggal mulai dan selesai, latar belakang/urgensi/output (minimal 30 karakter).
4. Satu baris `RAB` = satu item. Ulangi ID pengajuan yang sama untuk semua item kegiatan. Isi kategori belanja sesuai form manual, volume, satuan, harga satuan; spesifikasi opsional. Subtotal dan total dihitung server, bukan diambil dari Excel. Gunakan nilai langsung, bukan formula. Harga dan subtotal harus berupa rupiah bulat positif.
5. Unggah `.xlsx`/`.xls` (maksimum 10 MB, 200 kegiatan, 2.000 item). Periksa preview, error, dan pagu. Pilih satu kegiatan atau beberapa/semua yang valid.
6. Pilih `Simpan sebagai Draft` (default) atau `Ajukan langsung ke BKPU`. Draft tidak masuk antrean BKPU. Pengajuan langsung memakai status `verifikasi`, stage `bkpu_review`, dikunci, dan membuat notifikasi BKPU sesuai alur form manual. Pagu dicek ulang menggunakan aturan sisa pagu dashboard yang sudah ada (total semua pengajuan non-draft pagu milik unit). Draft boleh melebihi pagu seperti pada form manual.
7. Data masuk ke `submissions`, `submission_items`, `submission_timelines`, `audit_logs`; notifikasi BKPU dibuat untuk pengajuan langsung. Riwayat batch dan hasil masing-masing pengajuan disimpan dalam `excel_imports.parsed_rows_json`. Tidak ada perubahan skema.
8. Jika mengimpor sebagian, pilih pengajuan berikutnya pada preview yang sama. Jangan unggah ulang data yang sudah tersimpan: ID Excel bersifat lokal untuk satu file. Konfirmasi berulang untuk batch yang sama ditolak, tetapi upload baru berisi data yang sama tidak dideduplikasi otomatis. Jika respons koneksi terputus setelah menyimpan, periksa Daftar Pengajuan sebelum mencoba lagi.
9. Format RAB/PDF lama dipertahankan pada tab `Import RAB / PDF Lama`. Tidak ada perubahan pada perilaku lama selain menolak konfirmasi format lengkap melalui endpoint lama.

## Batasan validasi
- Unit ditentukan dari akun terautentikasi, periode dari database (status aktif terbaru, mengikuti logika form manual). Periode yang berubah setelah preview meminta upload ulang.
- Kesalahan struktur sheet atau ID RAB tanpa induk memblokir batch. Kesalahan pada satu kegiatan (termasuk satu item RAB invalid) memblokir seluruh kegiatan itu; kegiatan valid lain masih dapat dipilih.
- Seluruh pilihan dalam satu konfirmasi disimpan dalam satu transaksi; jika salah satu insert gagal, semuanya di-rollback. Penguncian row batch mencegah konfirmasi ganda; unit/periode dikunci saat konfirmasi. Endpoint manual lama tidak diubah.
- Nomor pengajuan dibuat server (`IMP-tahun-kode acak`), berbeda dengan ID di Excel. Sumber dana adalah Pagu Unit, bukan substitusi.
- Data tidak pernah diambil dari contoh di sheet Panduan. Upload sementara dihapus setelah parsing.

## Pengujian lokal yang disarankan
| Skenario | Hasil yang diharapkan |
|---|---|
| Satu kegiatan + dua item RAB, simpan draft | Satu draft dan dua item pada detail; total sama dengan jumlah subtotal |
| Dua kegiatan dengan ID berbeda, pilih semua | Dua pengajuan terpisah dengan RAB masing-masing |
| Dua kegiatan, pilih satu; lalu pilih yang lain tanpa upload ulang | Pengajuan pertama tercatat, kedua dapat disimpan kemudian |
| Pilih Ajukan ke BKPU | Pengajuan muncul di antrean BKPU Menunggu Verifikasi, bukan menu pencairan |
| Harga/volume kosong, kategori salah, tanggal salah, ID ganda | Kegiatan invalid tidak dapat dipilih; error jelas |
| RAB dengan ID tidak ada di Pengajuan | Konfirmasi diblokir |
| Total pilihan melebihi sisa pagu | Pengajuan langsung ditolak; simpan draft tetap diizinkan |
| Dua klik / konfirmasi ID yang sudah disimpan | Tidak terbentuk pengajuan duplikat pada batch yang sama |
| Login unit lain dan akses importId tersebut | Ditolak |
| Periode berganti setelah preview | Konfirmasi ditolak dan meminta unggah ulang |
| Tab Import RAB / PDF Lama | Tetap tampil dan berfungsi dengan format lama |
| Pembuatan periode, LPJ, persetujuan Bendahara, substitusi | Tidak ada perubahan file/modul tersebut |

## Hasil pemeriksaan di lingkungan pengerjaan
- `node --test backend/tests/submission-import.test.js`: 18/18 lulus (fungsi parser dan pemilihan; termasuk simulasi tanggal serial).
- `node --check`: lulus untuk tiga file JS backend yang berubah. Parser TypeScript JSX: kedua file frontend lulus pemeriksaan sintaks.
- Excel: paket ZIP internal valid, nama sheet/header dan dropdown diperiksa; preview template dirender.
- Belum menjalankan build Vite, HTTP end-to-end, pembacaan berkas melalui package SheetJS yang sesungguhnya, atau transaksi MySQL karena dependency dan server MySQL tidak tersedia di lingkungan pengerjaan. Jalankan pengujian lokal di atas sebelum push.
