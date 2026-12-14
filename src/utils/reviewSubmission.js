// MySQL returns local DATETIME strings; only compare elapsed calendar-time in the browser.
export function elapsedDays(raw, now=Date.now()) {
  if(!raw) return null;
  const value=Date.parse(String(raw).replace(' ','T'));
  return Number.isFinite(value)?Math.max(0,Math.floor((now-value)/86400000)):null;
}
export function visibleToWr2(s) {
  return s.workflow_stage==='wr2_review'||s.status==='disetujui'||Boolean(s.wr2_history_id);
}
export function wr2Stage(s) {
  if(s.workflow_stage==='wr2_review')return 'menunggu';
  if(s.status==='disetujui')return 'disetujui';
  if(s.status==='ditolak')return 'ditolak';
  return 'revisi';
}

export async function executeReviewBatch(api, submissions, decision, note='') {
  const results=[];
  for(const s of submissions){
    try {
      await api.post(`/submissions/${encodeURIComponent(s.id)}/approve`,{decision,note,review_version:s.review_version});
      results.push({id:s.id,ok:true});
    } catch(e) { results.push({id:s.id,ok:false,error:e.message}); }
  }
  return results;
}
