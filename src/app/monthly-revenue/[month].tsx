import React, { useCallback, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { getInvoices, Invoice } from '@/utils/database';
import { COLORS } from '@/constants/company';
import { formatGregorianDate } from '@/utils/date-format';
import { formatReportNumber, getInvoiceReportDate, invoiceNet, monthLabel } from '@/utils/reporting';

export default function MonthlyRevenueDetailsScreen() {
  const router = useRouter();
  const { month } = useLocalSearchParams<{ month: string }>();
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const load = useCallback(async () => { setLoading(true); try { const data = await getInvoices(); setInvoices(data.filter(invoice => { const date = getInvoiceReportDate(invoice); return date && `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` === month; }).sort((a, b) => (getInvoiceReportDate(a)?.getTime() ?? 0) - (getInvoiceReportDate(b)?.getTime() ?? 0))); } finally { setLoading(false); } }, [month]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>;
  const revenue = invoices.reduce((sum, invoice) => sum + invoiceNet(invoice), 0);
  return <View style={styles.container}>
    <View style={styles.header}><TouchableOpacity onPress={() => router.back()}><Text style={styles.back}>رجوع</Text></TouchableOpacity><View style={styles.headerText}><Text style={styles.title}>تفاصيل الإيرادات الشهرية</Text><Text style={styles.month}>{monthLabel(month ?? '')}</Text></View></View>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.summary}><View><Text style={styles.summaryLabel}>عدد فواتير الشهر</Text><Text style={styles.summaryValue}>{formatReportNumber(invoices.length)}</Text></View><View><Text style={styles.summaryLabel}>إجمالي إيرادات الشهر</Text><Text style={styles.summaryAmount}>{formatReportNumber(revenue)} <Text style={styles.currency}>ر.ي</Text></Text></View></View>
      {invoices.length === 0 ? <View style={styles.empty}><Text style={styles.emptyText}>لا توجد فواتير لهذا الشهر</Text></View> : invoices.map((invoice, index) => <View key={invoice.id} style={styles.invoiceCard}>
        <View style={styles.invoiceTop}><Text style={styles.sequence}>#{index + 1}</Text><Text style={styles.invoiceNumber}>رقم الفاتورة: {invoice.id}</Text></View>
        <Text style={styles.customer}>{invoice.customerName}</Text>
        <View style={styles.dates}><Text style={styles.date}>من: {formatGregorianDate(invoice.startDate)}</Text><Text style={styles.date}>إلى: {formatGregorianDate(invoice.endDate)}</Text></View>
        <View style={styles.netRow}><Text style={styles.netLabel}>صافي مبلغ الفاتورة</Text><Text style={styles.netAmount}>{formatReportNumber(invoiceNet(invoice))} ر.ي</Text></View>
      </View>)}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({ container: { flex: 1, backgroundColor: COLORS.light }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.light }, header: { backgroundColor: COLORS.primary, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 4, borderBottomColor: COLORS.accent }, back: { color: '#fff', fontSize: 13, fontWeight: 'bold', padding: 8 }, headerText: { flex: 1, alignItems: 'flex-end' }, title: { color: '#fff', fontSize: 19, fontWeight: 'bold', textAlign: 'right' }, month: { color: '#C5D2DE', fontSize: 12, marginTop: 4 }, content: { padding: 14, paddingBottom: 30 }, summary: { backgroundColor: '#fff', borderRadius: 14, padding: 16, flexDirection: 'row', justifyContent: 'space-between', marginBottom: 16, borderRightWidth: 4, borderRightColor: '#8D5AC7', elevation: 2 }, summaryLabel: { color: COLORS.secondary, fontSize: 11, textAlign: 'right' }, summaryValue: { color: COLORS.primary, fontSize: 22, fontWeight: '900', textAlign: 'right', marginTop: 5 }, summaryAmount: { color: '#8D5AC7', fontSize: 18, fontWeight: '900', textAlign: 'right', marginTop: 7 }, currency: { fontSize: 10 }, invoiceCard: { backgroundColor: '#fff', borderRadius: 13, padding: 13, marginBottom: 10, borderRightWidth: 3, borderRightColor: '#8D5AC7', elevation: 1 }, invoiceTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, sequence: { color: '#8D5AC7', fontSize: 12, fontWeight: '900' }, invoiceNumber: { color: COLORS.secondary, fontSize: 11 }, customer: { color: COLORS.dark, fontSize: 16, fontWeight: 'bold', textAlign: 'right', marginTop: 9 }, dates: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10, gap: 8 }, date: { color: COLORS.secondary, fontSize: 10, flex: 1, textAlign: 'right' }, netRow: { marginTop: 12, paddingTop: 9, borderTopWidth: 1, borderTopColor: COLORS.gray, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, netLabel: { color: COLORS.secondary, fontSize: 11 }, netAmount: { color: '#8D5AC7', fontSize: 16, fontWeight: '900' }, empty: { backgroundColor: '#fff', padding: 20, borderRadius: 13 }, emptyText: { color: COLORS.secondary, textAlign: 'center' } });
