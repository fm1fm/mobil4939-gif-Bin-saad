import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View, Alert } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { getInvoices, Invoice } from '@/utils/database';
import { COLORS, COMPANY_INFO } from '@/constants/company';
import { formatGregorianDate } from '@/utils/date-format';
import { formatReportNumber } from '@/utils/reporting';
import { getInvoiceReportDate, invoiceNet, monthKey } from '@/utils/reporting';
import DateTimePicker from 'react-native-date-picker';

const MONTH_NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

type MonthRow = { key: string; month: string; number: number; invoices: number; revenue: number };
type DayRow = { key: string; label: string; invoices: number; revenue: number };
type WeekRow = { label: string; revenue: number };

const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const monthKeyFor = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, '0')}`;
const reportDate = (invoice: Invoice) => getInvoiceReportDate(invoice);

export default function ReportsScreen() {
  const router = useRouter();
  const today = new Date();
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [selectedYear, setSelectedYear] = useState(today.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(today.getMonth());
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [showLastSevenDays, setShowLastSevenDays] = useState(false);
  const [dailyDate, setDailyDate] = useState(today);
  const [showDailyDatePicker, setShowDailyDatePicker] = useState(false);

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

  const selectedKey = monthKeyFor(selectedYear, selectedMonth);
  const selectedInvoices = useMemo(() => invoices.filter(invoice => {
    const date = reportDate(invoice);
    return date ? monthKey(date) === selectedKey : false;
  }), [invoices, selectedKey]);
  const selectedRevenue = selectedInvoices.reduce((sum, invoice) => sum + invoiceNet(invoice), 0);
  const selectedPaid = selectedInvoices.reduce((sum, invoice) => sum + Math.max(0, invoice.paid), 0);
  const selectedRemaining = selectedInvoices.reduce((sum, invoice) => sum + Math.max(0, invoice.remaining), 0);

  const months = useMemo<MonthRow[]>(() => Array.from({ length: 12 }, (_, index) => {
    const key = monthKeyFor(selectedYear, index);
    const matches = invoices.filter(invoice => {
      const date = reportDate(invoice);
      return date ? monthKey(date) === key : false;
    });
    return {
      key,
      month: MONTH_NAMES[index],
      number: index + 1,
      invoices: matches.length,
      revenue: matches.reduce((sum, invoice) => sum + invoiceNet(invoice), 0),
    };
  }), [invoices, selectedYear]);

  const weeklyRows = useMemo<WeekRow[]>(() => {
    const weeks = [0, 0, 0, 0];
    selectedInvoices.forEach(invoice => {
      const date = reportDate(invoice);
      if (!date) return;
      weeks[Math.min(3, Math.floor((date.getDate() - 1) / 7))] += invoiceNet(invoice);
    });
    return weeks.map((revenue, index) => ({ label: `الأسبوع ${index + 1}`, revenue }));
  }, [selectedInvoices]);

  const dailyRows = useMemo<DayRow[]>(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (6 - index));
    const key = dateKey(date);
    const matches = invoices.filter(invoice => {
      const report = reportDate(invoice);
      return report ? dateKey(report) === key : false;
    });
    return { key, label: formatGregorianDate(date.toISOString()), invoices: matches.length, revenue: matches.reduce((sum, invoice) => sum + invoiceNet(invoice), 0) };
  }), [invoices]);

  const dailySummary = useMemo(() => {
    const selectedDailyKey = dateKey(dailyDate);
    const matches = invoices.filter(invoice => {
      const date = reportDate(invoice);
      return date ? dateKey(date) === selectedDailyKey : false;
    });
    return {
      invoices: matches.length,
      revenue: matches.reduce((sum, invoice) => sum + invoiceNet(invoice), 0),
      paid: matches.reduce((sum, invoice) => sum + Math.max(0, invoice.paid), 0),
      remaining: matches.reduce((sum, invoice) => sum + Math.max(0, invoice.remaining), 0),
    };
  }, [dailyDate, invoices]);

  const maxWeeklyRevenue = Math.max(...weeklyRows.map(row => row.revenue), 1);

  const moveMonth = (delta: number) => {
    const next = new Date(selectedYear, selectedMonth + delta, 1);
    setSelectedYear(next.getFullYear());
    setSelectedMonth(next.getMonth());
  };

  const shareReport = async () => {
    const content = [
      `تقرير ${MONTH_NAMES[selectedMonth]} ${selectedYear} - ${COMPANY_INFO.fullName}`,
      `عدد الفواتير: ${formatReportNumber(selectedInvoices.length)}`,
      `إجمالي الإيرادات: ${formatReportNumber(selectedRevenue)} ر.ي`,
      `المحصل: ${formatReportNumber(selectedPaid)} ر.ي`,
      `المتبقي: ${formatReportNumber(selectedRemaining)} ر.ي`,
      '',
      ...months.filter(row => row.invoices > 0).map(row => `${row.number}. ${row.month}: ${formatReportNumber(row.revenue)} ر.ي - ${formatReportNumber(row.invoices)} فاتورة`),
    ].join('\n');
    try { await Share.share({ message: content, title: 'تقرير الإيرادات' }); } catch { Alert.alert('خطأ', 'فشل مشاركة التقرير'); }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color={COLORS.accent} /></View>;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.menuIcon}>☰</Text>
        <View style={styles.headerCenter}><Text style={styles.headerTitle}>بن سعد لإدارة التأجير</Text><Text style={styles.headerSubtitle}>تقارير الإيرادات</Text></View>
        <Image source={require('../../../assets/images/ben-saad-logo.png')} style={styles.logo} resizeMode="contain" />
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.yellowBanner}><Text style={styles.bannerIcon}>▦</Text><Text style={styles.bannerTitle}>التقرير الشهري</Text></View>

        <View style={styles.monthSelector}>
          <TouchableOpacity style={styles.arrowButton} onPress={() => moveMonth(-1)} accessibilityLabel="الشهر السابق"><Text style={styles.arrowText}>‹</Text></TouchableOpacity>
          <TouchableOpacity style={styles.selectorBox} onPress={() => setShowMonthPicker(true)} accessibilityLabel="اختيار الشهر"><Text style={styles.selectorCaption}>الشهر المحدد</Text><Text style={styles.selectorText}>{MONTH_NAMES[selectedMonth]}</Text><Text style={styles.chevron}>⌄</Text></TouchableOpacity>
          <TouchableOpacity style={styles.arrowButton} onPress={() => moveMonth(1)} accessibilityLabel="الشهر التالي"><Text style={styles.arrowText}>›</Text></TouchableOpacity>
        </View>

        <Modal visible={showMonthPicker} transparent animationType="fade" onRequestClose={() => setShowMonthPicker(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.monthModal}>
              <View style={styles.monthModalHeader}><Text style={styles.monthModalTitle}>اختر الشهر</Text><TouchableOpacity onPress={() => setShowMonthPicker(false)}><Text style={styles.modalClose}>×</Text></TouchableOpacity></View>
              <View style={styles.monthGrid}>{MONTH_NAMES.map((month, index) => <TouchableOpacity key={month} style={[styles.monthOption, index === selectedMonth && styles.monthOptionSelected]} onPress={() => { setSelectedMonth(index); setShowMonthPicker(false); }}><Text style={[styles.monthOptionText, index === selectedMonth && styles.monthOptionTextSelected]}>{month}</Text></TouchableOpacity>)}</View>
            </View>
          </View>
        </Modal>

        <View style={styles.summaryRow}>
          <SummaryCard title="المحصل" value={selectedPaid} icon="✓" dark />
          <SummaryCard title="إجمالي الإيرادات" subtitle="(بعد الخصومات)" value={selectedRevenue} icon="▤" yellow />
          <SummaryCard title="عدد الفواتير" value={selectedInvoices.length} icon="▤" dark isCount />
        </View>
        <View style={styles.remainingCard}><Text style={styles.remainingIcon}>◷</Text><Text style={styles.remainingLabel}>المتبقي</Text><Text style={styles.remainingValue}>{formatReportNumber(selectedRemaining)} <Text style={styles.remainingCurrency}>ريال</Text></Text></View>

        <View style={styles.sectionHeader}><Text style={styles.sectionHeaderText}>إيرادات الشهر</Text></View>
        <View style={styles.chartCard}>
          <View style={styles.chartArea}>
            <View style={styles.yAxis}><Text>150k</Text><Text>100k</Text><Text>50k</Text><Text>0</Text></View>
            <View style={styles.barArea}>
              <View style={styles.gridLine} /><View style={styles.gridLine} /><View style={styles.gridLine} /><View style={styles.gridLine} />
              <View style={styles.barsRow}>{weeklyRows.map(row => <View key={row.label} style={styles.barColumn}><Text style={styles.barValue}>{row.revenue > 0 ? `${Math.round(row.revenue / 1000)}k` : '0'}</Text><View style={[styles.bar, { height: Math.max(5, (row.revenue / maxWeeklyRevenue) * 128) }]} /><Text style={styles.barLabel}>{row.label}</Text></View>)}</View>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}><Text style={styles.sectionHeaderText}>تقرير الشهور السابقة</Text><Text style={styles.sectionHeaderIcon}>▥</Text></View>
        <View style={styles.tableCard}>
          <View style={styles.tableHeader}><Text style={styles.colNumber}>#</Text><Text style={styles.colMonth}>الشهر</Text><Text style={styles.colInvoices}>عدد الفواتير</Text><Text style={styles.colRevenue}>إجمالي الإيرادات</Text></View>
          {months.map((row, index) => <TouchableOpacity key={row.key} style={[styles.tableRow, index === months.length - 1 && styles.noBorder]} onPress={() => router.push(`/monthly-revenue/${row.key}`)} activeOpacity={0.7}><Text style={styles.colNumber}>{row.number}</Text><Text style={styles.colMonth}>{row.month}</Text><Text style={styles.colInvoices}>{formatReportNumber(row.invoices)}</Text><Text style={styles.colRevenue}>{formatReportNumber(row.revenue)} ريال</Text></TouchableOpacity>)}
        </View>

        <View style={styles.sectionHeader}><Text style={styles.sectionHeaderText}>التقرير اليومي</Text></View>
        <View style={styles.todayDailyCard}>
          <View style={styles.dailyTitleRow}><Text style={styles.todayDailyTitle}>ملخص اليوم — {formatGregorianDate(dailyDate.toISOString())}</Text><TouchableOpacity style={styles.dailyDateButton} onPress={() => setShowDailyDatePicker(true)}><Text style={styles.dailyDateButtonText}>اختيار يوم</Text></TouchableOpacity></View>
          <View style={styles.todayDailyGrid}>
            <View style={styles.todayDailyItem}><Text style={styles.todayDailyLabel}>الفواتير</Text><Text style={styles.todayDailyValue}>{formatReportNumber(dailySummary.invoices)}</Text></View>
            <View style={styles.todayDailyItem}><Text style={styles.todayDailyLabel}>الإيرادات</Text><Text style={styles.todayDailyValue}>{formatReportNumber(dailySummary.revenue)} ر.ي</Text></View>
            <View style={styles.todayDailyItem}><Text style={styles.todayDailyLabel}>المحصل</Text><Text style={[styles.todayDailyValue, { color: '#2F8A5B' }]}>{formatReportNumber(dailySummary.paid)} ر.ي</Text></View>
            <View style={styles.todayDailyItem}><Text style={styles.todayDailyLabel}>المتبقي</Text><Text style={[styles.todayDailyValue, { color: '#C73129' }]}>{formatReportNumber(dailySummary.remaining)} ر.ي</Text></View>
          </View>
        </View>
        <DateTimePicker modal mode="date" open={showDailyDatePicker} date={dailyDate} onConfirm={date => { setShowDailyDatePicker(false); setDailyDate(date); }} onCancel={() => setShowDailyDatePicker(false)} />
        <TouchableOpacity style={styles.sectionHeader} onPress={() => setShowLastSevenDays(value => !value)} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="تفاصيل آخر 7 أيام">
          <Text style={styles.sectionHeaderText}>تفاصيل آخر 7 أيام</Text><Text style={styles.collapseIcon}>{showLastSevenDays ? '⌃' : '⌄'}</Text>
        </TouchableOpacity>
        {showLastSevenDays && <View style={styles.dailyCard}>{dailyRows.map((row, index) => <View key={row.key} style={[styles.dailyRow, index === dailyRows.length - 1 && styles.noBorder]}><View><Text style={styles.dailyDate}>{row.label}</Text><Text style={styles.dailyCount}>{formatReportNumber(row.invoices)} فاتورة</Text></View><Text style={styles.dailyAmount}>{formatReportNumber(row.revenue)} ر.ي</Text></View>)}</View>}

        <TouchableOpacity style={styles.shareButton} onPress={shareReport}><Text style={styles.shareText}>مشاركة التقرير</Text></TouchableOpacity>
        <TouchableOpacity style={styles.refreshButton} onPress={() => void loadReports()}><Text style={styles.refreshText}>تحديث البيانات</Text></TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function SummaryCard({ title, subtitle, value, icon, dark, yellow, isCount }: { title: string; subtitle?: string; value: number; icon: string; dark?: boolean; yellow?: boolean; isCount?: boolean }) {
  return <View style={[styles.summaryCard, dark && styles.summaryDark, yellow && styles.summaryYellow]}><Text style={[styles.summaryIcon, yellow && styles.summaryIconDark]}>{icon}</Text><Text style={[styles.summaryTitle, yellow && styles.summaryTitleDark]}>{title}</Text>{subtitle && <Text style={styles.summarySubtitle}>{subtitle}</Text>}<Text style={[styles.summaryValue, yellow && styles.summaryValueDark]}>{isCount ? formatReportNumber(value) : formatReportNumber(value)}{!isCount && <Text style={styles.summaryCurrency}> ريال</Text>}</Text></View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F5F7' }, center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F4F5F7' },
  header: { height: 88, backgroundColor: '#111C27', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, borderBottomWidth: 3, borderBottomColor: '#FFC21A' }, menuIcon: { color: '#fff', fontSize: 34, fontWeight: '300' }, headerCenter: { alignItems: 'center', flex: 1 }, headerTitle: { color: '#fff', fontSize: 20, fontWeight: '900' }, headerSubtitle: { color: '#C8D2DC', fontSize: 10, marginTop: 3 }, logo: { width: 60, height: 60, backgroundColor: '#fff', borderRadius: 10 },
  content: { padding: 10, paddingBottom: 34 }, yellowBanner: { backgroundColor: '#FFC21A', borderRadius: 10, minHeight: 58, alignItems: 'center', justifyContent: 'center', flexDirection: 'row-reverse', gap: 10, marginBottom: 9 }, bannerTitle: { color: '#101820', fontSize: 23, fontWeight: '900' }, bannerIcon: { color: '#101820', fontSize: 26, fontWeight: '900' },
  monthSelector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }, arrowButton: { backgroundColor: '#E7EBF1', borderRadius: 9, width: 47, height: 52, alignItems: 'center', justifyContent: 'center' }, arrowText: { color: '#111C27', fontSize: 31, lineHeight: 34 }, selectorBox: { flex: 1, height: 52, borderWidth: 1, borderColor: '#CBD2DA', backgroundColor: '#fff', borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, elevation: 1 }, selectorCaption: { color: '#60758A', fontSize: 10, fontWeight: '700' }, selectorText: { color: '#172432', fontSize: 18, fontWeight: '900' }, chevron: { color: '#E59E00', fontSize: 22, fontWeight: 'bold' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(8, 18, 28, 0.55)', justifyContent: 'center', padding: 22 }, monthModal: { backgroundColor: '#fff', borderRadius: 16, padding: 16, elevation: 8 }, monthModalHeader: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#E5E9ED', paddingBottom: 12, marginBottom: 14 }, monthModalTitle: { color: '#172432', fontSize: 19, fontWeight: '900' }, modalClose: { color: '#60758A', fontSize: 30, lineHeight: 30 }, monthGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }, monthOption: { width: '31.8%', minHeight: 45, borderRadius: 9, backgroundColor: '#F2F5F8', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#E1E6EB' }, monthOptionSelected: { backgroundColor: '#FFC21A', borderColor: '#E5A72E' }, monthOptionText: { color: '#172432', fontSize: 13, fontWeight: '700' }, monthOptionTextSelected: { color: '#101820', fontWeight: '900' },
  summaryRow: { flexDirection: 'row-reverse', gap: 7, marginBottom: 9 }, summaryCard: { flex: 1, minHeight: 143, borderRadius: 12, padding: 9, alignItems: 'center', justifyContent: 'center', elevation: 2 }, summaryDark: { backgroundColor: '#1C2A38' }, summaryYellow: { backgroundColor: '#FFC21A' }, summaryIcon: { color: '#FFC21A', fontSize: 27, fontWeight: '900', marginBottom: 3 }, summaryIconDark: { color: '#172432' }, summaryTitle: { color: '#fff', fontSize: 15, fontWeight: '800', textAlign: 'center' }, summaryTitleDark: { color: '#172432' }, summarySubtitle: { color: '#172432', fontSize: 10, fontWeight: '700', textAlign: 'center' }, summaryValue: { color: '#fff', fontSize: 22, fontWeight: '900', marginTop: 7, textAlign: 'center' }, summaryValueDark: { color: '#172432' }, summaryCurrency: { fontSize: 11 },
  remainingCard: { backgroundColor: '#E7EBF2', borderRadius: 10, minHeight: 55, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 9, marginBottom: 10 }, remainingIcon: { color: '#172432', fontSize: 26 }, remainingLabel: { color: '#172432', fontSize: 17, fontWeight: '900' }, remainingValue: { color: '#C73129', fontSize: 20, fontWeight: '900' }, remainingCurrency: { fontSize: 11 },
  sectionHeader: { backgroundColor: '#111C27', minHeight: 39, borderRadius: 7, marginTop: 2, marginBottom: 6, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8 }, sectionHeaderText: { color: '#fff', fontSize: 17, fontWeight: '900' }, sectionHeaderIcon: { color: '#FFC21A', fontSize: 21 }, collapseIcon: { color: '#FFC21A', fontSize: 24, fontWeight: '900', lineHeight: 24 },
  chartCard: { backgroundColor: '#fff', borderRadius: 10, padding: 10, marginBottom: 10, elevation: 1 }, chartArea: { height: 188, flexDirection: 'row' }, yAxis: { width: 37, justifyContent: 'space-between', paddingVertical: 3 }, yAxisText: { color: '#1B2733', fontSize: 10 }, barArea: { flex: 1, position: 'relative', justifyContent: 'flex-end' }, gridLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#E2E6EA' }, barsRow: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around', paddingTop: 7, paddingBottom: 2 }, barColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }, bar: { width: '48%', minWidth: 24, backgroundColor: '#FFC21A' }, barValue: { color: '#172432', fontSize: 11, fontWeight: '900', marginBottom: 3 }, barLabel: { color: '#172432', fontSize: 10, marginTop: 5 },
  yearSelector: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 9, marginBottom: 7 }, yearLabel: { color: '#172432', fontSize: 14, fontWeight: '800' }, yearBox: { width: 150, height: 38, borderWidth: 1, borderColor: '#CBD2DA', backgroundColor: '#fff', borderRadius: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }, yearNext: { backgroundColor: '#E7EBF1', borderRadius: 7, height: 38, width: 38, alignItems: 'center', justifyContent: 'center' },
  tableCard: { backgroundColor: '#fff', borderRadius: 9, overflow: 'hidden', marginBottom: 10, borderWidth: 1, borderColor: '#CBD2DA' }, tableRow: { minHeight: 36, flexDirection: 'row-reverse', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#D5D9DE', paddingHorizontal: 5 }, colNumber: { width: 28, color: '#172432', textAlign: 'center', fontSize: 11, fontWeight: '800' }, colMonth: { flex: 1, color: '#172432', textAlign: 'center', fontSize: 12, fontWeight: '700' }, colInvoices: { flex: 1.15, color: '#172432', textAlign: 'center', fontSize: 11 }, colRevenue: { flex: 1.55, color: '#172432', textAlign: 'center', fontSize: 11, fontWeight: '800' }, tableHeaderText: { color: '#fff' }, tableHeader: { backgroundColor: '#172432', minHeight: 38, flexDirection: 'row-reverse', alignItems: 'center', paddingHorizontal: 5 }, noBorder: { borderBottomWidth: 0 },
  annualChartCard: { backgroundColor: '#fff', borderRadius: 10, padding: 12, marginBottom: 10 }, annualBars: { height: 155, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#AEB8C1', paddingHorizontal: 3 }, annualColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }, annualBar: { width: '60%', backgroundColor: '#FFC21A', minHeight: 3 }, annualLabel: { color: '#172432', fontSize: 8, marginTop: 4, transform: [{ rotate: '-35deg' }] },
  todayDailyCard: { backgroundColor: '#fff', borderRadius: 10, padding: 10, marginBottom: 8, borderWidth: 1, borderColor: '#D8E1E8' }, dailyTitleRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }, todayDailyTitle: { color: '#172432', fontSize: 13, fontWeight: '900', textAlign: 'right' }, dailyDateButton: { backgroundColor: '#E7EBF1', borderRadius: 7, paddingHorizontal: 9, paddingVertical: 6 }, dailyDateButtonText: { color: '#172432', fontSize: 10, fontWeight: '800' }, todayDailyGrid: { flexDirection: 'row-reverse', gap: 6 }, todayDailyItem: { flex: 1, backgroundColor: '#F3F6F8', borderRadius: 8, paddingVertical: 8, alignItems: 'center' }, todayDailyLabel: { color: '#60758A', fontSize: 9, fontWeight: '700' }, todayDailyValue: { color: '#159BC2', fontSize: 11, fontWeight: '900', marginTop: 4, textAlign: 'center' }, dailyCard: { backgroundColor: '#fff', borderRadius: 10, paddingHorizontal: 10, marginBottom: 10 }, dailyRow: { minHeight: 49, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#E1E5E9' }, dailyDate: { color: '#172432', fontSize: 11, fontWeight: '800', textAlign: 'right' }, dailyCount: { color: '#60758A', fontSize: 10, marginTop: 2, textAlign: 'right' }, dailyAmount: { color: '#159BC2', fontSize: 13, fontWeight: '900' }, shareButton: { backgroundColor: '#1C2A38', borderRadius: 9, paddingVertical: 13, alignItems: 'center', marginTop: 4, marginBottom: 8 }, shareText: { color: '#FFC21A', fontSize: 14, fontWeight: '900' }, refreshButton: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#CBD2DA', borderRadius: 9, paddingVertical: 12, alignItems: 'center' }, refreshText: { color: '#172432', fontSize: 13, fontWeight: '800' },
});
