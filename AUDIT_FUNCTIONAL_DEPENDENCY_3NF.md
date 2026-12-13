# Audit functional dependency — 32 tabel

Basis: schema3nf.sql dan kode aktif pada gabungan ZIP awal + patch 3NF, Draft, Pelaporan, Restore UI, Visual Polish. Audit ini adalah audit desain statis, bukan sertifikasi data produksi. Normalisasi dinilai per relasi dan ketergantungan fungsional yang bermakna secara bisnis, bukan jumlah tabel atau view. Pada 3NF, untuk setiap FD nontrivial X → A, X superkey atau A atribut prima (anggota candidate key). Pada SQL, NULL tidak memiliki semantik yang sama dengan relasi klasik; referensi eksklusif `import_errors` adalah union tiga jenis error dengan satu parent yang sah. Atribut JSON dalam tabel lama telah diproyeksikan ulang melalui API, bukan disimpan sebagai daftar di tabel baru.

## FD berdasarkan key dan batasan semantik

`K → sisa` berarti key yang tertera menentukan atribut lain dalam relasi. Alternate keys yang benar-benar dipaksakan UNIQUE juga dicantumkan. Candidate key bisnis tambahan belum tentu ada; jangan menyatakan sebuah FD hanya karena kebetulan benar dalam data seed. Poin bertanda **asumsi** perlu konfirmasi domain/data aktual sebelum klaim formal seluruh skema.

| No | Tabel | Candidate key yang ditegakkan | FD, alasan, dan hal yang perlu dicek |
|---:|---|---|---|
| 1 | roles | code | code → label. Nama label bukan key yang dijamin. |
| 2 | activity_categories | id; name | K → atribut lainnya. Nama unik. |
| 3 | workflow_stages | code | code → status, is_editable. Status dapat mencakup banyak stage; status bukan penentu hak edit menurut seed. |
| 4 | units | id; code | K → nama, parent_faculty, type, head_name, rekening, status, created_at. Pagu dikeluarkan ke view. **Asumsi:** tipe dan fakultas induk bukan atribut yang secara deterministik saling menentukan; rekening tidak dijadikan master baru. |
| 5 | users | id; username; email | K → atribut akun, unit, category. Role dipisahkan. NIDN tidak diwajibkan unik/nonkosong; jangan asumsikan NIDN sebagai key. |
| 6 | user_roles | (user_id,role_code) | Pasangan → is_primary; primary role unik secara semantik per user (audit data, bukan FD role ke atribut nonkey). Tidak ada label role duplikat. |
| 7 | user_sessions | id; token_jti | K → user, device, IP, location, timestamps, is_active. Location adalah informasi kejadian, bukan fungsi tetap IP. |
| 8 | role_permissions | (role_code,module) | Pasangan → can_view, can_create, can_edit, can_delete, can_verify, can_approve. Tidak ada ketergantungan parsial yang diketahui. |
| 9 | budget_periods | id; code | K → label, tahun, semester, status, tanggal, total_pagu. Nominal turunan dihitung view. **Asumsi:** kombinasi tahun/semester belum wajib unik (kode periode dapat berbeda), label dapat diedit. |
| 10 | period_mandatory_expenses | id | id → period_id, name, percentage, created_at. Nominal di view. **Asumsi:** nama pos belum harus unik per periode. |
| 11 | period_unit_allocations | (period_id,unit_id) | Pasangan → percentage. Tidak ada nominal yang bergantung pada atribut persentase/periode. |
| 12 | budget_categories | id; code | K → category_id, pillar, spend_category, plafon, status, waktu. **Asumsi:** kategori, pilar, jenis belanja adalah atribut klasifikasi yang independen; bila pilar ditentukan kategori, diperlukan master tambahan. |
| 13 | sbm_tariffs | id | id → component, unit, max_rate, spend_category, year. **Asumsi:** tarif dapat berbeda berdasarkan komponen, satuan, tahun, kategori; cek apakah ada key alamiah tambahan. |
| 14 | submissions | id; code | K → unit_id, user_id, period_id, category_id, workflow_stage, informasi kegiatan, SK dan waktu, funding_source. Status, nominal, fase, dll di view. Unit adalah pemilik pengajuan saat kejadian, bukan unit user saat ini; user dapat berubah unit. |
| 15 | submission_items | id | id → submission_id, account_code, name, spec, spend_category, qty, unit, price. Subtotal dihitung. **Asumsi:** account_code kosong/opsional dan tidak menentukan nama/jenis belanja secara permanen; tidak ada master COA yang berfungsi sebagai penentu dalam skema saat ini. |
| 16 | submission_documents | id | id → submission_id, doc_type, file_name, file_path, file_size, mime_type, uploaded_at. Metadata berkas pada kejadian; file_path bukan unique yang dipaksakan. |
| 17 | submission_timelines | id | id → submission_id, actor_id, actor_role, action, title, note, tone, waktu. Role dan tampilan log merupakan snapshot kejadian; tidak diturunkan dari role aktif user. |
| 18 | disbursements | id; code | K → submission_id, requested_by, termin, termin_note, amount, receipt, snapshot bank, SP2D, status, bukti dan waktu, yayasan_category_id. Unit dan sumber dana di view. BKPU dapat memilih kategori otorisasi; bukan fungsi kategori kegiatan. Termin note berasal dari rincian input, tidak tetap untuk setiap label termin. Status adalah keadaan transaksi aktual (termasuk data legacy), bukan label persetujuan saja. |
| 19 | lpjs | id; code | K → submission_id, user_id, snapshot dana, status, bukti, note, BAP, waktu, final, evidence_floor, legacy_realization. Total item, SILPA, unit, judul, progres di view. Data historis tanpa rincian memakai legacy_realization; bukan kolom hasil SUM yang disimpan ulang. |
| 20 | lpj_documents | id | id → lpj_id, checklist_item, file_name/path/size, is_verified, note, uploaded_at. Beberapa bukti dapat memiliki jenis sama. |
| 21 | excel_imports | id | id → user_id, unit_id, file_name, status, period_id, format_version, created_at. Unit dan periode adalah konteks saat import; bukan hasil join user saat ini. Angka statistik dan daftar hasil tidak disimpan ulang. |
| 22 | notifications | id | id → target user/role, category, tag, tone, ref, title/body/footnote, accent, icon, critical, read, created_at. Metadata tampilan notifikasi diisi per kejadian, tidak ada aturan tetap tag → tone. Aksi dipisah. |
| 23 | audit_logs | id | id → user_id, user_name, user_role, module, action, title/detail, IP, status/tone, created_at. Nama/role merupakan snapshot saat aksi, sehingga user_id → nama/role saat kejadian tidak diasumsikan. |
| 24 | system_configs | key | key → tab, label, value, updated_at. **Asumsi:** tab tidak menentukan label/value. |
| 25 | password_resets | id; token | K → user_id, expires_at, used, created_at. Email dibaca dari user, tidak disimpan ulang. |
| 26 | lpj_item_realizations | (lpj_id,item_id) | Pasangan → amount. Item dapat muncul pada LPJ berbeda; amount tidak bergantung hanya pada satu bagian key. Kesesuaian submission antara LPJ dan item adalah invariant lintas tabel. |
| 27 | substitution_credits | lpj_id | lpj_id → created_at. Unit, periode, nominal dari view. Invariant: LPJ final sah tidak boleh diedit setelah kredit. |
| 28 | disbursement_approvals | (disbursement_id,stage) | Pasangan → actor, decision, note, decided_at. Stage tidak menentukan actor/keputusan tunggal. Satu keputusan terakhir per tahap; audit log lain tetap dipertahankan. |
| 29 | import_groups | id | id → import_id, group_key, row_no, data formulir, submission_id, imported_code/status. **Asumsi:** group_key dapat berulang/invalid dalam preview; snapshot code/status konfirmasi tidak sama dengan status transaksi berjalan, tetap berguna ketika submission dihapus. Bila code dianggap atribut mutakhir alih-alih snapshot, perlu dikeluarkan. |
| 30 | import_items | id | id → group_id, row_no, account_code, name, spec, spend_category, qty, unit, price, raw_price. raw_price hanya menyimpan input gagal parse (bukan salinan price numerik). **Asumsi:** kode akun dan row_no bukan key independen. |
| 31 | import_errors | id | id → satu FK parent eksklusif, severity, message. Tidak menyimpan `sheet_name`, `row_no`, atau ancestor ganda; view memperoleh kembali field kompatibilitas. Parent dapat punya banyak error. |
| 32 | notification_actions | (notification_id,seq) | Pasangan → label, target_url, style. Satu notifikasi dapat punya banyak aksi. |

## Kesimpulan

Tidak ada ketergantungan parsial atau transitif lain yang teridentifikasi **berdasarkan FD yang diketahui dan asumsi di atas** setelah perubahan import_errors. Skema memenuhi target 32 tabel dengan 15 view (satu view tambahan). Ini bukan bukti bahwa semua kemungkinan FD bisnis telah ditemukan atau semua data aktual memenuhi constraint. Snapshot historis, kolom display per kejadian, dan state transaksi tidak otomatis redundan hanya karena pernah berasal dari tabel/aturan lain. Kolom bernilai hitung juga tidak otomatis melanggar 3NF, tetapi sengaja dihapus jika merupakan FD dari atribut nonkey yang sama dan perhitungan dapat direkonstruksi.

Perbedaan dari PDF: legacy_realization menjaga LPJ historis; imported_code/status menjaga snapshot hasil konfirmasi; submission_id pada import_groups tidak UNIQUE global agar import legacy dapat menambah ke pengajuan sama; view baru v_import_errors. Penambahan CHECK tidak memakai ON DELETE CASCADE pada FK error (MySQL melarang referential action pada kolom CHECK). Delete import melalui aplikasi membersihkan error terlebih dahulu. Penghapusan manual langsung melalui SQL akan ditolak bila masih ada child error, bukan membuat orphan. Dokumen ini tidak mengubah logika nominal, role, atau antarmuka.

## Verifikasi aktual

Jalankan `database/audit_3nf_readonly.sql` setelah memilih DB yang tepat. Periksa cardinality, key, constraint, jumlah referensi, dan invariant keuangan. Perbandingan data aktual sebelum/sesudah diperlukan; tidak tersedia di lingkungan pembuat ZIP. Bukti DDL (32 tabel, 15 view) dan unit test bukan pengganti verifikasi MariaDB/MySQL langsung. Referensi pembatasan CHECK: https://dev.mysql.com/doc/refman/8.4/en/create-table-check-constraints.html.
