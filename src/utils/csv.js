/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { downloadExcel, downloadPdf, formatBytes } from './exportFile';

// Kompatibilitas lama: semua ekspor tabular diarahkan ke Excel (.xlsx), tidak lagi CSV.
export function downloadCsv(filename, rows) {
  return downloadExcel(filename, rows);
}

export { downloadExcel, downloadPdf, formatBytes };
