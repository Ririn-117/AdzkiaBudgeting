import { useLayoutEffect, useRef } from 'react';
import { editRupiah, formatRupiahInput, parseRupiahPaste, rupiahValidity } from '../../utils/rupiahInput';

export default function RupiahInput({ value, onValueChange, min, max, step, ...props }) {
  const input = useRef(null);
  const raw = value == null ? '' : String(value);
  const formatted = formatRupiahInput(raw);
  const constraints = { min, max, step };

  useLayoutEffect(() => {
    input.current?.setCustomValidity(rupiahValidity(raw, { min, max, step }));
  }, [raw, min, max, step]);

  function commit(el, result) {
    el.value = formatRupiahInput(result.value);
    el.setSelectionRange(result.caret, result.caret);
    el.setCustomValidity(rupiahValidity(result.value, constraints));
    if (result.value !== raw) onValueChange(result.value);
  }

  function handleChange(event) {
    const el = event.currentTarget;
    commit(el, editRupiah(raw, el.value, el.selectionStart ?? el.value.length, event.nativeEvent?.inputType));
  }

  function handlePaste(event) {
    event.preventDefault();
    const pasted = parseRupiahPaste(event.clipboardData.getData('text'));
    if (pasted === null) return;
    const el = event.currentTarget;
    const start = el.selectionStart ?? formatted.length;
    const end = el.selectionEnd ?? start;
    const insert = formatRupiahInput(pasted);
    commit(el, editRupiah(raw, formatted.slice(0, start) + insert + formatted.slice(end), start + insert.length));
  }

  return <input {...props} ref={input} type="text" inputMode={step === 1 || step === '1' ? 'numeric' : 'decimal'} value={formatted} onChange={handleChange} onPaste={handlePaste} />;
}
