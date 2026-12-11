import { useState } from 'react';
import { formatRupiah, formatRupiahCompact } from '../../utils/format';

export default function RevealAmount({ value, prefix = true, className = '' }) {
  const [revealed, setRevealed] = useState(false);
  const num = Number(value || 0);
  const fullText = prefix
    ? formatRupiah(num)
    : `${num < 0 ? '-' : ''}${new Intl.NumberFormat('id-ID').format(Math.abs(num))}`;
  const compactText = prefix
    ? formatRupiahCompact(num)
    : formatRupiahCompact(num).replace(/^(-?)Rp/, '$1');
  const isCompactable = Math.abs(num) >= 1_000;

  if (!isCompactable) {
    return <span className={className}>{fullText}</span>;
  }

  const toggle = (e) => {
    e.stopPropagation();
    setRevealed((prev) => !prev);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle(e);
    }
  };

  return (
    <span
      role="button"
      tabIndex={0}
      onClick={toggle}
      onKeyDown={onKeyDown}
      className={className}
      title={`${fullText} — Klik untuk ${revealed ? 'meringkas' : 'melihat nominal lengkap'}`}
      aria-expanded={revealed}
      style={{
        cursor: 'pointer',
        display: 'inline-block',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {revealed ? fullText : compactText}
    </span>
  );
}
