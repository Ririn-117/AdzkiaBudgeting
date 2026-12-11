# Sistem Informasi E-Budgeting — Universitas Adzkia Padang

Aplikasi web **Sistem Informasi E-Budgeting** untuk mengelola seluruh proses perencanaan dan pengelolaan anggaran di lingkungan **Universitas Adzkia Padang**.

Sistem ini mendukung proses mulai dari perencanaan anggaran (RKAT), verifikasi administrasi, persetujuan berjenjang, pencairan dana, hingga pelaporan pertanggungjawaban (LPJ).

---

## Teknologi yang Digunakan

### Frontend
- **React 19** & **Vite 8** — Library UI dan build tool.
- **React Router DOM 7** — Routing dan proteksi akses berbasis role.
- **Lucide React** — Ikon antarmuka.
- **jsPDF** & **jspdf-autotable** — Ekspor laporan ke PDF.
- **SheetJS (`xlsx`)** — Import dan ekspor data Excel.

### Backend & Database
- **Node.js (ES Modules)** & **Express 5** — Server dan REST API.
- **MySQL (`mysql2`)** — Database relasional.
- **JWT (`jsonwebtoken`)** & **bcryptjs** — Autentikasi dan otorisasi.
- **Multer** & **pdf-parse** — Unggah dan pembacaan dokumen.

---

## Peran Pengguna (Multi-Role)

Sistem memiliki enam role pengguna dengan hak akses dan tanggung jawab yang berbeda.

| Role | Deskripsi Tugas |
|---|---|
| `unit_prodi` | Mengajukan usulan anggaran RKAT secara manual maupun melalui import Excel, memantau pencairan dana, dan mengunggah LPJ. |
| `bkpu` | Melakukan verifikasi kelayakan administrasi/SBM, telaah LPJ, dan pemantauan SLA. |
| `wakil_rektor_2` | Memberikan disposisi dan persetujuan anggaran serta memantau serapan pagu fakultas. |
| `yayasan` | Melakukan otorisasi final pencairan dana dan monitoring likuiditas kas yayasan. |
| `rektor` | Melakukan pengawasan eksekutif (*read-only*) terhadap progres arus finansial, serapan unit, dan laporan konsolidasi. |
| `administrator` | Mengelola master data pengguna, role, kategori anggaran, unit kerja, konfigurasi sistem, dan audit log. |

---

## Struktur Direktori

```text
├── backend/                 # REST API Express & koneksi MySQL
│   ├── src/
│   │   ├── config/          # Konfigurasi environment & konstanta
│   │   ├── database/        # Schema DDL, worker MySQL, dan seeder
│   │   ├── middleware/      # Autentikasi JWT & error handler
│   │   └── routes/          # Endpoint API
│   ├── tests/               # Pengujian API backend
│   └── .env.example         # Template konfigurasi environment
│
├── database/
│   └── adzkia_ebudgeting.sql
│
├── public/                  # Aset statis publik & favicon
│
├── src/                     # Source code frontend React
│   ├── components/          # Komponen UI, autentikasi, layout sidebar & topbar
│   ├── config/              # Konfigurasi aplikasi & logo
│   ├── constants/           # Definisi menu per role & konstanta
│   ├── context/             # State management (Auth, Notifikasi, konteks role)
│   ├── layouts/             # Layout utama per role
│   ├── pages/               # Halaman untuk seluruh 6 role dan autentikasi
│   ├── routes/              # ProtectedRoute berbasis role
│   ├── services/            # Integrasi HTTP client ke backend (/api)
│   └── utils/               # Formatter Rupiah, ekspor PDF/CSV/Excel, storage
│
└── vite.config.js           # Proxy /api dan /uploads ke backend (port 5000)
```

---

## Cara Menjalankan Proyek (Full-Stack)

### 1. Prasyarat

Pastikan perangkat sudah memiliki:

- **Node.js** (disarankan versi 18 atau lebih baru).
- **MySQL Server** aktif pada `127.0.0.1:3306`.
  - Dapat menggunakan Laragon, XAMPP, atau MySQL Server lokal.
- **Git** (opsional, untuk mengelola source code).

> **Catatan:** Database dan tabel tidak perlu dibuat secara manual. Ketika backend dijalankan, sistem akan otomatis membuat database `adzkia_ebudgeting` jika belum tersedia, beserta tabel dan data awal (*seeder*).
>
> File SQL `database/adzkia_ebudgeting.sql` juga tersedia jika ingin melakukan import database secara manual.

### 2. Setup dan Menjalankan Backend

Masuk ke direktori backend:

```bash
cd backend
```

Salin file `.env.example` menjadi `.env`.

**Windows PowerShell:**

```powershell
Copy-Item .env.example .env
```

**Linux / macOS:**

```bash
cp .env.example .env
```

Sesuaikan konfigurasi database di file `.env` dengan pengaturan MySQL lokal.

Kemudian install dependensi:

```bash
npm install
```

Jalankan backend:

```bash
npm run dev
```

Jika berhasil, server backend berjalan pada:

```text
http://localhost:5000
```

### 3. Setup dan Menjalankan Frontend

Buka terminal baru pada direktori utama (*root*) proyek.

Install dependensi frontend:

```bash
npm install
```

Jalankan development server:

```bash
npm run dev
```

Jika berhasil, aplikasi frontend dapat diakses melalui:

```text
http://localhost:5173
```

Request ke `/api` dan `/uploads` akan otomatis diteruskan ke backend melalui konfigurasi proxy pada `vite.config.js`.

> **Penting:** Pastikan MySQL, backend, dan frontend berjalan bersamaan agar seluruh fitur aplikasi dapat digunakan.

---

## Akun Login Bawaan

Sistem menyediakan akun bawaan untuk masing-masing role.

**Password default untuk seluruh akun:**

```text
password123
```

| Username | Email | Role |
|---|---|---|
| `unit` | `unit@adzkia.ac.id` | `unit_prodi` |
| `bkpu` | `bkpu@adzkia.ac.id` | `bkpu` |
| `wr2` | `wr2@adzkia.ac.id` | `wakil_rektor_2` |
| `yayasan` | `yayasan@adzkia.ac.id` | `yayasan` |
| `rektor` | `rektor@adzkia.ac.id` | `rektor` |
| `admin` | `admin@adzkia.ac.id` | `administrator` |

> **Catatan keamanan:** Akun di atas merupakan akun untuk kebutuhan pengembangan dan pengujian. Ganti password default sebelum sistem digunakan di lingkungan produksi.

---

## Daftar Perintah (Scripts)

### Root — Frontend

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan development server Vite. |
| `npm run build` | Membuat build aplikasi produksi ke folder `dist/`. |
| `npm run preview` | Menjalankan pratinjau hasil build produksi. |
| `npm run lint` | Memeriksa kualitas kode menggunakan ESLint. |

### Backend

Jalankan perintah berikut dari direktori `backend/`.

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan server development dengan Node.js `--watch`. |
| `npm start` | Menjalankan server produksi. |
| `npm run seed` | Menjalankan seeder database secara manual. |
| `npm test` | Menjalankan pengujian API backend (`tests/api.test.js`). |

---

## Catatan Pengembangan

- Sistem menggunakan arsitektur **Full-Stack** dengan pemisahan frontend dan backend.
- Autentikasi dan otorisasi menggunakan JWT serta sistem hak akses berbasis role.
- Database menggunakan MySQL.
- Frontend berkomunikasi dengan backend melalui REST API.
- Sistem mendukung pengelolaan anggaran, proses persetujuan, pencairan dana, dan pelaporan pertanggungjawaban.

---

**Sistem Informasi E-Budgeting — Universitas Adzkia Padang**

*Dikembangkan untuk mendukung pengelolaan anggaran yang lebih terstruktur, transparan, dan akuntabel di lingkungan Universitas Adzkia Padang.*
