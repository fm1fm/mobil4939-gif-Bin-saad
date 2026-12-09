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
  TextInput,
  Modal,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Customer,
  getCustomers,
  addCustomer,
  updateCustomer,
  deleteCustomer,
} from '@/utils/database';
import { COLORS } from '@/constants/company';
import { pickPhoneContact, PhoneContact } from '@/utils/phone-contacts';

export default function CustomersScreen() {
  const insets = useSafeAreaInsets();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({ name: '', phone: '', address: '' });
  const [searchText, setSearchText] = useState('');
  const [phoneContacts, setPhoneContacts] = useState<PhoneContact[]>([]);
  const [showContactsModal, setShowContactsModal] = useState(false);
  const [contactsLoading, setContactsLoading] = useState(false);

  useFocusEffect(
    React.useCallback(() => {
      loadCustomers();
    }, [])
  );

  const loadCustomers = async () => {
    setLoading(true);
    try {
      const data = await getCustomers();
      const timestamp = (customer: Customer) => {
        const createdAt = new Date(customer.createdAt).getTime();
        return Number.isFinite(createdAt) ? createdAt : Number(customer.id) || 0;
      };
      setCustomers(data.sort((a, b) => timestamp(b) - timestamp(a)));
    } catch (error) {
      Alert.alert('خطأ', 'فشل تحميل العملاء');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenModal = (customer?: Customer) => {
    if (customer) {
      setEditingId(customer.id);
      setFormData({
        name: customer.name,
        phone: customer.phone,
        address: customer.address || '',
      });
    } else {
      setEditingId(null);
      setFormData({ name: '', phone: '', address: '' });
    }
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!formData.name || !formData.phone) {
      Alert.alert('خطأ', 'يرجى ملء الحقول المطلوبة');
      return;
    }

    try {
      if (editingId) {
        await updateCustomer(editingId, formData);
        Alert.alert('نجح', 'تم تحديث العميل بنجاح');
      } else {
        await addCustomer(formData);
        Alert.alert('نجح', 'تم إضافة العميل بنجاح');
      }
      loadCustomers();
      setShowModal(false);
    } catch (error) {
      if (error instanceof Error && error.message === 'CUSTOMER_PHONE_EXISTS') {
        Alert.alert('العميل موجود مسبقًا', 'يوجد عميل مسجل بهذا الرقم. استخدم رقمًا مختلفًا أو عدّل بيانات العميل الموجود.');
      } else {
        Alert.alert('خطأ', 'فشل حفظ العميل');
      }
    }
  };

  const openPhoneContacts = async () => {
    setContactsLoading(true);
    try {
      const contact = await pickPhoneContact();
      if (contact) selectPhoneContact(contact);
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      Alert.alert('جهات الاتصال', reason === 'CONTACTS_PERMISSION_DENIED'
        ? 'تم رفض صلاحية جهات الاتصال. افتح إعدادات الهاتف > التطبيقات > بن سعد > الأذونات، ثم فعّل جهات الاتصال.'
        : reason === 'CONTACTS_UNAVAILABLE'
          ? 'منتقي جهات الاتصال غير متاح على هذا الجهاز.'
          : reason === 'CONTACT_WITHOUT_PHONE'
            ? 'جهة الاتصال المختارة لا تحتوي على رقم هاتف.'
            : 'تعذر فتح جهات الاتصال. حاول مرة أخرى أو اختر جهة تحتوي على رقم هاتف.');
    } finally {
      setContactsLoading(false);
    }
  };

  const selectPhoneContact = (contact: PhoneContact) => {
    setEditingId(null);
    setFormData({ name: contact.name, phone: contact.phone, address: contact.address });
    setShowContactsModal(false);
    setShowModal(true);
  };

  const handleDelete = (id: string, name: string) => {
    Alert.alert(
      'تأكيد الحذف',
      `هل تريد حذف العميل ${name}؟`,
      [
        { text: 'إلغاء', onPress: () => {}, style: 'cancel' },
        {
          text: 'حذف',
          onPress: async () => {
            try {
              await deleteCustomer(id);
              loadCustomers();
              Alert.alert('نجح', 'تم حذف العميل بنجاح');
            } catch (error) {
              Alert.alert('خطأ', 'فشل حذف العميل');
            }
          },
          style: 'destructive',
        },
      ]
    );
  };

  const filteredCustomers = customers.filter(
    c =>
      c.name.includes(searchText) ||
      c.phone.includes(searchText)
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Image source={require('../../../assets/images/ben-saad-logo.png')} style={{ width: 56, height: 56, marginLeft: 8 }} resizeMode="contain" />
        <Text style={styles.title}>العملاء</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.contactsBtn} onPress={openPhoneContacts} disabled={contactsLoading}>
            <Text style={styles.addBtnText}>{contactsLoading ? 'جارٍ...' : 'جهات الاتصال'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.addBtn} onPress={() => handleOpenModal()}>
            <Text style={styles.addBtnText}>+ عميل جديد</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="ابحث عن عميل..."
          value={searchText}
          onChangeText={setSearchText}
          placeholderTextColor={COLORS.border}
        />
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : filteredCustomers.length === 0 ? (
        <View style={styles.centerContainer}>
          <Text style={styles.emptyText}>لا توجد عملاء</Text>
        </View>
      ) : (
        <FlatList
          data={filteredCustomers}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <View style={styles.customerCard}>
              <View style={styles.customerInfo}>
                <Text style={styles.customerName}>{item.name}</Text>
                <Text style={styles.customerPhone}>📱 {item.phone}</Text>
                {item.address && (
                  <Text style={styles.customerAddress}>📍 {item.address}</Text>
                )}
              </View>
              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.editBtn}
                  onPress={() => handleOpenModal(item)}
                >
                  <Text style={styles.editBtnText}>✏️</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDelete(item.id, item.name)}
                >
                  <Text style={styles.deleteBtnText}>🗑️</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
          contentContainerStyle={styles.listContent}
        />
      )}

      {/* Add/Edit Modal */}
      <Modal
        visible={showModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingId ? 'تعديل العميل' : 'إضافة عميل جديد'}
              </Text>
              <TouchableOpacity onPress={() => setShowModal(false)}>
                <Text style={styles.closeBtn}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.form}>
              <TextInput
                style={styles.input}
                placeholder="اسم العميل"
                value={formData.name}
                onChangeText={text =>
                  setFormData({ ...formData, name: text })
                }
                placeholderTextColor={COLORS.border}
              />
              <TextInput
                style={styles.input}
                placeholder="رقم الهاتف"
                value={formData.phone}
                onChangeText={text =>
                  setFormData({ ...formData, phone: text })
                }
                keyboardType="phone-pad"
                placeholderTextColor={COLORS.border}
              />
              <TextInput
                style={styles.input}
                placeholder="العنوان (اختياري)"
                value={formData.address}
                onChangeText={text =>
                  setFormData({ ...formData, address: text })
                }
                placeholderTextColor={COLORS.border}
              />

              <View style={styles.buttonGroup}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setShowModal(false)}
                >
                  <Text style={styles.cancelBtnText}>إلغاء</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.saveBtn}
                  onPress={handleSave}
                >
                  <Text style={styles.saveBtnText}>حفظ</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showContactsModal} transparent animationType="slide" onRequestClose={() => setShowContactsModal(false)}>
        <View style={styles.modalContainer}>
          <View style={[styles.contactsModalContent, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>اختر عميلاً من الهاتف</Text>
              <TouchableOpacity onPress={() => setShowContactsModal(false)}><Text style={styles.closeBtn}>✕</Text></TouchableOpacity>
            </View>
            <FlatList
              data={phoneContacts}
              keyExtractor={item => item.id}
              ListEmptyComponent={<Text style={styles.emptyText}>لا توجد جهات اتصال بأرقام هاتف</Text>}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.contactItem} onPress={() => selectPhoneContact(item)}>
                  <Text style={styles.customerName}>{item.name}</Text>
                  <Text style={styles.customerPhone}>📱 {item.phone}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.light,
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  addBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  addBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 13,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  contactsBtn: {
    backgroundColor: COLORS.secondary,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 8,
  },
  searchContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  searchInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.dark,
  },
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
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  customerCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderLeftWidth: 4,
    borderLeftColor: COLORS.primary,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  customerInfo: {
    flex: 1,
  },
  customerName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.dark,
    marginBottom: 4,
  },
  customerPhone: {
    fontSize: 13,
    color: COLORS.secondary,
    marginBottom: 4,
  },
  customerAddress: {
    fontSize: 12,
    color: COLORS.secondary,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  editBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: COLORS.light,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.accent,
  },
  editBtnText: {
    fontSize: 18,
  },
  deleteBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: COLORS.light,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.danger,
  },
  deleteBtnText: {
    fontSize: 18,
  },
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    maxHeight: '90%',
  },
  contactsModalContent: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    maxHeight: '90%',
  },
  contactItem: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  closeBtn: {
    fontSize: 20,
    color: COLORS.secondary,
  },
  form: {
    padding: 16,
  },
  input: {
    backgroundColor: COLORS.light,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 12,
    fontSize: 14,
    color: COLORS.dark,
  },
  buttonGroup: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: COLORS.light,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelBtnText: {
    color: COLORS.secondary,
    fontWeight: '600',
    fontSize: 14,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
});
