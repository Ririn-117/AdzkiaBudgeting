-- Run after selecting the existing 3NF database in phpMyAdmin. Read-only.
SELECT DATABASE() AS selected_database, VERSION() AS server_version;
SELECT TABLE_TYPE, COUNT(*) AS total FROM information_schema.TABLES
WHERE TABLE_SCHEMA=DATABASE() GROUP BY TABLE_TYPE;
SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA=DATABASE() AND (
 (TABLE_NAME='users' AND COLUMN_NAME IN ('role','yayasan_category')) OR
 (TABLE_NAME='units' AND COLUMN_NAME='pagu_allocated') OR
 (TABLE_NAME='budget_periods' AND COLUMN_NAME IN ('mandatory_total_percent','mandatory_total_amount','distributable_amount')) OR
 (TABLE_NAME IN ('period_unit_allocations','period_mandatory_expenses') AND COLUMN_NAME='amount') OR
 (TABLE_NAME='submissions' AND COLUMN_NAME IN ('total_amount','status','phase','locked','source','revision_note','category')) OR
 (TABLE_NAME='submission_items' AND COLUMN_NAME='subtotal') OR
 (TABLE_NAME='disbursements' AND COLUMN_NAME IN ('unit_id','funding_source','bkpu_note','bkpu_by','bkpu_at','yayasan_by','yayasan_at')) OR
 (TABLE_NAME='lpjs' AND COLUMN_NAME IN ('unit_id','realisasi_belanja','silpa_amount')) OR
 (TABLE_NAME='substitution_credits' AND COLUMN_NAME IN ('unit_id','period_id','amount')) OR
 (TABLE_NAME='excel_imports' AND COLUMN_NAME='parsed_rows_json') OR
 (TABLE_NAME='notifications' AND COLUMN_NAME='actions_json'));
-- Exactly one parent per error; zero violations expected.
SELECT id FROM import_errors WHERE (import_id IS NOT NULL)+(group_id IS NOT NULL)+(item_id IS NOT NULL)<>1;
SELECT COUNT(*) AS error_count FROM import_errors;
SELECT COUNT(*) AS projected_error_count FROM v_import_errors;
SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='import_errors' AND COLUMN_NAME IN ('sheet_name','row_no');
SELECT COUNT(*) AS lpj_historical_without_itemization FROM lpjs WHERE legacy_realization IS NOT NULL;
-- Every active user should have exactly one primary role; inspect nonzero results.
SELECT u.id, COUNT(r.role_code) AS role_count, COALESCE(SUM(r.is_primary=1),0) AS primary_count
FROM users u LEFT JOIN user_roles r ON r.user_id=u.id
WHERE u.status='aktif' GROUP BY u.id HAVING primary_count<>1;
-- Transaction counts for comparison before and after switching projects.
SELECT 'submissions' AS entity, COUNT(*) AS total FROM submissions
UNION ALL SELECT 'submission_items',COUNT(*) FROM submission_items
UNION ALL SELECT 'disbursements',COUNT(*) FROM disbursements
UNION ALL SELECT 'lpjs',COUNT(*) FROM lpjs
UNION ALL SELECT 'lpj_item_realizations',COUNT(*) FROM lpj_item_realizations
UNION ALL SELECT 'substitution_credits',COUNT(*) FROM substitution_credits
UNION ALL SELECT 'excel_imports',COUNT(*) FROM excel_imports;

-- Candidate keys and FK actually installed on server.
SELECT TABLE_NAME, CONSTRAINT_NAME, CONSTRAINT_TYPE FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME, CONSTRAINT_TYPE, CONSTRAINT_NAME;
-- LPJ realization must use items belonging to the same submission.
SELECT r.lpj_id,r.item_id FROM lpj_item_realizations r JOIN lpjs l ON l.id=r.lpj_id JOIN submission_items i ON i.id=r.item_id WHERE l.submission_id<>i.submission_id;
-- Credits only for final approved LPJ; investigate any rows.
SELECT c.lpj_id,l.status,l.is_final,c.amount FROM v_substitution_credits c JOIN lpjs l ON l.id=c.lpj_id WHERE l.status<>'disetujui' OR l.is_final<>1 OR c.amount<0;
-- Actual sums to compare before/after; no changes to transactions.
SELECT 'usulan' AS entity,COALESCE(SUM(total_amount),0) AS total FROM v_submissions
UNION ALL SELECT 'pencairan cair',COALESCE(SUM(amount),0) FROM disbursements WHERE status='cair'
UNION ALL SELECT 'LPJ final sah',COALESCE(SUM(realisasi_belanja),0) FROM v_lpjs WHERE is_final=1 AND status='disetujui'
UNION ALL SELECT 'kredit substitusi',COALESCE(SUM(amount),0) FROM v_substitution_credits;
