import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ROLES } from '../config/constants.js';
import { getDb, runTransaction } from '../database/db.js';
import { reportScope } from '../utils/reportScope.js';
const router = Router();
router.get('/active-period',requireAuth,(_req,res)=>{
 const period=getDb().prepare("SELECT id,label,semester,rkat_deadline,submission_end_date FROM budget_periods WHERE status='aktif' ORDER BY id DESC LIMIT 1").get();
 res.set('Cache-Control','no-store').json({period:period||null});
});
// Read only: all projections come from the 3NF schema. No credentials or uploaded files exposed.
router.get('/', requireAuth, requireRole(...Object.values(ROLES)), (req,res) => {
  const scope=reportScope(req.user);
  const data=runTransaction(db=>{
    const isYayasan=req.user.role===ROLES.YAYASAN;
    const isWr2=req.user.role===ROLES.WAKIL_REKTOR_2;
    const lpjScope=isYayasan?'AND s.category=?':'';
    const lpjParams=isYayasan?[req.user.yayasan_category||'']:[];
    const submissions=db.prepare(`SELECT s.id,s.code,s.title,s.pic,s.period_id,s.unit_id,s.category,s.funding_source,s.status,s.workflow_stage,s.total_amount,s.sk_number,s.submitted_at,s.approved_at,s.created_at,u.name unit_name,u.code unit_code,u.parent_faculty,p.label period_label FROM v_submissions s LEFT JOIN units u ON u.id=s.unit_id LEFT JOIN budget_periods p ON p.id=s.period_id WHERE ${scope.sql} ORDER BY s.id DESC`).all(...scope.params);
    const disbursements=db.prepare(`SELECT d.id,d.code,d.submission_id,d.status,d.amount,d.termin,d.sp2d_number,d.receipt_no,d.bank_name,d.bank_account,d.requested_at,d.disbursed_at,d.status_label,d.status_note,d.yayasan_category FROM v_disbursements d JOIN v_submissions s ON s.id=d.submission_id WHERE ${scope.sql} ${scope.disbursementSql} ORDER BY d.id DESC`).all(...scope.params,...scope.disbursementParams);
    const lpjs=db.prepare(`SELECT l.id,l.code,l.submission_id,l.status,l.is_final,l.legacy_realization,l.dana_dicairkan,l.realisasi_belanja,l.silpa_amount,l.bap_number,l.doc_note,l.submitted_at,l.verified_at,l.created_at FROM v_lpjs l JOIN v_submissions s ON s.id=l.submission_id WHERE ${scope.sql} ${lpjScope} AND l.status<>'draft' ORDER BY l.id DESC`).all(...scope.params,...lpjParams);
    const timelines=isYayasan?[]:db.prepare(`SELECT t.id,t.submission_id,t.actor_role,t.action,t.title,t.note,t.created_at,u.name actor_name FROM submission_timelines t JOIN v_submissions s ON s.id=t.submission_id LEFT JOIN users u ON u.id=t.actor_id WHERE ${scope.sql} AND t.actor_role IN ('bkpu','wakil_rektor_2') AND t.action IN ('verify','approve','revisi','reject') ${isWr2?"AND t.actor_role='wakil_rektor_2'":''} ORDER BY t.id DESC`).all(...scope.params);
    const approvals=db.prepare(`SELECT a.disbursement_id,a.stage,a.decision,a.note,a.decided_at,u.name actor_name FROM disbursement_approvals a JOIN v_disbursements d ON d.id=a.disbursement_id JOIN v_submissions s ON s.id=d.submission_id LEFT JOIN users u ON u.id=a.actor_id WHERE ${scope.sql} ${scope.disbursementSql} AND a.decision IN ('approve','reject') ${isYayasan?"AND a.stage='yayasan'":''} ORDER BY a.decided_at DESC`).all(...scope.params,...scope.disbursementParams);
    // LPJ audit logs record each decision, even when the same LPJ is revised again.
    const lpjEvents=isYayasan||isWr2?[]:db.prepare(`SELECT a.id,l.submission_id,l.code,a.action,a.user_name actor_name,a.created_at,a.detail note FROM audit_logs a JOIN lpjs l ON a.title=l.code JOIN v_submissions s ON s.id=l.submission_id WHERE ${scope.sql} AND a.module='LPJ' AND a.user_role='bkpu' AND a.action IN ('approve','revisi') ORDER BY a.id DESC`).all(...scope.params);
    const periods=db.prepare('SELECT id,label,status FROM budget_periods ORDER BY id DESC').all();
    // Institutional unit allocations are not category-specific: never attribute them to one Yayasan account.
    const allocations=req.user.role===ROLES.YAYASAN?[]:db.prepare(`SELECT a.period_id,a.unit_id,a.amount,u.name unit_name,u.code unit_code FROM v_period_unit_allocations a JOIN units u ON u.id=a.unit_id ${req.user.role===ROLES.UNIT_PRODI?'WHERE a.unit_id=?':''}`).all(...(req.user.role===ROLES.UNIT_PRODI?[req.user.unit_id||-1]:[]));
    return {submissions,disbursements,lpjs,timelines,approvals,lpjEvents,periods,allocations};
  });
  res.set('Cache-Control','no-store').json(data);
});
export default router;
