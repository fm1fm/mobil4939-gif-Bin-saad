import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  getInvoiceById,
  updateInvoice,
  getCustomers,
  saveCustomerFromInvoice,
  getEquipments,
  Equipment,
  calculateDays,
  countFridaysInRentalPeriod,
  calculateItemRentalDays,
  calculateInvoiceTotals,
  Invoice,
  getItemDefaultDailyRate,
} from '@/utils/database';
import { COLORS } from '@/constants/company';
import DateTimePicker from 'react-native-date-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatInvoiceNumber } from '@/utils/invoice-number';
import { formatGregorianDateTimeWithWeekday } from '@/utils/date-format';

export default function EditInvoiceScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [paid, setPaid] = useState('0');
  const [notes, setNotes] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [startDate, setStartDate] = useState(new Date());
  const [endDate, setEndDate] = useState(new Date());
  const [discountDays, setDiscountDays] = useState('0');
  const [cashDiscount, setCashDiscount] = useState('0');
  const [requestedStatus, setRequestedStatus] = useState<'active' | 'completed'>('active');
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [showEquipmentModal, setShowEquipmentModal] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState<Equipment | null>(null);
  const [newPieces, setNewPieces] = useState('1');
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);

  useEffect(() => {
    loadInvoice();
  }, [id]);

  const loadInvoice = async () => {
    setLoading(true);
    try {
      const data = await getInvoiceById(id as string);
      if (data) {
        setInvoice(data);
        setPaid(data.paid.toString());
        setNotes(data.notes);
        setCustomerName(data.customerName);
        setCustomerPhone(data.customerPhone);
        setStartDate(new Date(data.startDate));
        setEndDate(new Date(data.endDate));
        setDiscountDays(data.dayDiscountDays.toString());
        setCashDiscount(data.cashDiscount.toString());
        setRequestedStatus(data.status === 'completed' ? 'completed' : 'active');
        setEquipments(await getEquipments());
      } else {
        Alert.alert('خطأ', 'لم يتم العثور على الفاتورة');
        router.back();
      }
    } catch (error) {
      Alert.alert('خطأ', 'فشل تحميل الفاتورة');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!invoice) return;

    try {
      const days = calculateDays(startDate.toISOString(), endDate.toISOString());
      const items = invoice.items.map(item => ({ ...item, quantity: 1 }));
      const itemDays = (item: typeof items[number]) => item.addedAt ? calculateItemRentalDays(item.addedAt, new Date().toISOString()) : days;
      const defaultSubtotal = items.reduce((sum, item) => sum + getItemDefaultDailyRate(item) * item.pieces * itemDays(item), 0);
      const dailyRentalValue = items.reduce((sum, item) => sum + item.dailyRate * item.pieces, 0);
      const requestedDiscountDays = Math.max(0, parseFloat(discountDays) || 0);
      const appliedDiscountDays = Math.min(requestedDiscountDays, days);
      const dayDiscountAmount = dailyRentalValue * appliedDiscountDays;
      const cashDiscountAmount = Math.max(0, parseFloat(cashDiscount) || 0);
      const customSubtotal = items.reduce((sum, item) => sum + item.dailyRate * item.pieces * itemDays(item), 0);
      const totals = {
        subtotal: defaultSubtotal,
        total: Math.max(0, customSubtotal - dayDiscountAmount - cashDiscountAmount),
      };
      const paidAmount = Math.max(0, parseFloat(paid) || 0);
      const remaining = Math.max(0, totals.total - paidAmount);
      const status = invoice.items.every(item => (item.returnedPieces ?? item.pieces) >= item.pieces)
        && paidAmount >= totals.total && totals.total > 0
        ? 'completed'
        : requestedStatus === 'completed' && paidAmount < totals.total
          ? 'active'
          : requestedStatus;

      let customerId = invoice.customerId;
      if (customerName.trim() && customerPhone.trim()) {
        const savedCustomer = await saveCustomerFromInvoice({ name: customerName, phone: customerPhone });
        customerId = savedCustomer.id;
      }

      await updateInvoice(invoice.id, {
        customerId,
        customerName,
        customerPhone,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        days,
        items,
        subtotal: totals.subtotal,
        dayDiscountDays: appliedDiscountDays,
        dayDiscount: dayDiscountAmount,
        cashDiscount: cashDiscountAmount,
        total: totals.total,
        paid: paidAmount,
        remaining,
        status,
        notes,
      });

      router.replace('/(tabs)/invoices');
    } catch (error) {
      Alert.alert('خطأ', 'فشل تحديث الفاتورة');
    }
  };

  const updateItem = (itemId: string, field: 'pieces' | 'dailyRate', value: string) => {
    setInvoice(current => current
      ? { ...current, items: current.items.map(item => item.id === itemId
          ? { ...item, [field]: Math.max(0, Number(value.replace(/,/g, '')) || 0) }
          : item) }
      : current);
  };

  const changeItemPieces = (itemId: string, delta: number) => {
    setInvoice(current => current
      ? { ...current, items: current.items.map(item => item.id === itemId
          ? { ...item, pieces: Math.max(1, item.pieces + delta) }
          : item) }
      : current);
  };

  const addNewItem = () => {
    if (!selectedEquipment || !invoice) return;
    const pieces = Math.max(1, parseInt(newPieces, 10) || 1);
    const now = new Date().toISOString();
    const newItem = {
      id: `${Date.now()}-${selectedEquipment.id}`,
      equipmentId: selectedEquipment.id,
      equipmentName: selectedEquipment.name,
      quantity: 1,
      pieces,
      defaultDailyRate: selectedEquipment.dailyRate,
      dailyRate: selectedEquipment.dailyRate,
      addedAt: now,
      returnedPieces: 0,
      deliveryRecords: [],
    };
    setInvoice(current => current ? { ...current, items: [...current.items, newItem] } : current);
    setSelectedEquipment(null);
    setNewPieces('1');
    setShowEquipmentModal(false);
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!invoice) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>لم يتم العثور على الفاتورة</Text>
      </View>
    );
  }

  const previewDays = calculateDays(startDate.toISOString(), endDate.toISOString());
  const previewFridayDays = countFridaysInRentalPeriod(startDate.toISOString(), endDate.toISOString());
  const previewItemDays = (item: typeof invoice.items[number]) => item.addedAt ? calculateItemRentalDays(item.addedAt, new Date().toISOString()) : previewDays;
  const previewDefaultSubtotal = invoice.items.reduce((sum, item) => sum + getItemDefaultDailyRate(item) * item.pieces * previewItemDays(item), 0);
  const previewDailyRental = invoice.items.reduce((sum, item) => sum + item.dailyRate * item.pieces, 0);
  const previewDiscountDays = Math.min(Math.max(0, parseFloat(discountDays) || 0), previewDays);
  const previewDayDiscount = previewDailyRental * previewDiscountDays;
  const previewCashDiscount = Math.max(0, parseFloat(cashDiscount) || 0);
  const previewCustomSubtotal = invoice.items.reduce((sum, item) => sum + item.dailyRate * item.pieces * previewItemDays(item), 0);
  const previewTotals = {
    subtotal: previewDefaultSubtotal,
    total: Math.max(0, previewCustomSubtotal - previewDayDiscount - previewCashDiscount),
  };
  const remaining = Math.max(0, previewTotals.total - (parseFloat(paid) || 0));

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backBtn}>← رجوع</Text>
        </TouchableOpacity>
        <Image source={require('../../../assets/images/ben-saad-logo.png')} style={{ width: 54, height: 54 }} resizeMode="contain" />
        <Text style={styles.title}>تعديل الفاتورة</Text>
      </View>

      <KeyboardAvoidingView style={styles.keyboardContainer} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={70}>
      <ScrollView contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 32) }} style={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* Invoice Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>بيانات الفاتورة</Text>

          <View style={styles.infoBox}>
            <View style={styles.infoRow}>
              <Text style={styles.label}>رقم الفاتورة:</Text>
              <Text style={styles.value}>{formatInvoiceNumber(invoice.id)}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.label}>العميل:</Text>
              <Text style={styles.value}>{invoice.customerName}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.label}>الهاتف:</Text>
              <Text style={styles.value}>{invoice.customerPhone}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.label}>الحالة:</Text>
              <Text
                style={[
                  styles.value,
                  {
                    color:
                      invoice.status === 'completed'
                        ? COLORS.success
                        : invoice.status === 'cancelled'
                          ? COLORS.danger
                          : COLORS.accent,
                  },
                ]}
              >
                {invoice.status === 'completed'
                  ? 'مكتملة'
                  : invoice.status === 'cancelled'
                    ? 'ملغاة'
                    : 'نشطة'}
              </Text>
            </View>
          </View>
          <Text style={styles.statusChoiceLabel}>تصنيف حالة الفاتورة</Text>
          <View style={styles.statusChoiceRow}>
            {(['active', 'completed'] as const).map(value => (
              <TouchableOpacity key={value} style={[styles.statusChoice, requestedStatus === value && styles.statusChoiceActive]} onPress={() => setRequestedStatus(value)}>
                <Text style={[styles.statusChoiceText, requestedStatus === value && styles.statusChoiceTextActive]}>{value === 'active' ? 'نشطة' : 'مكتملة'}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {requestedStatus === 'completed' && remaining > 0 && <Text style={styles.statusHint}>لا تصبح مكتملة إلا بعد دفع كامل المبلغ.</Text>}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>تعديل بيانات العميل</Text>
          <TextInput style={styles.input} placeholder="اسم العميل" value={customerName} onChangeText={setCustomerName} placeholderTextColor={COLORS.border} />
          <TextInput style={styles.input} placeholder="رقم الهاتف" value={customerPhone} onChangeText={setCustomerPhone} keyboardType="phone-pad" placeholderTextColor={COLORS.border} />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>تعديل التواريخ</Text>
          <TouchableOpacity style={styles.dateBtn} onPress={() => setShowStartDatePicker(true)}>
          <Text style={styles.label}>الاستلام: {formatGregorianDateTimeWithWeekday(startDate)}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.dateBtn} onPress={() => setShowEndDatePicker(true)}>
          <Text style={styles.label}>التسليم: {formatGregorianDateTimeWithWeekday(endDate)}</Text>
          </TouchableOpacity>
          <View style={styles.durationBox}>
            <View>
              <Text style={styles.durationLabel}>مدة التأجير</Text>
              <Text style={styles.durationValue}>{previewDays} يوم</Text>
            </View>
            <View style={styles.fridayBox}>
              <Text style={styles.durationLabel}>أيام الجمعة</Text>
              <Text style={styles.fridayValue}>{previewFridayDays} يوم</Text>
            </View>
          </View>
          <Text style={styles.hint}>تتغير المدة تلقائيًا عند تعديل التاريخ</Text>
        </View>

        <DateTimePicker modal mode="datetime" open={showStartDatePicker} date={startDate} onConfirm={date => { setShowStartDatePicker(false); setStartDate(date); }} onCancel={() => setShowStartDatePicker(false)} />
        <DateTimePicker modal mode="datetime" open={showEndDatePicker} date={endDate} onConfirm={date => { setShowEndDatePicker(false); setEndDate(date); }} onCancel={() => setShowEndDatePicker(false)} />

        {/* Financial Summary */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>الملخص المالي</Text>

          <View style={styles.summaryBox}>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>الإجمالي قبل الخصم:</Text>
              <Text style={styles.summaryValue}>
                {previewTotals.subtotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>خصم المدة:</Text>
              <Text style={[styles.summaryValue, { color: COLORS.success }]}
                >-{previewDayDiscount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>الخصم النقدي:</Text>
              <Text style={[styles.summaryValue, { color: COLORS.success }]}>-{previewCashDiscount.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>الإجمالي بعد الخصم:</Text>
              <Text style={styles.summaryValue}>{previewTotals.total.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>المبلغ المدفوع:</Text>
              <Text style={[styles.summaryValue, { color: COLORS.success }]}>{(parseFloat(paid) || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>المبلغ المتبقي:</Text>
              <Text
                style={[
                  styles.summaryValue,
                  { color: remaining > 0 ? COLORS.danger : COLORS.success },
                ]}
              >
                {remaining <= 0 ? 'مسددة' : `${remaining.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>تعديل الخصومات</Text>
          <TextInput style={styles.input} placeholder="عدد أيام خصم المدة" value={discountDays} onChangeText={setDiscountDays} keyboardType="numeric" placeholderTextColor={COLORS.border} />
          <TextInput style={styles.input} placeholder="الخصم النقدي (ر.ي)" value={cashDiscount} onChangeText={setCashDiscount} keyboardType="decimal-pad" placeholderTextColor={COLORS.border} />
        </View>

        {/* Payment Update */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>تحديث الدفع</Text>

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
                  color: remaining > 0 ? COLORS.danger : COLORS.success,
                },
              ]}
            >
              {remaining <= 0 ? 'مسددة' : `${remaining.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي`}
            </Text>
          </View>
        </View>

        {/* Notes */}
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

        {/* Items List */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>المعدات</Text>

          {invoice.items.map((item, index) => {
            const itemDays = item.addedAt ? calculateItemRentalDays(item.addedAt, new Date().toISOString()) : invoice.days;
            const itemTotal = item.dailyRate * item.pieces * itemDays;
            return (
              <View key={item.id} style={styles.itemBox}>
                <Text style={styles.itemName}>
                  {index + 1}. {item.equipmentName}
                </Text>
                <View style={styles.itemDetail}>
                  <Text style={styles.itemLabel}>عدد القطع:</Text>
                  <TextInput style={styles.itemInput} value={String(item.pieces)} keyboardType="number-pad" onChangeText={value => updateItem(item.id, 'pieces', value)} />
                </View>
                <View style={styles.counterRow}>
                  <TouchableOpacity style={styles.counterButton} onPress={() => changeItemPieces(item.id, 1)}><Text style={styles.counterButtonText}>+</Text></TouchableOpacity>
                  <Text style={styles.counterValue}>{item.pieces}</Text>
                  <TouchableOpacity style={styles.counterButton} onPress={() => changeItemPieces(item.id, -1)}><Text style={styles.counterButtonText}>−</Text></TouchableOpacity>
                </View>
                <View style={styles.itemDetail}>
                  <Text style={styles.itemLabel}>السعر الافتراضي:</Text>
                  <Text style={styles.itemValue}>{getItemDefaultDailyRate(item).toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
                </View>
                <View style={styles.itemDetail}>
                  <Text style={styles.itemLabel}>سعر التأجير اليومي:</Text>
                  <TextInput style={styles.itemInput} value={String(item.dailyRate)} keyboardType="decimal-pad" onChangeText={value => updateItem(item.id, 'dailyRate', value)} />
                </View>
                <View style={styles.itemDetail}>
                  <Text style={styles.itemLabel}>الإجمالي اليومي بالسعر المعدل:</Text>
                  <Text style={styles.itemValue}>{(item.dailyRate * item.pieces).toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي</Text>
                </View>
                <View style={styles.itemDetail}>
                  <Text style={styles.itemLabel}>الإجمالي:</Text>
                  <Text style={styles.itemValue}>
                    {itemTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي
                  </Text>
                </View>
                {item.addedAt && <Text style={styles.itemAddedAt}>أضيفت بتاريخ: {new Date(item.addedAt).toISOString().slice(0, 10)}</Text>}
              </View>
            );
          })}
          <TouchableOpacity style={styles.addEquipmentButton} onPress={() => setShowEquipmentModal(true)}>
            <Text style={styles.addEquipmentText}>+ إضافة معدة بتاريخ اليوم</Text>
          </TouchableOpacity>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={() => router.back()}
          >
            <Text style={styles.cancelBtnText}>إلغاء</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.submitBtn} onPress={handleSave}>
            <Text style={styles.submitBtnText}>حفظ التعديلات</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
      <Modal visible={showEquipmentModal} transparent animationType="slide" onRequestClose={() => setShowEquipmentModal(false)}>
        <View style={styles.modalOverlay}><View style={styles.equipmentModal}>
          <Text style={styles.modalTitle}>إضافة معدة إلى الفاتورة</Text>
          <ScrollView style={styles.equipmentPickerList}>
            {equipments.map(item => <TouchableOpacity key={item.id} style={[styles.equipmentPickerItem, selectedEquipment?.id === item.id && styles.equipmentPickerItemActive]} onPress={() => setSelectedEquipment(item)}>
              <Text style={styles.pickerName}>{item.name}</Text><Text style={styles.pickerRate}>{item.dailyRate.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي / يوم</Text>
            </TouchableOpacity>)}
          </ScrollView>
          {selectedEquipment && <><Text style={styles.selectedEquipment}>المعدة: {selectedEquipment.name}</Text><TextInput style={styles.input} value={newPieces} onChangeText={setNewPieces} keyboardType="number-pad" placeholder="عدد القطع" placeholderTextColor={COLORS.secondary} /><Text style={styles.addDateHint}>سيبدأ احتساب هذه المعدة من تاريخ اليوم.</Text></>}
          <View style={styles.modalActions}><TouchableOpacity style={styles.cancelBtn} onPress={() => setShowEquipmentModal(false)}><Text style={styles.cancelBtnText}>إلغاء</Text></TouchableOpacity><TouchableOpacity style={styles.submitBtn} onPress={addNewItem} disabled={!selectedEquipment}><Text style={styles.submitBtnText}>إضافة</Text></TouchableOpacity></View>
        </View></View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.light,
  },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  equipmentModal: { backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, paddingBottom: 30, maxHeight: '80%' },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: COLORS.dark, textAlign: 'right', marginBottom: 12 },
  equipmentPickerList: { maxHeight: 220 },
  equipmentPickerItem: { padding: 12, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, marginBottom: 7, flexDirection: 'row', justifyContent: 'space-between' },
  equipmentPickerItemActive: { borderColor: COLORS.accent, backgroundColor: '#fffaf0' },
  pickerName: { color: COLORS.dark, fontWeight: 'bold' },
  pickerRate: { color: COLORS.accent, fontSize: 12 },
  selectedEquipment: { color: COLORS.primary, fontWeight: 'bold', marginVertical: 8, textAlign: 'right' },
  addDateHint: { color: COLORS.secondary, fontSize: 12, textAlign: 'right', marginBottom: 8 },
  durationBox: { backgroundColor: '#EEF6FB', borderRadius: 10, padding: 11, marginTop: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRightWidth: 3, borderRightColor: COLORS.primary },
  durationLabel: { color: COLORS.secondary, fontSize: 12, fontWeight: '600' },
  durationValue: { color: COLORS.primary, fontSize: 16, fontWeight: 'bold' },
  fridayBox: { alignItems: 'flex-end' },
  fridayValue: { color: '#6B4E8A', fontSize: 16, fontWeight: 'bold' },
  addEquipmentButton: { borderWidth: 1, borderColor: COLORS.accent, borderRadius: 8, padding: 11, marginTop: 10, alignItems: 'center' },
  addEquipmentText: { color: COLORS.accent, fontWeight: 'bold' },
  itemAddedAt: { color: COLORS.secondary, fontSize: 11, marginTop: 6, textAlign: 'right' },
  modalActions: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginTop: 8 },
  keyboardContainer: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorText: {
    fontSize: 16,
    color: COLORS.danger,
    fontWeight: '500',
  },
  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
    marginRight: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
    flex: 1,
  },
  content: {
    flex: 1,
    padding: 16,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: 12,
  },
  infoBox: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.primary,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  label: {
    fontSize: 13,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  value: {
    fontSize: 13,
    color: COLORS.dark,
    fontWeight: '600',
  },
  summaryBox: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
    borderLeftColor: COLORS.accent,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  summaryLabel: {
    fontSize: 13,
    color: COLORS.secondary,
    fontWeight: '500',
  },
  summaryValue: {
    fontSize: 13,
    color: COLORS.dark,
    fontWeight: 'bold',
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 8,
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
  notesInput: {
    textAlignVertical: 'top',
  },
  dateBtn: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  hint: {
    color: COLORS.secondary,
    fontSize: 12,
  },
  remainingBox: {
    backgroundColor: COLORS.light,
    borderRadius: 8,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  itemBox: {
    backgroundColor: COLORS.light,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.accent,
  },
  itemName: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.dark,
    marginBottom: 8,
  },
  itemDetail: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  itemLabel: {
    fontSize: 12,
    color: COLORS.secondary,
  },
  itemValue: {
    fontSize: 12,
    color: COLORS.dark,
    fontWeight: '600',
  },
  itemInput: {
    minWidth: 120,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    color: COLORS.dark,
    textAlign: 'right',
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
    marginBottom: 8,
  },
  counterButton: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: COLORS.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  counterButtonText: { color: COLORS.primary, fontSize: 21, lineHeight: 23, fontWeight: '600' },
  counterValue: { minWidth: 24, textAlign: 'center', color: COLORS.dark, fontSize: 16, fontWeight: 'bold' },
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
});
