/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
export function formatRupiah(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatRupiahCompact(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return 'Rp0';
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);

  const fmtDecimal = (n) => {
    const rounded = Math.round(n * 100) / 100;
    return rounded.toLocaleString('id-ID', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
  };

  if (abs >= 1_000_000_000) {
    return `${sign}Rp${fmtDecimal(abs / 1_000_000_000)} miliar`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp${fmtDecimal(abs / 1_000_000)} juta`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp${fmtDecimal(abs / 1_000)} ribu`;
  }
  return formatRupiah(num).replace(/\s+/g, '');
}
