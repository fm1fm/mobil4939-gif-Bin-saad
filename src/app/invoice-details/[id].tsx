import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addPayment, getInvoiceById, updateInvoice, calculateAccruedInvoiceTotals, countFridaysInRentalPeriod, getInvoiceItemCharge, getItemDefaultDailyRate, Invoice, Payment } from '@/utils/database';
import { COLORS, COMPANY_INFO } from '@/constants/company';
import { previewInvoicePdf, shareInvoicePdf, shareViaWhatsApp } from '@/utils/android-services';
import { formatGregorianDateTimeWithWeekday } from '@/utils/date-format';
import { formatInvoiceNumber } from '@/utils/invoice-number';
import { CompanySettings, DEFAULT_COMPANY_SETTINGS, getCompanySettings } from '@/utils/company-settings';
import DateTimePicker from 'react-native-date-picker';

export default function InvoiceDetailsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<Payment['method']>('cash');
  const [paymentNote, setPaymentNote] = useState('');
  const [deliveryItemId, setDeliveryItemId] = useState<string | null>(null);
  const [deliveryPieces, setDeliveryPieces] = useState('1');
  const [deliveryDate, setDeliveryDate] = useState(new Date());
  const [showDeliveryDatePicker, setShowDeliveryDatePicker] = useState(false);
  const [companySettings, setCompanySettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);

  useEffect(() => {
    loadInvoice();
    getCompanySettings().then(setCompanySettings);
  }, [id]);

  const loadInvoice = async () => {
    setLoading(true);
    try {
      const data = await getInvoiceById(id as string);
      if (data) {
        setInvoice(data);
      } else {
        Alert.alert('خطأ', 'لم يتم العثور على الفاتورة');
        router.back();
      }
    } catch (error) {
      Alert.alert('خطأ', 'فشل تحميل الفاتورة');
    } finally {
      setLoading(false);
    }
  };

  const savePayment = async () => {
    if (!invoice) return;
    const amount = Number(paymentAmount.replace(/,/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) return Alert.alert('تنبيه', 'أدخل مبلغ دفعة صحيح');
    if (amount > invoice.remaining) return Alert.alert('تنبيه', 'مبلغ الدفعة أكبر من المبلغ المتبقي');
    try {
      await addPayment(invoice.id, { date: new Date().toISOString(), amount, method: paymentMethod, note: paymentNote.trim() });
      setPaymentModalVisible(false); setPaymentAmount(''); setPaymentNote(''); await loadInvoice();
      Alert.alert('نجح', 'تم تسجيل الدفعة وحفظها في سجل الدفعات');
    } catch { Alert.alert('خطأ', 'تعذر حفظ الدفعة'); }
  };
  const paymentMethodLabel = (method: Payment['method']) => method === 'cash' ? 'نقدي' : method === 'transfer' ? 'تحويل بنكي' : method === 'card' ? 'بطاقة' : 'أخرى';

  const dailyRentalTotal = invoice?.items.reduce((sum, item) => sum + item.dailyRate * item.pieces, 0) ?? 0;

  const formatDate = (dateString: string) => {
    return formatGregorianDateTimeWithWeekday(dateString);
  };

  const generatePDFContent = () => {
    if (!invoice) return '';

    let content = `
═══════════════════════════════════════════════════════════
                    ${companySettings.fullName}
═══════════════════════════════════════════════════════════

العنوان: ${companySettings.address}
الهاتف: ${companySettings.phone1} - ${companySettings.phone2}

───────────────────────────────────────────────────────────
                      الفاتورة
───────────────────────────────────────────────────────────

رقم الفاتورة: ${formatInvoiceNumber(invoice.id)}
التاريخ: ${formatDate(invoice.createdAt)}

───────────────────────────────────────────────────────────
                    بيانات العميل
───────────────────────────────────────────────────────────

الاسم: ${invoice.customerName}
الهاتف: ${invoice.customerPhone}

───────────────────────────────────────────────────────────
                    فترة الإيجار
───────────────────────────────────────────────────────────

من: ${formatDate(invoice.startDate)}
إلى: ${formatDate(invoice.endDate)}
المدة: ${invoice.days} يوم

───────────────────────────────────────────────────────────
                      المعدات
───────────────────────────────────────────────────────────
`;

    invoice.items.forEach(item => {
      const itemTotal = item.dailyRate * item.pieces * invoice.days;
      content += `
${item.equipmentName}
  عدد القطع: ${item.pieces} قطعة
  السعر الافتراضي: ${getItemDefaultDailyRate(item)} ر.ي
  سعر التأجير اليومي: ${item.dailyRate} ر.ي
  الإجمالي: ${itemTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
`;
    });

    content += `
───────────────────────────────────────────────────────────
                      الملخص المالي
───────────────────────────────────────────────────────────

إجمالي الايجار:    ${invoice.subtotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
خصم الأيام:            ${invoice.dayDiscountDays} يوم - ${invoice.dayDiscount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
الخصم النقدي:          ${invoice.cashDiscount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
───────────────────────────────────────────────────────────
الإجمالي بعد الخصم:    ${invoice.total.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
المبلغ المدفوع:        ${invoice.paid.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
───────────────────────────────────────────────────────────
المبلغ المتبقي:        ${invoice.remaining <= 0 ? 'مسددة' : invoice.remaining.toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' ر.ي'}

───────────────────────────────────────────────────────────
`;

    if (invoice.notes) {
      content += `
ملاحظات: ${invoice.notes}

───────────────────────────────────────────────────────────
`;
    }

    content += `
شكراً لتعاملكم معنا
═══════════════════════════════════════════════════════════
`;

    return content;
  };

  const handleShare = async () => {
    try {
      if (invoice) await shareViaWhatsApp(invoice);
    } catch (error) {
      Alert.alert('خطأ', 'فشل فتح واتساب للعميل');
    }
  };

  const handlePrint = () => {
    if (invoice) void previewInvoicePdf(invoice);
  };

  const handlePreviewPdf = () => {
    if (invoice) void previewInvoicePdf(invoice);
  };

  const handleSharePdf = () => {
    if (invoice) void shareInvoicePdf(invoice);
  };

  const deliveryItem = invoice?.items.find(item => item.id === deliveryItemId);
  const openDeliveryModal = (item: Invoice['items'][number]) => {
    const remainingPieces = item.pieces - (item.returnedPieces ?? 0);
    setDeliveryItemId(item.id);
    setDeliveryPieces(String(Math.max(1, remainingPieces)));
    setDeliveryDate(new Date());
  };

  const closeDeliveryModal = () => setDeliveryItemId(null);

  const handleConfirmDelivery = async () => {
    if (!invoice || !deliveryItem) return;
    const alreadyReturned = deliveryItem.returnedPieces ?? 0;
    const amount = Math.floor(Number(deliveryPieces.replace(/,/g, '')) || 0);
    const remainingPieces = deliveryItem.pieces - alreadyReturned;
    if (amount < 1 || amount > remainingPieces) {
      Alert.alert('بيانات غير صحيحة', `أدخل عددًا من 1 إلى ${remainingPieces} قطعة.`);
      return;
    }
    if (deliveryDate.getTime() < new Date(invoice.startDate).getTime()) {
      Alert.alert('تاريخ غير صحيح', 'لا يمكن أن يسبق تاريخ التسليم تاريخ بدء الإيجار.');
      return;
    }
    try {
      const items = invoice.items.map(item => item.id === deliveryItem.id
        ? {
            ...item,
            returnedPieces: alreadyReturned + amount,
            returnedAt: deliveryDate.toISOString(),
            deliveryRecords: [
              ...(item.deliveryRecords ?? []),
              { pieces: amount, date: deliveryDate.toISOString() },
            ],
          }
        : item);
      const updatedInvoice = { ...invoice, items };
      const totals = calculateAccruedInvoiceTotals(updatedInvoice, new Date());
      const status = invoice.status === 'cancelled'
        ? 'cancelled'
        : totals.allItemsReturned && invoice.paid >= totals.total && totals.total > 0
          ? 'completed'
          : 'active';
      const saved = await updateInvoice(invoice.id, {
        items,
        subtotal: totals.subtotal,
        total: totals.total,
        remaining: totals.remaining,
        status,
      });
      if (saved) setInvoice(saved);
      closeDeliveryModal();
      Alert.alert('تم التسليم', `تم تسجيل تسليم ${amount} قطعة من ${deliveryItem.equipmentName}.`);
    } catch (error) {
      Alert.alert('خطأ', 'تعذر تسجيل تسليم المعدات.');
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!invoice) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>لم يتم العثور على الفاتورة</Text>
      </View>
    );
  }

  const fridayDays = countFridaysInRentalPeriod(invoice.startDate, invoice.endDate);

  return (
    <View style={styles.container}>
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backButtonText}>← رجوع</Text>
          </TouchableOpacity>
          <Image source={companySettings.logoUri ? { uri: companySettings.logoUri } : require('../../../assets/images/ben-saad-logo.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.companyName}>{companySettings.fullName}</Text>
          <Text style={styles.address}>{companySettings.address}</Text>
          <View style={styles.contactRow}>
            <Text style={styles.contact}>☎️ {companySettings.phone1}</Text>
            <Text style={styles.contact}>☎️ {companySettings.phone2}</Text>
          </View>
        </View>

        <View style={styles.statusBadge}>
          <Text style={styles.statusText}>{invoice.status === 'completed' ? 'مكتملة' : invoice.paid > 0 ? 'مدفوعة جزئياً' : 'معلقة'}</Text>
        </View>

        {/* Invoice Title */}
        <View style={styles.titleSection}>
          <Text style={styles.invoiceTitle}>الفاتورة</Text>
          <View style={styles.invoiceNumberBox}>
            <Text style={styles.invoiceNumberLabel}>رقم الفاتورة:</Text>
            <Text style={styles.invoiceNumber}>
              {formatInvoiceNumber(invoice.id)}
            </Text>
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaCard}><Text style={styles.metaLabel}>رقم الفاتورة</Text><Text style={styles.metaValue}>{formatInvoiceNumber(invoice.id)}</Text></View>
          <View style={styles.metaCard}><Text style={styles.metaLabel}>تاريخ الإصدار</Text><Text style={styles.metaValue}>{formatDate(invoice.createdAt)}</Text></View>
          <View style={styles.metaCard}><Text style={styles.metaLabel}>مدة الإيجار</Text><Text style={styles.metaValue}>{invoice.days} يوم</Text><Text style={styles.metaSubValue}>الجمعة: {fridayDays} يوم</Text><Text style={styles.metaSubValue}>{dailyRentalTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي / يوم</Text></View>
        </View>

        {/* Customer Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>بيانات العميل</Text>
          <View style={styles.infoRow}>
            <Text style={styles.label}>الاسم:</Text>
            <Text style={styles.value}>{invoice.customerName}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.label}>الهاتف:</Text>
            <Text style={styles.value}>{invoice.customerPhone}</Text>
          </View>
        </View>

        {/* Rental Period */}
        <View style={[styles.section, styles.rentalPeriodSection]}>
          <Text style={styles.sectionTitle}>فترة الإيجار</Text>
          <View style={styles.infoRow}>
            <Text style={styles.label}>من:</Text>
            <Text style={styles.value}>{formatDate(invoice.startDate)}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.label}>إلى:</Text>
            <Text style={styles.value}>{formatDate(invoice.endDate)}</Text>
          </View>
          <View style={[styles.infoRow, styles.highlightRow]}>
            <Text style={styles.label}>المدة:</Text>
            <Text style={styles.highlightValue}>{invoice.days} يوم · الجمعة: {fridayDays} يوم · إجمالي الإيجار اليومي: {dailyRentalTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
          </View>
        </View>

        {/* Equipment Items */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>المعدات المستأجرة</Text>
          <View style={styles.tableHeader}><Text style={styles.tableHeaderCell}>#</Text><Text style={styles.tableHeaderCell}>المعدة</Text><Text style={styles.tableHeaderCell}>الكمية</Text><Text style={styles.tableHeaderCell}>الافتراضي / التأجير</Text><Text style={styles.tableHeaderCell}>الإجمالي</Text></View>
          {invoice.items.map((item, index) => {
            const itemTotal = getInvoiceItemCharge(item, invoice, new Date());
            const returnedPieces = item.returnedPieces ?? item.pieces;
            const openPieces = Math.max(0, item.pieces - returnedPieces);
            return (
              <View key={item.id} style={styles.tableRow}>
                <Text style={styles.tableCell}>{index + 1}</Text>
                <Text style={[styles.tableCell, styles.equipmentCell]}>{item.equipmentName}</Text>
                <Text style={styles.tableCell}>{item.pieces}</Text>
                <Text style={styles.tableCell}>{getItemDefaultDailyRate(item).toLocaleString('en-US', { maximumFractionDigits: 0 })} / {item.dailyRate.toLocaleString('en-US', { maximumFractionDigits: 0 })}</Text>
                <Text style={styles.tableCell}>{itemTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })}</Text>
                <Text style={styles.deliveryState}>{openPieces === 0 ? 'تم التسليم' : `متبقي ${openPieces} قطعة`}</Text>
                {invoice.status === 'active' && openPieces > 0 && (
                  <TouchableOpacity style={styles.deliveryButton} onPress={() => openDeliveryModal(item)}>
                    <Text style={styles.deliveryButtonText}>تسجيل التسليم</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          })}
        </View>

        {/* Financial Summary */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>الملخص المالي</Text>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>إجمالي الايجار:</Text>
            <Text style={styles.summaryValue}>
              {invoice.subtotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
            </Text>
          </View>

          {invoice.dayDiscount > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>
                خصم المدة ({invoice.dayDiscountDays} يوم):
              </Text>
              <Text style={[styles.summaryValue, { color: COLORS.success }]}>
                -{invoice.dayDiscount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
              </Text>
            </View>
          )}

          {invoice.cashDiscount > 0 && (
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>الخصم النقدي:</Text>
              <Text style={[styles.summaryValue, { color: COLORS.success }]}>
                -{invoice.cashDiscount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
              </Text>
            </View>
          )}

          <View style={[styles.summaryRow, styles.totalRow]}>
            <Text style={styles.totalLabel}>الإجمالي بعد الخصم:</Text>
            <Text style={styles.totalValue}>
              {invoice.total.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
            </Text>
          </View>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>المبلغ المدفوع:</Text>
            <Text style={[styles.summaryValue, { color: COLORS.success }]}>
              {invoice.paid.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
            </Text>
          </View>

          <View style={[styles.summaryRow, styles.remainingRow]}>
            <Text style={styles.summaryLabel}>المبلغ المتبقي:</Text>
            <Text
              style={[
                styles.remainingValue,
                {
                  color:
                    invoice.remaining > 0 ? COLORS.danger : COLORS.success,
                },
              ]}
            >
              {invoice.remaining <= 0 ? 'مسددة' : `${invoice.remaining.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.paymentHeader}><Text style={styles.sectionTitle}>سجل الدفعات</Text><TouchableOpacity style={styles.addPaymentButton} onPress={() => setPaymentModalVisible(true)}><Text style={styles.addPaymentText}>+ تسجيل دفعة</Text></TouchableOpacity></View>
          {invoice.payments.length === 0 ? <Text style={styles.emptyPaymentText}>لا توجد دفعات مسجلة</Text> : invoice.payments.slice().reverse().map(payment => <View key={payment.id} style={styles.paymentRow}><Text style={styles.paymentAmount}>{payment.amount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text><Text style={styles.paymentMeta}>{formatDate(payment.date)} · {paymentMethodLabel(payment.method)}</Text>{!!payment.note && <Text style={styles.paymentNote}>{payment.note}</Text>}</View>)}
        </View>

        {/* Notes */}
        {invoice.notes && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>ملاحظات</Text>
            <View style={styles.notesBox}>
              <Text style={styles.notesText}>{invoice.notes}</Text>
            </View>
          </View>
        )}

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>شكراً لتعاملكم معنا</Text>
          <Text style={styles.footerDate}>
            {formatDate(invoice.createdAt)}
          </Text>
        </View>
      </ScrollView>

      <Modal visible={Boolean(deliveryItem)} transparent animationType="slide" onRequestClose={closeDeliveryModal}>
        <View style={styles.modalOverlay}>
          <View style={styles.deliveryModal}>
            <Text style={styles.modalTitle}>تسليم معدات</Text>
            <Text style={styles.modalItemName}>{deliveryItem?.equipmentName}</Text>
            <Text style={styles.modalHint}>المتبقي للتسليم: {deliveryItem ? deliveryItem.pieces - (deliveryItem.returnedPieces ?? 0) : 0} قطعة</Text>
            <TextInput
              style={styles.deliveryInput}
              value={deliveryPieces}
              onChangeText={setDeliveryPieces}
              keyboardType="number-pad"
              placeholder="عدد القطع المسلّمة"
            />
            <TouchableOpacity style={styles.deliveryDateButton} onPress={() => setShowDeliveryDatePicker(true)}>
              <Text style={styles.deliveryDateText}>التسليم: {formatGregorianDateTimeWithWeekday(deliveryDate)}</Text>
            </TouchableOpacity>
            <DateTimePicker modal mode="datetime" open={showDeliveryDatePicker} date={deliveryDate} onConfirm={date => { setShowDeliveryDatePicker(false); setDeliveryDate(date); }} onCancel={() => setShowDeliveryDatePicker(false)} />
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancel} onPress={closeDeliveryModal}><Text style={styles.modalCancelText}>إلغاء</Text></TouchableOpacity>
              <TouchableOpacity style={styles.modalConfirm} onPress={handleConfirmDelivery}><Text style={styles.modalConfirmText}>حفظ التسليم</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Action Buttons */}
      <View
        style={[
          styles.actionBar,
          { paddingBottom: Math.max(insets.bottom, 8) + 8 },
        ]}
      >
        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => router.back()}
        >
          <Text style={styles.actionButtonText}>رجوع</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.shareButton]}
          onPress={handleShare}
        >
          <Text style={styles.shareButtonText}>📱 واتساب</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.printButton]}
          onPress={handlePrint}
        >
          <Text style={styles.printButtonText}>🖨️ معاينة PDF</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.actionButton, styles.editButton]}
          onPress={() => router.push(`/edit-invoice/${invoice.id}`)}
        >
          <Text style={styles.editButtonText}>✏️ تعديل الفاتورة</Text>
        </TouchableOpacity>
      </View>
      <Modal visible={paymentModalVisible} transparent animationType="slide" onRequestClose={() => setPaymentModalVisible(false)}><View style={styles.modalBackdrop}><View style={styles.paymentModal}><View style={styles.modalTitleRow}><Text style={styles.paymentModalTitle}>تسجيل دفعة جديدة</Text><TouchableOpacity onPress={() => setPaymentModalVisible(false)}><Text style={styles.closeModal}>×</Text></TouchableOpacity></View><TextInput style={styles.paymentInput} placeholder="مبلغ الدفعة (ر.ي)" value={paymentAmount} onChangeText={setPaymentAmount} keyboardType="decimal-pad" /><Text style={styles.modalLabel}>طريقة الدفع</Text><View style={styles.methodsRow}>{(['cash','transfer','card','other'] as Payment['method'][]).map(method => <TouchableOpacity key={method} style={[styles.methodButton, paymentMethod === method && styles.methodButtonActive]} onPress={() => setPaymentMethod(method)}><Text style={[styles.methodText, paymentMethod === method && styles.methodTextActive]}>{paymentMethodLabel(method)}</Text></TouchableOpacity>)}</View><TextInput style={[styles.paymentInput, styles.paymentNoteInput]} placeholder="ملاحظة اختيارية" value={paymentNote} onChangeText={setPaymentNote} multiline /><TouchableOpacity style={styles.savePaymentButton} onPress={savePayment}><Text style={styles.savePaymentText}>حفظ الدفعة</Text></TouchableOpacity></View></View></Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.light,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 16,
    color: COLORS.danger,
    fontWeight: '500',
  },
  content: {
    flex: 1,
    padding: 12,
  },
  header: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
    alignItems: 'center',
    borderBottomWidth: 4,
    borderBottomColor: COLORS.accent,
  },
  backButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 8,
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderRadius: 8,
  },
  backButtonText: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: 'bold',
  },
  companyName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 8,
  },
  logo: {
    width: 86,
    height: 86,
    borderRadius: 14,
    marginBottom: 6,
    backgroundColor: '#fff',
  },
  address: {
    fontSize: 12,
    color: '#C5D2DE',
    textAlign: 'center',
    marginBottom: 8,
  },
  contactRow: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
  contact: {
    fontSize: 11,
    color: '#C5D2DE',
  },
  titleSection: {
    alignItems: 'center',
    marginBottom: 5,
  },
  invoiceTitle: {
    fontSize: 21,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 5,
  },
  invoiceNumberBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  invoiceNumberLabel: {
    fontSize: 12,
    color: COLORS.secondary,
  },
  invoiceNumber: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.dark,
    backgroundColor: COLORS.light,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  section: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    elevation: 2,
  },
  rentalPeriodSection: {
    backgroundColor: '#EEF6FB',
    borderRightWidth: 3,
    borderRightColor: COLORS.primary,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DFF5E8',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 8,
  },
  statusText: { color: '#18794E', fontSize: 11, fontWeight: 'bold' },
  metaRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  metaCard: { flex: 1, backgroundColor: '#fff', borderRadius: 8, padding: 7 },
  metaLabel: { color: '#888', fontSize: 10 },
  metaValue: { color: COLORS.dark, fontSize: 11, fontWeight: 'bold', marginTop: 5 },
  metaSubValue: { color: COLORS.primary, fontSize: 10, fontWeight: 'bold', marginTop: 3 },
  tableHeader: { flexDirection: 'row', backgroundColor: COLORS.primary, borderRadius: 5, paddingVertical: 7, alignItems: 'center' },
  tableRow: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: COLORS.gray, paddingVertical: 8 },
  tableHeaderCell: { flex: 1, color: '#C5D2DE', fontSize: 9, textAlign: 'center' },
  tableCell: { flex: 1, color: COLORS.dark, fontSize: 10, textAlign: 'center' },
  equipmentCell: { flex: 1.5, textAlign: 'right', fontWeight: '600' },
  sectionTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 5,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  label: {
    fontSize: 13,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  value: {
    fontSize: 13,
    color: COLORS.dark,
    fontWeight: '600',
  },
  highlightRow: {
    backgroundColor: COLORS.light,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 6,
    borderBottomWidth: 0,
  },
  highlightValue: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  itemBox: {
    backgroundColor: COLORS.light,
    borderRadius: 8,
    padding: 9,
    marginBottom: 7,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.accent,
  },
  itemName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.dark,
    marginBottom: 8,
  },
  itemDetail: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  itemLabel: {
    fontSize: 12,
    color: COLORS.secondary,
  },
  itemValue: {
    fontSize: 12,
    color: COLORS.dark,
    fontWeight: '600',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  summaryLabel: {
    fontSize: 13,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 13,
    color: COLORS.dark,
    fontWeight: '600',
  },
  totalRow: {
    backgroundColor: '#EEF6FB',
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 6,
    borderBottomWidth: 0,
  },
  totalLabel: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  totalValue: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  remainingRow: {
    backgroundColor: '#FFF1F0',
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 6,
    borderBottomWidth: 0,
  },
  remainingValue: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  notesBox: {
    backgroundColor: COLORS.light,
    borderRadius: 8,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.warning,
  },
  notesText: {
    fontSize: 13,
    color: COLORS.dark,
    lineHeight: 20,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 20,
    marginBottom: 20,
  },
  footerText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 4,
  },
  footerDate: {
    fontSize: 12,
    color: COLORS.secondary,
  },
  actionBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.primary,
    borderTopWidth: 0,
    borderTopColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 8,
    gap: 8,
    minHeight: 74,
  },
  actionButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  actionButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  shareButton: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  shareButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  printButton: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  printButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  pdfButton: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  pdfButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  editButton: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  editButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  deliveryState: { fontSize: 10, color: COLORS.secondary, textAlign: 'center', marginTop: 4 },
  deliveryButton: { backgroundColor: '#E8F3FF', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5, marginTop: 4 },
  deliveryButtonText: { color: COLORS.primary, fontSize: 10, fontWeight: 'bold' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  deliveryModal: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 28 },
  modalTitle: { color: COLORS.primary, fontSize: 18, fontWeight: 'bold', textAlign: 'right', marginBottom: 10 },
  modalItemName: { color: COLORS.dark, fontSize: 16, fontWeight: 'bold', textAlign: 'right' },
  modalHint: { color: COLORS.secondary, fontSize: 13, textAlign: 'right', marginVertical: 8 },
  deliveryInput: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 12, fontSize: 16, textAlign: 'right', marginVertical: 8 },
  deliveryDateButton: { backgroundColor: COLORS.light, borderRadius: 8, padding: 13, marginBottom: 14 },
  deliveryDateText: { color: COLORS.dark, textAlign: 'right', fontSize: 14 },
  modalActions: { flexDirection: 'row', gap: 10 },
  modalCancel: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 12, alignItems: 'center' },
  modalCancelText: { color: COLORS.secondary, fontWeight: 'bold' },
  modalConfirm: { flex: 1, backgroundColor: COLORS.primary, borderRadius: 8, padding: 12, alignItems: 'center' },
  modalConfirmText: { color: '#fff', fontWeight: 'bold' },
  paymentHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addPaymentButton: { backgroundColor: COLORS.primary, borderRadius: 7, paddingHorizontal: 10, paddingVertical: 7 },
  addPaymentText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
  emptyPaymentText: { color: COLORS.secondary, fontSize: 12, textAlign: 'center', padding: 14, backgroundColor: '#fff', borderRadius: 8 },
  paymentRow: { backgroundColor: '#fff', borderRadius: 8, padding: 10, marginBottom: 7, borderRightWidth: 3, borderRightColor: COLORS.success },
  paymentAmount: { color: COLORS.success, fontSize: 14, fontWeight: 'bold', textAlign: 'right' },
  paymentMeta: { color: COLORS.secondary, fontSize: 11, marginTop: 4, textAlign: 'right' },
  paymentNote: { color: COLORS.dark, fontSize: 11, marginTop: 4, textAlign: 'right' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  paymentModal: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 18 },
  modalTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  paymentModalTitle: { color: COLORS.primary, fontSize: 18, fontWeight: 'bold' },
  closeModal: { color: COLORS.secondary, fontSize: 28 },
  modalLabel: { color: COLORS.secondary, fontSize: 12, marginBottom: 7, textAlign: 'right' },
  paymentInput: { backgroundColor: '#FAF8F4', borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 12, fontSize: 14, color: COLORS.dark, marginBottom: 12, textAlign: 'right' },
  paymentNoteInput: { minHeight: 70, textAlignVertical: 'top' },
  methodsRow: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  methodButton: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 7, paddingVertical: 9, alignItems: 'center' },
  methodButtonActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  methodText: { color: COLORS.secondary, fontSize: 11 },
  methodTextActive: { color: '#fff', fontWeight: 'bold' },
  savePaymentButton: { backgroundColor: COLORS.success, borderRadius: 8, paddingVertical: 13, alignItems: 'center' },
  savePaymentText: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
});
