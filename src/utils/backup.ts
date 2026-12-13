import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Alert, Platform } from 'react-native';
import { getCustomers, getEquipments, getInvoices } from './database';

const BACKUP_APP_ID = 'ben-saad-rental';
const BACKUP_VERSION = 1;
export const BACKUP_FOLDER_KEY = 'daily_backup_folder_uri';
export const LOCAL_BACKUP_FOLDER_KEY = 'daily_local_backup_folder_uri';
export const GOOGLE_DRIVE_BACKUP_FOLDER_KEY = 'daily_google_drive_backup_folder_uri';
export const DAILY_BACKUP_ENABLED_KEY = 'daily_backup_enabled';
export const DAILY_BACKUP_LAST_DATE_KEY = 'daily_backup_last_date';
export const DAILY_BACKUP_LOCK_KEY = 'daily_backup_lock';
export const DAILY_BACKUP_HOUR = 20;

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
  const fileName = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;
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
  await AsyncStorage.setItem(LOCAL_BACKUP_FOLDER_KEY, result.directoryUri);
  return result.directoryUri;
};

export const getDailyBackupFolder = () => AsyncStorage.getItem(BACKUP_FOLDER_KEY);

export const chooseBackupFolder = async (kind: 'local' | 'googleDrive'): Promise<string | null> => {
  if (Platform.OS !== 'android') throw new Error('ANDROID_ONLY');
  const result = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!result.granted) return null;
  const key = kind === 'local' ? LOCAL_BACKUP_FOLDER_KEY : GOOGLE_DRIVE_BACKUP_FOLDER_KEY;
  await AsyncStorage.setItem(key, result.directoryUri);
  if (kind === 'local') await AsyncStorage.setItem(BACKUP_FOLDER_KEY, result.directoryUri);
  return result.directoryUri;
};

export const getBackupFolder = (kind: 'local' | 'googleDrive') =>
  AsyncStorage.getItem(kind === 'local' ? LOCAL_BACKUP_FOLDER_KEY : GOOGLE_DRIVE_BACKUP_FOLDER_KEY);

export const saveBackupToFolder = async (directoryUri: string, date = new Date()): Promise<string> => {
  const payload = await createBackupPayload();
  const fileName = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}.json`;
  const fileUri = await FileSystem.StorageAccessFramework.createFileAsync(directoryUri, fileName, 'application/json');
  await FileSystem.StorageAccessFramework.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2));
  return fileUri;
};

const dailyFileUriKey = (kind: 'local' | 'googleDrive', date: Date) =>
  `daily_backup_file_uri_${kind}_${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const saveDailyBackupToFolder = async (
  kind: 'local' | 'googleDrive',
  directoryUri: string,
  date: Date,
  payload: BackupPayload,
): Promise<string> => {
  const key = dailyFileUriKey(kind, date);
  const existingFileUri = await AsyncStorage.getItem(key);
  const content = JSON.stringify(payload, null, 2);
  if (existingFileUri) {
    try {
      await FileSystem.StorageAccessFramework.writeAsStringAsync(existingFileUri, content);
      return existingFileUri;
    } catch {
      await AsyncStorage.removeItem(key);
    }
  }
  const fileName = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}.json`;
  const fileUri = await FileSystem.StorageAccessFramework.createFileAsync(directoryUri, fileName, 'application/json');
  await FileSystem.StorageAccessFramework.writeAsStringAsync(fileUri, content);
  await AsyncStorage.setItem(key, fileUri);
  return fileUri;
};

const runDailyBackup = async (requireBackupHour: boolean): Promise<boolean> => {
  const values = await AsyncStorage.multiGet([DAILY_BACKUP_ENABLED_KEY, LOCAL_BACKUP_FOLDER_KEY, GOOGLE_DRIVE_BACKUP_FOLDER_KEY, BACKUP_FOLDER_KEY, DAILY_BACKUP_LAST_DATE_KEY]);
  const enabled = values[0][1];
  const localFolderUri = values[1][1] || values[3][1];
  const driveFolderUri = values[2][1];
  const lastDate = values[4][1];
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  if (enabled !== 'true' || (!localFolderUri && !driveFolderUri) || (requireBackupHour && now.getHours() < DAILY_BACKUP_HOUR) || lastDate === today) return false;
  const lockTime = await AsyncStorage.getItem(DAILY_BACKUP_LOCK_KEY);
  if (lockTime && Date.now() - Number(lockTime) < 10 * 60 * 1000) return false;
  await AsyncStorage.setItem(DAILY_BACKUP_LOCK_KEY, String(Date.now()));
  try {
    const payload = await createBackupPayload();
    if (localFolderUri) await saveDailyBackupToFolder('local', localFolderUri, now, payload);
    if (driveFolderUri && driveFolderUri !== localFolderUri) await saveDailyBackupToFolder('googleDrive', driveFolderUri, now, payload);
    await AsyncStorage.setItem(DAILY_BACKUP_LAST_DATE_KEY, today);
    return true;
  } catch {
    return false;
  } finally {
    await AsyncStorage.removeItem(DAILY_BACKUP_LOCK_KEY);
  }
};

/** Fallback for devices that do not allow the background alarm to run. */
export const runDailyBackupIfDue = () => runDailyBackup(true);

/** Called by the native Android alarm at approximately 20:00 local time. */
export const runScheduledDailyBackup = () => runDailyBackup(false);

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
