CREATE TABLE IF NOT EXISTS roles (code VARCHAR(64) PRIMARY KEY,label VARCHAR(120) NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS activity_categories (id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(150) NOT NULL UNIQUE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS workflow_stages (code VARCHAR(64) PRIMARY KEY,status VARCHAR(32) NOT NULL,is_editable TINYINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS units (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  parent_faculty VARCHAR(255) NOT NULL DEFAULT '',
  type VARCHAR(64) NOT NULL DEFAULT 'Program Studi',
  head_name VARCHAR(255) NOT NULL DEFAULT '',
  bsi_account VARCHAR(64) NOT NULL DEFAULT '',
  bsi_bank_name VARCHAR(255) NOT NULL DEFAULT 'BSI Virtual Account Operasional',
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(100) NOT NULL UNIQUE,
  email VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(255) NOT NULL,
  nidn VARCHAR(100) DEFAULT NULL,
  nip VARCHAR(100) DEFAULT NULL,
  `rank` VARCHAR(150) NOT NULL DEFAULT '',
  employment_status VARCHAR(150) NOT NULL DEFAULT '',
  phone VARCHAR(64) NOT NULL DEFAULT '',
  unit_id INT DEFAULT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  twofa_enabled TINYINT(1) NOT NULL DEFAULT 0,
  whatsapp_notif TINYINT(1) NOT NULL DEFAULT 1,
  revisi_notif TINYINT(1) NOT NULL DEFAULT 1,
  photo_url VARCHAR(500) DEFAULT NULL,
  signature_url VARCHAR(500) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_nidn (nidn),
  UNIQUE KEY uq_users_nip (nip),
  CONSTRAINT fk_users_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL,
  yayasan_category_id INT NULL,
  FOREIGN KEY(yayasan_category_id) REFERENCES activity_categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS user_roles (
  user_id INT NOT NULL,
  CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  role_code VARCHAR(64) NOT NULL,
  is_primary TINYINT NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id,role_code),
  FOREIGN KEY(role_code) REFERENCES roles(code)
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
  module VARCHAR(120) NOT NULL,
  can_view TINYINT(1) NOT NULL DEFAULT 0,
  can_create TINYINT(1) NOT NULL DEFAULT 0,
  can_edit TINYINT(1) NOT NULL DEFAULT 0,
  can_delete TINYINT(1) NOT NULL DEFAULT 0,
  can_verify TINYINT(1) NOT NULL DEFAULT 0,
  can_approve TINYINT(1) NOT NULL DEFAULT 0,
  role_code VARCHAR(64) NOT NULL,
  PRIMARY KEY(role_code,module),
  FOREIGN KEY(role_code) REFERENCES roles(code)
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
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS period_mandatory_expenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  period_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  percentage DECIMAL(20,10) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pme_period FOREIGN KEY (period_id) REFERENCES budget_periods(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS period_unit_allocations (
  period_id INT NOT NULL,
  unit_id INT NOT NULL,
  percentage DECIMAL(20,10) NOT NULL DEFAULT 0,
  CONSTRAINT fk_pua_period FOREIGN KEY (period_id) REFERENCES budget_periods(id) ON DELETE CASCADE,
  CONSTRAINT fk_pua_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE CASCADE,
  PRIMARY KEY(period_id,unit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS budget_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  pillar VARCHAR(150) NOT NULL DEFAULT 'Pilar Pendidikan',
  spend_category VARCHAR(100) NOT NULL DEFAULT 'Lain-lain',
  plafon DOUBLE NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  category_id INT NOT NULL,
  FOREIGN KEY(category_id) REFERENCES activity_categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS sbm_tariffs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  component VARCHAR(255) NOT NULL,
  unit VARCHAR(64) NOT NULL,
  max_rate DOUBLE NOT NULL,
  spend_category VARCHAR(100) NOT NULL,
  year VARCHAR(16) NOT NULL DEFAULT '2024'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS master_goals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(500) NOT NULL,
  description TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS master_strategies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  goal_id INT NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(500) NOT NULL,
  description TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ms_goal FOREIGN KEY (goal_id) REFERENCES master_goals(id) ON DELETE CASCADE,
  UNIQUE KEY uq_ms_goal_code (goal_id, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS master_programs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  strategy_id INT NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(500) NOT NULL,
  description TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_mp_strategy FOREIGN KEY (strategy_id) REFERENCES master_strategies(id) ON DELETE CASCADE,
  UNIQUE KEY uq_mp_strat_code (strategy_id, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS master_targets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  program_id INT NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(500) NOT NULL,
  description TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_mt_program FOREIGN KEY (program_id) REFERENCES master_programs(id) ON DELETE CASCADE,
  UNIQUE KEY uq_mt_prog_code (program_id, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS master_indicators (
  id INT AUTO_INCREMENT PRIMARY KEY,
  target_id INT NOT NULL,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(500) NOT NULL,
  unit VARCHAR(100) NOT NULL DEFAULT '',
  target_value DOUBLE DEFAULT NULL,
  description TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'aktif',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_mi_target FOREIGN KEY (target_id) REFERENCES master_targets(id) ON DELETE CASCADE,
  UNIQUE KEY uq_mi_tgt_code (target_id, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS submissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  period_id INT DEFAULT NULL,
  unit_id INT DEFAULT NULL,
  user_id INT DEFAULT NULL,
  title VARCHAR(500) NOT NULL,
  pic VARCHAR(255) NOT NULL,
  start_date VARCHAR(32) NOT NULL DEFAULT '',
  end_date VARCHAR(32) NOT NULL DEFAULT '',
  background TEXT,
  workflow_stage VARCHAR(64) NOT NULL DEFAULT 'draft',
  sk_number VARCHAR(120) NOT NULL DEFAULT '',
  submitted_at DATETIME DEFAULT NULL,
  approved_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sub_period FOREIGN KEY (period_id) REFERENCES budget_periods(id) ON DELETE SET NULL,
  CONSTRAINT fk_sub_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL,
  CONSTRAINT fk_sub_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  category_id INT NOT NULL,
  funding_source VARCHAR(32) NOT NULL DEFAULT 'pagu',
  program_id INT DEFAULT NULL,
  indicator_id INT DEFAULT NULL,
  FOREIGN KEY(category_id) REFERENCES activity_categories(id),
  FOREIGN KEY(program_id) REFERENCES master_programs(id) ON DELETE SET NULL,
  FOREIGN KEY(indicator_id) REFERENCES master_indicators(id) ON DELETE SET NULL,
  FOREIGN KEY(workflow_stage) REFERENCES workflow_stages(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS submission_indicators (
  submission_id INT NOT NULL,
  indicator_id INT NOT NULL,
  PRIMARY KEY (submission_id, indicator_id),
  FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
  FOREIGN KEY (indicator_id) REFERENCES master_indicators(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS renstra_import_versions (
  version VARCHAR(100) PRIMARY KEY,
  imported_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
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
  actor_role VARCHAR(64) NULL,
  action VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  note TEXT,
  tone VARCHAR(32) NOT NULL DEFAULT 'slate',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_sub_tl_sub FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_tl_actor FOREIGN KEY (actor_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY(actor_role) REFERENCES roles(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS disbursements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  submission_id INT NOT NULL,
  requested_by INT DEFAULT NULL,
  termin VARCHAR(100) NOT NULL,
  termin_note VARCHAR(255) NOT NULL DEFAULT '',
  amount DOUBLE NOT NULL,
  receipt_no VARCHAR(120) NOT NULL DEFAULT 'Kuitansi menunggu nomor',
  bank_name VARCHAR(255) NOT NULL DEFAULT 'BSI Virtual Account Operasional',
  bank_account VARCHAR(64) NOT NULL DEFAULT '',
  sp2d_number VARCHAR(120) NOT NULL DEFAULT 'Belum terbit',
  status VARCHAR(32) NOT NULL DEFAULT 'proses',
  transfer_proof_path VARCHAR(500) DEFAULT NULL,
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  disbursed_at DATETIME DEFAULT NULL,
  CONSTRAINT fk_disb_sub FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
  CONSTRAINT fk_disb_user FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE SET NULL,
  yayasan_category_id INT NULL,
  klarifikasi_note TEXT,
  klarifikasi_by INT DEFAULT NULL,
  klarifikasi_at DATETIME DEFAULT NULL,
  FOREIGN KEY(yayasan_category_id) REFERENCES activity_categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS lpjs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  submission_id INT NOT NULL,
  user_id INT DEFAULT NULL,
  dana_dicairkan DOUBLE NOT NULL DEFAULT 0,
  silpa_proof_path VARCHAR(500) DEFAULT NULL,
  doc_note VARCHAR(255) NOT NULL DEFAULT 'Belum ada bukti diunggah',
  status VARCHAR(32) NOT NULL DEFAULT 'draft',
  bap_number VARCHAR(120) NOT NULL DEFAULT '',
  submitted_at DATETIME DEFAULT NULL,
  verified_at DATETIME DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_lpj_sub FOREIGN KEY (submission_id) REFERENCES submissions(id) ON DELETE CASCADE,
  CONSTRAINT fk_lpj_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  is_final TINYINT NOT NULL DEFAULT 0,
  evidence_floor INT NOT NULL DEFAULT 0,
  legacy_realization DOUBLE NULL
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
  status VARCHAR(32) NOT NULL DEFAULT 'parsed',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_imp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_imp_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL,
  period_id INT NULL,
  format_version VARCHAR(32) NOT NULL DEFAULT 'legacy',
  FOREIGN KEY(period_id) REFERENCES budget_periods(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT DEFAULT NULL,
  role_target VARCHAR(64) DEFAULT NULL,
  unit_id INT DEFAULT NULL,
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
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY(role_target) REFERENCES roles(code),
  FOREIGN KEY(unit_id) REFERENCES units(id) ON DELETE SET NULL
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
  `key` VARCHAR(120) PRIMARY KEY,
  tab VARCHAR(120) NOT NULL,
  label VARCHAR(255) NOT NULL,
  value TEXT NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS password_resets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(128) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  used TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pwreset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS lpj_item_realizations (lpj_id INT NOT NULL,item_id INT NOT NULL,amount DECIMAL(18,0) NOT NULL,PRIMARY KEY(lpj_id,item_id),FOREIGN KEY(lpj_id) REFERENCES lpjs(id) ON DELETE CASCADE,FOREIGN KEY(item_id) REFERENCES submission_items(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS substitution_credits (lpj_id INT PRIMARY KEY,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(lpj_id) REFERENCES lpjs(id) ON DELETE RESTRICT) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS disbursement_approvals (disbursement_id INT NOT NULL,stage VARCHAR(32) NOT NULL,actor_id INT NULL,decision VARCHAR(32) NOT NULL,note TEXT,decided_at DATETIME NULL,PRIMARY KEY(disbursement_id,stage),FOREIGN KEY(disbursement_id) REFERENCES disbursements(id) ON DELETE CASCADE,FOREIGN KEY(actor_id) REFERENCES users(id) ON DELETE SET NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS import_groups (id INT AUTO_INCREMENT PRIMARY KEY,import_id INT NOT NULL,group_key TEXT NOT NULL,row_no INT NULL,title TEXT,pic TEXT,category_id INT NULL,start_date TEXT,end_date TEXT,background LONGTEXT,submission_id INT NULL,imported_code VARCHAR(64) NULL,imported_status VARCHAR(32) NULL,FOREIGN KEY(import_id) REFERENCES excel_imports(id) ON DELETE CASCADE,FOREIGN KEY(category_id) REFERENCES activity_categories(id),FOREIGN KEY(submission_id) REFERENCES submissions(id) ON DELETE SET NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS import_items (id INT AUTO_INCREMENT PRIMARY KEY,group_id INT NOT NULL,row_no INT NULL,account_code VARCHAR(255) NULL,name TEXT,spec TEXT,spend_category TEXT,qty DOUBLE NULL,unit TEXT,price DOUBLE NULL,raw_price TEXT,FOREIGN KEY(group_id) REFERENCES import_groups(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS import_errors (id INT AUTO_INCREMENT PRIMARY KEY,import_id INT NULL,group_id INT NULL,item_id INT NULL,severity VARCHAR(32) NOT NULL,message TEXT NOT NULL,CHECK ((import_id IS NOT NULL)+(group_id IS NOT NULL)+(item_id IS NOT NULL)=1),FOREIGN KEY(import_id) REFERENCES excel_imports(id),FOREIGN KEY(group_id) REFERENCES import_groups(id),FOREIGN KEY(item_id) REFERENCES import_items(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS notification_actions (notification_id INT NOT NULL,seq INT NOT NULL,label VARCHAR(500) NOT NULL,target_url VARCHAR(1000) NULL,style VARCHAR(64) NULL,PRIMARY KEY(notification_id,seq),FOREIGN KEY(notification_id) REFERENCES notifications(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE OR REPLACE VIEW v_user_roles AS SELECT user_id,role_code AS role,is_primary FROM user_roles;
CREATE OR REPLACE VIEW v_role_permissions AS SELECT role_code AS role,module,can_view,can_create,can_edit,can_delete,can_verify,can_approve FROM role_permissions;
CREATE OR REPLACE VIEW v_users AS SELECT u.*, (SELECT r.role_code FROM user_roles r WHERE r.user_id=u.id ORDER BY r.is_primary DESC,r.role_code LIMIT 1) AS role,c.name AS yayasan_category FROM users u LEFT JOIN activity_categories c ON c.id=u.yayasan_category_id;
CREATE OR REPLACE VIEW v_period_mandatory_expenses AS SELECT m.*,ROUND(p.total_pagu*m.percentage/100) AS amount FROM period_mandatory_expenses m JOIN budget_periods p ON p.id=m.period_id;
CREATE OR REPLACE VIEW v_budget_periods AS SELECT p.*,ROUND(COALESCE((SELECT SUM(m.percentage) FROM period_mandatory_expenses m WHERE m.period_id=p.id),0),2) AS mandatory_total_percent,COALESCE((SELECT SUM(m.amount) FROM v_period_mandatory_expenses m WHERE m.period_id=p.id),0) AS mandatory_total_amount,GREATEST(0,p.total_pagu-COALESCE((SELECT SUM(m.amount) FROM v_period_mandatory_expenses m WHERE m.period_id=p.id),0)) AS distributable_amount FROM budget_periods p;
CREATE OR REPLACE VIEW v_period_unit_allocations AS SELECT a.*,ROUND(p.distributable_amount*a.percentage/100) AS amount FROM period_unit_allocations a JOIN v_budget_periods p ON p.id=a.period_id;
CREATE OR REPLACE VIEW v_units AS SELECT u.*,COALESCE((SELECT a.amount FROM v_period_unit_allocations a JOIN budget_periods p ON p.id=a.period_id WHERE a.unit_id=u.id AND p.status='aktif' ORDER BY p.id DESC LIMIT 1),0) AS pagu_allocated FROM units u;
CREATE OR REPLACE VIEW v_budget_categories AS SELECT b.*,c.name FROM budget_categories b JOIN activity_categories c ON c.id=b.category_id;
CREATE OR REPLACE VIEW v_submission_items AS SELECT i.*,i.qty*i.price AS subtotal FROM submission_items i;
CREATE OR REPLACE VIEW v_submissions AS SELECT s.*,c.name AS category,CASE WHEN s.funding_source='substitusi' THEN 'Substitusi' ELSE CONCAT('Pagu ',COALESCE(u.name,'Unit')) END AS source,COALESCE((SELECT SUM(i.subtotal) FROM v_submission_items i WHERE i.submission_id=s.id),0) AS total_amount,w.status,CASE WHEN s.funding_source='substitusi' THEN 1 ELSE 1-w.is_editable END AS locked,CASE WHEN w.status='disetujui' THEN CASE WHEN EXISTS(SELECT 1 FROM disbursements d WHERE d.submission_id=s.id AND d.status='cair') THEN 'lpj' ELSE 'cairkan' END ELSE NULL END AS phase,CASE s.workflow_stage WHEN 'draft' THEN 'Draft Tersimpan' WHEN 'bkpu_review' THEN 'Antrean Verifikasi BKPU' WHEN 'wr2_review' THEN 'BKPU Disetujui • Antrean Telaah WR2' WHEN 'approved' THEN CONCAT('SK: ',s.sk_number,' • ',CASE WHEN EXISTS(SELECT 1 FROM disbursements d WHERE d.submission_id=s.id AND d.status='cair') THEN 'Dana Cair' ELSE 'Siap Pencairan T1' END) ELSE COALESCE((SELECT t.title FROM submission_timelines t WHERE t.submission_id=s.id ORDER BY t.id DESC LIMIT 1),s.workflow_stage) END AS position_label,CASE WHEN s.workflow_stage IN ('revisi_unit','rejected') THEN COALESCE((SELECT t.note FROM submission_timelines t WHERE t.submission_id=s.id ORDER BY t.id DESC LIMIT 1),'') ELSE '' END AS revision_note,CASE WHEN s.workflow_stage!='draft' THEN 100 WHEN EXISTS(SELECT 1 FROM submission_items i WHERE i.submission_id=s.id) THEN 75 ELSE 40 END AS completeness,CASE WHEN s.workflow_stage='draft' AND NOT EXISTS(SELECT 1 FROM submission_items i WHERE i.submission_id=s.id) THEN '(RAB Kosong)' ELSE '' END AS completeness_note FROM submissions s JOIN workflow_stages w ON w.code=s.workflow_stage JOIN activity_categories c ON c.id=s.category_id LEFT JOIN units u ON u.id=s.unit_id;
CREATE OR REPLACE VIEW v_disbursements AS SELECT d.*,s.unit_id,s.funding_source,c.name AS yayasan_category,d.requested_at AS created_at,b.note AS bkpu_note,b.actor_id AS bkpu_by,b.decided_at AS bkpu_at,y.actor_id AS yayasan_by,y.decided_at AS yayasan_at,CASE d.status WHEN 'menunggu_bkpu' THEN CASE WHEN s.funding_source='substitusi' THEN 'Menunggu Persetujuan BKPU' ELSE 'Menunggu Verifikasi BKPU' END WHEN 'menunggu_yayasan' THEN 'Menunggu ACC Yayasan' WHEN 'menunggu_bendahara' THEN 'ACC Yayasan — Menunggu ACC Bendahara' WHEN 'proses' THEN 'Menunggu ACC Bendahara' WHEN 'cair' THEN 'Telah Dicairkan (ACC Cair)' WHEN 'ditolak' THEN CASE WHEN a.decision='reject' THEN 'Ditolak Bendahara' WHEN y.decision='reject' THEN 'Ditolak Yayasan' ELSE 'Ditolak BKPU' END ELSE d.status END AS status_label,COALESCE(a.note,y.note,b.note,CASE WHEN d.status='menunggu_bkpu' THEN 'Diajukan unit — menunggu pemeriksaan BKPU' ELSE '' END) AS status_note FROM disbursements d JOIN submissions s ON s.id=d.submission_id LEFT JOIN activity_categories c ON c.id=d.yayasan_category_id LEFT JOIN disbursement_approvals b ON b.disbursement_id=d.id AND b.stage='bkpu' LEFT JOIN disbursement_approvals y ON y.disbursement_id=d.id AND y.stage='yayasan' LEFT JOIN disbursement_approvals a ON a.disbursement_id=d.id AND a.stage='bendahara';
CREATE OR REPLACE VIEW v_lpjs AS SELECT l.*,s.unit_id,s.title,(SELECT MAX(d.id) FROM disbursements d WHERE d.submission_id=s.id AND d.status='cair') AS disbursement_id,CASE WHEN l.is_final=1 THEN 'LPJ Final' ELSE 'LPJ Kegiatan' END AS extra_label,COALESCE((SELECT SUM(r.amount) FROM lpj_item_realizations r WHERE r.lpj_id=l.id),l.legacy_realization,0) AS realisasi_belanja,l.dana_dicairkan-COALESCE((SELECT SUM(r.amount) FROM lpj_item_realizations r WHERE r.lpj_id=l.id),l.legacy_realization,0) AS silpa_amount,CONCAT((SELECT COUNT(*) FROM lpj_documents d WHERE d.lpj_id=l.id),' bukti') AS docs_summary,CASE WHEN EXISTS(SELECT 1 FROM lpj_item_realizations r WHERE r.lpj_id=l.id) THEN 100 ELSE LEAST(100,ROUND((SELECT COUNT(DISTINCT d.checklist_item) FROM lpj_documents d WHERE d.lpj_id=l.id)*100/6)) END AS progress,(l.status='revisi') AS doc_warn,EXISTS(SELECT 1 FROM lpj_item_realizations r WHERE r.lpj_id=l.id) AS itemized FROM lpjs l JOIN submissions s ON s.id=l.submission_id;
CREATE OR REPLACE VIEW v_substitution_credits AS SELECT c.*,s.unit_id,s.period_id,l.silpa_amount AS amount FROM substitution_credits c JOIN v_lpjs l ON l.id=c.lpj_id JOIN submissions s ON s.id=l.submission_id;
CREATE OR REPLACE VIEW v_password_resets AS SELECT p.*,u.email FROM password_resets p JOIN users u ON u.id=p.user_id;

CREATE OR REPLACE VIEW v_import_errors AS SELECT e.id,COALESCE(e.import_id,g.import_id,ig.import_id) AS import_id,COALESCE(e.group_id,i.group_id) AS group_id,e.item_id,CASE WHEN e.item_id IS NOT NULL THEN 'RAB' WHEN e.group_id IS NOT NULL THEN 'Pengajuan' ELSE 'global' END AS sheet_name,CASE WHEN e.item_id IS NOT NULL THEN i.row_no WHEN e.group_id IS NOT NULL THEN g.row_no ELSE NULL END AS row_no,e.severity,e.message FROM import_errors e LEFT JOIN import_groups g ON g.id=e.group_id LEFT JOIN import_items i ON i.id=e.item_id LEFT JOIN import_groups ig ON ig.id=i.group_id;
