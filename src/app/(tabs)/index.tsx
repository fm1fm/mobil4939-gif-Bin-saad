import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { getCustomers, getEquipments, getInvoices, Invoice } from '@/utils/database';
import { COLORS, COMPANY_INFO } from '@/constants/company';

const money = (value: number) => `${value.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`;

export default function HomeScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [stats, setStats] = useState({ invoices: 0, customers: 0, equipments: 0, revenue: 0, paid: 0, remaining: 0, openPieces: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [allInvoices, customers, equipments] = await Promise.all([getInvoices(), getCustomers(), getEquipments()]);
      const openPieces = allInvoices.reduce((sum, invoice) => sum + invoice.items.reduce((itemSum, item) => itemSum + Math.max(0, item.pieces - (item.returnedPieces ?? item.pieces)), 0), 0);
      setInvoices(allInvoices.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      setStats({ invoices: allInvoices.length, customers: customers.length, equipments: equipments.length, revenue: allInvoices.reduce((s, i) => s + i.total, 0), paid: allInvoices.reduce((s, i) => s + i.paid, 0), remaining: allInvoices.reduce((s, i) => s + i.remaining, 0), openPieces });
    } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const quick = [
    { title: 'فاتورة جديدة', icon: '＋', color: COLORS.accent, onPress: () => router.push('/create-invoice') },
    { title: 'العملاء', icon: '👥', color: COLORS.primary, onPress: () => router.push('/(tabs)/customers') },
    { title: 'المعدات', icon: '🔧', color: COLORS.secondary, onPress: () => router.push('/(tabs)/equipment') },
    { title: 'التقارير', icon: '▥', color: COLORS.success, onPress: () => router.push('/(tabs)/reports') },
    { title: 'الإعدادات', icon: '⚙️', color: COLORS.primary, onPress: () => router.push('/(tabs)/settings') },
  ];

  return <View style={styles.container}>
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.brandHeader}>
        <View style={styles.brandText}><Text style={styles.companyName}>{COMPANY_INFO.name}</Text><Text style={styles.subtitle}>إدارة التأجير والفواتير بسهولة</Text><Text style={styles.today}>لوحة التحكم اليومية</Text></View>
        <Image source={require('../../../assets/images/ben-saad-logo.png')} style={styles.logo} resizeMode="contain" />
      </View>
      <TouchableOpacity style={styles.primaryAction} onPress={() => router.push('/create-invoice')}><View><Text style={styles.primaryTitle}>إنشاء فاتورة جديدة</Text><Text style={styles.primarySubtitle}>سجّل التأجير واحسب الإجمالي تلقائياً</Text></View><Text style={styles.primaryIcon}>＋</Text></TouchableOpacity>
      {loading ? <View style={styles.loading}><ActivityIndicator size="large" color={COLORS.primary} /></View> : <>
        <View style={styles.statsGrid}>
          <Stat title="الإيرادات العامة" value={money(stats.revenue)} color={COLORS.primary} icon="◉" />
          <Stat title="الفواتير" value={stats.invoices} color={COLORS.accent} icon="▤" onPress={() => router.push('/(tabs)/invoices')} />
          <Stat title="المدفوع" value={money(stats.paid)} color={COLORS.success} icon="✓" />
          <Stat title="المتبقي" value={money(stats.remaining)} color={COLORS.danger} icon="!" />
        </View>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>الوصول السريع</Text><Text style={styles.sectionHint}>أهم الأدوات</Text></View>
        <View style={styles.quickGrid}>{quick.map(item => <TouchableOpacity key={item.title} style={styles.quickCard} onPress={item.onPress}><Text style={[styles.quickIcon, { color: item.color }]}>{item.icon}</Text><Text style={styles.quickTitle}>{item.title}</Text></TouchableOpacity>)}</View>
        <View style={styles.alertCard}><View style={styles.alertIcon}><Text>!</Text></View><View style={styles.alertBody}><Text style={styles.alertTitle}>تنبيهات التشغيل</Text><Text style={styles.alertText}>{stats.remaining > 0 ? `مبالغ متبقية: ${money(stats.remaining)}` : 'لا توجد مبالغ متبقية'}{stats.openPieces > 0 ? ` · معدات غير مسلّمة: ${stats.openPieces} قطعة` : ''}</Text></View></View>
        <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>آخر الفواتير</Text><TouchableOpacity onPress={() => router.push('/(tabs)/invoices')}><Text style={styles.more}>عرض الكل</Text></TouchableOpacity></View>
        {invoices.slice(0, 3).map(invoice => <TouchableOpacity key={invoice.id} style={styles.recentCard} onPress={() => router.push(`/invoice-details/${invoice.id}`)}><View style={[styles.statusDot, { backgroundColor: invoice.remaining > 0 ? COLORS.accent : COLORS.success }]} /><View style={styles.recentMain}><Text style={styles.recentName} numberOfLines={1}>{invoice.customerName}</Text><Text style={styles.recentMeta}>{invoice.items.map(item => `${item.equipmentName} × ${item.pieces}`).join(' · ')}</Text></View><Text style={styles.recentAmount}>{money(invoice.total)}</Text></TouchableOpacity>)}
      </>}
      <View style={styles.footer}><Text style={styles.footerTitle}>{COMPANY_INFO.fullName}</Text><Text style={styles.footerText}>{COMPANY_INFO.address}</Text></View>
    </ScrollView>
  </View>;
}

function Stat({ title, value, color, icon, onPress }: { title: string; value: string | number; color: string; icon: string; onPress?: () => void }) {
  return <TouchableOpacity style={[styles.statCard, { borderTopColor: color }]} onPress={onPress}><View style={[styles.statIcon, { backgroundColor: `${color}18` }]}><Text style={{ color, fontWeight: 'bold' }}>{icon}</Text></View><Text style={styles.statTitle}>{title}</Text><Text style={[styles.statValue, { color }]} numberOfLines={1}>{value}</Text></TouchableOpacity>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.light }, content: { padding: 14, paddingBottom: 30 },
  brandHeader: { backgroundColor: '#fff', borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 3, borderBottomColor: COLORS.accent, marginBottom: 12 },
  brandText: { flex: 1 }, companyName: { color: COLORS.primary, fontSize: 25, fontWeight: 'bold', textAlign: 'right' }, subtitle: { color: COLORS.secondary, fontSize: 12, textAlign: 'right', marginTop: 2 }, today: { color: COLORS.accent, fontSize: 11, textAlign: 'right', marginTop: 6, fontWeight: '600' }, logo: { width: 82, height: 82, marginLeft: 10 },
  primaryAction: { backgroundColor: COLORS.primary, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }, primaryTitle: { color: '#fff', fontSize: 17, fontWeight: 'bold', textAlign: 'right' }, primarySubtitle: { color: '#DCE8F5', fontSize: 11, marginTop: 4, textAlign: 'right' }, primaryIcon: { color: '#fff', fontSize: 34, fontWeight: '200' },
  loading: { height: 180, justifyContent: 'center', alignItems: 'center' }, statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 16 }, statCard: { width: '48.5%', backgroundColor: '#fff', borderRadius: 12, padding: 11, borderTopWidth: 3, minHeight: 102, elevation: 2 }, statIcon: { width: 27, height: 27, borderRadius: 9, alignItems: 'center', justifyContent: 'center', marginBottom: 7 }, statTitle: { color: COLORS.secondary, fontSize: 11, textAlign: 'right' }, statValue: { fontSize: 15, fontWeight: 'bold', textAlign: 'right', marginTop: 5 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, marginTop: 3 }, sectionTitle: { color: COLORS.primary, fontSize: 16, fontWeight: 'bold' }, sectionHint: { color: COLORS.secondary, fontSize: 11 }, more: { color: COLORS.accent, fontSize: 12, fontWeight: 'bold' }, quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 15 }, quickCard: { width: '48.5%', backgroundColor: '#fff', borderRadius: 12, padding: 13, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border }, quickIcon: { fontSize: 25, marginBottom: 6 }, quickTitle: { color: COLORS.dark, fontSize: 13, fontWeight: '600' },
  alertCard: { backgroundColor: '#FFF8E8', borderRadius: 12, borderRightWidth: 3, borderRightColor: COLORS.warning, padding: 12, flexDirection: 'row-reverse', alignItems: 'center', marginBottom: 16 }, alertIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#FBE1A7', alignItems: 'center', justifyContent: 'center', marginLeft: 9 }, alertBody: { flex: 1 }, alertTitle: { color: COLORS.dark, fontWeight: 'bold', textAlign: 'right' }, alertText: { color: COLORS.secondary, fontSize: 11, textAlign: 'right', marginTop: 3 },
  recentCard: { backgroundColor: '#fff', borderRadius: 11, padding: 11, marginBottom: 7, flexDirection: 'row', alignItems: 'center', elevation: 1 }, statusDot: { width: 9, height: 9, borderRadius: 5, marginRight: 9 }, recentMain: { flex: 1 }, recentName: { color: COLORS.dark, fontWeight: 'bold', fontSize: 13, textAlign: 'right' }, recentMeta: { color: COLORS.secondary, fontSize: 10, marginTop: 3, textAlign: 'right' }, recentAmount: { color: COLORS.primary, fontSize: 12, fontWeight: 'bold', marginLeft: 7 }, footer: { alignItems: 'center', paddingVertical: 22 }, footerTitle: { color: COLORS.primary, fontWeight: 'bold', fontSize: 13 }, footerText: { color: COLORS.secondary, fontSize: 10, marginTop: 4 },
});
