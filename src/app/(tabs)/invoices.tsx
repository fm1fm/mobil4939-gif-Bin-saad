import React, { useState } from 'react';
import { useFocusEffect } from 'expo-router';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Image,
  TextInput,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Invoice, getInvoices, deleteInvoice } from '@/utils/database';
import { COLORS } from '@/constants/company';
import InvoiceCard from '@/components/InvoiceCard';
import { shareViaWhatsApp } from '@/utils/android-services';

const dateSearchTokens = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return [];
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return [
    `${year}${month}${day}`,
    `${day}${month}${year}`,
    `${year}${Number(month)}${Number(day)}`,
    `${Number(day)}${Number(month)}${year}`,
  ];
};

export default function InvoicesScreen() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'active' | 'completed'>('active');
  const [searchText, setSearchText] = useState('');

  useFocusEffect(
    React.useCallback(() => {
      loadInvoices();
    }, [])
  );

  const loadInvoices = async () => {
    setLoading(true);
    try {
      const data = await getInvoices();
      setInvoices(data.sort((a, b) => new Date(b.endDate).getTime() - new Date(a.endDate).getTime()));
    } catch (error) {
      Alert.alert('خطأ', 'فشل تحميل الفواتير');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = (id: string, customerName: string) => {
    Alert.alert(
      'تأكيد الحذف',
      `هل تريد حذف فاتورة ${customerName}؟`,
      [
        { text: 'إلغاء', onPress: () => {}, style: 'cancel' },
        {
          text: 'حذف',
          onPress: async () => {
            try {
              await deleteInvoice(id);
              loadInvoices();
              Alert.alert('نجح', 'تم حذف الفاتورة بنجاح');
            } catch (error) {
              Alert.alert('خطأ', 'فشل حذف الفاتورة');
            }
          },
          style: 'destructive',
        },
      ]
    );
  };

  const activeCount = invoices.filter(inv => inv.status === 'active').length;
  const completedCount = invoices.filter(inv => inv.status === 'completed').length;

  const filteredInvoices = invoices.filter(inv => {
    if (inv.status !== filter) return false;
    const query = searchText.trim().toLowerCase();
    if (!query) return true;
    const normalizedQuery = query.replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/[٬,\s]/g, '');
    const searchable = [
      inv.customerName,
      inv.customerPhone,
      String(inv.total),
      String(inv.paid),
      String(inv.remaining),
      inv.total.toLocaleString('en-US'),
    ].join(' ').toLowerCase().replace(/[٬,\s]/g, '');
    const dateSearchable = [inv.startDate, inv.endDate, inv.createdAt]
      .flatMap(dateSearchTokens)
      .join('');
    const normalizedDateQuery = normalizedQuery.replace(/[-/\.]/g, '');
    return searchable.includes(normalizedQuery)
      || inv.customerName.toLowerCase().includes(query)
      || dateSearchable.includes(normalizedDateQuery);
  });

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image source={require('../../../assets/images/ben-saad-logo.png')} style={{ width: 56, height: 56, marginLeft: 8 }} resizeMode="contain" />
        <Text style={styles.title}>الفواتير</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => router.push('/create-invoice')}
        >
          <Text style={styles.addBtnText}>+ فاتورة جديدة</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterContainer}>
        {(['active', 'completed'] as const).map(f => (
          <TouchableOpacity
            key={f}
            style={[
              styles.filterBtn,
              filter === f && styles.filterBtnActive,
            ]}
            onPress={() => setFilter(f)}
          >
            <Text
              style={[
                styles.filterText,
                filter === f && styles.filterTextActive,
              ]}
            >
              {f === 'active' ? 'نشطة' : 'مكتملة'} ({f === 'active' ? activeCount : completedCount})
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.searchContainer}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          placeholder="ابحث بالعميل أو المبلغ أو التاريخ..."
          placeholderTextColor={COLORS.secondary}
          style={styles.searchInput}
          keyboardType="default"
          returnKeyType="search"
        />
        {searchText.length > 0 && (
          <TouchableOpacity onPress={() => setSearchText('')} style={styles.clearSearch}>
            <Text style={styles.clearSearchText}>×</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : filteredInvoices.length === 0 ? (
        <View style={styles.centerContainer}>
          <Text style={styles.emptyText}>لا توجد فواتير</Text>
        </View>
      ) : (
        <FlatList
          data={filteredInvoices}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <InvoiceCard
              invoice={item}
              onPress={() => router.push(`/invoice-details/${item.id}`)}
              onEdit={() => router.push(`/edit-invoice/${item.id}`)}
              onDelete={() => handleDelete(item.id, item.customerName)}
              onShare={() => shareViaWhatsApp(item)}
            />
          )}
          contentContainerStyle={styles.listContent}
          scrollEnabled={true}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.light,
  },
  header: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: COLORS.accent,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  addBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  addBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 13,
  },
  filterContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  filterBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#fff',
  },
  filterBtnActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterText: {
    fontSize: 12,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  filterTextActive: {
    color: '#fff',
  },
  searchContainer: {
    marginHorizontal: 14,
    marginBottom: 8,
    minHeight: 46,
    borderRadius: 14,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#D8E1E8',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  searchIcon: { color: COLORS.primary, fontSize: 25, fontWeight: '700', marginRight: 8 },
  searchInput: { flex: 1, color: COLORS.dark, fontSize: 13, textAlign: 'right', paddingVertical: 10 },
  clearSearch: { padding: 4 },
  clearSearchText: { color: COLORS.secondary, fontSize: 22, lineHeight: 22 },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  listContent: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});
