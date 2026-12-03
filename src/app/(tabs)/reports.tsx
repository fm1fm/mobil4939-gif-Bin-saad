import React, { useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Share,
  Image,
} from 'react-native';
import { getInvoices, getCustomers, getEquipments } from '@/utils/database';
import { COLORS, COMPANY_INFO } from '@/constants/company';
import { formatGregorianDate, formatHijriDate } from '@/utils/date-format';

type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'last29';

const getInvoiceDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getPeriodStart = (period: ReportPeriod) => {
  const now = new Date();
  if (period === 'daily') return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (period === 'monthly') return new Date(now.getFullYear(), now.getMonth(), 1);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - (period === 'last29' ? 28 : 6));
  return start;
};

const isInPeriod = (value: string, period: ReportPeriod) => {
  const date = getInvoiceDate(value);
  return !!date && date >= getPeriodStart(period) && date <= new Date();
};

const getInvoiceRevenue = (invoice: { total: number; subtotal: number; dayDiscount: number; cashDiscount: number }) => {
  const subtotal = Number(invoice.subtotal) || 0;
  const discounts = (Number(invoice.dayDiscount) || 0) + (Number(invoice.cashDiscount) || 0);
  const recalculated = Math.max(0, subtotal - discounts);
  return subtotal > 0 ? recalculated : Math.max(0, Number(invoice.total) || 0);
};

const formatReportNumber = (value: number) =>
  Math.round(Number(value) || 0).toLocaleString('en-US', {
    maximumFractionDigits: 0,
  });

export default function ReportsScreen() {
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [periodSummary, setPeriodSummary] = useState({ invoices: 0, revenue: 0, paid: 0, pending: 0, discounts: 0 });
  const [monthlyTotals, setMonthlyTotals] = useState<{ month: string; invoices: number; revenue: number; paid: number; discounts: number }[]>([]);
  const [reports, setReports] = useState({
    totalInvoices: 0,
    totalRevenue: 0,
    totalPaid: 0,
    totalPending: 0,
    totalDiscounts: 0,
    totalCustomers: 0,
    totalEquipments: 0,
    averageInvoiceValue: 0,
    completedInvoices: 0,
    activeInvoices: 0,
  });

  useFocusEffect(
    React.useCallback(() => {
      loadReports();
    }, [])
  );

  React.useEffect(() => {
    loadReports();
  }, [period]);

  const loadReports = async () => {
    setLoading(true);
    try {
      const invoices = await getInvoices();
      const customers = await getCustomers();
      const equipments = await getEquipments();

      const totalPaid = invoices.reduce((sum, inv) => sum + (inv.payments ?? []).reduce((paymentSum, payment) => paymentSum + (Number(payment.amount) || 0), 0), 0);
      const totalPending = invoices.reduce((sum, inv) => sum + (Number(inv.remaining) || 0), 0);
      const totalDiscounts = invoices.reduce((sum, inv) => sum + (Number(inv.dayDiscount) || 0) + (Number(inv.cashDiscount) || 0), 0);
      const totalRevenue = invoices.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0);
      const completedInvoices = invoices.filter(
        inv => inv.status === 'completed'
      ).length;
      const activeInvoices = invoices.filter(
        inv => inv.status === 'active'
      ).length;

      setReports({
        totalInvoices: invoices.length,
        totalRevenue,
        totalPaid,
        totalPending,
        totalDiscounts,
        totalCustomers: customers.length,
        totalEquipments: equipments.length,
        averageInvoiceValue:
          invoices.length > 0 ? totalRevenue / invoices.length : 0,
        completedInvoices,
        activeInvoices,
      });

      const currentPeriodInvoices = invoices.filter(invoice => isInPeriod(invoice.createdAt, period));
      const collectedInPeriod = invoices.reduce((sum, inv) => sum + (inv.payments ?? []).filter(payment => isInPeriod(payment.date, period)).reduce((paymentSum, payment) => paymentSum + (Number(payment.amount) || 0), 0), 0);
      setPeriodSummary({
        invoices: currentPeriodInvoices.length,
        revenue: currentPeriodInvoices.reduce((sum, inv) => sum + (Number(inv.total) || 0), 0),
        paid: collectedInPeriod,
        pending: currentPeriodInvoices.reduce((sum, inv) => sum + (Number(inv.remaining) || 0), 0),
        discounts: currentPeriodInvoices.reduce((sum, inv) => sum + (Number(inv.dayDiscount) || 0) + (Number(inv.cashDiscount) || 0), 0),
      });

      const monthMap = new Map<string, { invoices: number; revenue: number; paid: number; discounts: number }>();
      invoices.forEach(invoice => {
        const date = getInvoiceDate(invoice.createdAt);
        if (!date) return;
        const month = `${date.getFullYear()}-${date.getMonth() + 1}`;
        const current = monthMap.get(month) || { invoices: 0, revenue: 0, paid: 0, discounts: 0 };
        current.invoices += 1;
        current.revenue += Number(invoice.total) || 0;
        current.discounts += (Number(invoice.dayDiscount) || 0) + (Number(invoice.cashDiscount) || 0);
        current.paid += (invoice.payments ?? []).filter(payment => getInvoiceDate(payment.date)?.getFullYear() === date.getFullYear() && getInvoiceDate(payment.date)?.getMonth() === date.getMonth()).reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
        monthMap.set(month, current);
      });
      setMonthlyTotals(
        Array.from(monthMap.entries())
          .map(([month, values]) => ({ month, ...values }))
          .filter(item => {
            const now = new Date();
            return item.month !== `${now.getFullYear()}-${now.getMonth() + 1}`;
          })
          .sort((a, b) => b.month.localeCompare(a.month))
      );
    } catch (error) {
      Alert.alert('خطأ', 'فشل تحميل التقارير');
    } finally {
      setLoading(false);
    }
  };

  const generateReport = () => {
    let content = `
╔════════════════════════════════════════════════════════════╗
║           تقرير شامل - ${COMPANY_INFO.fullName}
╚════════════════════════════════════════════════════════════╝

التاريخ الميلادي: ${formatGregorianDate(new Date())}
التاريخ الهجري: ${formatHijriDate(new Date())} هـ

────────────────────────────────────────────────────────────
                    ملخص الفواتير
────────────────────────────────────────────────────────────

إجمالي الفواتير:         ${reports.totalInvoices}
  ├─ فواتير نشطة:        ${reports.activeInvoices}
  └─ فواتير مكتملة:      ${reports.completedInvoices}

────────────────────────────────────────────────────────────
                    الملخص المالي
────────────────────────────────────────────────────────────

قيمة الفواتير:          ${formatReportNumber(periodSummary.revenue)} ر.ي
التحصيل الفعلي:         ${formatReportNumber(periodSummary.paid)} ر.ي
الخصومات:               ${formatReportNumber(periodSummary.discounts)} ر.ي
المبالغ المدفوعة:        ${formatReportNumber(periodSummary.paid)} ر.ي
المبالغ المتبقية:        ${formatReportNumber(periodSummary.pending)} ر.ي
عدد فواتير الفترة:       ${periodSummary.invoices}

────────────────────────────────────────────────────────────
                    إحصائيات عامة
────────────────────────────────────────────────────────────

عدد العملاء:             ${reports.totalCustomers}
عدد المعدات:             ${reports.totalEquipments}

────────────────────────────────────────────────────────────
                معلومات المؤسسة
────────────────────────────────────────────────────────────

الاسم:                  ${COMPANY_INFO.fullName}
العنوان:                ${COMPANY_INFO.address}
الهاتف:                 ${COMPANY_INFO.phone1} - ${COMPANY_INFO.phone2}
البريد:                 ${COMPANY_INFO.email}

════════════════════════════════════════════════════════════
`;
    return content;
  };

  const handleShareReport = async () => {
    try {
      const content = generateReport();
      await Share.share({
        message: content,
        title: 'تقرير شامل',
      });
    } catch (error) {
      Alert.alert('خطأ', 'فشل مشاركة التقرير');
    }
  };

  const ReportCard = ({
    title,
    value,
    icon,
    color,
    subtitle,
  }: {
    title: string;
    value: string | number;
    icon: string;
    color: string;
    subtitle?: string;
  }) => (
    <View style={[styles.reportCard, { borderLeftColor: color, borderTopColor: color }]}>
      <View style={styles.reportHeader}>
        <Text style={styles.reportIcon}>{icon}</Text>
        <Text style={styles.reportTitle}>{title}</Text>
      </View>
      <Text style={[styles.reportValue, { color }]}>{value}</Text>
      {subtitle && <Text style={styles.reportSubtitle}>{subtitle}</Text>}
    </View>
  );

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image source={require('../../../assets/images/ben-saad-logo.png')} style={styles.logo} resizeMode="contain" />
        <Text style={styles.title}>التقارير</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>تقرير حسب الفترة</Text>
          <View style={styles.periodButtons}>
            {([
              ['daily', 'اليومي'],
              ['weekly', 'الأسبوعي'],
              ['monthly', 'الشهري'],
              ['last29', 'آخر ٢٩ يوم'],
            ] as [ReportPeriod, string][]).map(([value, label]) => (
              <TouchableOpacity
                key={value}
                style={[styles.periodButton, period === value && styles.periodButtonActive]}
                onPress={() => setPeriod(value)}
              >
                <Text style={[styles.periodButtonText, period === value && styles.periodButtonTextActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.periodSummary}>
            <Text style={styles.periodTitle}>
              {period === 'daily' ? 'اليوم' : period === 'weekly' ? 'آخر ٧ أيام' : period === 'monthly' ? 'هذا الشهر' : 'آخر ٢٩ يومًا'}
            </Text>
            <Text style={styles.periodLine}>قيمة الفواتير: {periodSummary.revenue.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
            <Text style={styles.periodLine}>التحصيل الفعلي: {periodSummary.paid.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
            <Text style={styles.periodLine}>الخصومات: {periodSummary.discounts.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
            <Text style={styles.periodLine}>المتبقي: {periodSummary.pending.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
            <Text style={styles.periodLine}>عدد الفواتير: {periodSummary.invoices}</Text>
          </View>
        </View>

        {/* Financial Summary */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>الملخص المالي</Text>

          <View style={styles.cardsRow}>
            <ReportCard
              title="قيمة الفواتير"
              value={`${formatReportNumber(periodSummary.revenue)} ر.ي`}
              icon="💰"
              color={COLORS.success}
            />
            <ReportCard
              title="التحصيل الفعلي"
              value={`${formatReportNumber(periodSummary.paid)} ر.ي`}
              icon="✅"
              color={COLORS.primary}
            />
          </View>

          <View style={styles.cardsRow}>
            <ReportCard
              title="المبالغ المتبقية"
              value={`${formatReportNumber(periodSummary.pending)} ر.ي`}
              icon="⏳"
              color={COLORS.warning}
            />
            <ReportCard
              title="متوسط الفاتورة"
              value={`${formatReportNumber(periodSummary.invoices > 0 ? periodSummary.revenue / periodSummary.invoices : 0)} ر.ي`}
              icon="📊"
              color={COLORS.accent}
            />
          </View>
        </View>

        {/* Invoice Statistics */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>إحصائيات الفواتير</Text>

          <View style={styles.cardsRow}>
            <ReportCard
              title="إجمالي الفواتير"
              value={reports.totalInvoices}
              icon="📋"
              color={COLORS.primary}
            />
            <ReportCard
              title="فواتير نشطة"
              value={reports.activeInvoices}
              icon="🔄"
              color={COLORS.accent}
            />
          </View>

          <View style={styles.cardsRow}>
            <ReportCard
              title="فواتير مكتملة"
              value={reports.completedInvoices}
              icon="✓"
              color={COLORS.success}
            />
            <ReportCard
              title="معدل الإنجاز"
              value={`${
                reports.totalInvoices > 0
                  ? (
                      (reports.completedInvoices / reports.totalInvoices) *
                      100
                    ).toLocaleString('en-US', { maximumFractionDigits: 0 })
                  : 0
              }%`}
              icon="📈"
              color={COLORS.secondary}
            />
          </View>
        </View>

        {/* General Statistics */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>الإحصائيات العامة</Text>

          <View style={styles.cardsRow}>
            <ReportCard
              title="عدد العملاء"
              value={reports.totalCustomers}
              icon="👥"
              color={COLORS.primary}
            />
            <ReportCard
              title="عدد المعدات"
              value={reports.totalEquipments}
              icon="🔧"
              color={COLORS.accent}
            />
          </View>

          <ReportCard
            title="إجمالي الإيرادات العامة (كامل فترة العمل)"
            value={`${formatReportNumber(reports.totalRevenue)} ر.ي`}
            icon="🏦"
            color={COLORS.success}
            subtitle="المدفوع + المتبقي لجميع الفواتير"
          />
        </View>

        {/* Detailed Report */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>التقرير التفصيلي</Text>

          <View style={styles.detailedReport}>
            <View style={styles.reportRow}>
              <Text style={styles.reportLabel}>إجمالي الفواتير:</Text>
              <Text style={styles.reportValue}>
                {reports.totalInvoices} فاتورة
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.reportRow}>
              <Text style={styles.reportLabel}>إجمالي الإيرادات:</Text>
              <Text style={[styles.reportValue, { color: COLORS.success }]}>
                {formatReportNumber(reports.totalRevenue)} ر.ي
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.reportRow}>
              <Text style={styles.reportLabel}>المبالغ المدفوعة:</Text>
              <Text style={[styles.reportValue, { color: COLORS.primary }]}>
                {formatReportNumber(periodSummary.paid)} ر.ي
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.reportRow}>
              <Text style={styles.reportLabel}>المبالغ المتبقية:</Text>
              <Text style={[styles.reportValue, { color: COLORS.danger }]}>
                {formatReportNumber(periodSummary.pending)} ر.ي
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.reportRow}>
              <Text style={styles.reportLabel}>نسبة الدفع:</Text>
              <Text style={[styles.reportValue, { color: COLORS.accent }]}>
                {periodSummary.revenue > 0
                  ? (
                      (periodSummary.paid / periodSummary.revenue) *
                      100
                    ).toFixed(1)
                  : 0}
                %
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>إجمالي الأشهر السابقة</Text>
          <View style={styles.monthsBox}>
            {monthlyTotals.length === 0 ? (
              <Text style={styles.emptyMonths}>لا توجد فواتير محفوظة</Text>
            ) : monthlyTotals.map(item => (
              <View key={item.month} style={styles.monthRow}>
                <View>
                  <Text style={styles.monthName}>{item.month}</Text>
                  <Text style={styles.monthMeta}>{item.invoices} فاتورة</Text>
                </View>
                <View style={styles.monthAmounts}>
                  <Text style={styles.monthRevenue}>{formatReportNumber(item.revenue)} ر.ي</Text>
                  <Text style={styles.monthPaid}>مدفوع: {formatReportNumber(item.paid)} ر.ي</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Actions */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.shareButton}
            onPress={handleShareReport}
          >
            <Text style={styles.shareIcon}>📤</Text>
            <Text style={styles.shareText}>مشاركة التقرير</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.refreshButton}
            onPress={loadReports}
          >
            <Text style={styles.refreshIcon}>🔄</Text>
            <Text style={styles.refreshText}>تحديث البيانات</Text>
          </TouchableOpacity>
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            آخر تحديث: {new Date().toLocaleTimeString('ar-SA')}
          </Text>
        </View>
      </ScrollView>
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
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
  },
  logo: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#000',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 12,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  periodButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  periodButton: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  periodButtonActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  periodButtonText: {
    color: COLORS.secondary,
    fontSize: 12,
    fontWeight: '600',
  },
  periodButtonTextActive: {
    color: '#fff',
  },
  periodSummary: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.success,
    padding: 14,
  },
  periodTitle: {
    color: COLORS.primary,
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  periodLine: {
    color: COLORS.secondary,
    fontSize: 13,
    marginBottom: 5,
  },
  monthsBox: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
  },
  monthRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingVertical: 10,
  },
  monthName: {
    color: COLORS.primary,
    fontSize: 14,
    fontWeight: 'bold',
  },
  monthMeta: {
    color: COLORS.secondary,
    fontSize: 11,
    marginTop: 3,
  },
  monthAmounts: {
    alignItems: 'flex-end',
  },
  monthRevenue: {
    color: COLORS.success,
    fontSize: 13,
    fontWeight: 'bold',
  },
  monthPaid: {
    color: COLORS.secondary,
    fontSize: 11,
    marginTop: 3,
  },
  emptyMonths: {
    color: COLORS.secondary,
    textAlign: 'center',
    paddingVertical: 12,
  },
  reportCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderTopWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  reportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  reportIcon: {
    fontSize: 24,
    marginRight: 8,
  },
  reportTitle: {
    fontSize: 12,
    color: COLORS.secondary,
    fontWeight: '500',
    flex: 1,
  },
  reportValue: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  reportSubtitle: {
    fontSize: 11,
    color: COLORS.secondary,
  },
  detailedReport: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.accent,
  },
  reportRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  reportLabel: {
    fontSize: 13,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 8,
  },
  shareButton: {
    backgroundColor: COLORS.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 12,
  },
  shareIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  shareText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  refreshButton: {
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  refreshIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  refreshText: {
    color: COLORS.primary,
    fontWeight: '600',
    fontSize: 14,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  footerText: {
    fontSize: 12,
    color: COLORS.secondary,
  },
});
