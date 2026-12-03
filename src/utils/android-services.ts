import { Alert, Linking, Share } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { Invoice, getInvoiceItemCharge, getItemDefaultDailyRate } from './database';
import { COMPANY_INFO } from '@/constants/company';
import { formatGregorianDate } from '@/utils/date-format';
import { formatInvoiceNumber } from '@/utils/invoice-number';
import { COMPANY_LOGO_DATA_URI } from '@/constants/company-logo';
import { getCachedCompanySettings, getCompanyLogoDataUri, getCompanySettings } from '@/utils/company-settings';

const arabicDigits = (value: number | string) =>
  String(value).replace(/\d/g, (digit) => '٠١٢٣٤٥٦٧٨٩'[Number(digit)]);

const formatMoney = (value: number) =>
  arabicDigits(value.toLocaleString('ar-SA', { maximumFractionDigits: 2 }));

const formatDateForWhatsApp = (value: string) => {
  return formatGregorianDate(value);
};

const invoiceNumber = (invoice: Invoice) =>
  formatInvoiceNumber(invoice.id);

const paymentStatus = (invoice: Invoice) => {
  if (invoice.remaining <= 0) return 'مدفوع';
  if (invoice.paid > 0) return 'مدفوع جزئياً';
  return 'معلق';
};

const normalizeYemenPhone = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00967')) return digits.slice(2);
  if (digits.startsWith('967')) return digits;
  if (digits.startsWith('0')) return `967${digits.slice(1)}`;
  if (digits.length === 9) return `967${digits}`;
  return digits;
};

/** تنسيق الفاتورة برسالة عربية جاهزة لواتساب. */
export const formatInvoiceForWhatsApp = (invoice: Invoice): string => {
  const company = getCachedCompanySettings();
  const totalDiscount = invoice.dayDiscount + invoice.cashDiscount;
  const equipmentLines = invoice.items
    .map(
      (item) =>
        `  • ${item.equipmentName} (${arabicDigits(item.pieces)} قطعة × السعر الافتراضي ${formatMoney(getItemDefaultDailyRate(item))} ر.ي × سعر التأجير ${formatMoney(item.dailyRate)} ر.ي)`
    )
    .join('\n');

  return [
    `⚙️🏗️ *فاتورة ايجار من ${company.fullName}*`,
    '━━━━━━━━━━━━━━━━━━━',
    `📋 فاتورة رقم: ${invoiceNumber(invoice)} ${formatDateForWhatsApp(invoice.createdAt)}`,
    '',
    '',
    '👤 *بيانات العميل*',
    `• الاسم: ${invoice.customerName}`,
    `• الهاتف: ${invoice.customerPhone}`,
    '',
    '',
    '📆 *فترة الإيجار*',
    `• من: ${formatDateForWhatsApp(invoice.startDate)}`,
    `• إلى: ${formatDateForWhatsApp(invoice.endDate)}`,
    `⏱️ المدة: ${arabicDigits(invoice.days)} أيام`,
    '',
    '',
    '⚙️ *المعدات المستأجرة*',
    equipmentLines || '  • لا توجد معدات',
    '',
    '',
    '💰 *الملخص المالي*',
    `• الإجمالي قبل الخصم: ${formatMoney(invoice.subtotal)} ر.ي`,
    invoice.dayDiscount > 0
      ? `• خصم المدة: ${arabicDigits(invoice.dayDiscountDays)} يوم - ${formatMoney(invoice.dayDiscount)} ر.ي`
      : '• خصم المدة: ٠ يوم - ٠ ر.ي',
    invoice.cashDiscount > 0
      ? `• الخصم النقدي: - ${formatMoney(invoice.cashDiscount)} ر.ي`
      : '• الخصم النقدي: ٠ ر.ي',
    `• إجمالي الخصم: ${formatMoney(totalDiscount)} ر.ي`,
    '',
    `🟰 الصافي النهائي: ${formatMoney(invoice.total)} ر.ي`,
    '',
    `✅ المدفوع: ${formatMoney(invoice.paid)} ر.ي`,
    invoice.remaining <= 0 ? '✅ الحالة المالية: *مسددة*' : `↩️ المتبقي: *${formatMoney(invoice.remaining)} ر.ي*`,
    '',
    `📊 حالة الدفع: ${paymentStatus(invoice)}`,
    '',
    invoice.notes ? `📝 ملاحظات: ${invoice.notes}` : '📝 ملاحظات: لا توجد',
    '',
    '',
    '━━━━━━━━━━━━━━━━━━━',
    'شكرا لتعاملكم مع مؤسسة بن سعد للسقالات ولوازم البناء 🛠',
    `📍 ${company.address}`,
    `📞 ${company.phone1} - ${company.phone2}`,
  ].join('\n');
};

/** تحويل الفاتورة إلى نص منسق للتصدير العام. */
export const formatInvoiceToText = (invoice: Invoice): string => {
  const company = getCachedCompanySettings();
  const lines: string[] = [];
  lines.push('╔════════════════════════════════════════════════════════════╗');
  lines.push(`║           ${company.fullName}                 ║`);
  lines.push('╚════════════════════════════════════════════════════════════╝');
  lines.push('');
  lines.push(`رقم الفاتورة: ${invoiceNumber(invoice)}`);
  lines.push(`التاريخ الميلادي: ${formatGregorianDate(invoice.createdAt)}`);
  lines.push('');
  lines.push('────────────────────────────────────────────────────────────');
  lines.push('معلومات المؤسسة');
  lines.push('────────────────────────────────────────────────────────────');
  lines.push(`العنوان: ${company.address}`);
  lines.push(`الهاتف: ${company.phone1} - ${company.phone2}`);
  lines.push('');
  lines.push('────────────────────────────────────────────────────────────');
  lines.push('بيانات العميل');
  lines.push('────────────────────────────────────────────────────────────');
  lines.push(`الاسم: ${invoice.customerName}`);
  lines.push(`الهاتف: ${invoice.customerPhone}`);
  lines.push('');
  lines.push('────────────────────────────────────────────────────────────');
  lines.push('فترة الإيجار');
  lines.push('────────────────────────────────────────────────────────────');
  lines.push(`من: ${formatGregorianDate(invoice.startDate)}`);
  lines.push(`إلى: ${formatGregorianDate(invoice.endDate)}`);
  lines.push(`المدة: ${invoice.days} يوم`);
  lines.push('');
  lines.push('────────────────────────────────────────────────────────────');
  lines.push('المعدات المؤجرة');
  lines.push('────────────────────────────────────────────────────────────');
  invoice.items.forEach((item, index) => {
    const itemTotal = item.dailyRate * item.pieces * invoice.days;
    lines.push(`${index + 1}. ${item.equipmentName}`);
    lines.push(`   عدد القطع: ${item.pieces} قطعة`);
    lines.push(`   السعر الافتراضي: ${getItemDefaultDailyRate(item)} ر.ي`);
    lines.push(`   سعر التأجير اليومي: ${item.dailyRate} ر.ي`);
    lines.push(`   الإجمالي: ${itemTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
    lines.push('');
  });
  lines.push('────────────────────────────────────────────────────────────');
  lines.push('الملخص المالي');
  lines.push('────────────────────────────────────────────────────────────');
  lines.push(`الإجمالي قبل الخصم: ${invoice.subtotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
  if (invoice.dayDiscount > 0) {
    lines.push(
      `خصم المدة: ${invoice.dayDiscountDays} يوم -${invoice.dayDiscount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`
    );
  }
  if (invoice.cashDiscount > 0) lines.push(`الخصم النقدي: -${invoice.cashDiscount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
  lines.push(`الإجمالي: ${invoice.total.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
  lines.push(`المبلغ المدفوع: ${invoice.paid.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
  lines.push(invoice.remaining <= 0 ? 'الحالة المالية: مسددة' : `المبلغ المتبقي: ${invoice.remaining.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
  lines.push('');
  lines.push(`الحالة: ${paymentStatus(invoice)}`);
  if (invoice.notes) lines.push(`\nملاحظات:\n${invoice.notes}`);
  lines.push('');
  lines.push('════════════════════════════════════════════════════════════');
  lines.push('شكراً لتعاملكم معنا');
  lines.push('════════════════════════════════════════════════════════════');
  return lines.join('\n');
};

export const shareInvoice = async (invoice: Invoice) => {
  try {
    await Share.share({
      message: formatInvoiceToText(invoice),
      title: `فاتورة - ${invoice.customerName}`,
    });
  } catch (error) {
    Alert.alert('خطأ', 'فشل مشاركة الفاتورة');
    console.error('Share error:', error);
  }
};

/** فتح واتساب مباشرة على رقم العميل مع رسالة الفاتورة المنسقة. */
export const shareViaWhatsApp = async (invoice: Invoice) => {
  try {
    await getCompanySettings();
    const phone = normalizeYemenPhone(invoice.customerPhone);
    if (!phone || phone.length < 10) {
      Alert.alert('رقم العميل غير صالح', 'أدخل رقم جوال العميل بصيغة يمنية صحيحة.');
      return;
    }
    const url = `whatsapp://send?phone=${phone}&text=${encodeURIComponent(
      formatInvoiceForWhatsApp(invoice)
    )}`;
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      Alert.alert('واتساب غير مثبت', 'ثبّت تطبيق واتساب ثم حاول مشاركة الفاتورة مرة أخرى.');
      return;
    }
    await Linking.openURL(url);
  } catch (error) {
    Alert.alert('خطأ', 'تعذر فتح محادثة واتساب للعميل');
    console.error('WhatsApp error:', error);
  }
};

export const saveInvoiceAsFile = async (invoice: Invoice): Promise<string> => {
  try {
    const invoiceText = formatInvoiceToText(invoice);
    const fileName = `invoice_${formatInvoiceNumber(invoice.id)}_${Date.now()}.txt`;
    const filePath = `${FileSystem.documentDirectory}/${fileName}`;
    await FileSystem.writeAsStringAsync(filePath, invoiceText, {
      encoding: FileSystem.EncodingType.UTF8,
    });
    return filePath;
  } catch (error) {
    Alert.alert('خطأ', 'فشل حفظ الفاتورة');
    console.error('Save file error:', error);
    throw error;
  }
};

export const shareInvoiceFile = async (invoice: Invoice) => {
  try {
    const filePath = await saveInvoiceAsFile(invoice);
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('خطأ', 'المشاركة غير متاحة على هذا الجهاز');
      return;
    }
    await Sharing.shareAsync(filePath, {
      mimeType: 'text/plain',
      dialogTitle: `مشاركة فاتورة - ${invoice.customerName}`,
    });
  } catch (error) {
    Alert.alert('خطأ', 'فشل مشاركة الملف');
    console.error('Share file error:', error);
  }
};

export const printInvoice = async (invoice: Invoice) => {
  try {
    const filePath = await saveInvoiceAsFile(invoice);
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('خطأ', 'الطباعة غير متاحة على هذا الجهاز');
      return;
    }
    await Sharing.shareAsync(filePath, {
      mimeType: 'text/plain',
      dialogTitle: `طباعة فاتورة - ${invoice.customerName}`,
    });
  } catch (error) {
    Alert.alert('خطأ', 'فشل طباعة الفاتورة');
    console.error('Print error:', error);
  }
};

export const exportAllInvoices = async (invoices: Invoice[]): Promise<string> => {
  try {
    const lines: string[] = [];
    lines.push(`تقرير الفواتير - ${COMPANY_INFO.fullName}`);
    lines.push(`التاريخ: ${new Date().toLocaleDateString('ar-SA')}`);
    lines.push('');
    invoices.forEach((invoice, index) => {
      lines.push(`الفاتورة ${index + 1}: ${invoiceNumber(invoice)}`);
      lines.push(`العميل: ${invoice.customerName}`);
      lines.push(`الهاتف: ${invoice.customerPhone}`);
      lines.push(`المدة: ${invoice.days} يوم`);
      lines.push(`الإجمالي: ${invoice.total.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
      lines.push(`المدفوع: ${invoice.paid.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
      lines.push(invoice.remaining <= 0 ? 'المتبقي: مسددة' : `المتبقي: ${invoice.remaining.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
      lines.push('');
    });
    const totalRevenue = invoices.reduce((sum, inv) => sum + inv.total, 0);
    const totalPaid = invoices.reduce((sum, inv) => sum + inv.paid, 0);
    const totalRemaining = invoices.reduce((sum, inv) => sum + inv.remaining, 0);
    lines.push(`إجمالي الفواتير: ${invoices.length}`);
    lines.push(`إجمالي الإيرادات: ${totalRevenue.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
    lines.push(`إجمالي المدفوع: ${totalPaid.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
    lines.push(`إجمالي المتبقي: ${totalRemaining.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`);
    const fileName = `invoices_report_${Date.now()}.txt`;
    const filePath = `${FileSystem.documentDirectory}/${fileName}`;
    await FileSystem.writeAsStringAsync(filePath, lines.join('\n'), {
      encoding: FileSystem.EncodingType.UTF8,
    });
    return filePath;
  } catch (error) {
    Alert.alert('خطأ', 'فشل تصدير الفواتير');
    console.error('Export error:', error);
    throw error;
  }
};

export const shareReport = async (invoices: Invoice[]) => {
  try {
    const filePath = await exportAllInvoices(invoices);
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('خطأ', 'المشاركة غير متاحة على هذا الجهاز');
      return;
    }
    await Sharing.shareAsync(filePath, {
      mimeType: 'text/plain',
      dialogTitle: 'مشاركة التقرير',
    });
  } catch (error) {
    Alert.alert('خطأ', 'فشل مشاركة التقرير');
    console.error('Share report error:', error);
  }
};

const escapeHtml = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const invoicePdfHtml = async (invoice: Invoice) => {
  const company = await getCompanySettings();
  const logoDataUri = await getCompanyLogoDataUri(company);
  const items = invoice.items.map((item) => `
            <tr><td>${escapeHtml(item.equipmentName)}</td><td>${item.pieces}</td><td>${getItemDefaultDailyRate(item).toLocaleString('en-US')}</td><td>${item.dailyRate.toLocaleString('en-US')}</td><td>${getInvoiceItemCharge(item, invoice, new Date()).toLocaleString('en-US')}</td></tr>
  `).join('');
  const money = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const paymentStatus = invoice.remaining <= 0 ? 'مكتملة' : invoice.paid > 0 ? 'مدفوعة جزئياً' : 'معلقة';
  return `<!doctype html><html dir="rtl"><head><meta charset="utf-8"><style>
    @page { size:A4; margin:0; } * { box-sizing:border-box; } html, body { width:210mm; height:297mm; } body { margin:0; padding:7mm 10mm; background:#f2f5f8; font-family:Arial,sans-serif; color:#162534; direction:rtl; font-size:8px; overflow:hidden; }
    .paper { background:#fff; border-radius:10px; padding:9px 11px 7px; height:283mm; overflow:hidden; page-break-after:avoid; } .top { display:flex; align-items:center; justify-content:space-between; padding:8px; background:#0b1f33; border-radius:8px; border-bottom:3px solid #ff8a1f; }
    .brand { display:flex; align-items:center; gap:8px; color:#fff; } .brand img { width:42px; height:42px; object-fit:contain; background:#fff; border-radius:8px; } h1 { margin:0; font-size:15px; color:#fff; } .sub { color:#c5d2de; font-size:8px; margin-top:3px; }
    .status { color:#fff; background:#1f9d72; border-radius:12px; padding:4px 8px; font-size:8px; } .meta { display:flex; gap:6px; margin-top:7px; } .metaCard { flex:1; background:#f2f5f8; border-radius:6px; padding:6px 8px; text-align:right; } .metaCard b { display:block; margin-top:3px; font-size:9px; color:#0b1f33; }
    .section { margin-top:6px; background:#fff; border:1px solid #e7edf2; border-radius:7px; padding:6px 8px; page-break-inside:avoid; } .sectionTitle { font-weight:bold; font-size:9px; margin-bottom:4px; color:#0b1f33; border-right:2px solid #ff8a1f; padding-right:5px; }
    .two { display:flex; gap:24px; } .two > div { flex:1; display:flex; justify-content:space-between; padding:3px 0; } .label { color:#8a8a8a; } .value { font-weight:bold; }
    .period { background:#eef6fb; } table { width:100%; border-collapse:collapse; } th { background:#0b1f33; color:#fff; font-weight:normal; padding:4px 4px; text-align:right; } td { padding:4px 4px; border-bottom:1px solid #e7edf2; text-align:right; } td:last-child, th:last-child { text-align:left; }
    .finance .line { display:flex; justify-content:space-between; padding:2px 0; } .finance .total { border-top:1px solid #dfd8cb; margin-top:2px; padding-top:5px; font-size:11px; font-weight:bold; } .green { color:#13865e; } .red { color:#bd514d; } .notes { background:#fffbea; border:1px solid #f0e1a6; }
    .footer { margin-top:6px; padding-top:5px; border-top:2px solid #ff8a1f; text-align:center; color:#60758a; line-height:1.35; } .footer b { color:#0b1f33; font-size:9px; }
  </style></head><body><div class="paper">
    <div class="top"><div class="brand"><img src="${logoDataUri || COMPANY_LOGO_DATA_URI}" /><div><h1>${escapeHtml(company.fullName)}</h1><div class="sub">${escapeHtml(company.activity)}</div></div></div><div class="status">${paymentStatus}</div></div>
    <div class="meta"><div class="metaCard"><span class="label">رقم الفاتورة</span><b>${formatInvoiceNumber(invoice.id)}</b></div><div class="metaCard"><span class="label">تاريخ الإصدار</span><b>${formatDateForWhatsApp(invoice.createdAt)}</b></div><div class="metaCard"><span class="label">مدة الإيجار</span><b>${invoice.days} يوم</b></div></div>
    <div class="section"><div class="sectionTitle">بيانات العميل</div><div class="two"><div><span class="label">الاسم</span><span class="value">${escapeHtml(invoice.customerName)}</span></div><div><span class="label">الهاتف</span><span class="value">${escapeHtml(invoice.customerPhone)}</span></div></div></div>
    <div class="section period"><div class="sectionTitle">فترة الإيجار</div><div class="two"><div><span class="label">من</span><span class="value">${formatDateForWhatsApp(invoice.startDate)}</span></div><div><span class="label">إلى</span><span class="value">${formatDateForWhatsApp(invoice.endDate)}</span></div></div></div>
    <div class="section"><div class="sectionTitle">المعدات المستأجرة</div><table><thead><tr><th>#</th><th>المعدة</th><th>الكمية</th><th>السعر الافتراضي</th><th>سعر التأجير</th><th>الإجمالي</th></tr></thead><tbody>${invoice.items.map((item,index) => `<tr><td>${index+1}</td><td>${escapeHtml(item.equipmentName)}</td><td>${item.pieces}</td><td>${money(getItemDefaultDailyRate(item))}</td><td>${money(item.dailyRate)}</td><td>${money(getInvoiceItemCharge(item, invoice, new Date()))}</td></tr>`).join('') || '<tr><td colspan="6">لا توجد معدات</td></tr>'}</tbody></table></div>
    <div class="section finance"><div class="sectionTitle">الملخص المالي</div><div class="line"><span>الإجمالي قبل الخصم</span><b>${money(invoice.subtotal)} ر.ي</b></div><div class="line"><span>خصم الأيام (${invoice.dayDiscountDays} يوم)</span><b class="red">-${money(invoice.dayDiscount)} ر.ي</b></div><div class="line"><span>خصم نقدي</span><b class="red">-${money(invoice.cashDiscount)} ر.ي</b></div><div class="line total"><span>الإجمالي النهائي</span><b>${money(invoice.total)} ر.ي</b></div><div class="line"><span>المبلغ المدفوع</span><b class="green">${money(invoice.paid)} ر.ي</b></div><div class="line"><span>${invoice.remaining <= 0 ? 'الحالة المالية' : 'المبلغ المتبقي'}</span><b class="red">${invoice.remaining <= 0 ? 'مسددة' : money(invoice.remaining) + ' ر.ي'}</b></div></div>
    ${invoice.notes ? `<div class="section notes"><div class="sectionTitle">ملاحظات</div><div>${escapeHtml(invoice.notes)}</div></div>` : ''}
    <div class="footer"><b>${escapeHtml(company.fullName)}</b><br/>📍 ${escapeHtml(company.address)}<br/>☎ ${escapeHtml(company.phone1)} - ${escapeHtml(company.phone2)}<br/>${escapeHtml(company.footerText)}</div>
  </div></body></html>`;
};

export const createInvoicePdf = async (invoice: Invoice): Promise<string> => {
  const result = await Print.printToFileAsync({ html: await invoicePdfHtml(invoice), width: 595, height: 842, margins: { left: 0, right: 0, top: 0, bottom: 0 } });
  return result.uri;
};

export const previewInvoicePdf = async (invoice: Invoice) => {
  try {
    const filePath = await createInvoicePdf(invoice);
    await Print.printAsync({ uri: filePath });
  } catch (error) {
    Alert.alert('خطأ', 'تعذر معاينة الفاتورة بصيغة PDF');
    console.error('PDF preview error:', error);
  }
};

export const shareInvoicePdf = async (invoice: Invoice) => {
  try {
    const filePath = await createInvoicePdf(invoice);
    if (!(await Sharing.isAvailableAsync())) {
      Alert.alert('خطأ', 'المشاركة غير متاحة على هذا الجهاز');
      return;
    }
    await Sharing.shareAsync(filePath, {
      mimeType: 'application/pdf',
      dialogTitle: `مشاركة PDF - ${invoice.customerName}`,
      UTI: 'com.adobe.pdf',
    });
  } catch (error) {
    Alert.alert('خطأ', 'فشل إنشاء أو مشاركة ملف PDF');
    console.error('PDF share error:', error);
  }
};
