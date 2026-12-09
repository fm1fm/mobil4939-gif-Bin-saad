export const formatGregorianDate = (value: string | Date) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
};

export const formatGregorianDateTime = (value: string | Date) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  const datePart = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const hour = date.getHours();
  const hour12 = hour % 12 || 12;
  const period = hour < 12 ? 'ص' : 'م';
  const timePart = `${hour12}:${String(date.getMinutes()).padStart(2, '0')} ${period}`;
  return `${datePart} ${timePart}`;
};

export const formatWeekday = (value: string | Date) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('ar-SA', { weekday: 'long' }).format(date);
};

export const formatGregorianDateTimeWithWeekday = (value: string | Date) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return `${formatWeekday(date)} - ${formatGregorianDateTime(date)}`;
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
