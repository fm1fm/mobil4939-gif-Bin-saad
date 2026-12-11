import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
  FlatList,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import DateTimePicker from 'react-native-date-picker';
import {
  addInvoice,
  addCustomer,
  normalizeCustomerPhone,
  getCustomers,
  getEquipments,
  calculateDays,
  countFridaysInRentalPeriod,
  calculateInvoiceTotals,
  Customer,
  Equipment,
  InvoiceItem,
  getItemDefaultDailyRate,
} from '@/utils/database';
import { COLORS } from '@/constants/company';
import { formatGregorianDateTimeWithWeekday } from '@/utils/date-format';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { pickPhoneContact, PhoneContact } from '@/utils/phone-contacts';

export default function CreateInvoiceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showEquipmentModal, setShowEquipmentModal] = useState(false);
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const [phoneContacts, setPhoneContacts] = useState<PhoneContact[]>([]);
  const [showContactsModal, setShowContactsModal] = useState(false);

  // Form state
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customName, setCustomName] = useState('');
  const [customPhone, setCustomPhone] = useState('');
  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [discountDays, setDiscountDays] = useState('0');
  const [cashDiscount, setCashDiscount] = useState('0');
  const [paid, setPaid] = useState('0');
  const [requestedStatus, setRequestedStatus] = useState<'active' | 'completed'>('active');
  const [notes, setNotes] = useState('');

  // Temp item state
  const [tempItem, setTempItem] = useState<Partial<InvoiceItem>>({
    pieces: 1,
  });

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const customersData = await getCustomers();
      const equipmentsData = await getEquipments();
      setCustomers(customersData);
      setEquipments(equipmentsData);
    } catch (error) {
      Alert.alert('خطأ', 'فشل تحميل البيانات');
    }
  };

  const openPhoneContacts = async () => {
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
          : 'تعذر قراءة جهات الاتصال. تأكد من منح صلاحية جهات الاتصال، ثم أغلق التطبيق وافتحه وحاول مرة أخرى.');
    }
  };

  const selectPhoneContact = (contact: PhoneContact) => {
    setSelectedCustomer({ id: contact.id, name: contact.name, phone: contact.phone, address: contact.address, createdAt: new Date().toISOString() });
    setShowContactsModal(false);
    setShowCustomerModal(false);
  };

  const handleAddItem = () => {
    if (
      !tempItem.equipmentId ||
      !tempItem.equipmentName ||
      !tempItem.dailyRate ||
      !tempItem.pieces
    ) {
      Alert.alert('خطأ', 'يرجى ملء جميع حقول المعدة');
      return;
    }

    const newItem: InvoiceItem = {
      id: Date.now().toString(),
      equipmentId: tempItem.equipmentId,
      equipmentName: tempItem.equipmentName,
      quantity: 1,
      pieces: tempItem.pieces,
      defaultDailyRate: tempItem.dailyRate,
      dailyRate: tempItem.dailyRate,
    };

    setItems([...items, newItem]);
    setTempItem({ pieces: 1 });
    setShowEquipmentModal(false);
  };

  const handleRemoveItem = (id: string) => {
    setItems(items.filter(item => item.id !== id));
  };

  const changeItemPieces = (id: string, delta: number) => {
    setItems(current => current.map(item => item.id === id
      ? { ...item, pieces: Math.max(1, item.pieces + delta) }
      : item));
  };

  const days = calculateDays(startDate.toISOString(), endDate.toISOString());
  const fridayDays = countFridaysInRentalPeriod(startDate.toISOString(), endDate.toISOString());
  const requestedDiscountDays = Math.max(0, parseFloat(discountDays) || 0);
  const appliedDiscountDays = Math.min(requestedDiscountDays, days);
  // قيمة إيجار كل المعدات ليوم واحد = مجموع (السعر اليومي × عدد القطع).
  const defaultSubtotal = items.reduce(
    (sum, item) => sum + getItemDefaultDailyRate(item) * item.pieces * days,
    0
  );
  const dailyRentalValue = items.reduce(
    (sum, item) => sum + item.dailyRate * item.pieces,
    0
  );
  const dayDiscountAmount = dailyRentalValue * appliedDiscountDays;
  const cashDiscountAmount = Math.max(0, parseFloat(cashDiscount) || 0);
  const customSubtotal = items.reduce((sum, item) => sum + item.dailyRate * item.pieces * days, 0);
  const totals = {
    subtotal: defaultSubtotal,
    total: Math.max(0, customSubtotal - dayDiscountAmount - cashDiscountAmount),
  };
  const paidAmount = Math.max(0, parseFloat(paid) || 0);
  const remainingAmount = Math.max(0, totals.total - paidAmount);

  const handleCreateInvoice = async () => {
    if (!selectedCustomer && (!customName || !customPhone)) {
      Alert.alert('خطأ', 'يرجى اختيار عميل أو إدخال بيانات العميل');
      return;
    }

    if (items.length === 0) {
      Alert.alert('خطأ', 'يرجى إضافة معدة واحدة على الأقل');
      return;
    }

    try {
      let customerId = selectedCustomer?.id || 'new';
      if (!selectedCustomer) {
        const cleanName = customName.trim();
        const cleanPhone = customPhone.trim();
        const existingCustomer = (await getCustomers()).find(customer => normalizeCustomerPhone(customer.phone) === normalizeCustomerPhone(cleanPhone));
        const savedCustomer = existingCustomer ?? await addCustomer({ name: cleanName, phone: cleanPhone });
        customerId = savedCustomer.id;
      }
      const invoice = await addInvoice({
        customerId,
        customerName: selectedCustomer?.name || customName,
        customerPhone: selectedCustomer?.phone || customPhone,
        items,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        days,
        subtotal: totals.subtotal,
        dayDiscountDays: appliedDiscountDays,
        dayDiscount: dayDiscountAmount,
        cashDiscount: cashDiscountAmount,
        total: totals.total,
        paid: paidAmount,
        remaining: remainingAmount,
        payments: paidAmount > 0 ? [{ id: `payment-${Date.now()}`, date: new Date().toISOString(), amount: paidAmount, method: 'other' as const, note: 'دفعة عند إنشاء الفاتورة' }] : [],
        notes,
        status: paidAmount >= totals.total && totals.total > 0 ? 'completed' : requestedStatus,
      });

      Alert.alert('نجح', 'تم إنشاء الفاتورة بنجاح', [
        {
          text: 'عرض الفاتورة',
          onPress: () => router.push(`/invoice-details/${invoice.id}`),
        },
        {
          text: 'إنشاء فاتورة جديدة',
          onPress: () => {
            setSelectedCustomer(null);
            setCustomName('');
            setCustomPhone('');
            setItems([]);
            setDiscountDays('0');
            setCashDiscount('0');
            setPaid('0');
            setNotes('');
          },
        },
      ]);
    } catch (error) {
      Alert.alert('خطأ', 'فشل إنشاء الفاتورة');
    }
  };

  const formatDate = (date: Date) => {
    return formatGregorianDateTimeWithWeekday(date);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backButtonText}>← رجوع</Text>
        </TouchableOpacity>
        <Image source={require('../../assets/images/ben-saad-logo.png')} style={{ width: 54, height: 54 }} resizeMode="contain" />
        <Text style={styles.headerTitle}>فاتورة جديدة</Text>
      </View>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={70}
      >
      <ScrollView contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 32) }} style={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Customer Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>بيانات العميل</Text>

          <TouchableOpacity
            style={styles.selectBtn}
            onPress={() => setShowCustomerModal(true)}
          >
            <Text style={styles.selectBtnText}>
              {selectedCustomer
                ? selectedCustomer.name
                : 'اختر عميلاً أو أضف جديداً'}
            </Text>
          </TouchableOpacity>

          {!selectedCustomer && (
            <>
              <TextInput
                style={styles.input}
                placeholder="اسم العميل"
                value={customName}
                onChangeText={setCustomName}
                placeholderTextColor={COLORS.border}
              />
              <TextInput
                style={styles.input}
                placeholder="رقم الهاتف"
                value={customPhone}
                onChangeText={setCustomPhone}
                keyboardType="phone-pad"
                placeholderTextColor={COLORS.border}
              />
            </>
          )}
        </View>

        {/* Dates Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>التواريخ</Text>

          <TouchableOpacity
            style={styles.dateBtn}
            onPress={() => setShowStartDatePicker(true)}
          >
            <Text style={styles.dateLabel}>تاريخ الاستلام:</Text>
            <Text style={styles.dateValue}>{formatDate(startDate)}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.dateBtn}
            onPress={() => setShowEndDatePicker(true)}
          >
            <Text style={styles.dateLabel}>تاريخ التسليم:</Text>
            <Text style={styles.dateValue}>{formatDate(endDate)}</Text>
          </TouchableOpacity>

          <View style={styles.daysInfo}>
            <Text style={styles.daysLabel}>المدة:</Text>
            <Text style={styles.daysValue}>{days} يوم</Text>
            <Text style={styles.daysLabel}>الجمعة:</Text>
            <Text style={styles.fridayDaysValue}>{fridayDays} يوم</Text>
          </View>
        </View>

        {/* Items Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>المعدات</Text>
            <TouchableOpacity
              style={styles.addItemBtn}
              onPress={() => setShowEquipmentModal(true)}
            >
              <Text style={styles.addItemBtnText}>+ إضافة</Text>
            </TouchableOpacity>
          </View>

          {items.length === 0 ? (
            <Text style={styles.emptyText}>لم تتم إضافة معدات</Text>
          ) : (
            <FlatList
              data={items}
              keyExtractor={item => item.id}
              scrollEnabled={false}
              renderItem={({ item }) => (
                <View style={styles.itemCard}>
                  <View style={styles.itemHeader}>
                    <Text style={styles.itemName}>{item.equipmentName}</Text>
                    <TouchableOpacity
                      onPress={() => handleRemoveItem(item.id)}
                    >
                      <Text style={styles.deleteIcon}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.itemDetails}>
                    <Text style={styles.itemDetail}>
                      عدد القطع: {item.pieces} قطعة
                    </Text>
                    <View style={styles.counterRow}>
                      <TouchableOpacity style={styles.counterButton} onPress={() => changeItemPieces(item.id, 1)}>
                        <Text style={styles.counterButtonText}>+</Text>
                      </TouchableOpacity>
                      <Text style={styles.counterValue}>{item.pieces}</Text>
                      <TouchableOpacity style={styles.counterButton} onPress={() => changeItemPieces(item.id, -1)}>
                        <Text style={styles.counterButtonText}>−</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.itemDetail}>
                      السعر الافتراضي: {getItemDefaultDailyRate(item).toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
                    </Text>
                    <TextInput
                      style={styles.itemPriceInput}
                      value={String(item.dailyRate)}
                      onChangeText={value => setItems(current => current.map(currentItem => currentItem.id === item.id
                        ? { ...currentItem, dailyRate: Math.max(0, Number(value.replace(/,/g, '')) || 0) }
                        : currentItem))}
                      keyboardType="decimal-pad"
                      placeholder="سعر التأجير اليومي"
                      placeholderTextColor={COLORS.border}
                    />
                    <Text style={styles.itemDetail}>
                      سعر التأجير اليومي: {item.dailyRate.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
                    </Text>
                    <Text style={styles.itemDetail}>
                      الإجمالي بالسعر المعدل: {(item.dailyRate * item.pieces * days).toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
                    </Text>
                  </View>
                </View>
              )}
            />
          )}
        </View>

        {/* Discounts Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>الخصومات</Text>

          <TextInput
            style={styles.input}
            placeholder="عدد أيام الخصم"
            value={discountDays}
            onChangeText={setDiscountDays}
            keyboardType="numeric"
            placeholderTextColor={COLORS.border}
          />
          <Text style={styles.discountHint}>
            خصم المدة = إيجار المعدات ليوم واحد × أيام الخصم: {dayDiscountAmount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
          </Text>

          <TextInput
            style={styles.input}
            placeholder="الخصم النقدي (ر.ي)"
            value={cashDiscount}
            onChangeText={setCashDiscount}
            keyboardType="decimal-pad"
            placeholderTextColor={COLORS.border}
          />
        </View>

        {/* Totals Section */}
        <View style={styles.section}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>الإجمالي قبل الخصم:</Text>
            <Text style={styles.totalValue}>
              {totals.subtotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>
              خصم الأيام ({appliedDiscountDays} يوم):
            </Text>
            <Text style={styles.totalValue}>
              -{dayDiscountAmount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>الخصم النقدي:</Text>
            <Text style={styles.totalValue}>
              -{cashDiscountAmount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
            </Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>الإجمالي بعد الخصم:</Text>
            <Text style={styles.totalValue}>
              {totals.total.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
            </Text>
          </View>
        </View>

        {/* Payment Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>الدفع</Text>

          <TextInput
            style={styles.input}
            placeholder="المبلغ المدفوع (ر.ي)"
            value={paid}
            onChangeText={setPaid}
            keyboardType="decimal-pad"
            placeholderTextColor={COLORS.border}
          />

          <View style={styles.remainingBox}>
            <Text style={styles.remainingLabel}>المبلغ المتبقي:</Text>
            <Text
              style={[
                styles.remainingValue,
                {
                  color:
                    remainingAmount > 0
                      ? COLORS.danger
                      : COLORS.success,
                },
              ]}
            >
              {remainingAmount <= 0 ? 'مسددة' : `${remainingAmount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`}
            </Text>
          </View>
          <Text style={styles.statusChoiceLabel}>تصنيف حالة الفاتورة</Text>
          <View style={styles.statusChoiceRow}>
            {(['active', 'completed'] as const).map(value => (
              <TouchableOpacity key={value} style={[styles.statusChoice, requestedStatus === value && styles.statusChoiceActive]} onPress={() => setRequestedStatus(value)}>
                <Text style={[styles.statusChoiceText, requestedStatus === value && styles.statusChoiceTextActive]}>{value === 'active' ? 'نشطة' : 'مكتملة'}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {requestedStatus === 'completed' && remainingAmount > 0 && <Text style={styles.statusHint}>لا تصبح مكتملة إلا بعد دفع كامل المبلغ؛ ستُحفظ كفاتورة نشطة حاليًا.</Text>}
        </View>

        {/* Notes Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>ملاحظات</Text>
          <TextInput
            style={[styles.input, styles.notesInput]}
            placeholder="أي ملاحظات إضافية..."
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={4}
            placeholderTextColor={COLORS.border}
          />
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => router.back()}
          >
            <Text style={styles.cancelBtnText}>إلغاء</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleCreateInvoice}
          >
            <Text style={styles.submitBtnText}>إنشاء الفاتورة</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      {/* Date Pickers */}
      <DateTimePicker
        modal
        mode="datetime"
        open={showStartDatePicker}
        date={startDate}
        onConfirm={date => {
          setStartDate(date);
          setShowStartDatePicker(false);
        }}
        onCancel={() => setShowStartDatePicker(false)}
        title="تاريخ الاستلام"
        locale="ar"
      />

      <DateTimePicker
        modal
        mode="datetime"
        open={showEndDatePicker}
        date={endDate}
        onConfirm={date => {
          setEndDate(date);
          setShowEndDatePicker(false);
        }}
        onCancel={() => setShowEndDatePicker(false)}
        title="تاريخ التسليم"
        locale="ar"
      />

      {/* Customer Modal */}
      <Modal
        visible={showCustomerModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCustomerModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>اختر عميلاً</Text>
              <TouchableOpacity onPress={() => setShowCustomerModal(false)}>
                <Text style={styles.closeBtn}>✕</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.contactsPickerBtn} onPress={openPhoneContacts}>
              <Text style={styles.contactsPickerText}>اختيار من جهات اتصال الهاتف</Text>
            </TouchableOpacity>

            <FlatList
              data={customers}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalItem}
                  onPress={() => {
                    setSelectedCustomer(item);
                    setShowCustomerModal(false);
                  }}
                >
                  <View>
                    <Text style={styles.modalItemName}>{item.name}</Text>
                    <Text style={styles.modalItemPhone}>{item.phone}</Text>
                  </View>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      <Modal visible={showContactsModal} transparent animationType="slide" onRequestClose={() => setShowContactsModal(false)}>
        <View style={styles.modalContainer}>
          <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>اختر عميلاً من الهاتف</Text>
              <TouchableOpacity onPress={() => setShowContactsModal(false)}><Text style={styles.closeBtn}>✕</Text></TouchableOpacity>
            </View>
            <FlatList
              data={phoneContacts}
              keyExtractor={item => item.id}
              ListEmptyComponent={<Text style={styles.emptyText}>لا توجد جهات اتصال بأرقام هاتف</Text>}
              renderItem={({ item }) => (
                <TouchableOpacity style={styles.modalItem} onPress={() => selectPhoneContact(item)}>
                  <Text style={styles.modalItemName}>{item.name}</Text>
                  <Text style={styles.modalItemPhone}>{item.phone}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* Equipment Modal */}
      <Modal
        visible={showEquipmentModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEquipmentModal(false)}
      >
        <View style={styles.modalContainer}>
          <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom, 20) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>اختر معدة</Text>
              <TouchableOpacity onPress={() => setShowEquipmentModal(false)}>
                <Text style={styles.closeBtn}>✕</Text>
              </TouchableOpacity>
            </View>

            <FlatList
              data={equipments}
              keyExtractor={item => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.modalItem}
                  onPress={() => {
                    setTempItem({
                      ...tempItem,
                      equipmentId: item.id,
                      equipmentName: item.name,
                      dailyRate: item.dailyRate,
                    });
                  }}
                >
                  <View>
                    <Text style={styles.modalItemName}>{item.name}</Text>
                    <Text style={styles.modalItemPhone}>
                      {item.dailyRate} ر.ي / يوم
                    </Text>
                  </View>
                </TouchableOpacity>
              )}
            />

            {tempItem.equipmentName && (
              <View style={styles.tempItemSection}>
                <Text style={styles.tempItemTitle}>
                  المعدة المختارة: {tempItem.equipmentName}
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="عدد القطع"
                  value={tempItem.pieces?.toString()}
                  onChangeText={text =>
                    setTempItem({
                      ...tempItem,
                      pieces: parseInt(text) || 1,
                    })
                  }
                  keyboardType="number-pad"
                />
                <View style={styles.counterRow}>
                  <TouchableOpacity style={styles.counterButton} onPress={() => setTempItem(current => ({ ...current, pieces: Math.max(1, (current.pieces || 1) + 1) }))}>
                    <Text style={styles.counterButtonText}>+</Text>
                  </TouchableOpacity>
                  <Text style={styles.counterValue}>{tempItem.pieces || 1}</Text>
                  <TouchableOpacity style={styles.counterButton} onPress={() => setTempItem(current => ({ ...current, pieces: Math.max(1, (current.pieces || 1) - 1) }))}>
                    <Text style={styles.counterButtonText}>−</Text>
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  style={styles.submitBtn}
                  onPress={handleAddItem}
                >
                  <Text style={styles.submitBtnText}>إضافة المعدة</Text>
                </TouchableOpacity>
              </View>
            )}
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
  keyboardContainer: {
    flex: 1,
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 18,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  backButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  backButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  content: {
    padding: 16,
  },
  section: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  selectBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  selectBtnText: {
    color: COLORS.dark,
    fontSize: 14,
  },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    fontSize: 14,
    color: COLORS.dark,
  },
  discountHint: {
    color: COLORS.secondary,
    fontSize: 12,
    marginTop: -4,
    marginBottom: 12,
  },
  notesInput: {
    textAlignVertical: 'top',
  },
  dateBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateLabel: {
    fontSize: 14,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  dateValue: {
    fontSize: 14,
    color: COLORS.dark,
    fontWeight: 'bold',
  },
  daysInfo: {
    backgroundColor: COLORS.light,
    borderRadius: 8,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  daysLabel: {
    fontSize: 14,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  daysValue: {
    fontSize: 16,
    color: COLORS.primary,
    fontWeight: 'bold',
  },
  fridayDaysValue: {
    fontSize: 16,
    color: '#6B4E8A',
    fontWeight: 'bold',
  },
  addItemBtn: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
  },
  addItemBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 12,
  },
  emptyText: {
    textAlign: 'center',
    color: COLORS.secondary,
    fontSize: 14,
    paddingVertical: 20,
  },
  itemCard: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.accent,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  itemName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.dark,
  },
  deleteIcon: {
    fontSize: 18,
  },
  itemDetails: {
    gap: 4,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 14,
    backgroundColor: COLORS.light,
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginVertical: 4,
  },
  counterButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  counterButtonText: {
    color: COLORS.primary,
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '600',
  },
  counterValue: {
    minWidth: 24,
    textAlign: 'center',
    color: COLORS.dark,
    fontSize: 16,
    fontWeight: 'bold',
  },
  itemDetail: {
    fontSize: 12,
    color: COLORS.secondary,
  },
  itemPriceInput: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.accent,
    borderRadius: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.dark,
    textAlign: 'right',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  totalLabel: {
    fontSize: 14,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  totalValue: {
    fontSize: 14,
    color: COLORS.dark,
    fontWeight: 'bold',
  },
  remainingBox: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  remainingLabel: {
    fontSize: 14,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  remainingValue: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  statusChoiceLabel: { color: COLORS.secondary, fontSize: 12, fontWeight: 'bold', textAlign: 'right', marginTop: 12, marginBottom: 7 },
  statusChoiceRow: { flexDirection: 'row', gap: 8 },
  statusChoice: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingVertical: 10, alignItems: 'center', backgroundColor: '#fff' },
  statusChoiceActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  statusChoiceText: { color: COLORS.secondary, fontWeight: 'bold', fontSize: 12 },
  statusChoiceTextActive: { color: '#fff' },
  statusHint: { color: COLORS.warning, fontSize: 10, textAlign: 'right', marginTop: 7 },
  actionButtons: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#fff',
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
  submitBtn: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  submitBtnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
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
    maxHeight: '80%',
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
  contactsPickerBtn: {
    marginHorizontal: 16,
    marginVertical: 10,
    padding: 12,
    borderRadius: 8,
    backgroundColor: COLORS.light,
    borderWidth: 1,
    borderColor: COLORS.accent,
    alignItems: 'center',
  },
  contactsPickerText: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  closeBtn: {
    fontSize: 20,
    color: COLORS.secondary,
  },
  modalItem: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modalItemName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.dark,
    marginBottom: 4,
  },
  modalItemPhone: {
    fontSize: 12,
    color: COLORS.secondary,
  },
  tempItemSection: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  tempItemTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 12,
  },
});
