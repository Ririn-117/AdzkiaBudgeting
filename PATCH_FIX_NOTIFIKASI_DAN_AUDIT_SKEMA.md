# Patch notifikasi lintas role dan audit skema

Prasyarat: proyek telah menggunakan revisi Renstra, patch migrasi kolom users, dan aturan pencairan H-15 s.d. H-1 sebelumnya. Patch ini bukan full source.

## Instalasi

1. Hentikan backend. Backup database dan perubahan lokal.
2. Dari root proyek: `unzip -o ~/Downloads/AdzkiaBudgeting-Fix-Notifikasi-Semua-Role.zip -d .`
3. `cd backend` lalu `npm run dev`. Migrasi startup menambahkan `notifications.unit_id` nullable dengan FK ke `units.id` apabila belum ada. Tidak menghapus atau reset baris lama. Refresh frontend.
4. Opsional, dari backend: `node src/database/checkSchema.js`. Audit read-only memeriksa 39 tabel, 323 kolom fisik, 15 view serta resolusi view menggunakan LIMIT 0. Ia tidak memeriksa semua tipe, indeks, constraint, data atau semua endpoint; tidak memperbaiki kolom tak dikenal secara spekulatif. Exit code 1 bila ditemukan masalah.

## Perubahan

- Semua 4 operasi notifikasi (GET, read-all, read per id, delete) dan hitungan unread dashboard memakai scope bersama. Notifikasi eksplisit untuk pengguna lama dengan unit NULL tidak otomatis dibagikan ke semua unit; notifikasi role tanpa pengguna dan unit tetap broadcast. Notifikasi dengan unit eksplisit mengikuti unit terkait. Mekanisme read/delete bersama pada notifikasi yang memang dibagikan ke role/unit tetap seperti sebelumnya.
- Enam jalur keputusan substitusi (revisi, klarifikasi, penolakan, ACC akhir) kini menyertakan unit_id yang berasal dari transaksi. Alur keuangan tidak berubah.
- Bendahara: service mengembalikan array, bukan objek; tampilan membaca array langsung, menampilkan loading dan error, serta tidak menyembunyikan kegagalan aksi.
- Data notifikasi yang sebelumnya gagal INSERT tidak dapat dipulihkan hanya dengan migrasi ini. Tidak ada pengiriman ulang otomatis; notifikasi baru berjalan setelah schema fix. Notifikasi lama yang ada tetap dipertahankan.
- Tidak menambah kolom unit_id redundan pada disbursements, lpjs, substitution_credits; pembacaan tabel tersebut diproyeksikan dari view 3NF. File SQL kanonik sudah memuat notifications.unit_id.

## Verifikasi di lingkungan pengembangan patch

112/112 unit test backend reguler, 17/17 test tambahan (migrasi, auth, notifikasi, audit skema), 18/18 unit test frontend. SQL scope diuji pada SQLite in-memory untuk seluruh tujuh role dan isolasi antarunit, bukan MySQL produksi. Pemeriksaan sintaks JS dan parse JSX lulus. Build Vite dan integrasi MySQL tidak dijalankan karena dependensi/server database tidak tersedia.

Uji ulang lokal: masuk per role, buka notifikasi, jalankan alur pengajuan/revisi/approval/LPJ baru, pastikan notifikasi sampai pada role yang sesuai dan jumlah belum dibaca konsisten. Uji juga dua akun unit berbeda dan aksi read/delete.
