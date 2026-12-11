import { Invoice } from './database';

export const parseReportDate = (value?: string): Date | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * تاريخ احتساب الفاتورة في التقارير المالية:
 * تاريخ اكتمال السداد أولاً، ثم تاريخ نهاية مدة التأجير،
 * وتاريخ الإنشاء حل أخير فقط عند فقدان تاريخ نهاية التأجير.
 */
export const getInvoiceReportDate = (invoice: Invoice): Date | null => {
  return parseReportDate(invoice.completionDate)
    ?? parseReportDate(invoice.endDate)
    ?? parseReportDate(invoice.createdAt);
};

export const monthKey = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

export const parseMonthKey = (key: string): Date | null => {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return Number.isNaN(date.getTime()) ? null : date;
};

export const monthLabel = (key: string): string => {
  const date = parseMonthKey(key);
  return date ? date.toLocaleDateString('ar-SA', { month: 'long', year: 'numeric' }) : key;
};

export const formatReportNumber = (value: number): string =>
  Math.round(Number(value) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });

export const invoiceNet = (invoice: Invoice): number => Math.max(0, Number(invoice.total) || 0);
