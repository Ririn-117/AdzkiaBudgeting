/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { getDb } from './db.js';
import { migrateSubstitution } from './substitutionMigration.js';
import { migratePaguDisbursement } from './paguDisbursementMigration.js';

export const MYSQL_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS units (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  parent_faculty VARCHAR(255) NOT NULL DEFAULT '',
  type VARCHAR(64) NOT NULL DEFAULT 'Program Studi',
  head_name VARCHAR(255) NOT NULL DEFAULT '',
  bsi_account VARCHAR(64) NOT NULL DEFAULT '',
  bsi_bank_name VARCHAR(255) NOT NULL DEFAULT 'BSI Virtual Account Operasional',
  pagu_allocated DOUBLE NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  nidn VARCHAR(100) NOT NULL DEFAULT '',
  \`rank\` VARCHAR(150) NOT NULL DEFAULT '',
  employment_status VARCHAR(150) NOT NULL DEFAULT '',
  phone VARCHAR(64) NOT NULL DEFAULT '',
  role VARCHAR(64) NOT NULL,
  unit_id INT DEFAULT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  twofa_enabled TINYINT(1) NOT NULL DEFAULT 0,
  whatsapp_notif TINYINT(1) NOT NULL DEFAULT 1,
  revisi_notif TINYINT(1) NOT NULL DEFAULT 1,
  photo_url VARCHAR(500) DEFAULT NULL,
  signature_url VARCHAR(500) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_roles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  role VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_user_role (user_id, role),
  CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token_jti VARCHAR(128) NOT NULL UNIQUE,
  device VARCHAR(255) NOT NULL,
  ip_address VARCHAR(64) NOT NULL DEFAULT '127.0.0.1',
  location VARCHAR(150) NOT NULL DEFAULT 'Jaringan Kampus',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_active_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS role_permissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role VARCHAR(64) NOT NULL,
  module VARCHAR(120) NOT NULL,
  can_view TINYINT(1) NOT NULL DEFAULT 0,
  can_create TINYINT(1) NOT NULL DEFAULT 0,
  can_edit TINYINT(1) NOT NULL DEFAULT 0,
  can_delete TINYINT(1) NOT NULL DEFAULT 0,
  can_verify TINYINT(1) NOT NULL DEFAULT 0,
  can_approve TINYINT(1) NOT NULL DEFAULT 0,
  UNIQUE KEY uq_role_module (role, module)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS budget_periods (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  academic_year VARCHAR(32) NOT NULL,
  semester VARCHAR(32) NOT NULL,
  label VARCHAR(150) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'draf',
  start_date VARCHAR(32) NOT NULL,
  end_date VARCHAR(32) NOT NULL,
  rkat_deadline VARCHAR(32) NOT NULL,
  lpj_deadline VARCHAR(32) NOT NULL,
  total_pagu DOUBLE NOT NULL DEFAULT 0,
  submission_start_date VARCHAR(32) NOT NULL DEFAULT '',
  submission_end_date VARCHAR(32) NOT NULL DEFAULT '',
  disbursement_start_date VARCHAR(32) NOT NULL DEFAULT '',
  disbursement_end_date VARCHAR(32) NOT NULL DEFAULT '',
  mandatory_total_percent DOUBLE NOT NULL DEFAULT 0,
  mandatory_total_amount DOUBLE NOT NULL DEFAULT 0,
  distributable_amount DOUBLE NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS period_mandatory_expenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  period_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  percentage DOUBLE NOT NULL DEFAULT 0,
  amount DOUBLE NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pme_period FOREIGN KEY (period_id) REFERENCES budget_periods(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS period_unit_allocations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  period_id INT NOT NULL,
  unit_id INT NOT NULL,
  percentage DOUBLE NOT NULL DEFAULT 0,
  amount DOUBLE NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_period_unit (period_id, unit_id),
  CONSTRAINT fk_pua_period FOREIGN KEY (period_id) REFERENCES budget_periods(id) ON DELETE CASCADE,
  CONSTRAINT fk_pua_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS budget_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  pillar VARCHAR(150) NOT NULL DEFAULT 'Pilar Pendidikan',
  spend_category VARCHAR(100) NOT NULL DEFAULT 'Lain-lain',
  plafon DOUBLE NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sbm_tariffs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  component VARCHAR(255) NOT NULL,
  unit VARCHAR(64) NOT NULL,
  max_rate DOUBLE NOT NULL,
  spend_category VARCHAR(100) NOT NULL,
  year VARCHAR(16) NOT NULL DEFAULT '2024'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  period_id INT DEFAULT NULL,
  unit_id INT DEFAULT NULL,
  user_id INT DEFAULT NULL,
  title VARCHAR(500) NOT NULL,
  pic VARCHAR(255) NOT NULL,
  category VARCHAR(150) NOT NULL,
  source VARCHAR(255) NOT NULL DEFAULT 'Pagu Unit',
  start_date VARCHAR(32) NOT NULL DEFAULT '',
  end_date VARCHAR(32) NOT NULL DEFAULT '',
  background TEXT,
  total_amount DOUBLE NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  workflow_stage VARCHAR(64) NOT NULL DEFAULT 'draft',
  locked TINYINT(1) NOT NULL DEFAULT 0,
  phase VARCHAR(32) DEFAULT NULL,
  position_label VARCHAR(255) NOT NULL DEFAULT '',
  revision_note TEXT,
  sk_number VARCHAR(120) NOT NULL DEFAULT '',
  completeness INT NOT NULL DEFAULT 0,
  completeness_note VARCHAR(255) NOT NULL DEFAULT '',
  submitted_at DATETIME DEFAULT NULL,
  approved_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sub_period FOREIGN KEY (period_id) REFERENCES budget_periods(id) ON DELETE SET NULL,
  CONSTRAINT fk_sub_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL,
  CONSTRAINT fk_sub_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submission_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  submission_id INT NOT NULL,
  account_code VARCHAR(64) NOT NULL DEFAULT '',
  name VARCHAR(255) NOT NULL,
  spec VARCHAR(500) NOT NULL DEFAULT '',
  spend_category VARCHAR(100) NOT NULL DEFAULT 'Lain-lain',
  qty DOUBLE NOT NULL DEFAULT 1,
  unit VARCHAR(64) NOT NULL DEFAULT 'Paket',
  price DOUBLE NOT NULL DEFAULT 0,
  subtotal DOUBLE NOT NULL DEFAULT 0,
  CONSTRAINT fk_sub_items_sub FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submission_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  submission_id INT NOT NULL,
  doc_type VARCHAR(100) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_size INT NOT NULL DEFAULT 0,
  mime_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sub_docs_sub FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS submission_timelines (
  id INT AUTO_INCREMENT PRIMARY KEY,
  submission_id INT NOT NULL,
  actor_id INT DEFAULT NULL,
  actor_role VARCHAR(64) NOT NULL DEFAULT '',
  action VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  note TEXT,
  tone VARCHAR(32) NOT NULL DEFAULT 'slate',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sub_tl_sub FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_tl_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS disbursements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  submission_id INT NOT NULL,
  unit_id INT DEFAULT NULL,
  requested_by INT DEFAULT NULL,
  termin VARCHAR(100) NOT NULL,
  termin_note VARCHAR(255) NOT NULL DEFAULT '',
  amount DOUBLE NOT NULL,
  receipt_no VARCHAR(120) NOT NULL DEFAULT 'Kuitansi menunggu nomor',
  bank_name VARCHAR(255) NOT NULL DEFAULT 'BSI Virtual Account Operasional',
  bank_account VARCHAR(64) NOT NULL DEFAULT '',
  sp2d_number VARCHAR(120) NOT NULL DEFAULT 'Belum terbit',
  status VARCHAR(32) NOT NULL DEFAULT 'proses',
  status_label VARCHAR(150) NOT NULL DEFAULT 'Menunggu Verifikasi Kasir',
  status_note VARCHAR(255) NOT NULL DEFAULT '',
  transfer_proof_path VARCHAR(500) DEFAULT NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  disbursed_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_disb_sub FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
  CONSTRAINT fk_disb_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL,
  CONSTRAINT fk_disb_user FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lpjs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  submission_id INT NOT NULL,
  disbursement_id INT DEFAULT NULL,
  unit_id INT DEFAULT NULL,
  user_id INT DEFAULT NULL,
  title VARCHAR(500) NOT NULL,
  extra_label VARCHAR(150) NOT NULL DEFAULT 'Termin Tunggal',
  dana_dicairkan DOUBLE NOT NULL DEFAULT 0,
  realisasi_belanja DOUBLE NOT NULL DEFAULT 0,
  silpa_amount DOUBLE NOT NULL DEFAULT 0,
  silpa_proof_path VARCHAR(500) DEFAULT NULL,
  docs_summary VARCHAR(150) NOT NULL DEFAULT '0 dari 6 Berkas',
  progress INT NOT NULL DEFAULT 0,
  doc_note VARCHAR(255) NOT NULL DEFAULT 'Belum ada bukti diunggah',
  doc_warn TINYINT(1) NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  bap_number VARCHAR(120) NOT NULL DEFAULT '',
  submitted_at DATETIME DEFAULT NULL,
  verified_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_lpj_sub FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
  CONSTRAINT fk_lpj_disb FOREIGN KEY (disbursement_id) REFERENCES disbursements(id) ON DELETE SET NULL,
  CONSTRAINT fk_lpj_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL,
  CONSTRAINT fk_lpj_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lpj_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  lpj_id INT NOT NULL,
  checklist_item VARCHAR(255) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_size INT NOT NULL DEFAULT 0,
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  note VARCHAR(255) NOT NULL DEFAULT '',
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_lpj_docs_lpj FOREIGN KEY (lpj_id) REFERENCES lpjs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS excel_imports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT DEFAULT NULL,
  unit_id INT DEFAULT NULL,
  file_name VARCHAR(255) NOT NULL,
  total_rows INT NOT NULL DEFAULT 0,
  valid_rows INT NOT NULL DEFAULT 0,
  error_rows INT NOT NULL DEFAULT 0,
  warning_rows INT NOT NULL DEFAULT 0,
  total_valid_amount DOUBLE NOT NULL DEFAULT 0,
  parsed_rows_json LONGTEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'parsed',
  submission_id INT DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_imp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_imp_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL,
  CONSTRAINT fk_imp_sub FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT DEFAULT NULL,
  role_target VARCHAR(64) DEFAULT NULL,
  category VARCHAR(64) NOT NULL DEFAULT 'info',
  tag VARCHAR(100) NOT NULL DEFAULT 'INFO',
  tag_tone VARCHAR(32) NOT NULL DEFAULT 'sky',
  ref_code VARCHAR(120) NOT NULL DEFAULT '',
  title VARCHAR(500) NOT NULL,
  body TEXT NOT NULL,
  footnote VARCHAR(500) NOT NULL DEFAULT '',
  accent VARCHAR(32) NOT NULL DEFAULT 'navy',
  icon VARCHAR(64) NOT NULL DEFAULT 'megaphone',
  critical TINYINT(1) NOT NULL DEFAULT 0,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  actions_json VARCHAR(2000) NOT NULL DEFAULT '[]',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT DEFAULT NULL,
  user_name VARCHAR(255) NOT NULL DEFAULT 'System',
  user_role VARCHAR(64) NOT NULL DEFAULT '',
  module VARCHAR(120) NOT NULL,
  action VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  detail TEXT,
  ip_address VARCHAR(64) NOT NULL DEFAULT '127.0.0.1',
  status VARCHAR(32) NOT NULL DEFAULT 'success',
  tone VARCHAR(32) NOT NULL DEFAULT 'slate',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_configs (
  \`key\` VARCHAR(120) PRIMARY KEY,
  tab VARCHAR(120) NOT NULL,
  label VARCHAR(255) NOT NULL,
  value TEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  email VARCHAR(191) NOT NULL,
  token VARCHAR(128) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pwreset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

export function initSchema() {
  const db = getDb();
  db.exec(MYSQL_SCHEMA_DDL);

  // Safe migration for existing budget_periods table
  const newColumns = [
    ['total_pagu', 'DOUBLE NOT NULL DEFAULT 0'],
    ['submission_start_date', "VARCHAR(32) NOT NULL DEFAULT ''"],
    ['submission_end_date', "VARCHAR(32) NOT NULL DEFAULT ''"],
    ['disbursement_start_date', "VARCHAR(32) NOT NULL DEFAULT ''"],
    ['disbursement_end_date', "VARCHAR(32) NOT NULL DEFAULT ''"],
    ['mandatory_total_percent', 'DOUBLE NOT NULL DEFAULT 0'],
    ['mandatory_total_amount', 'DOUBLE NOT NULL DEFAULT 0'],
    ['distributable_amount', 'DOUBLE NOT NULL DEFAULT 0'],
  ];
  for (const [col, def] of newColumns) {
    const exists = db.prepare(
      `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'budget_periods' AND COLUMN_NAME = ?`
    ).get(col);
    if (!exists || Number(exists.cnt) === 0) {
      db.exec(`ALTER TABLE budget_periods ADD COLUMN ${col} ${def};`);
    }
  }
  migrateSubstitution(db);
  migratePaguDisbursement(db);
}
