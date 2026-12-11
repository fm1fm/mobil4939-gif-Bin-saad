import React from 'react';
import { Text, StyleSheet, TouchableOpacity, View } from 'react-native';
import { countFridaysInRentalPeriod, Invoice } from '@/utils/database';
import { COLORS } from '@/constants/company';
import { formatGregorianDateTimeWithWeekday } from '@/utils/date-format';
import { formatInvoiceNumber } from '@/utils/invoice-number';

interface InvoiceCardProps { invoice: Invoice; onPress?: () => void; onEdit?: () => void; onDelete?: () => void; onShare?: () => void; }

export default function InvoiceCard({ invoice, onPress, onEdit, onDelete, onShare }: InvoiceCardProps) {
  const statusColor = invoice.status === 'completed' ? COLORS.success : invoice.status === 'cancelled' ? COLORS.danger : COLORS.accent;
  const status = invoice.status === 'completed' ? 'مكتملة' : invoice.status === 'cancelled' ? 'ملغاة' : 'نشطة';
  const equipment = invoice.items.map(item => `${item.equipmentName} × ${item.pieces}`).join('  ·  ');
  const amount = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const dailyRentalTotal = invoice.items.reduce((sum, item) => sum + item.dailyRate * item.pieces, 0);
  const fridayDays = countFridaysInRentalPeriod(invoice.startDate, invoice.endDate);
  return <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.88}>
    <View style={styles.topLine} />
    <View style={styles.header}>
      <View style={styles.identity}><View style={[styles.avatar, { backgroundColor: `${statusColor}18` }]}><Text style={[styles.avatarText, { color: statusColor }]}>{invoice.customerName.trim().charAt(0) || 'ع'}</Text></View><View style={styles.identityText}><Text style={styles.customer} numberOfLines={1}>{invoice.customerName}</Text><Text style={styles.phone}>{invoice.customerPhone || 'بدون رقم هاتف'}</Text></View></View>
      <View style={[styles.status, { backgroundColor: `${statusColor}18` }]}><View style={[styles.statusDot, { backgroundColor: statusColor }]} /><Text style={[styles.statusText, { color: statusColor }]}>{status}</Text></View>
    </View>
    <View style={styles.meta}><View><Text style={styles.invoiceNo}>{formatInvoiceNumber(invoice.id)}</Text><View style={styles.metaBadges}><Text style={styles.durationBadge}>المدة: {invoice.days} يوم</Text><Text style={styles.fridayBadge}>الجمعة: {fridayDays} يوم</Text><Text style={styles.dailyBadge}>الإيجار اليومي: {amount(dailyRentalTotal)} ر.ي</Text></View></View><Text style={styles.date}>الاستلام: {formatGregorianDateTimeWithWeekday(invoice.startDate)}{`\n`}التسليم: {formatGregorianDateTimeWithWeekday(invoice.endDate)}</Text></View>
    <View style={styles.equipment}><Text style={styles.equipmentLabel}>المعدات المستأجرة</Text><Text style={styles.equipmentText} numberOfLines={2}>{equipment || 'لا توجد معدات'}</Text></View>
    <View style={styles.financeGrid}>
      <View style={styles.smallFinanceCard}><Text style={styles.smallFinanceLabel}>قبل الخصم</Text><Text style={styles.smallFinanceValue}>{amount(invoice.subtotal)}</Text></View>
      <View style={styles.smallFinanceCard}><Text style={styles.smallFinanceLabel}>الخصم</Text><Text style={[styles.smallFinanceValue, { color: COLORS.danger }]}>{amount(invoice.dayDiscount + invoice.cashDiscount)}</Text></View>
      <View style={styles.smallFinanceCard}><Text style={styles.smallFinanceLabel}>المدفوع</Text><Text style={[styles.smallFinanceValue, { color: COLORS.success }]}>{amount(invoice.paid)}</Text></View>
      <View style={styles.smallFinanceCard}><Text style={styles.smallFinanceLabel}>{invoice.remaining <= 0 ? 'الحالة' : 'المتبقي'}</Text><Text style={[styles.smallFinanceValue, { color: invoice.remaining <= 0 ? COLORS.success : COLORS.danger }]}>{invoice.remaining <= 0 ? 'مسددة' : amount(invoice.remaining)}</Text></View>
    </View>
    <View style={styles.netCard}>
      <View><Text style={styles.netLabel}>صافي المبلغ</Text><Text style={styles.netValue}>{amount(invoice.total)} <Text style={styles.currency}>ر.ي</Text></Text></View>
      <View style={styles.paymentStatus}><Text style={[styles.statusCaption, { color: statusColor }]}>{status}</Text></View>
    </View>
    <View style={styles.actions}>{onEdit && <TouchableOpacity style={styles.action} onPress={onEdit}><Text style={styles.actionText}>تعديل</Text></TouchableOpacity>}{onShare && <TouchableOpacity style={styles.action} onPress={onShare}><Text style={styles.actionText}>واتساب</Text></TouchableOpacity>}{onDelete && <TouchableOpacity style={[styles.action, styles.deleteAction]} onPress={onDelete}><Text style={[styles.actionText, { color: COLORS.danger }]}>حذف</Text></TouchableOpacity>}</View>
  </TouchableOpacity>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 12, marginBottom: 5, overflow: 'hidden', elevation: 3, shadowColor: '#0B1F33', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  topLine: { height: 3, backgroundColor: COLORS.accent },
  header: { padding: 8, paddingBottom: 5, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 39, height: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 9 },
  avatarText: { fontSize: 18, fontWeight: 'bold' },
  identityText: { flex: 1 }, customer: { color: COLORS.dark, fontSize: 15, fontWeight: 'bold', textAlign: 'right' }, phone: { color: COLORS.secondary, fontSize: 10, textAlign: 'right', marginTop: 2 },
  status: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 20, marginLeft: 7 }, statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 }, statusText: { fontSize: 10, fontWeight: 'bold' },
  meta: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: COLORS.gray, paddingHorizontal: 9, paddingVertical: 4, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, invoiceNo: { color: COLORS.primary, fontSize: 11, fontWeight: 'bold' }, metaBadges: { flexDirection: 'row', gap: 4, marginTop: 3, flexWrap: 'wrap' }, durationBadge: { color: '#315A72', backgroundColor: '#D9F2FF', borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2, fontSize: 9 }, fridayBadge: { color: '#6B4E8A', backgroundColor: '#F0E5FF', borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2, fontSize: 9 }, dailyBadge: { color: '#735A21', backgroundColor: '#FFF0C2', borderRadius: 5, paddingHorizontal: 5, paddingVertical: 2, fontSize: 9 }, date: { color: COLORS.secondary, fontSize: 10 }, 
  equipment: { margin: 7, marginBottom: 5, backgroundColor: COLORS.light, borderRadius: 9, padding: 7 }, equipmentLabel: { color: COLORS.secondary, fontSize: 10, fontWeight: 'bold', textAlign: 'right', marginBottom: 3 }, equipmentText: { color: COLORS.dark, fontSize: 11, textAlign: 'right', lineHeight: 18 },
  financeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 7, paddingTop: 5 },
  smallFinanceCard: { flex: 1, minWidth: '22%', backgroundColor: '#F8FAFC', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 4, alignItems: 'center' },
  smallFinanceLabel: { color: COLORS.secondary, fontSize: 8, textAlign: 'center', marginBottom: 3 },
  smallFinanceValue: { color: COLORS.dark, fontSize: 10, fontWeight: '800', textAlign: 'center' },
  netCard: { marginHorizontal: 7, marginTop: 5, borderRadius: 11, paddingHorizontal: 11, paddingVertical: 8, backgroundColor: '#EEF5FF', borderWidth: 1, borderColor: '#C9DDF7', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  netLabel: { color: '#159BC2', fontSize: 10, fontWeight: '700', textAlign: 'right' },
  netValue: { color: '#159BC2', fontSize: 24, fontWeight: '900', marginTop: 2, textAlign: 'right' },
  paymentStatus: { alignItems: 'flex-end' },
  statusCaption: { fontSize: 11, fontWeight: '800' },
  percent: { color: COLORS.secondary, fontSize: 9, marginTop: 4 },
  currency: { fontSize: 10, fontWeight: '600' },
  actions: { borderTopWidth: 1, borderColor: COLORS.gray, padding: 6, flexDirection: 'row', justifyContent: 'flex-start', gap: 5 }, action: { backgroundColor: '#F7F9FB', borderRadius: 7, paddingHorizontal: 10, paddingVertical: 5 }, deleteAction: { backgroundColor: '#FFF4F3' }, actionText: { color: COLORS.primary, fontSize: 10, fontWeight: 'bold' },
});
