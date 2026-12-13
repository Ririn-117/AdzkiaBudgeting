// Raw values use ASCII digits and an optional decimal point, without grouping.
// Format strings directly so grouping never rounds or changes the nominal.
export function formatRupiahInput(value) {
  if (value === '' || value == null) return '';
  const raw = String(value);
  if (!/^\d+(?:\.\d*)?$/.test(raw)) return raw;
  const [whole, fraction] = raw.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (fraction === undefined ? '' : ',' + fraction);
}

function canonical(whole, fraction) {
  if (!whole && fraction === undefined) return '';
  return (whole || '0').replace(/^0+(?=\d)/, '') + (fraction === undefined ? '' : '.' + fraction);
}

// An edit can temporarily leave groups incomplete (e.g. backspacing a digit).
export function parseRupiahEdit(text) {
  if (!/^[\d.]*?(?:,\d*)?$/.test(text)) return null;
  const [whole, fraction] = text.split(',');
  return canonical(whole.replace(/\./g, ''), fraction);
}

// Pasted values must be ungrouped digits or valid Indonesian currency grouping.
// Never silently turn a foreign decimal such as 1234.50 into 123450.
export function parseRupiahPaste(text) {
  const clean = String(text).trim().replace(/^Rp\s*/i, '');
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/.test(clean)) return null;
  return parseRupiahEdit(clean);
}

function significantCount(text) {
  return text.replace(/[^\d,]/g, '').length;
}

export function caretForRupiah(display, count) {
  if (count <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < display.length; i++) {
    if (/[\d,]/.test(display[i]) && ++seen === count) return i + 1;
  }
  return display.length;
}

export function editRupiah(previous, text, caret, inputType = '') {
  const raw = parseRupiahEdit(text);
  const oldDisplay = formatRupiahInput(previous);
  if (raw === null) return { value: String(previous ?? ''), caret: Math.min(caret, oldDisplay.length) };
  let next = raw;
  let count = significantCount(text.slice(0, caret));
  // Backspace/Delete over a grouping dot removes the adjacent digit rather than
  // leaving the caret trapped on a separator that would immediately reappear.
  if (next === String(previous ?? '') && text.length === oldDisplay.length - 1 && /^deleteContent(Backward|Forward)$/.test(inputType)) {
    const removed = caret;
    if (oldDisplay[removed] === '.' && oldDisplay.slice(0, removed) + oldDisplay.slice(removed + 1) === text) {
      const ungrouped = text.replace(/\./g, '');
      const index = inputType === 'deleteContentBackward' ? count - 1 : count;
      if (index >= 0 && /\d/.test(ungrouped[index] || '')) {
        next = parseRupiahEdit(ungrouped.slice(0, index) + ungrouped.slice(index + 1));
        if (inputType === 'deleteContentBackward') count--;
      }
    }
  }
  const display = formatRupiahInput(next);
  count -= Math.max(0, significantCount(text) - significantCount(display) - (next !== raw ? 1 : 0));
  return { value: next, caret: caretForRupiah(display, count) };
}

export function rupiahValidity(value, { min, max, step } = {}) {
  if (value === '' || value == null) return ''; // native required handles blank
  const raw = String(value), number = Number(raw);
  if (!/^\d+(?:\.\d*)?$/.test(raw) || !Number.isFinite(number)) return 'Masukkan nominal Rupiah yang valid.';
  if (min != null && number < Number(min)) return `Nominal minimal Rp ${formatRupiahInput(min)}.`;
  if (max != null && number > Number(max)) return `Nominal maksimal Rp ${formatRupiahInput(max)}.`;
  if (step === 1 || step === '1') {
    if (!Number.isInteger(number)) return 'Masukkan nominal dalam Rupiah bulat (tanpa pecahan).';
  }
  return '';
}
