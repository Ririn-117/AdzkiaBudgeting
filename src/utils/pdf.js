/* eslint-disable no-unused-vars, no-empty, react-hooks/set-state-in-effect, react-refresh/only-export-components */
import { downloadPdf } from './exportFile';

/**
 * Export rows to a PDF table.
 * @param {string} filename - Name of the generated PDF file.
 * @param {Array<string>} columns - Header row as array of strings.
 * @param {Array<Array<string|number>>} data - Table data rows.
 */
export function exportPdf(filename, columns, data, options = {}) {
  return downloadPdf(filename, [columns, ...data], options);
}
