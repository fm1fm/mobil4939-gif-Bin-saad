import React from 'react';
import { Text, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Invoice } from '@/utils/database';
import { COLORS } from '@/constants/company';
import { formatGregorianDate } from '@/utils/date-format';
import { formatInvoiceNumber } from '@/utils/invoice-number';

interface InvoiceCardProps { invoice: Invoice; onPress?: () => void; onEdit?: () => void; onDelete?: () => void; onShare?: () => void; }

export default function InvoiceCard({ invoice, onPress, onEdit, onDelete, onShare }: InvoiceCardProps) {
  const statusColor = invoice.status === 'completed' ? COLORS.success : invoice.status === 'cancelled' ? COLORS.danger : COLORS.accent;
  const status = invoice.status === 'completed' ? 'مكتملة' : invoice.status === 'cancelled' ? 'ملغاة' : 'نشطة';
  const equipment = invoice.items.map(item => `${item.equipmentName} × ${item.pieces}`).join('  ·  ');
  const amount = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 0 });
  const paidPercent = invoice.total > 0 ? Math.min(100, Math.max(0, (invoice.paid / invoice.total) * 100)) : 0;
  return <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.88}>
    <View style={styles.topLine} />
    <View style={styles.header}>
      <View style={styles.identity}><View style={[styles.avatar, { backgroundColor: `${statusColor}18` }]}><Text style={[styles.avatarText, { color: statusColor }]}>{invoice.customerName.trim().charAt(0) || 'ع'}</Text></View><View style={styles.identityText}><Text style={styles.customer} numberOfLines={1}>{invoice.customerName}</Text><Text style={styles.phone}>{invoice.customerPhone || 'بدون رقم هاتف'}</Text></View></View>
      <View style={[styles.status, { backgroundColor: `${statusColor}18` }]}><View style={[styles.statusDot, { backgroundColor: statusColor }]} /><Text style={[styles.statusText, { color: statusColor }]}>{status}</Text></View>
    </View>
    <View style={styles.meta}><View><Text style={styles.invoiceNo}>{formatInvoiceNumber(invoice.id)}</Text><Text style={styles.duration}>المدة: {invoice.days} يوم</Text></View><Text style={styles.date}>{formatGregorianDate(invoice.startDate)}  ←  {formatGregorianDate(invoice.endDate)}</Text></View>
    <View style={styles.equipment}><Text style={styles.equipmentLabel}>المعدات المستأجرة</Text><Text style={styles.equipmentText} numberOfLines={2}>{equipment || 'لا توجد معدات'}</Text></View>
    <View style={styles.financeGrid}>
      <View style={styles.smallFinanceCard}><Text style={styles.smallFinanceLabel}>قبل الخصم</Text><Text style={styles.smallFinanceValue}>{amount(invoice.subtotal)}</Text></View>
      <View style={styles.smallFinanceCard}><Text style={styles.smallFinanceLabel}>الخصم</Text><Text style={[styles.smallFinanceValue, { color: COLORS.danger }]}>{amount(invoice.dayDiscount + invoice.cashDiscount)}</Text></View>
      <View style={styles.smallFinanceCard}><Text style={styles.smallFinanceLabel}>المدفوع</Text><Text style={[styles.smallFinanceValue, { color: COLORS.success }]}>{amount(invoice.paid)}</Text></View>
      <View style={styles.smallFinanceCard}><Text style={styles.smallFinanceLabel}>{invoice.remaining <= 0 ? 'الحالة' : 'المتبقي'}</Text><Text style={[styles.smallFinanceValue, { color: invoice.remaining <= 0 ? COLORS.success : COLORS.danger }]}>{invoice.remaining <= 0 ? 'مسددة' : amount(invoice.remaining)}</Text></View>
    </View>
    <View style={styles.netCard}>
      <View><Text style={styles.netLabel}>صافي المبلغ</Text><Text style={styles.netValue}>{amount(invoice.total)} <Text style={styles.currency}>ر.ي</Text></Text></View>
      <View style={styles.paymentStatus}><Text style={[styles.statusCaption, { color: statusColor }]}>{status}</Text><Text style={styles.percent}>{Math.round(paidPercent)}% مدفوع</Text></View>
    </View>
    <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${paidPercent}%`, backgroundColor: invoice.remaining <= 0 ? COLORS.success : COLORS.primary }]} /></View>
    <View style={styles.actions}>{onEdit && <TouchableOpacity style={styles.action} onPress={onEdit}><Text style={styles.actionText}>تعديل</Text></TouchableOpacity>}{onShare && <TouchableOpacity style={styles.action} onPress={onShare}><Text style={styles.actionText}>واتساب</Text></TouchableOpacity>}{onDelete && <TouchableOpacity style={[styles.action, styles.deleteAction]} onPress={onDelete}><Text style={[styles.actionText, { color: COLORS.danger }]}>حذف</Text></TouchableOpacity>}</View>
  </TouchableOpacity>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 16, marginBottom: 11, overflow: 'hidden', elevation: 3, shadowColor: '#0B1F33', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  topLine: { height: 4, backgroundColor: COLORS.accent },
  header: { padding: 13, paddingBottom: 9, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  identity: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 39, height: 39, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginRight: 9 },
  avatarText: { fontSize: 18, fontWeight: 'bold' },
  identityText: { flex: 1 }, customer: { color: COLORS.dark, fontSize: 15, fontWeight: 'bold', textAlign: 'right' }, phone: { color: COLORS.secondary, fontSize: 10, textAlign: 'right', marginTop: 2 },
  status: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 20, marginLeft: 7 }, statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 5 }, statusText: { fontSize: 10, fontWeight: 'bold' },
  meta: { borderTopWidth: 1, borderBottomWidth: 1, borderColor: COLORS.gray, paddingHorizontal: 13, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, invoiceNo: { color: COLORS.primary, fontSize: 11, fontWeight: 'bold' }, duration: { color: COLORS.secondary, fontSize: 9, marginTop: 3 }, date: { color: COLORS.secondary, fontSize: 10 },
  equipment: { margin: 11, marginBottom: 8, backgroundColor: COLORS.light, borderRadius: 10, padding: 9 }, equipmentLabel: { color: COLORS.secondary, fontSize: 10, fontWeight: 'bold', textAlign: 'right', marginBottom: 4 }, equipmentText: { color: COLORS.dark, fontSize: 11, textAlign: 'right', lineHeight: 18 },
  financeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingHorizontal: 11, paddingTop: 10 },
  smallFinanceCard: { flex: 1, minWidth: '22%', backgroundColor: '#F8FAFC', borderRadius: 9, paddingVertical: 8, paddingHorizontal: 5, alignItems: 'center' },
  smallFinanceLabel: { color: COLORS.secondary, fontSize: 8, textAlign: 'center', marginBottom: 3 },
  smallFinanceValue: { color: COLORS.dark, fontSize: 10, fontWeight: '800', textAlign: 'center' },
  netCard: { marginHorizontal: 11, marginTop: 9, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 11, backgroundColor: '#EEF5FF', borderWidth: 1, borderColor: '#C9DDF7', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  netLabel: { color: COLORS.primary, fontSize: 10, fontWeight: '700', textAlign: 'right' },
  netValue: { color: COLORS.primary, fontSize: 24, fontWeight: '900', marginTop: 2, textAlign: 'right' },
  paymentStatus: { alignItems: 'flex-end' },
  statusCaption: { fontSize: 11, fontWeight: '800' },
  percent: { color: COLORS.secondary, fontSize: 9, marginTop: 4 },
  progressTrack: { height: 6, backgroundColor: '#E5EAF0', borderRadius: 6, marginHorizontal: 13, marginTop: 7, marginBottom: 10, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 6 },
  currency: { fontSize: 10, fontWeight: '600' },
  actions: { borderTopWidth: 1, borderColor: COLORS.gray, padding: 8, flexDirection: 'row', justifyContent: 'flex-start', gap: 6 }, action: { backgroundColor: '#F7F9FB', borderRadius: 7, paddingHorizontal: 11, paddingVertical: 6 }, deleteAction: { backgroundColor: '#FFF4F3' }, actionText: { color: COLORS.primary, fontSize: 10, fontWeight: 'bold' },
});
