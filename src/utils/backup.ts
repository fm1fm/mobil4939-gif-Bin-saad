import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Alert, Platform } from 'react-native';
import { getCustomers, getEquipments, getInvoices } from './database';

const BACKUP_APP_ID = 'ben-saad-rental';
const BACKUP_VERSION = 1;
export const BACKUP_FOLDER_KEY = 'daily_backup_folder_uri';
export const DAILY_BACKUP_ENABLED_KEY = 'daily_backup_enabled';
export const DAILY_BACKUP_LAST_DATE_KEY = 'daily_backup_last_date';

type BackupPayload = {
  app: string;
  version: number;
  exportedAt: string;
  customers: unknown[];
  equipments: unknown[];
  invoices: unknown[];
};

export const createBackupPayload = async (): Promise<BackupPayload> => ({
  app: BACKUP_APP_ID,
  version: BACKUP_VERSION,
  exportedAt: new Date().toISOString(),
  customers: await getCustomers(),
  equipments: await getEquipments(),
  invoices: await getInvoices(),
});

export const createBackupFile = async (): Promise<string> => {
  const payload = await createBackupPayload();
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}-${String(now.getSeconds()).padStart(2, '0')}`;
  const fileName = `${stamp}.json`;
  const filePath = `${FileSystem.documentDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(filePath, JSON.stringify(payload, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return filePath;
};

export const chooseDailyBackupFolder = async (): Promise<string | null> => {
  if (Platform.OS !== 'android') throw new Error('ANDROID_ONLY');
  const result = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!result.granted) return null;
  await AsyncStorage.setItem(BACKUP_FOLDER_KEY, result.directoryUri);
  return result.directoryUri;
};

export const getDailyBackupFolder = () => AsyncStorage.getItem(BACKUP_FOLDER_KEY);

export const saveBackupToFolder = async (directoryUri: string, date = new Date()): Promise<string> => {
  const payload = await createBackupPayload();
  const stamp = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}_${String(date.getHours()).padStart(2, '0')}-${String(date.getMinutes()).padStart(2, '0')}-${String(date.getSeconds()).padStart(2, '0')}`;
  const fileName = stamp;
  const fileUri = await FileSystem.StorageAccessFramework.createFileAsync(directoryUri, fileName, 'application/json');
  await FileSystem.StorageAccessFramework.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2));
  return fileUri;
};

/** Runs once on the first app opening of each day when the user enabled the feature. */
export const runDailyBackupIfDue = async (): Promise<boolean> => {
  const values = await AsyncStorage.multiGet([DAILY_BACKUP_ENABLED_KEY, BACKUP_FOLDER_KEY, DAILY_BACKUP_LAST_DATE_KEY]);
  const enabled = values[0][1];
  const folderUri = values[1][1];
  const lastDate = values[2][1];
  const today = new Date().toISOString().slice(0, 10);
  if (enabled !== 'true' || !folderUri || lastDate === today) return false;
  try {
    await saveBackupToFolder(folderUri, new Date());
    await AsyncStorage.setItem(DAILY_BACKUP_LAST_DATE_KEY, today);
    return true;
  } catch {
    return false;
  }
};

export const shareBackup = async (title = 'مشاركة النسخة الاحتياطية'): Promise<void> => {
  const filePath = await createBackupFile();
  if (!(await Sharing.isAvailableAsync())) {
    Alert.alert('خطأ', 'المشاركة غير متاحة على هذا الجهاز');
    return;
  }
  await Sharing.shareAsync(filePath, {
    mimeType: 'application/json',
    dialogTitle: title,
    UTI: 'public.json',
  });
};

export const exportBackup = async (): Promise<void> => {
  await shareBackup('تصدير بيانات بن سعد');
};

export const shareBackupToGoogleDrive = async (): Promise<void> => {
  await shareBackup('حفظ النسخة الاحتياطية في Google Drive');
};

const isValidBackup = (value: unknown): value is BackupPayload => {
  if (!value || typeof value !== 'object') return false;
  const payload = value as Partial<BackupPayload>;
  return payload.app === BACKUP_APP_ID
    && Array.isArray(payload.customers)
    && Array.isArray(payload.equipments)
    && Array.isArray(payload.invoices);
};

export const importBackup = async (): Promise<{ invoices: number; customers: number; equipments: number } | null> => {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/json', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]?.uri) return null;

  const raw = await FileSystem.readAsStringAsync(result.assets[0].uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('INVALID_BACKUP_FILE');
  }
  if (!isValidBackup(parsed)) throw new Error('INVALID_BACKUP_FILE');

  await AsyncStorage.multiSet([
    ['customers', JSON.stringify(parsed.customers)],
    ['equipments', JSON.stringify(parsed.equipments)],
    ['invoices', JSON.stringify(parsed.invoices)],
  ]);
  return {
    customers: parsed.customers.length,
    equipments: parsed.equipments.length,
    invoices: parsed.invoices.length,
  };
};
