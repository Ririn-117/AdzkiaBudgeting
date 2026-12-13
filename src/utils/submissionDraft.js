// Keep the edit form tied to the original database record, not the browser's new-draft cache.
export function draftForm(submission) {
  return {
    name: submission.title || '', category: submission.category || '', pic: submission.pic || '',
    start: submission.start_date || '', end: submission.end_date || '', background: submission.background || '',
  };
}

export function submissionPayload({ name, category, pic, start, end, background, items = [], submit = false }) {
  return {
    title: name, category, pic, start_date: start, end_date: end, background,
    items: items.map(it => ({
      account_code: it.code || '', name: it.name, spec: it.spec || '',
      spend_category: it.cat || 'Lain-lain', qty: Number(it.qty || 0),
      unit: it.unit || 'Paket', price: Number(it.price || 0),
    })),
    submit,
  };
}

export async function persistExistingDraft(api, id, form) {
  if (!id) throw new Error('ID pengajuan tidak tersedia.');
  const path = `/submissions/${encodeURIComponent(id)}`;
  const data = await api.put(path, submissionPayload(form));
  if (!form.submit) return data.submission;
  try {
    const sent = await api.post(`${path}/submit`, {});
    return sent.submission;
  } catch (err) {
    throw new Error(`Perubahan sudah disimpan, tetapi pengajuan belum dikirim: ${err.message}`);
  }
}
