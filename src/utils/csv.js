import { downloadExcel, downloadPdf, formatBytes } from './exportFile';

export function downloadCsv(filename, rows) {
  return downloadExcel(filename, rows);
}

export { downloadExcel, downloadPdf, formatBytes };
