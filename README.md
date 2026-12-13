# Sistem Informasi E-Budgeting — Universitas Adzkia Padang

**Integrasi database 3NF (39 tabel, 15 view; termasuk patch Renstra).** Baca [patch jadwal otomatis dan Renstra](PATCH_JADWAL_OTOMATIS_DAN_RENSTRA.md). Baca [panduan merge tim](PATCH_MERGE_TIM.md) dan [finalisasi database](FINALISASI_3NF.md) sebelum menjalankan.

Aplikasi web **Sistem Informasi E-Budgeting** untuk pengelolaan perencanaan anggaran (RKAT), verifikasi administrasi, persetujuan berjenjang, pencairan dana, hingga pelaporan pertanggungjawaban (LPJ) di lingkungan **Universitas Adzkia Padang**.

---

## Teknologi yang Digunakan

### Frontend
- **React 19** & **Vite 8**
- **React Router DOM 7** (routing & proteksi akses berbasis role)
- **Lucide React** (ikon antarmuka)
- **jsPDF** & **jspdf-autotable** (ekspor laporan PDF)
- **SheetJS (`xlsx`)** (import & ekspor Excel)

### Backend & Database
- **Node.js (ES Modules)** & **Express 5**
- **MySQL** (`mysql2`)
- **JWT (`jsonwebtoken`)** & **bcryptjs** (autentikasi & otorisasi)
- **Multer** & **pdf-parse** (unggah dan pembacaan dokumen)

---

## Peran Pengguna (Multi-Role)

| Role | Deskripsi Tugas |
|---|---|
| `unit_prodi` | Mengajukan usulan anggaran RKAT (manual / import Excel), memantau pencairan, dan mengunggah LPJ. |
| `bkpu` | Melakukan verifikasi kelayakan administrasi/SBM, telaah LPJ, dan pemantauan SLA. |
| `wakil_rektor_2` | Memberikan disposisi dan persetujuan anggaran serta memantau serapan pagu fakultas. |
| `yayasan` | Otorisasi pencairan sesuai bidang Akademik, Non Akademik, atau Internal. |
| `bendahara_kampus` | ACC akhir dan pencairan dana. |
| `rektor` | Pengawasan eksekutif (*read-only*) atas progres arus finansial, serapan unit, dan laporan konsolidasi. |
| `administrator` | Mengelola master data pengguna, role, kategori anggaran, unit kerja, konfigurasi sistem, dan audit log. |

---

## Struktur Direktori

```text
├── backend/                 # REST API Express & koneksi MySQL
│   ├── src/
│   │   ├── config/          # Konfigurasi environment & konstanta
│   │   ├── database/        # Schema DDL, worker MySQL, dan seeder
│   │   ├── middleware/      # Autentikasi JWT & error handler
│   │   └── routes/          # Endpoint auth, master, submissions, disbursements, lpjs, dashboard, admin
│   ├── tests/               # Pengujian API backend
│   └── .env.example         # Template konfigurasi environment backend
├── database/
│   └── adzkia_ebudgeting_3nf.sql
├── public/                  # Aset statis publik & favicon
├── src/                     # Source code frontend React
│   ├── components/          # Komponen UI bersama, auth, layout sidebar & topbar
│   ├── config/              # Konfigurasi aplikasi & logo
│   ├── constants/           # Definisi menu per role & konstanta
│   ├── context/             # State management (Auth, Notifikasi, konteks role)
│   ├── layouts/             # Layout utama per role
│   ├── pages/               # Halaman untuk seluruh 7 role + autentikasi
│   ├── routes/              # ProtectedRoute berbasis role
│   ├── services/            # Integrasi HTTP client ke backend (`/api`)
│   └── utils/               # Formatter Rupiah, ekspor PDF/CSV/Excel, storage
└── vite.config.js           # Proxy `/api` dan `/uploads` ke backend (port 5000)
```

---

## Cara Menjalankan Proyek (Full-Stack)

### 1. Prasyarat
- **Node.js** (22.12+ pada seri LTS yang didukung Vite)
- **MySQL Server** aktif di `127.0.0.1:3306` (misalnya melalui XAMPP, Laragon, atau MySQL lokal)

> Catatan: Anda tidak perlu membuat database atau tabel secara manual. Saat server backend dijalankan, sistem otomatis membuat database `adzkia_ebudgeting_3nf` (jika belum ada) beserta tabel dan data awal (*seeder*). File [database/adzkia_ebudgeting_3nf.sql](database/adzkia_ebudgeting_3nf.sql) merupakan DDL, bukan dump transaksi. Jangan impor ke database yang sudah berisi transaksi. Jika skema 3NF belum final, jalankan `npm run upgrade:3nf -- --check` dari backend dan ikuti FINALISASI_3NF.md. Pertahankan `.env` aktual.

### 2. Setup & Jalankan Backend
Masuk ke folder `backend/`, salin `.env.example` menjadi `.env`, sesuaikan kredensial MySQL bila perlu, lalu install dependensi dan jalankan server:

```bash
cd backend
test -f .env || cp .env.example .env
npm ci
npm run dev
```

*(Pada Windows PowerShell, gunakan `Copy-Item .env.example .env` sebagai pengganti `cp`.)*

Server backend berjalan pada `http://localhost:5000`.

### 3. Setup & Jalankan Frontend
Buka terminal baru pada direktori root proyek, lalu jalankan:

```bash
npm ci
npm run dev
```

Aplikasi frontend dapat diakses di `http://localhost:5173`. Request ke `/api` dan `/uploads` akan otomatis diteruskan ke backend melalui proxy di [vite.config.js](vite.config.js).

---

## Akun Login Bawaan

Semua akun default menggunakan password **`password123`**:

| Username | Email | Role |
|---|---|---|
| `unit` | `unit@adzkia.ac.id` | `unit_prodi` |
| `bkpu` | `bkpu@adzkia.ac.id` | `bkpu` |
| `wr2` | `wr2@adzkia.ac.id` | `wakil_rektor_2` |
| `yayasan.akademik` | `yayasan.akademik@adzkia.ac.id` | `yayasan` (Akademik) |
| `yayasan.nonakademik` | `yayasan.nonakademik@adzkia.ac.id` | `yayasan` (Non Akademik) |
| `yayasan.internal` | `yayasan.internal@adzkia.ac.id` | `yayasan` (Internal) |
| `bendahara` | `bendahara@adzkia.ac.id` | `bendahara_kampus` |
| `rektor` | `rektor@adzkia.ac.id` | `rektor` |
| `admin` | `admin@adzkia.ac.id` | `administrator` |

---

## Daftar Perintah (Scripts)

### Root (Frontend)
- `npm run dev` — Menjalankan dev server Vite
- `npm run build` — Build aplikasi produksi ke folder `dist/`
- `npm run preview` — Pratinjau hasil build produksi
- `npm run lint` — Pemeriksaan kode dengan ESLint

### Backend (`cd backend`)
- `npm run dev` — Menjalankan server dengan `--watch`
- `npm start` — Menjalankan server produksi
- `npm run seed` — Menjalankan seeder database secara manual
- `npm test` — Menjalankan pengujian API backend (`tests/api.test.js`)

- `npm run test:unit` — Pengujian unit, termasuk registrasi dan pemetaan FK 3NF
- `npm run upgrade:3nf -- --check` — Pemeriksaan read-only sebelum finalisasi
- `npm run test:upgrade` — Uji migrasi pada database terpisah

Tidak ada klaim pengujian end-to-end sampai uji MySQL/MariaDB dan build lokal berhasil.
