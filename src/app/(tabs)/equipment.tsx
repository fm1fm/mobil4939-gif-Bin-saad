import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Image, Modal, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { COLORS } from '@/constants/company';
import { addEquipment, deleteEquipment, Equipment, getEquipments, updateEquipment } from '@/utils/database';

export default function EquipmentScreen() {
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Equipment | null>(null);
  const [name, setName] = useState('');
  const [dailyRate, setDailyRate] = useState('');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => setEquipments(await getEquipments()), []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const openForm = (equipment?: Equipment) => {
    setEditing(equipment ?? null);
    setName(equipment?.name ?? '');
    setDailyRate(equipment ? String(equipment.dailyRate) : '');
    setDescription(equipment?.description ?? '');
    setModalVisible(true);
  };

  const save = async () => {
    const cleanName = name.trim();
    const rate = Math.max(0, Number(dailyRate.replace(/,/g, '')) || 0);
    if (!cleanName) { Alert.alert('تنبيه', 'اكتب اسم المعدة أولاً'); return; }
    if (editing) await updateEquipment(editing.id, { name: cleanName, dailyRate: rate, description: description.trim() });
    else await addEquipment({ name: cleanName, dailyRate: rate, description: description.trim() });
    setModalVisible(false);
    load();
  };

  const remove = (equipment: Equipment) => Alert.alert('تأكيد الحذف', `هل تريد حذف معدة ${equipment.name}؟`, [
    { text: 'إلغاء', style: 'cancel' },
    { text: 'حذف', style: 'destructive', onPress: async () => { await deleteEquipment(equipment.id); load(); } },
  ]);

  return <View style={styles.container}>
    <View style={styles.header}><Image source={require('../../../assets/images/ben-saad-logo.png')} style={{ width: 44, height: 44, marginLeft: 8 }} resizeMode="contain" /><Text style={styles.title}>المعدات</Text><TouchableOpacity style={styles.addButton} onPress={() => openForm()}><Text style={styles.addText}>+ إضافة معدة</Text></TouchableOpacity></View>
    <FlatList data={equipments} keyExtractor={item => item.id} contentContainerStyle={styles.list} ListEmptyComponent={<Text style={styles.empty}>لا توجد معدات مضافة</Text>} renderItem={({ item }) => <View style={styles.card}>
      <View style={styles.cardInfo}><Text style={styles.name}>{item.name}</Text><Text style={styles.rate}>{item.dailyRate.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي / يوم</Text>{item.description ? <Text style={styles.description}>{item.description}</Text> : null}</View>
      <View style={styles.actions}><TouchableOpacity style={styles.editButton} onPress={() => openForm(item)}><Text style={styles.editText}>تعديل</Text></TouchableOpacity><TouchableOpacity style={styles.deleteButton} onPress={() => remove(item)}><Text style={styles.deleteText}>حذف</Text></TouchableOpacity></View>
    </View>} />
    <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}><View style={styles.overlay}><View style={styles.modal}>
      <Text style={styles.modalTitle}>{editing ? 'تعديل المعدة' : 'إضافة معدة جديدة'}</Text>
      <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="اسم المعدة" placeholderTextColor={COLORS.secondary} />
      <TextInput style={styles.input} value={dailyRate} onChangeText={setDailyRate} placeholder="سعر الإيجار اليومي (ر.ي)" keyboardType="decimal-pad" placeholderTextColor={COLORS.secondary} />
      <TextInput style={[styles.input, styles.notes]} value={description} onChangeText={setDescription} placeholder="الوصف (اختياري)" multiline placeholderTextColor={COLORS.secondary} />
      <View style={styles.modalActions}><TouchableOpacity style={styles.cancel} onPress={() => setModalVisible(false)}><Text style={styles.cancelText}>إلغاء</Text></TouchableOpacity><TouchableOpacity style={styles.save} onPress={save}><Text style={styles.saveText}>حفظ</Text></TouchableOpacity></View>
    </View></View></Modal>
  </View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.light },
  header: { backgroundColor: COLORS.primary, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#fff', fontSize: 22, fontWeight: 'bold' },
  addButton: { backgroundColor: COLORS.accent, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9 },
  addText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  list: { padding: 12, paddingBottom: 32 },
  empty: { textAlign: 'center', color: COLORS.secondary, marginTop: 40, fontSize: 15 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 13, marginBottom: 9, borderRightWidth: 3, borderRightColor: COLORS.accent, flexDirection: 'row', alignItems: 'center' },
  cardInfo: { flex: 1 },
  name: { color: COLORS.dark, fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  rate: { color: COLORS.accent, fontSize: 13, fontWeight: '600' },
  description: { color: COLORS.secondary, fontSize: 11, marginTop: 3 },
  actions: { gap: 6, marginLeft: 8 },
  editButton: { backgroundColor: '#eef5ff', borderRadius: 6, paddingHorizontal: 9, paddingVertical: 6 },
  editText: { color: COLORS.primary, fontSize: 11, fontWeight: 'bold' },
  deleteButton: { backgroundColor: '#fff0ef', borderRadius: 6, paddingHorizontal: 9, paddingVertical: 6 },
  deleteText: { color: COLORS.danger, fontSize: 11, fontWeight: 'bold' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modal: { backgroundColor: '#fff', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 20, paddingBottom: 30 },
  modalTitle: { color: COLORS.dark, fontSize: 18, fontWeight: 'bold', textAlign: 'right', marginBottom: 14 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 12, color: COLORS.dark, marginBottom: 10, textAlign: 'right' },
  notes: { minHeight: 70, textAlignVertical: 'top' },
  modalActions: { flexDirection: 'row', gap: 10, justifyContent: 'flex-end', marginTop: 4 },
  cancel: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 22, paddingVertical: 11 },
  cancelText: { color: COLORS.secondary, fontWeight: 'bold' },
  save: { backgroundColor: COLORS.primary, borderRadius: 8, paddingHorizontal: 28, paddingVertical: 11 },
  saveText: { color: '#fff', fontWeight: 'bold' },
});
