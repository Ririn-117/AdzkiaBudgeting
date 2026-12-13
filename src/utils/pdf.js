import { downloadPdf } from './exportFile';

export function exportPdf(filename, columns, data, options = {}) {
  return downloadPdf(filename, [columns, ...data], options);
}
