# Patch rincian RAB substitusi dan persetujuan akun

Baseline: AdzkiaBudgeting-3NF setelah Patch-Merge-Tim, Patch-Backup-XAMPP dan Patch-Identitas-Unit. Patch bukan project mandiri.

1. Hentikan frontend/backend. Biarkan MySQL XAMPP hidup. Dari root project percobaan, `unzip -o ~/Downloads/AdzkiaBudgeting-3NF-Patch-Substitusi-Akun.zip -d .`.
2. `cd backend && npm run test:unit && npm run dev`. Pada terminal lain di root, `npm run dev`.
3. Tidak ada perubahan schema/migration, dependency, .env atau data lama; tidak perlu melakukan upgrade database ulang.

## Ruang lingkup
- Form substitusi: PIC (default pengguna), RAB beberapa item (maks. 100), kategori sama seperti form RAB biasa, volume bulat positif, satuan, harga satuan rupiah bulat positif, subtotal dan total otomatis. Validasi ulang saldo di backend di dalam transaksi dan lock unit; nominal dari client diabaikan jika field detail tersedia. Request lama `amount` saja tetap diterima sebagai 1 Paket, sesuai perilaku sebelumnya.
- Lampiran PDF opsional satu file (maks. 10 MB), dicatat pada submission_documents. Menggunakan kebijakan penyajian lampiran sistem yang sudah ada (`/uploads`); URL lampiran belum memiliki proteksi unduhan per pengguna. Jangan unggah dokumen sensitif pada deployment publik sebelum kebijakan akses file diperkuat.
- RAB detail dibaca pada Unit, BKPU, Bendahara, LPJ. Tidak mengubah jalur persetujuan atau perhitungan LPJ/ledger. Transaksi substitusi lama tetap 1 Paket jika awalnya memang begitu.
- Manajemen pengguna: tombol Setujui Akun, Aktifkan, Nonaktifkan, dialog konfirmasi, filter status/role, kategori Yayasan aktual, audit perubahan status. Admin tidak dapat menonaktifkan dirinya sendiri. Tidak mengubah registrasi maupun pengaturan role.
- Modal bersama hanya mendapat properti maxWidth opsional (default tidak berubah).

## Verifikasi lokal
- Backend unit test: 99 lulus (termasuk 9 tambahan). Unit identitas frontend: 5 lulus. Syntax parse file yang diubah: berhasil.
- Integration test `npm run test:finance` diperluas untuk 2 item, validasi saldo, lampiran, rincian BKPU/Bendahara, LPJ per item serta pendaftaran dan persetujuan akun. Jalankan dengan database server dan direktori upload uji terpisah, misalnya dari backend `UPLOAD_DIR="$HOME/AdzkiaUploadTest" npm run test:finance`. Test membuat database `adzkia_finance_test_*` terpisah; jangan pakai data produksi untuk pengujian manual.
- Build dan runtime React/MySQL belum diverifikasi di lingkungan ini karena dependency aplikasi dan server database tidak tersedia. Jalankan `npm run build` dari root pada MacBook.

## Skenario manual
1. Unit: buka Substitusi, isi PIC, judul, alasan, tanggal periode aktif. Tambah dua item, misalnya 2 rim x Rp65.000 dan 3 botol x Rp95.000 (total Rp415.000). Tambah/hapus item, cek subtotal, sisa saldo, coba melebihi saldo. Gunakan saldo uji yang mencukupi.
2. Ajukan, cek detail pencairan, BKPU telaah, Bendahara ACC. Pastikan PIC, kategori, volume, satuan, harga, subtotal, serta lampiran sama. Setelah dana cair, LPJ harus menampilkan dua item, lalu isi realisasi masing-masing.
3. Administrator: filter Menunggu Persetujuan, klik Setujui Akun, coba Batal dulu; status harus tetap pending. Konfirmasi, status Aktif. Login sebagai Yayasan baru dan periksa bidangnya. Coba nonaktifkan dan aktifkan kembali akun uji.
4. Pastikan pencairan pagu dan transaksi lama masih berfungsi. Jalankan `npm run build` sebelum integrasi main.
