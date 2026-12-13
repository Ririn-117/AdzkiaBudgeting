import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import './renstraIndicatorPicker.css';

export default function RenstraIndicatorPicker({ indicators, options, selected, onToggle, search, onSearch, loading, error }) {
  const [open, setOpen] = useState(false);
  const [onlySelected, setOnlySelected] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const searchInput = useRef(null);
  const chosen = new Set(selected);
  const selectedIndicators = selected.map(id => indicators.find(i => String(i.id) === id) || { id, code: id });
  const visible = onlySelected ? options.filter(i => chosen.has(String(i.id))) : options;
  const close = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  };
  const show = (selectedOnly = false) => {
    onSearch('');
    setOnlySelected(selectedOnly);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    searchInput.current?.focus();
    const onOutside = event => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('focusin', onOutside);
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('focusin', onOutside);
    };
  }, [open]);

  return (
    <div className="u-field renstra-picker" ref={root} onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
    }}>
      <label className="u-label" id="renstra-label" htmlFor="renstra-trigger">Indikator Renstra <small>(pilih satu atau lebih)</small></label>
      <div className="renstra-anchor">
        <button ref={trigger} id="renstra-trigger" type="button" className={`u-input renstra-trigger${open ? ' is-open' : ''}`} aria-expanded={open} aria-controls={open ? 'renstra-options' : undefined} aria-labelledby="renstra-label renstra-trigger-text" onClick={() => open ? close() : show()}>
          <span id="renstra-trigger-text" className={selected.length ? '' : 'renstra-placeholder'}>{loading ? 'Memuat indikator…' : selected.length ? `${selected.length} indikator dipilih` : 'Pilih indikator Renstra'}</span>
          <ChevronDown size={17} aria-hidden="true" />
        </button>
        {open && (
          <div className="renstra-panel" id="renstra-options" role="group" aria-label="Pilihan indikator Renstra">
            <div className="renstra-panel-head">
              <div className="u-iwrap">
                <Search size={16} className="ic" aria-hidden="true" />
                <input ref={searchInput} type="search" className="u-input has-ic" aria-label="Cari indikator Renstra" placeholder="Cari nomor, nama, sektor, atau program…" value={search} onChange={event => onSearch(event.target.value)} />
              </div>
              <div className="renstra-tabs" role="group" aria-label="Filter daftar indikator">
                <button type="button" aria-pressed={!onlySelected} onClick={() => setOnlySelected(false)}>Semua indikator</button>
                <button type="button" aria-pressed={onlySelected} onClick={() => setOnlySelected(true)}>Terpilih ({selected.length})</button>
              </div>
            </div>
            <div className="renstra-list">
              {visible.map(i => (
                <label key={i.id} className={`renstra-option${chosen.has(String(i.id)) ? ' is-selected' : ''}`}>
                  <input type="checkbox" checked={chosen.has(String(i.id))} onChange={() => onToggle(String(i.id))} />
                  <span className="renstra-option-content">
                    <span className="renstra-option-title"><strong>{i.code}</strong> — {i.name}</span>
                    <small className="renstra-option-meta">{i.description}{i.target_value != null ? `\nTarget: ${Number(i.target_value).toLocaleString('id-ID')}${i.unit ? ` ${i.unit}` : ''}` : !i.description?.includes('Target 2026/2027 SI:') ? '\nTarget: belum diisi' : ''}</small>
                  </span>
                </label>
              ))}
              {!visible.length && <p className="renstra-empty">{loading ? 'Memuat indikator…' : error ? 'Daftar indikator gagal dimuat.' : onlySelected && !selected.length ? 'Belum ada indikator yang dipilih.' : 'Tidak ada indikator yang cocok.'}</p>}
            </div>
            <div className="renstra-panel-foot">
              <span aria-live="polite">{selected.length} indikator dipilih</span>
              <button type="button" className="u-btn u-btn-sm u-btn-primary" onClick={() => close(true)}>Selesai</button>
            </div>
          </div>
        )}
      </div>
      {selected.length > 0 ? (
        <div className="renstra-chips" aria-label="Indikator terpilih">
          {selectedIndicators.slice(0, 3).map(i => (
            <button key={i.id} type="button" className="renstra-chip" title={i.name || i.code} aria-label={`Hapus indikator ${i.code}`} onClick={() => onToggle(String(i.id))}>
              {i.code} <X size={13} aria-hidden="true" />
            </button>
          ))}
          {selected.length > 3 && <button type="button" className="renstra-chip renstra-more" onClick={() => show(true)}>+{selected.length - 3} lainnya</button>}
        </div>
      ) : <p className="u-hint">Dapat memilih beberapa indikator tanpa memilih program.</p>}
      {error && <p className="u-err" role="alert">{error}</p>}
    </div>
  );
}
