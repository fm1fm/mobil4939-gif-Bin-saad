import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { COMPANY_INFO } from '@/constants/company';
import { COMPANY_LOGO_DATA_URI } from '@/constants/company-logo';

export const COMPANY_SETTINGS_KEY = 'company_invoice_header_settings';

export type CompanySettings = {
  name: string;
  fullName: string;
  activity: string;
  address: string;
  phone1: string;
  phone2: string;
  email: string;
  website: string;
  footerText: string;
  logoUri?: string;
};

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  name: COMPANY_INFO.name,
  fullName: COMPANY_INFO.fullName,
  activity: 'لتأجير العدد اليدوية والسقالات ولوازم البناء',
  address: COMPANY_INFO.address,
  phone1: COMPANY_INFO.phone1,
  phone2: COMPANY_INFO.phone2,
  email: COMPANY_INFO.email,
  website: COMPANY_INFO.website,
  footerText: 'شكراً لتعاملكم معنا',
};

let cachedSettings: CompanySettings = DEFAULT_COMPANY_SETTINGS;

export const getCompanySettings = async (): Promise<CompanySettings> => {
  try {
    const raw = await AsyncStorage.getItem(COMPANY_SETTINGS_KEY);
    if (raw) cachedSettings = { ...DEFAULT_COMPANY_SETTINGS, ...JSON.parse(raw) };
  } catch (error) {
    console.warn('Company settings read error:', error);
  }
  return cachedSettings;
};

export const getCachedCompanySettings = () => cachedSettings;

export const saveCompanySettings = async (settings: CompanySettings) => {
  cachedSettings = { ...DEFAULT_COMPANY_SETTINGS, ...settings };
  await AsyncStorage.setItem(COMPANY_SETTINGS_KEY, JSON.stringify(cachedSettings));
  return cachedSettings;
};

export const getCompanyLogoDataUri = async (settings?: CompanySettings) => {
  const current = settings ?? await getCompanySettings();
  if (!current.logoUri) return COMPANY_LOGO_DATA_URI;
  try {
    const lower = current.logoUri.toLowerCase();
    const mime = lower.endsWith('.jpg') || lower.endsWith('.jpeg') ? 'image/jpeg' : 'image/png';
    const base64 = await FileSystem.readAsStringAsync(current.logoUri, { encoding: FileSystem.EncodingType.Base64 });
    return `data:${mime};base64,${base64}`;
  } catch (error) {
    console.warn('Company logo read error:', error);
    return COMPANY_LOGO_DATA_URI;
  }
};
