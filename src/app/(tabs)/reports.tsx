import React, { useCallback, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { ActivityIndicator, Image, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View, Alert } from 'react-native';
import { getInvoices, Invoice } from '@/utils/database';
import { COLORS, COMPANY_INFO } from '@/constants/company';
import { formatGregorianDate } from '@/utils/date-format';
import { formatReportNumber, getInvoiceReportDate, invoiceNet, monthKey, monthLabel, parseReportDate } from '@/utils/reporting';

type DayRow = { key: string; label: string; invoices: number; revenue: number };
type MonthRow = { key: string; invoices: number; revenue: number };

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function ReportsScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      setInvoices(await getInvoices());
    } catch {
      Alert.alert('خطأ', 'فشل تحميل التقارير');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void loadReports(); }, [loadReports]));

  const reportDate = (invoice: Invoice) => getInvoiceReportDate(invoice);
  const now = new Date();
  const todayKey = dateKey(now);
  const currentMonthKey = monthKey(now);
  const todayInvoices = invoices.filter(invoice => {
    const date = reportDate(invoice);
    return date ? dateKey(date) === todayKey : false;
  });
  const monthInvoices = invoices.filter(invoice => {
    const date = reportDate(invoice);
    return date ? monthKey(date) === currentMonthKey : false;
  });
  const dailyRows: DayRow[] = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
    const key = dateKey(date);
    const matches = invoices.filter(invoice => {
      const report = reportDate(invoice);
      return report ? dateKey(report) === key : false;
    });
    return { key, label: formatGregorianDate(date.toISOString()), invoices: matches.length, revenue: matches.reduce((sum, invoice) => sum + invoiceNet(invoice), 0) };
  });
  const monthMap = new Map<string, MonthRow>();
  invoices.forEach(invoice => {
    const date = reportDate(invoice);
    if (!date) return;
    const key = monthKey(date);
    const current = monthMap.get(key) ?? { key, invoices: 0, revenue: 0 };
    current.invoices += 1;
    current.revenue += invoiceNet(invoice);
    monthMap.set(key, current);
  });
  const months = Array.from(monthMap.values()).sort((a, b) => b.key.localeCompare(a.key));

  const shareReport = async () => {
    const content = [
      `تقرير الإيرادات - ${COMPANY_INFO.fullName}`,
      `اليوم: ${formatReportNumber(todayInvoices.length)} فاتورة - ${formatReportNumber(todayInvoices.reduce((sum, invoice) => sum + invoiceNet(invoice), 0))} ر.ي`,
      `هذا الشهر: ${formatReportNumber(monthInvoices.length)} فاتورة - ${formatReportNumber(monthInvoices.reduce((sum, invoice) => sum + invoiceNet(invoice), 0))} ر.ي`,
      '',
      'آخر ٧ أيام:',
      ...dailyRows.map(row => `${row.label}: ${row.invoices} فاتورة - ${formatReportNumber(row.revenue)} ر.ي`),
    ].join('\n');
    try { await Share.share({ message: content, title: 'تقرير الإيرادات' }); } catch { Alert.alert('خطأ', 'فشل مشاركة التقرير'); }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={COLORS.primary} /></View>;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image source={require('../../../assets/images/ben-saad-logo.png')} style={styles.logo} resizeMode="contain" />
        <View><Text style={styles.title}>تقارير الإيرادات</Text><Text style={styles.subtitle}>تصنيف الفواتير حسب تاريخها الصحيح</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.summaryRow}>
          <Summary title="إيرادات اليوم" value={todayInvoices.reduce((sum, invoice) => sum + invoiceNet(invoice), 0)} count={todayInvoices.length} color={COLORS.primary} />
          <Summary title="إيرادات الشهر" value={monthInvoices.reduce((sum, invoice) => sum + invoiceNet(invoice), 0)} count={monthInvoices.length} color={COLORS.success} />
        </View>

        <SectionTitle title="التقرير اليومي لآخر ٧ أيام" hint="بحسب تاريخ احتساب الفاتورة" />
        <View style={styles.card}>
          {dailyRows.map((row, index) => <View key={row.key} style={[styles.dailyRow, index === dailyRows.length - 1 && styles.noBorder]}>
            <View><Text style={styles.rowDate}>{row.label}</Text><Text style={styles.rowMeta}>{row.invoices} فاتورة</Text></View>
            <Text style={styles.rowAmount}>{formatReportNumber(row.revenue)} ر.ي</Text>
          </View>)}
        </View>

        <SectionTitle title="تفاصيل الإيرادات الشهرية" hint="اضغط على الشهر لعرض فواتيره" />
        <View style={styles.card}>
          {months.length === 0 ? <Text style={styles.empty}>لا توجد فواتير محفوظة</Text> : months.map((row, index) => <TouchableOpacity key={row.key} style={[styles.monthRow, index === months.length - 1 && styles.noBorder]} onPress={() => router.push(`/monthly-revenue/${row.key}`)} activeOpacity={0.75}>
            <View><Text style={styles.monthTitle}>{monthLabel(row.key)}</Text><Text style={styles.rowMeta}>{row.invoices} فاتورة</Text></View>
            <View style={styles.monthRight}><Text style={styles.monthAmount}>{formatReportNumber(row.revenue)} ر.ي</Text><Text style={styles.openText}>عرض التفاصيل ›</Text></View>
          </TouchableOpacity>)}
        </View>

        <TouchableOpacity style={styles.shareButton} onPress={shareReport}><Text style={styles.shareText}>مشاركة تقرير الإيرادات</Text></TouchableOpacity>
        <TouchableOpacity style={styles.refreshButton} onPress={() => void loadReports()}><Text style={styles.refreshText}>تحديث البيانات</Text></TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function Summary({ title, value, count, color }: { title: string; value: number; count: number; color: string }) {
  return <View style={[styles.summaryCard, { borderTopColor: color }]}><Text style={styles.summaryTitle}>{title}</Text><Text style={[styles.summaryAmount, { color }]}>{formatReportNumber(value)} <Text style={styles.currency}>ر.ي</Text></Text><Text style={styles.summaryCount}>{count} فاتورة</Text></View>;
}
function SectionTitle({ title, hint }: { title: string; hint: string }) { return <View style={styles.sectionTitleWrap}><Text style={styles.sectionTitle}>{title}</Text><Text style={styles.sectionHint}>{hint}</Text></View>; }

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.light }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.light },
  header: { backgroundColor: COLORS.primary, padding: 16, flexDirection: 'row-reverse', alignItems: 'center', gap: 12, borderBottomWidth: 4, borderBottomColor: COLORS.accent }, logo: { width: 54, height: 54, borderRadius: 14, backgroundColor: '#fff' }, title: { color: '#fff', fontSize: 22, fontWeight: 'bold', textAlign: 'right' }, subtitle: { color: '#C5D2DE', fontSize: 10, marginTop: 4, textAlign: 'right' },
  content: { padding: 14, paddingBottom: 32 }, summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 22 }, summaryCard: { flex: 1, backgroundColor: '#fff', borderRadius: 14, padding: 13, borderTopWidth: 4, elevation: 2 }, summaryTitle: { color: COLORS.secondary, fontSize: 11, fontWeight: 'bold', textAlign: 'right' }, summaryAmount: { fontSize: 19, fontWeight: '900', textAlign: 'right', marginTop: 8 }, currency: { fontSize: 10 }, summaryCount: { color: COLORS.secondary, fontSize: 10, textAlign: 'right', marginTop: 5 },
  sectionTitleWrap: { marginBottom: 9, marginTop: 4 }, sectionTitle: { color: COLORS.primary, fontSize: 16, fontWeight: 'bold', textAlign: 'right' }, sectionHint: { color: COLORS.secondary, fontSize: 10, textAlign: 'right', marginTop: 3 }, card: { backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 13, marginBottom: 22, elevation: 2 }, dailyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORS.gray }, noBorder: { borderBottomWidth: 0 }, rowDate: { color: COLORS.dark, fontSize: 12, fontWeight: 'bold', textAlign: 'right' }, rowMeta: { color: COLORS.secondary, fontSize: 10, marginTop: 3, textAlign: 'right' }, rowAmount: { color: COLORS.primary, fontSize: 13, fontWeight: '900' }, monthRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.gray }, monthTitle: { color: COLORS.primary, fontSize: 14, fontWeight: 'bold', textAlign: 'right' }, monthRight: { alignItems: 'flex-start' }, monthAmount: { color: COLORS.success, fontSize: 14, fontWeight: '900' }, openText: { color: COLORS.secondary, fontSize: 10, marginTop: 3 }, empty: { color: COLORS.secondary, textAlign: 'center', padding: 18 }, shareButton: { backgroundColor: COLORS.accent, borderRadius: 11, paddingVertical: 13, alignItems: 'center', marginBottom: 10 }, shareText: { color: '#fff', fontSize: 13, fontWeight: 'bold' }, refreshButton: { backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border, borderRadius: 11, paddingVertical: 12, alignItems: 'center' }, refreshText: { color: COLORS.primary, fontSize: 13, fontWeight: 'bold' },
});
