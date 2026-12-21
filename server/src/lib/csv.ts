import type { Response } from 'express';

export type CsvColumn<T> = {
  header: string;
  value: (row: T) => unknown;
};

/**
 * Escape a single CSV cell and neutralise spreadsheet formula injection.
 * Cells are quoted with doubled quotes, and values that a spreadsheet could
 * interpret as a formula are prefixed with an apostrophe.
 */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const header = columns.map((column) => csvCell(column.header)).join(',');
  const lines = rows.map((row) =>
    columns.map((column) => csvCell(column.value(row))).join(','),
  );
  return [header, ...lines].join('\r\n');
}

export function sendCsv(
  res: Response,
  fileName: string,
  csv: string,
): void {
  const safeName = fileName.replace(/[^\w.\-]+/g, '-');
  res.status(200);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // UTF-8 BOM so spreadsheet applications detect the encoding correctly.
  res.send(`\uFEFF${csv}\r\n`);
}
