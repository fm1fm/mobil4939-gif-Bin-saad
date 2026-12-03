export const formatGregorianDate = (value: string | Date) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
};

export const formatHijriDate = (value: string | Date) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  try {
    return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', month: 'numeric', day: 'numeric' }).format(date);
  } catch {
    return formatGregorianDate(value);
  }
};
