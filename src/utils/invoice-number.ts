export const formatInvoiceNumber = (id: string): string => {
  const digits = String(id ?? '').replace(/\D/g, '');
  const sequence = (digits.slice(-4) || '0').padStart(4, '0');
  return `GS${sequence}`;
};
