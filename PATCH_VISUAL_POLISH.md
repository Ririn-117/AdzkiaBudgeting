# Patch visual Adzkia E-Budgeting 3NF

Prasyarat: patch Draft, Pelaporan, dan Restore UI sudah dipasang. Ekstrak dari root proyek. Tidak perlu migrasi database atau dependency baru. Perubahan hanya pada tampilan dan unit test helper grafik.

- Rektor: grafik monitoring menggunakan skala Rupiah konsisten, kode unit dengan nama lengkap pada tooltip, nilai nol tanpa batang palsu, label di luar plot, gulir horizontal jika perlu. Daftar plafon dibatasi tinggi visualnya dan dapat digulir. Kedua kartu sejajar. Sel kegiatan pada tabel LPJ/pencairan/monitoring kembali `table-cell`, bukan flex.
- Yayasan: grafik komparasi kategori menggunakan layout batang yang sama, warna asli, angka ringkas dan tooltip nominal penuh. Aturan grid dan tabel mendukung data panjang untuk semua kategori Yayasan.
- WR II: grafik tren bulanan tetap menggunakan data aktual, namun label dan tinggi batang tidak saling berebut ruang.
- BKPU, Administrator, Bendahara, Unit/Prodi: aturan CSS bersama untuk kartu KPI, tabel, filter, pembungkusan teks, dan overflow. Tidak mengganti halaman menjadi template seragam.
- Tabel lebar tetap dapat digulir horizontal tanpa menghilangkan kolom. Tidak mengubah nominal, API, sumber data, role, filter, ekspor, workflow atau database.

Verifikasi: 72 unit test lulus (66 lama + 6 baru), 147 file JS/JSX aktif lolos parsing TypeScript. Uji layout Chromium pada fixture HTML yang memakai komponen chart aktual yang ditranspilasi dan stylesheet proyek: 390, 768, 1024, 1440, 1600 px. Fixture menguji posisi label, lima tick, benturan label nilai, overflow halaman, tinggi sel LPJ, dan scroll daftar plafon. Ini bukan pengujian aplikasi penuh: dependency React/Vite dan server MySQL/MariaDB tidak tersedia; dua suite integrasi gagal dimuat karena dependency belum tersedia. Periksa aplikasi aktual setelah patch, khususnya Safari/Chrome di MacBook dan data nyata.
