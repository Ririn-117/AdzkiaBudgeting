import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

function ensureExt(filename, ext) {
  const clean = String(filename || 'Dokumen').replace(/\.(csv|xlsx|xls|pdf)$/i, '');
  return `${clean}.${ext}`;
}

function defaultTitleFromFilename(filename) {
  return String(filename || 'Laporan E-Budgeting')
    .replace(/\.(csv|xlsx|xls|pdf)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

/**
 * Mengunduh data array-of-arrays sebagai file Microsoft Excel (.xlsx) asli.
 */
export function downloadExcel(filename, rows, sheetName = 'Data') {
  const safeRows = Array.isArray(rows) && rows.length > 0 ? rows : [['Tidak ada data']];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(safeRows);

  // Atur lebar kolom otomatis agar rapi saat dibuka di Excel
  const colCount = Math.max(...safeRows.map((r) => (Array.isArray(r) ? r.length : 0)), 1);
  ws['!cols'] = Array.from({ length: colCount }, (_, colIdx) => {
    const maxLen = safeRows.reduce((max, row) => {
      const val = Array.isArray(row) ? String(row[colIdx] ?? '') : '';
      return Math.max(max, val.length);
    }, 10);
    return { wch: Math.min(48, Math.max(12, maxLen + 3)) };
  });

  const safeSheet = String(sheetName || 'Data').slice(0, 31).replace(/[\\/?*[\]:]/g, ' ');
  XLSX.utils.book_append_sheet(wb, ws, safeSheet || 'Data');
  XLSX.writeFile(wb, ensureExt(filename, 'xlsx'));
}

/**
 * Mengunduh data array-of-arrays (baris pertama = header) sebagai file PDF (.pdf) rapi.
 */
export function downloadPdf(filename, rows, { title, subtitle, landscape = true } = {}) {
  const safeRows = Array.isArray(rows) && rows.length > 0 ? rows : [['Keterangan'], ['Tidak ada data']];
  const head = safeRows[0].map((c) => String(c ?? ''));
  const body = safeRows.slice(1).map((r) => r.map((c) => String(c ?? '')));

  const doc = new jsPDF({
    orientation: landscape ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const docTitle = title || defaultTitleFromFilename(filename);
  const docSub =
    subtitle ||
    `Sistem Informasi E-Budgeting Universitas Adzkia Padang • Dicetak ${new Date().toLocaleString('id-ID')}`;

  doc.setFontSize(13);
  doc.setTextColor(22, 26, 119);
  doc.text(docTitle, 40, 38);

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(docSub, 40, 54);

  autoTable(doc, {
    head: [head],
    body,
    startY: 66,
    styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
    headStyles: { fillColor: [22, 26, 119], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [244, 246, 253] },
    margin: { left: 40, right: 40 },
  });

  doc.save(ensureExt(filename, 'pdf'));
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
