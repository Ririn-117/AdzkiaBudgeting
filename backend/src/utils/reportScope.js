export function reportScope(user){
 const conditions=["s.workflow_stage <> 'draft'"],params=[];
 let disbursementSql='',disbursementParams=[];
 if(user.role==='unit_prodi'){conditions.push('s.unit_id=?');params.push(user.unit_id||-1);}
 if(['yayasan','rektor','wakil_rektor_2'].includes(user.role))conditions.push("s.funding_source='pagu'");
 if(user.role==='yayasan'){
   conditions.push('(s.category=? OR EXISTS (SELECT 1 FROM v_disbursements routed WHERE routed.submission_id=s.id AND routed.yayasan_category=?))');params.push(user.yayasan_category||'',user.yayasan_category||'');
   disbursementSql='AND d.yayasan_category=?';disbursementParams=[user.yayasan_category||''];
 }
 if(user.role==='wakil_rektor_2')conditions.push("(s.workflow_stage IN ('wr2_review','approved') OR EXISTS (SELECT 1 FROM submission_timelines t WHERE t.submission_id=s.id AND t.actor_role='wakil_rektor_2'))");
 return {sql:conditions.join(' AND '),params,disbursementSql,disbursementParams};
}
