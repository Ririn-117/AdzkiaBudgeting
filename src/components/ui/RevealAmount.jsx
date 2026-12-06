import { useState } from 'react';
import { formatRupiah } from '../../utils/format';

/**
 * Memformat nominal Rupiah menjadi hanya 3 digit awal diikuti "..."
 * Contoh: 240000000 -> "Rp 240...", 450000000 -> "Rp 450...", 85000000 -> "Rp 85.0..."
 */
function formatMaskedRupiah(value, { prefix = true } = {}) {
  const num = Number(value || 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  const formatted = new Intl.NumberFormat('id-ID').format(abs);
  const digitsOnly = formatted.replace(/\D/g, '');

  if (digitsOnly.length <= 3) {
    return prefix ? `${sign}Rp ${formatted}` : `${sign}${formatted}`;
  }

  // Ambil tepat 3 digit pertama sambil mempertahankan pemisah ribuan agar tidak rancu
  let digitCount = 0;
  let out = '';
  for (let i = 0; i < formatted.length; i += 1) {
    const ch = formatted[i];
    if (/\d/.test(ch)) {
      digitCount += 1;
      out += ch;
      if (digitCount === 3) break;
    } else if (digitCount > 0 && digitCount < 3) {
      out += ch;
    }
  }

  return prefix ? `${sign}Rp ${out}...` : `${sign}${out}...`;
}

export default function RevealAmount({ value, prefix = true, className = '' }) {
  const [revealed, setRevealed] = useState(false);
  const num = Number(value || 0);
  const fullText = prefix
    ? formatRupiah(num)
    : `${num < 0 ? '-' : ''}${new Intl.NumberFormat('id-ID').format(Math.abs(num))}`;
  const digitsOnly = String(Math.abs(Math.trunc(num)));
  const isMaskable = digitsOnly.length > 3;

  if (!isMaskable) {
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
      title={revealed ? 'Klik untuk meringkas angka' : 'Klik untuk melihat nominal lengkap'}
      aria-expanded={revealed}
      style={{
        cursor: 'pointer',
        borderBottom: revealed ? 'none' : '1.5px dashed currentColor',
        display: 'inline-block',
        userSelect: 'none',
      }}
    >
      {revealed ? fullText : formatMaskedRupiah(num, { prefix })}
    </span>
  );
}
