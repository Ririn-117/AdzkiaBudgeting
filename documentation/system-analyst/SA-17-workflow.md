# SA-17 — Definisi Status dan Transisi Workflow

**Project:** AdzkiaBudgeting — Sistem Informasi E-Budgeting Universitas Adzkia Padang
**Dokumen:** SA-17 (GitHub Issue #53)
**Tanggal Penyusunan:** 7 Desember 2026
**Penyusun:** System Analyst
**Status:** Final (berdasarkan audit source code aktual)

---

## 1. Tujuan

Mendefinisikan seluruh status aktual, aktor yang berwenang mengubah status, syarat perpindahan status, serta alur persetujuan/penolakan/revisi untuk tiga alur bisnis utama:

1. **Pengajuan Anggaran (RKAT / submissions)**
2. **Pencairan Dana (disbursements)**
3. **LPJ / Pertanggungjawaban (lpjs)**

Semua status di bawah ini diverifikasi dari konstanta backend (`backend/src/config/constants.js`), skema database, seed data, dan logika transisi pada `backend/src/routes/*.js`. Status yang tidak didukung implementasi ditandai eksplisit sebagai **rekomendasi**, bukan klaim implementasi.

---

## 2. Sumber Status Aktual

| Entitas | Kolom Status | Kolom Pendukung |
|---|---|---|
| `submissions` | `status`, `workflow_stage`, `phase`, `locked` | `revision_note`, `position_label`, `sk_number`, `completeness` |
| `disbursements` | `status`, `status_label`, `status_note` | `sp2d_number`, `receipt_no`, `disbursed_at` |
| `lpjs` | `status` | `progress`, `doc_warn`, `doc_note`, `bap_number` |
| `users` | `status` | `aktif`, `pending`, nonaktif |
| `budget_periods` | `status` | `draf`, `aktif`, `diarsipkan` (seed) |

---

## 3. Definisi Status — Pengajuan Anggaran (`submissions`)

### 3.1 `status` (status bisnis)

| Status | Definisi | Sumber |
|---|---|---|
| `draft` | Usulan masih berupa draft; belum masuk antrean verifikasi; dapat diubah & dihapus | `SUBMISSION_STATUS.DRAFT`; dibuat oleh `POST /api/submissions` tanpa flag submit atau via import Excel |
| `verifikasi` | Usulan telah diajukan dan berada dalam proses verifikasi/telaah (BKPU maupun WR2) | `SUBMISSION_STATUS.VERIFIKASI`; diset saat submit dan saat BKPU approve (stage lanjut ke `wr2_review`) |
| `revisi` | Usulan dikembalikan kepada unit untuk perbaikan dengan catatan revisi | `SUBMISSION_STATUS.REVISI`; diset oleh keputusan `revisi` pada verify/approve |
| `disetujui` | Usulan disetujui final, diterbitkan nomor SK, siap pencairan | `SUBMISSION_STATUS.DISETUJUI`; diset oleh keputusan `approve` pada `/approve` |
| `ditolak` | Usulan ditolak pada salah satu tahap persetujuan | `SUBMISSION_STATUS.DITOLAK`; diset oleh keputusan `reject` |

### 3.2 `workflow_stage` (tahap alur)

| Stage | Definisi | Kapan Diset |
|---|---|---|
| `draft` | Belum diajukan | `POST /api/submissions` (non-submit), import Excel |
| `bkpu_review` | Menunggu telaah/verifikasi BKPU | Saat unit submit (`POST /:idOrCode/submit` atau create+submit) |
| `revisi_unit` | Dikembalikan ke unit untuk revisi | Keputusan `revisi` oleh BKPU atau WR2/Yayasan/Rektor/Admin |
| `wr2_review` | Lolos verifikasi BKPU, menunggu persetujuan WR2 | Keputusan `approve` pada `/verify` oleh BKPU/admin |
| `yayasan_review` | **Didefinisikan tetapi TIDAK PERNAH dipakai** pada transisi manapun | Konstanta `WORKFLOW_STAGE.YAYASAN_REVIEW` ada, namun tidak ada kode yang mengesetnya (temuan) |
| `approved` | Disetujui final | Keputusan `approve` pada `/approve` |
| `rejected` | Ditolak final | Keputusan `reject` pada `/verify` atau `/approve` |

### 3.3 `phase` (fase bisnis pasca-persetujuan)

| Phase | Definisi | Kapan Diset |
|---|---|---|
| `cairkan` | Kegiatan disetujui dan dapat diajukan pencairan | Saat `/approve` decision=approve |
| `lpj` | Dana telah dicairkan (minimal satu disbursement `cair`), LPJ dapat dibuat | Saat `POST /api/disbursements/:id/process` decision=`cair` |

### 3.4 `locked`

Flag penguncian: `1` saat status `verifikasi` (submit) dan saat ditolak oleh BKPU; `0` pada draft, revisi, dan disetujui. Endpoint `PUT /api/submissions/:idOrCode` menolak perubahan bila `locked = 1` (HTTP 409).

---

## 4. Transisi Status — Pengajuan Anggaran

### 4.1 Diagram Workflow (aktual implementasi)

```mermaid
stateDiagram-v2
    [*] --> draft: Buat draft / Import Excel
    draft --> verifikasi: Unit submit (RAB wajib terisi)
    revisi --> verifikasi: Unit submit ulang setelah perbaikan
    verifikasi --> verifikasi_wr2: BKPU approve (stage=wr2_review)
    verifikasi --> revisi: BKPU revisi (catatan wajib)
    verifikasi --> ditolak: BKPU reject
    verifikasi_wr2 --> disetujui: WR2/Yayasan/Rektor/Admin approve (SK terbit)
    verifikasi_wr2 --> revisi: WR2/Yayasan/Rektor/Admin revisi
    verifikasi_wr2 --> ditolak: WR2/Yayasan/Rektor/Admin reject
    disetujui --> [*]: phase=cairkan (siap pengajuan pencairan)
    ditolak --> [*]
```

> Catatan teknis: pada implementasi, status `verifikasi` dipertahankan saat BKPU approve; pembeda tahap adalah `workflow_stage` (`bkpu_review` → `wr2_review`). Tidak ada status `verifikasi_wr2` tersendiri — diagram di atas menyederhanakan untuk kejelasan; pemetaan stage→status ada pada Tabel 4.2.

### 4.2 Tabel Transisi Status — Pengajuan

| # | Kondisi Awal | Aktor Berwenang | Aksi/Endpoint | Keputusan | Status Akhir | Stage Akhir | Syarat & Validasi |
|---|---|---|---|---|---|---|---|
| T1 | `draft` | `unit_prodi`, `administrator` | `POST /api/submissions` (submit=true) atau `POST /:idOrCode/submit` | — | `verifikasi` | `bkpu_review` | Status awal harus `draft`/`revisi`; RAB (`submission_items`) tidak boleh kosong; jika submit langsung, total ≤ pagu unit |
| T2 | `revisi` | `unit_prodi`, `administrator` | `POST /:idOrCode/submit` | — | `verifikasi` | `bkpu_review` | Sama seperti T1; `revision_note` dikosongkan, `completeness`=100 |
| T3 | `verifikasi` + `bkpu_review` | `bkpu`, `administrator` | `POST /:idOrCode/verify` | `approve` | `verifikasi` (tetap) | `wr2_review` | Decision ∈ {approve, revisi, reject}; untuk revisi, `note` wajib |
| T4 | `verifikasi` + `bkpu_review` | `bkpu`, `administrator` | `POST /:idOrCode/verify` | `revisi` | `revisi` | `revisi_unit` | `note` wajib diisi; `locked`=0; notifikasi ke unit |
| T5 | `verifikasi` + `bkpu_review` | `bkpu`, `administrator` | `POST /:idOrCode/verify` | `reject` | `ditolak` | `rejected` | `locked`=1; notifikasi ke unit |
| T6 | `verifikasi` + `wr2_review` | `wakil_rektor_2`, `yayasan`, `rektor`, `administrator` | `POST /:idOrCode/approve` | `approve` | `disetujui` | `approved` | Nomor SK digenerate (`sk_number`); `phase`='cairkan'; `approved_at` terisi |
| T7 | `verifikasi` + `wr2_review` | `wakil_rektor_2`, `yayasan`, `rektor`, `administrator` | `POST /:idOrCode/approve` | `revisi` | `revisi` | `revisi_unit` | `locked`=0; notifikasi ke unit |
| T8 | `verifikasi` + `wr2_review` | `wakil_rektor_2`, `yayasan`, `rektor`, `administrator` | `POST /:idOrCode/approve` | `reject` | `ditolak` | `rejected` | `locked`=1 |
| T9 | `draft` | `unit_prodi`, `administrator` | `DELETE /:idOrCode` | — | (dihapus) | — | Hanya status `draft` yang dapat dihapus |
| T10 | bukan `draft`/`revisi` | `unit_prodi`, `administrator` | `POST /:idOrCode/submit` | — | (ditolak, HTTP 400) | — | Guard status |
| T11 | `locked`=1 | siapa pun | `PUT /:idOrCode` | — | (ditolak, HTTP 409) | — | Berkas terkunci selama verifikasi |

### 4.3 Catatan & Temuan Transisi Pengajuan

1. **Tidak ada penegakan stage pada endpoint `/verify` dan `/approve`.** Kedua endpoint tidak memeriksa `workflow_stage`/`status` saat ini. Secara teknis, BKPU dapat "verify" pengajuan berstatus `draft`, dan WR2 dapat "approve" pengajuan yang belum melewati verifikasi BKPU — bahkan endpoint `ensureSubmissionExists` dapat **membuat record pengajuan baru** bila ID tidak ditemukan dan body berisi `title`. *(Temuan — risiko integritas workflow.)*
2. **Stage `yayasan_review` tidak pernah digunakan.** Meskipun konstanta ada, tidak ada transisi yang mengarah ke sana. Persetujuan Yayasan atas anggaran (RKAT) tidak berjenjang — Yayasan langsung dapat approve setara WR2 melalui endpoint yang sama. Ini berbeda dari harapan wawancara ("melibatkan WR II dan yayasan sesuai mekanisme"). *(Temuan.)*
3. **`rektor` dapat melakukan approve** padahal perannya didokumentasikan read-only. *(Temuan.)*
4. **Tidak ada jalur "batal/dibatalkan"** selain `ditolak`, dan tidak ada status `selesai`/`arsip` untuk pengajuan — setelah `disetujui`, status tetap `disetujui` selamanya; `phase` berubah ke `lpj` namun `status` tidak berubah. *(Catatan desain.)*
5. Tidak ada mekanisme batas waktu pengajuan (`rkat_deadline` pada `budget_periods` tersimpan tetapi tidak ditegakkan saat submit). *(Temuan — lihat SA-20.)*

---

## 5. Definisi Status — Pencairan Dana (`disbursements`)

### 5.1 Status

| Status | `status_label` (aktual) | Definisi |
|---|---|---|
| `proses` | `Menunggu Verifikasi Kasir` / `Proses Kasir / SP2D Terbit` | Permohonan pencairan telah diajukan unit dan/atau sedang diproses kasir; SP2D dapat sudah terbit |
| `cair` | `Telah Dicairkan` | Dana telah ditransfer ke rekening/VA unit (`disbursed_at` terisi) |
| `ditolak` | `Ditolak` | Permohonan pencairan ditolak oleh pemroses |

### 5.2 Diagram & Tabel Transisi — Pencairan

```mermaid
stateDiagram-v2
    [*] --> proses: Unit ajukan pencairan (kegiatan disetujui)
    proses --> cair: Yayasan/BKPU/WR2/Admin proses decision=cair (SP2D + kuitansi terbit)
    proses --> proses: decision=proses (SP2D terbit, menunggu kliring)
    proses --> ditolak: decision=ditolak
    cair --> [*]: phase submission → lpj
    ditolak --> [*]
```

| # | Kondisi Awal | Aktor | Endpoint | Keputusan | Status Akhir | Syarat & Validasi |
|---|---|---|---|---|---|---|
| D1 | submission `disetujui` | `unit_prodi`, `administrator` | `POST /api/disbursements` | — | `proses` | Nominal > 0; akumulasi pencairan (status ≠ ditolak) + nominal ≤ `total_amount` pengajuan; untuk termin mengandung "termin 2", LPJ terakhir harus `progress` ≥ 80 atau status `disetujui` |
| D2 | `proses` | `yayasan`, `bkpu`, `wakil_rektor_2`, `administrator` | `POST /:idOrCode/process` | `cair` | `cair` | SP2D & no. kuitansi digenerate bila kosong; `disbursed_at` terisi; `submissions.phase` → `lpj`; notifikasi ke unit |
| D3 | `proses` | role sama | `POST /:idOrCode/process` | `proses` | `proses` | Label `Proses Kasir / SP2D Terbit` |
| D4 | `proses` | role sama | `POST /:idOrCode/process` | `ditolak` | `ditolak` | — |

### 5.3 Catatan & Temuan Pencairan

1. **Tidak ada status `menunggu_persetujuan` terpisah dari `proses`** — permohonan langsung berstatus `proses` dengan label "Menunggu Verifikasi Kasir". Konsep "periode pencairan dibuka setiap tanggal 20" dari wawancara **tidak diimplementasikan** (tidak ada konfigurasi jadwal/penutupan pencairan). *(Temuan.)*
2. Endpoint `process` tidak memvalidasi status awal — `cair`/`ditolak` dapat dipasang pada disbursement yang sudah `cair` (tidak ada guard transisi). *(Temuan.)*
3. Terdapat kode cadangan (fallback) yang **membuat record disbursement baru** bila ID tidak ditemukan dan body memuat `title` — berisiko membuat data phantom. *(Temuan.)*
4. Termin 2 mensyaratkan LPJ Termin 1 terverifikasi ≥80% — sesuai kebijakan yang masuk akal, namun hanya mengecek `lpjs` **terakhir** (`ORDER BY id DESC LIMIT 1`), bukan LPJ termin 1 secara spesifik.

---

## 6. Definisi Status — LPJ (`lpjs`)

### 6.1 Status

| Status | Definisi |
|---|---|
| `draft` | LPJ dibuat tetapi belum dikirim; realisasi/silpa dapat diisi, dokumen diunggah |
| `verifikasi` | LPJ telah disubmit unit, menunggu pemeriksaan auditor (BKPU/WR2) |
| `revisi` | LPJ dikembalikan dengan catatan auditor; `doc_warn`=1 |
| `disetujui` | LPJ disahkan; nomor BAP terbit (`bap_number`), progress dipaksa 100, `verified_at` terisi |

### 6.2 Checklist Dokumen LPJ (konstanta `LPJ_CHECKLIST`)

1. Kuitansi asli bermeterai
2. Faktur / nota pembelian
3. Berita acara kegiatan
4. Daftar hadir peserta
5. Bukti potong pajak (PPh)
6. Dokumentasi kegiatan

`progress` = persentase item checklist unik yang sudah diunggah (kelipatan ~16,7%, dibulatkan).

### 6.3 Diagram & Tabel Transisi — LPJ

```mermaid
stateDiagram-v2
    [*] --> draft: Unit buat LPJ (submission disetujui & ada dana cair)
    draft --> verifikasi: Unit submit LPJ
    revisi --> verifikasi: Unit submit ulang
    verifikasi --> disetujui: BKPU/WR2/Admin verify decision=approve (BAP terbit)
    verifikasi --> revisi: BKPU/WR2/Admin verify decision=revisi (catatan wajib)
    disetujui --> [*]
```

| # | Kondisi Awal | Aktor | Endpoint | Keputusan | Status Akhir | Syarat & Validasi |
|---|---|---|---|---|---|---|
| L1 | submission `disetujui` | `unit_prodi`, `administrator` | `POST /api/lpjs` | — | `draft` | `dana_dicairkan` = total disbursement `cair`; `silpa_amount` = dana − realisasi (awalnya sama) |
| L2 | `draft`/`revisi` | `unit_prodi`, `administrator` | `PUT /:idOrCode` | — | tetap | Tidak dapat ubah bila `disetujui`; `silpa` auto = dana − realisasi bila tidak diisi |
| L3 | `draft`/`revisi` | `unit_prodi`, `administrator` | `POST /:idOrCode/documents` | — | tetap | 1 file per request; `checklist_item` dari 6 checklist; `progress` & `docs_summary` dihitung ulang |
| L4 | `draft`/`revisi` | `unit_prodi`, `administrator` | `POST /:idOrCode/submit` | — | `verifikasi` | Guard status draft/revisi; notifikasi ke BKPU |
| L5 | `verifikasi` | `bkpu`, `wakil_rektor_2`, `administrator` | `POST /:idOrCode/verify` | `approve` | `disetujui` | Nomor BAP digenerate; `doc_note`='Arsip Disahkan SPI & WR II'; `verified_at` terisi |
| L6 | `verifikasi` | `bkpu`, `wakil_rektor_2`, `administrator` | `POST /:idOrCode/verify` | `revisi` | `revisi` | `note` wajib; `doc_warn`=1 |

### 6.4 Catatan & Temuan LPJ

1. **Tidak ada keputusan `reject`/`ditolak` untuk LPJ** — hanya `approve` atau `revisi`. LPJ tidak dapat ditolak final. *(Catatan desain; bandingkan wawancara yang menyebut LPJ "diperiksa" tanpa detail penolakan.)*
2. **`yayasan` tidak dapat memverifikasi LPJ** (tidak termasuk `requireRole`), padahal secara organisasi yayasan dapat terlibat; `rektor` juga tidak. *(Catatan.)*
3. **Tidak ada penegakan kelengkapan dokumen sebelum submit** — LPJ dapat disubmit dengan progress < 100% (hanya peringatan `doc_note`). *(Temuan.)*
4. **Pemeriksaan berjenjang (perencanaan → WR II) tidak terimplementasi** sebagai dua tahap terpisah: satu endpoint `/verify` langsung menghasilkan `disetujui` oleh satu aktor. *(Temuan — lihat SA-20.)*
5. `lpjService.updateLpj()` di frontend memanggil `POST /api/lpjs/:id/process` yang **tidak ada** di backend (endpoint LPJ hanya submit/verify). Dead code / potensi error bila digunakan. *(Temuan.)*
6. Tidak ada fitur penanda "dokumen fisik tetap dikumpulkan" dari wawancara. *(Gap — lihat SA-20.)*

---

## 7. Status Tambahan

### 7.1 Pengguna (`users.status`)

| Status | Definisi | Transisi |
|---|---|---|
| `aktif` | Akun dapat login | Default untuk `unit_prodi` registrasi mandiri; di-set admin |
| `pending` | Menunggu persetujuan administrator | Registrasi mandiri non-unit; admin mengaktifkan via `PUT /api/admin/users/:id` |
| nonaktif/lainnya | Login ditolak (403) | Di-set admin |

### 7.2 Periode Anggaran (`budget_periods.status`)

| Status | Definisi |
|---|---|
| `draf` | Periode disiapkan, belum berlaku |
| `aktif` | Periode berjalan; menjadi target default pengajuan (`ORDER BY id DESC LIMIT 1` dengan status `aktif`) |
| `diarsipkan` | Periode lampau (seed: TA 2023/2024 Ganjil) |

Catatan: tidak ada transisi status periode yang ditegakkan; admin bebas mengubah `status` melalui `PUT /api/master/periods/:id` tanpa constraint (mis. boleh ada lebih dari satu periode `aktif`).

---

## 8. Ringkasan Aktor vs Kewenangan Transisi

| Aktor | Dapat Mengubah Status Menjadi | Modul |
|---|---|---|
| `unit_prodi` / `administrator` | `verifikasi` (dari draft/revisi); `draft`→hapus | submissions |
| `bkpu` / `administrator` | `wr2_review`, `revisi`, `ditolak` (dari verifikasi tahap BKPU) | submissions |
| `wakil_rektor_2`, `yayasan`, `rektor`, `administrator` | `disetujui`, `revisi`, `ditolak` (tahap akhir) | submissions |
| `unit_prodi` / `administrator` | buat `proses` pencairan | disbursements |
| `yayasan`, `bkpu`, `wakil_rektor_2`, `administrator` | `cair`, `proses`, `ditolak` | disbursements |
| `unit_prodi` / `administrator` | `verifikasi` (dari draft/revisi LPJ) | lpjs |
| `bkpu`, `wakil_rektor_2`, `administrator` | `disetujui`, `revisi` | lpjs |
| `administrator` | status pengguna, status periode | users, budget_periods |

---

## 9. Rekomendasi (di luar implementasi aktual)

Berikut **bukan** klaim implementasi, melainkan rekomendasi analisis untuk penyelarasan dengan kebutuhan wawancara:

1. Menambahkan tahap `yayasan_review` pada alur persetujuan anggaran secara berjenjang (BKPU → WR II → Yayasan) atau mendokumentasikan bahwa WR II berwenang akhir.
2. Menegakkan `workflow_stage` pada endpoint `/verify` dan `/approve` agar transisi hanya dari stage yang valid.
3. Menambahkan status penolakan LPJ (`ditolak`) dan/atau verifikasi berjenjang perencanaan → WR II.
4. Menambahkan mekanisme periode/jadwal pencairan (mis. tanggal 20) dan deadline pengajuan berbasis `budget_periods`.
5. Memisahkan role `rektor` dari hak approve, atau mengeluarkannya dari `requireRole` endpoint `/approve`.
6. Meninjau kembali pemberian akses `administrator` pada endpoint bisnis (prinsip least privilege).

---

## 10. Referensi File

- `backend/src/config/constants.js` — `SUBMISSION_STATUS`, `WORKFLOW_STAGE`, `DISBURSEMENT_STATUS`, `LPJ_STATUS`, `LPJ_CHECKLIST`
- `backend/src/routes/submissions.routes.js` — transisi pengajuan
- `backend/src/routes/disbursements.routes.js` — transisi pencairan
- `backend/src/routes/lpjs.routes.js` — transisi LPJ
- `backend/src/routes/auth.routes.js` — status pengguna
- `backend/src/routes/master.routes.js` — status periode
- `backend/src/database/seed.js` — contoh data tiap status
- `src/components/ui/StatusBadge.jsx`, `src/utils/format.js` — pelabelan status di UI
