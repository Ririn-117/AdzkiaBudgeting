# Koreksi patch pencairan H-15 sampai H-1

Menggantikan interpretasi sebelumnya (paling lambat H-15).

- Pagu Termin 1 dan Termin Tunggal: pengajuan dibuka pada H-15 dan ditutup pada H-1 sebelum tanggal mulai kegiatan, inklusif, berdasarkan hari kalender WIB. Jendela efektif adalah irisan rentang tersebut dengan periode anggaran asal yang aktif. Persetujuan pengajuan dan persyaratan keuangan tetap berlaku.
- Contoh: kegiatan mulai 16 Desember 2026, jadwal 1–15 Desember 2026. Tanggal 13 Desember (H-3) diizinkan, apabila periode dan persyaratan lain terpenuhi.
- Termin 2, substitusi, LPJ, persetujuan, dan ketentuan pengiriman ulang revisi tidak berubah; revisi mengikuti jadwal jenis termin masing-masing.
- Keterangan pada modal pencairan, dashboard unit, dan halaman periode anggaran administrator diperbarui.
- Tidak ada perubahan skema, data, autentikasi, atau indikator Renstra.

Penerapan: backup perubahan lokal, ekstrak ZIP di folder utama proyek yang telah menerima patch sebelumnya, restart backend dan refresh frontend. Tidak memerlukan migrasi baru.

Pengujian: npm run test:unit pada backend: 112 lulus, 0 gagal. node --check pada utilitas jadwal dan file test lulus. Build Vite dan pengujian integrasi MySQL belum dijalankan karena dependensi/server database tidak tersedia.
