import React, { useEffect, useState } from 'react';
import { Alert, Image, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, COMPANY_INFO } from '@/constants/company';
import { DAILY_BACKUP_ENABLED_KEY, chooseBackupFolder, createBackupFile, exportBackup, getBackupFolder, importBackup, shareBackup, shareBackupToGoogleDrive } from '@/utils/backup';
import { CompanySettings, DEFAULT_COMPANY_SETTINGS, getCompanySettings, saveCompanySettings } from '@/utils/company-settings';

const NOTIFICATIONS_KEY = 'notifications_enabled';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [dailyBackupEnabled, setDailyBackupEnabled] = useState(false);
  const [localFolderSelected, setLocalFolderSelected] = useState(false);
  const [driveFolderSelected, setDriveFolderSelected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [companySettings, setCompanySettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [headerSaving, setHeaderSaving] = useState(false);
  const [headerExpanded, setHeaderExpanded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(NOTIFICATIONS_KEY).then(value => {
      if (value !== null) setNotificationsEnabled(value === 'true');
    });
    Promise.all([AsyncStorage.getItem(DAILY_BACKUP_ENABLED_KEY), getBackupFolder('local'), getBackupFolder('googleDrive')]).then(([enabled, localFolder, driveFolder]) => {
      setDailyBackupEnabled(enabled === 'true');
      setLocalFolderSelected(Boolean(localFolder));
      setDriveFolderSelected(Boolean(driveFolder));
    });
    getCompanySettings().then(setCompanySettings);
  }, []);

  const toggleNotifications = async (value: boolean) => {
    setNotificationsEnabled(value);
    await AsyncStorage.setItem(NOTIFICATIONS_KEY, String(value));
    Alert.alert('إدارة الإشعارات', value ? 'تم تفعيل الإشعارات' : 'تم إيقاف الإشعارات');
  };

  const chooseFolder = async (kind: 'local' | 'googleDrive') => {
    try {
      const folder = await chooseBackupFolder(kind);
      if (folder) {
        if (kind === 'local') setLocalFolderSelected(true);
        else setDriveFolderSelected(true);
        Alert.alert('تم اختيار المجلد', kind === 'local' ? 'تم اختيار مجلد النسخة المحلية. سيُحفظ ملف يومي بعد الساعة 8 مساءً.' : 'تم اختيار مجلد Google Drive. سيُحفظ ملف يومي بعد الساعة 8 مساءً عند توفر صلاحية الكتابة.');
      }
    } catch {
      Alert.alert('تعذر اختيار المجلد', 'اختر مجلدًا يمكن للتطبيق الكتابة بداخله.');
    }
  };

  const toggleDailyBackup = async (value: boolean) => {
    if (value && (!localFolderSelected || !driveFolderSelected)) {
      Alert.alert('اختر المجلدين أولًا', 'اختر مجلد النسخة المحلية ومجلد Google Drive ثم فعّل النسخ اليومية.');
      return;
    }
    setDailyBackupEnabled(value);
    await AsyncStorage.setItem(DAILY_BACKUP_ENABLED_KEY, String(value));
  };

  const updateHeader = (key: keyof CompanySettings, value: string) => setCompanySettings(current => ({ ...current, [key]: value }));

  const chooseLogo = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true, multiple: false });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const destination = `${FileSystem.documentDirectory}company-logo-${Date.now()}.png`;
      await FileSystem.copyAsync({ from: result.assets[0].uri, to: destination });
      updateHeader('logoUri', destination);
      Alert.alert('تم اختيار الشعار', 'اضغط حفظ بيانات الترويسة لاعتماد الشعار في الفواتير.');
    } catch {
      Alert.alert('تعذر اختيار الشعار', 'اختر صورة PNG أو JPG من الهاتف.');
    }
  };

  const saveHeader = async () => {
    setHeaderSaving(true);
    try {
      await saveCompanySettings(companySettings);
      Alert.alert('تم الحفظ', 'تم تحديث بيانات الترويسة والشعار بنجاح.');
    } catch {
      Alert.alert('خطأ', 'تعذر حفظ بيانات الترويسة.');
    } finally {
      setHeaderSaving(false);
    }
  };

  const runAction = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_BACKUP_FILE') {
        Alert.alert('ملف غير صالح', 'هذا الملف ليس نسخة احتياطية صالحة لتطبيق بن سعد.');
      } else {
        Alert.alert('خطأ', 'تعذر تنفيذ العملية، حاول مرة أخرى.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const counts = await importBackup();
      if (counts) {
        Alert.alert('تم الاستيراد', `تم استيراد ${counts.invoices} فاتورة و${counts.customers} عميل و${counts.equipments} معدة.`);
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'INVALID_BACKUP_FILE') {
        Alert.alert('ملف غير صالح', 'هذا الملف ليس نسخة احتياطية صالحة لتطبيق بن سعد.');
      } else {
        Alert.alert('خطأ', 'تعذر استيراد النسخة الاحتياطية.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 32) }]} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}><Image source={require('../../../assets/images/ben-saad-logo.png')} style={{ width: 62, height: 62 }} resizeMode="contain" /></View>
          <View style={styles.heroText}><Text style={styles.title}>الإعدادات</Text><Text style={styles.subtitle}>{COMPANY_INFO.fullName}</Text></View>
        </View>

        <Text style={styles.groupTitle}>إدارة الإشعارات</Text>
        <View style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.rowIcon}><Text>🔔</Text></View>
            <View style={styles.rowText}><Text style={styles.rowTitle}>إشعارات التطبيق</Text><Text style={styles.rowHint}>تنبيهات إنشاء وتحديث الفواتير</Text></View>
            <Switch value={notificationsEnabled} onValueChange={toggleNotifications} trackColor={{ false: '#CBD5DE', true: `${COLORS.accent}88` }} thumbColor={notificationsEnabled ? COLORS.accent : '#f4f4f4'} />
          </View>
        </View>

        <Text style={styles.groupTitle}>بيانات ترويسة الفاتورة</Text>
        <View style={styles.card}>
          <TouchableOpacity style={styles.headerToggle} onPress={() => setHeaderExpanded(value => !value)} activeOpacity={0.75}>
            <View style={styles.rowIcon}><Text>🧾</Text></View>
            <View style={styles.rowText}><Text style={styles.rowTitle}>تعديل بيانات الترويسة</Text><Text style={styles.rowHint}>الشعار وبيانات المؤسسة الظاهرة في الفاتورة</Text></View>
            <Text style={styles.chevron}>{headerExpanded ? '⌃' : '‹'}</Text>
          </TouchableOpacity>
          {headerExpanded && <View style={styles.headerEditor}>
          <View style={styles.logoEditor}>
            <Image source={companySettings.logoUri ? { uri: companySettings.logoUri } : require('../../../assets/images/ben-saad-logo.png')} style={styles.logoPreview} resizeMode="contain" />
            <View style={styles.logoEditorText}><Text style={styles.rowTitle}>شعار المؤسسة</Text><Text style={styles.rowHint}>يظهر في الفاتورة وملف PDF</Text><TouchableOpacity style={styles.chooseLogoBtn} onPress={chooseLogo}><Text style={styles.chooseLogoText}>اختيار شعار من الهاتف</Text></TouchableOpacity></View>
          </View>
          <HeaderInput label="اسم المؤسسة" value={companySettings.fullName} onChangeText={value => updateHeader('fullName', value)} />
          <HeaderInput label="النشاط أو الوصف" value={companySettings.activity} onChangeText={value => updateHeader('activity', value)} />
          <HeaderInput label="العنوان" value={companySettings.address} onChangeText={value => updateHeader('address', value)} />
          <HeaderInput label="رقم الهاتف الأول" value={companySettings.phone1} onChangeText={value => updateHeader('phone1', value)} keyboardType="phone-pad" />
          <HeaderInput label="رقم الهاتف الثاني" value={companySettings.phone2} onChangeText={value => updateHeader('phone2', value)} keyboardType="phone-pad" />
          <HeaderInput label="البريد الإلكتروني" value={companySettings.email} onChangeText={value => updateHeader('email', value)} keyboardType="email-address" />
          <HeaderInput label="نص أسفل الفاتورة" value={companySettings.footerText} onChangeText={value => updateHeader('footerText', value)} />
          <TouchableOpacity style={styles.saveHeaderBtn} onPress={saveHeader} disabled={headerSaving}><Text style={styles.saveHeaderText}>{headerSaving ? 'جارٍ الحفظ...' : 'حفظ بيانات الترويسة'}</Text></TouchableOpacity>
          </View>}
        </View>

        <Text style={styles.groupTitle}>النسخ الاحتياطي اليومي</Text>
        <View style={styles.card}>
          <View style={styles.settingRow}>
            <View style={styles.rowIcon}><Text>📅</Text></View>
            <View style={styles.rowText}><Text style={styles.rowTitle}>نسخة يومية تلقائية</Text><Text style={styles.rowHint}>يوقظها Android تقريبًا عند الساعة 8 مساءً دون فتح الواجهة</Text></View>
            <Switch value={dailyBackupEnabled} onValueChange={toggleDailyBackup} trackColor={{ false: '#CBD5DE', true: `${COLORS.accent}88` }} thumbColor={dailyBackupEnabled ? COLORS.accent : '#f4f4f4'} />
          </View>
          <Action icon="📱" title="اختيار مجلد النسخة المحلية" hint={localFolderSelected ? 'تم اختيار المجلد المحلي' : 'اختر مجلدًا لحفظ نسخة الهاتف'} onPress={() => chooseFolder('local')} />
          <Action icon="☁️" title="اختيار مجلد Google Drive" hint={driveFolderSelected ? 'تم اختيار مجلد Google Drive' : 'اختر مجلد Drive من نافذة النظام'} onPress={() => chooseFolder('googleDrive')} last />
        </View>

        <Text style={styles.groupTitle}>إدارة النسخ الاحتياطية</Text>
        <View style={styles.card}>
          <Action icon="💾" title="إنشاء نسخة احتياطية" hint="حفظ نسخة JSON من العملاء والمعدات والفواتير" onPress={() => runAction(async () => { const path = await createBackupFile(); Alert.alert('تم الحفظ', `تم حفظ النسخة داخل التطبيق. يمكنك مشاركتها من الخيارات أدناه.\n${path}`); })} />
          <Action icon="📤" title="تصدير البيانات" hint="إرسال ملف النسخة إلى تطبيق آخر" onPress={() => runAction(exportBackup)} />
          <Action icon="📥" title="استيراد البيانات" hint="استعادة نسخة محفوظة على الهاتف" onPress={handleImport} last />
        </View>

        <Text style={styles.groupTitle}>المشاركة والحفظ السحابي</Text>
        <View style={styles.card}>
          <Action icon="📎" title="مشاركة النسخة الاحتياطية" hint="مشاركة الملف عبر واتساب أو البريد أو أي تطبيق" onPress={() => runAction(() => shareBackup())} />
          <Action icon="☁️" title="حفظ في Google Drive" hint="يفتح قائمة المشاركة لاختيار تطبيق Google Drive" onPress={() => runAction(shareBackupToGoogleDrive)} last />
        </View>

        <View style={styles.note}><Text style={styles.noteTitle}>ملاحظة مهمة</Text><Text style={styles.noteText}>بعد اختيار المجلدين وتفعيل النسخ، يوقظ Android التطبيق تلقائيًا تقريبًا عند الساعة 8 مساءً لإنشاء نسخة يومية واحدة من البيانات وكتابتها في الوجهتين دون تكرار. قد يؤخر Android الموعد قليلًا بسبب وضع توفير البطارية، ويجب فتح التطبيق مرة واحدة بعد تثبيت النسخة لضبط المنبه ومنح صلاحيات المجلدين.</Text></View>
        {busy && <Text style={styles.busy}>جارٍ تنفيذ العملية...</Text>}
      </ScrollView>
    </View>
  );
}

function Action({ icon, title, hint, onPress, last = false }: { icon: string; title: string; hint: string; onPress: () => void; last?: boolean }) {
  return <TouchableOpacity style={[styles.action, last && styles.lastAction]} onPress={onPress} activeOpacity={0.75}>
    <View style={styles.rowIcon}><Text>{icon}</Text></View><View style={styles.rowText}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.rowHint}>{hint}</Text></View><Text style={styles.chevron}>‹</Text>
  </TouchableOpacity>;
}

function HeaderInput({ label, value, onChangeText, keyboardType = 'default' }: { label: string; value: string; onChangeText: (value: string) => void; keyboardType?: 'default' | 'phone-pad' | 'email-address' }) {
  return <View style={styles.headerInputWrap}><Text style={styles.headerInputLabel}>{label}</Text><TextInput value={value} onChangeText={onChangeText} keyboardType={keyboardType} style={styles.headerInput} textAlign="right" placeholder={label} placeholderTextColor={COLORS.secondary} /></View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.light },
  content: { padding: 16 },
  hero: { backgroundColor: COLORS.primary, borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', marginBottom: 22, borderBottomWidth: 4, borderBottomColor: COLORS.accent },
  heroIcon: { width: 68, height: 68, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  heroIconText: { color: COLORS.accent, fontSize: 28 },
  heroText: { flex: 1 },
  title: { color: '#fff', fontSize: 23, fontWeight: 'bold', textAlign: 'right' },
  subtitle: { color: '#C5D2DE', fontSize: 11, marginTop: 5, textAlign: 'right' },
  groupTitle: { color: COLORS.primary, fontSize: 14, fontWeight: 'bold', textAlign: 'right', marginBottom: 8, marginTop: 4 },
  card: { backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 13, marginBottom: 18, elevation: 2 },
  settingRow: { flexDirection: 'row', alignItems: 'center', minHeight: 70 },
  headerToggle: { flexDirection: 'row', alignItems: 'center', minHeight: 70 },
  headerEditor: { borderTopWidth: 1, borderTopColor: COLORS.gray, paddingTop: 4 },
  action: { flexDirection: 'row', alignItems: 'center', minHeight: 72, borderBottomWidth: 1, borderBottomColor: COLORS.gray },
  lastAction: { borderBottomWidth: 0 },
  rowIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: '#EEF6FB', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  rowText: { flex: 1 },
  rowTitle: { color: COLORS.dark, fontSize: 14, fontWeight: 'bold', textAlign: 'right' },
  rowHint: { color: COLORS.secondary, fontSize: 10, marginTop: 4, textAlign: 'right' },
  chevron: { color: COLORS.accent, fontSize: 27, marginLeft: 8 },
  note: { backgroundColor: '#FFF8E7', borderRightWidth: 3, borderRightColor: COLORS.warning, borderRadius: 10, padding: 12, marginTop: 2 },
  noteTitle: { color: COLORS.dark, fontWeight: 'bold', textAlign: 'right', fontSize: 12, marginBottom: 5 },
  noteText: { color: COLORS.secondary, fontSize: 11, lineHeight: 18, textAlign: 'right' },
  busy: { color: COLORS.primary, textAlign: 'center', fontSize: 12, marginTop: 14 },
  logoEditor: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: COLORS.gray, marginBottom: 8 },
  logoPreview: { width: 88, height: 88, borderRadius: 12, backgroundColor: '#F5F7FA', marginRight: 12 },
  logoEditorText: { flex: 1, alignItems: 'flex-end' },
  chooseLogoBtn: { backgroundColor: COLORS.primary, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 8, marginTop: 8 },
  chooseLogoText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  headerInputWrap: { marginVertical: 5 },
  headerInputLabel: { color: COLORS.secondary, fontSize: 10, textAlign: 'right', marginBottom: 4 },
  headerInput: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, color: COLORS.dark, paddingHorizontal: 10, paddingVertical: 9, fontSize: 13 },
  saveHeaderBtn: { backgroundColor: COLORS.accent, borderRadius: 10, paddingVertical: 12, alignItems: 'center', marginTop: 10, marginBottom: 8 },
  saveHeaderText: { color: '#fff', fontSize: 13, fontWeight: '800' },
});
