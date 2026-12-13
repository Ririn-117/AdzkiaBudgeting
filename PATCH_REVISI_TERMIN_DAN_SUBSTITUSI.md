# Revisi jadwal Termin 2 dan substitusi

Basis: AdzkiaBudgeting-Jadwal-Otomatis-Renstra.zip, tanpa penghapusan file atau perubahan skema tambahan.

- Pagu Termin 1/Tunggal: 1–3 bulan mulai kegiatan dalam periode aktif.
- Pagu Termin 2: setelah syarat Termin 1 cair dan LPJ sementara/realisasi/bukti terpenuhi, bebas tanggal 1–3. Batas akhir = min(tanggal selesai pada pengajuan + satu bulan kalender, akhir periode asal), inklusif WIB. Tanggal 31 dipotong ke hari terakhir bulan tujuan jika perlu. Tidak ada kolom tanggal selesai aktual yang terpisah dalam alur saat ini; tanggal selesai pengajuan dipakai sebagai dasar.
- Substitusi: langsung pencairan tanpa pengajuan program terpisah, selama periode aktif dan saldo cukup. Validasi tanggal kegiatan dalam periode, RAB, PIC, rekening, dokumen, dan persetujuan sebelumnya dipertahankan.
- Kirim ulang revisi mengikuti jenis pencairan masing-masing. Tidak ada dispensasi Termin 1/Tunggal setelah tanggal 3. Tidak mengubah tenggat LPJ atau alur persetujuan.
- API daftar pengajuan mengembalikan `disbursement_windows` per termin; field lama `disbursement_window` tetap dipertahankan untuk kompatibilitas. Form pencairan memilih jendela sesuai jenis termin, bukan satu jendela umum.
- Admin dan dashboard unit menampilkan aturan baru; tidak perlu input jadwal manual.

## File yang diubah

- backend/src/utils/schedule.js
- backend/src/routes/disbursements.routes.js
- backend/src/routes/finance.routes.js
- backend/src/routes/submissions.routes.js
- backend/tests/scheduleRenstra.test.js
- src/pages/unit/Pencairan.jsx
- src/pages/unit/UnitDashboard.jsx
- src/pages/admin/AdminPages.jsx
- src/services/unitService.js
- PATCH_JADWAL_OTOMATIS_DAN_RENSTRA.md
- HASIL_UNIT_TEST_JADWAL_RENSTRA.txt

## Pengujian

110 unit test lulus; pemeriksaan sintaks dan JSX lulus. Build Vite dan tes integrasi MySQL belum dijalankan karena dependensi/server tidak tersedia. Lihat panduan patch sebelumnya untuk menjalankan di lokal. Pertahankan .env, uploads dan database, tidak perlu reset database. Jika belum menerapkan patch Renstra sebelumnya, migrasi additive patch tersebut tetap akan dijalankan pada startup.
