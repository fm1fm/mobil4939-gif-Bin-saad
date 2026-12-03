import { Alert } from 'react-native';
import { Invoice } from './database';
import { formatInvoiceNumber } from './invoice-number';

/**
 * أنواع التنبيهات
 */
export enum NotificationType {
  SUCCESS = 'success',
  ERROR = 'error',
  WARNING = 'warning',
  INFO = 'info',
}

/**
 * إظهار تنبيه نجاح
 */
export const showSuccessAlert = (
  title: string,
  message: string,
  onPress?: () => void
) => {
  Alert.alert(title, message, [
    {
      text: 'حسناً',
      onPress: onPress,
      style: 'default',
    },
  ]);
};

/**
 * إظهار تنبيه خطأ
 */
export const showErrorAlert = (
  title: string,
  message: string,
  onPress?: () => void
) => {
  Alert.alert(title, message, [
    {
      text: 'حسناً',
      onPress: onPress,
      style: 'default',
    },
  ]);
};

/**
 * إظهار تنبيه تحذير
 */
export const showWarningAlert = (
  title: string,
  message: string,
  onConfirm?: () => void,
  onCancel?: () => void
) => {
  Alert.alert(title, message, [
    {
      text: 'إلغاء',
      onPress: onCancel,
      style: 'cancel',
    },
    {
      text: 'تأكيد',
      onPress: onConfirm,
      style: 'destructive',
    },
  ]);
};

/**
 * إظهار تنبيه معلومات
 */
export const showInfoAlert = (
  title: string,
  message: string,
  onPress?: () => void
) => {
  Alert.alert(title, message, [
    {
      text: 'حسناً',
      onPress: onPress,
      style: 'default',
    },
  ]);
};

/**
 * تنبيه الفاتورة المنشأة
 */
export const showInvoiceCreatedAlert = (
  invoiceId: string,
  onPress?: () => void
) => {
  showSuccessAlert(
    'تم إنشاء الفاتورة',
    `تم إنشاء الفاتورة رقم ${formatInvoiceNumber(invoiceId)} بنجاح`,
    onPress
  );
};

/**
 * تنبيه الفاتورة المحدثة
 */
export const showInvoiceUpdatedAlert = (onPress?: () => void) => {
  showSuccessAlert('تم التحديث', 'تم تحديث الفاتورة بنجاح', onPress);
};

/**
 * تنبيه حذف الفاتورة
 */
export const showDeleteInvoiceAlert = (onConfirm?: () => void) => {
  showWarningAlert(
    'تأكيد الحذف',
    'هل أنت متأكد من حذف هذه الفاتورة؟ لا يمكن التراجع عن هذا الإجراء.',
    onConfirm
  );
};

/**
 * تنبيه العميل المنشأ
 */
export const showCustomerCreatedAlert = (customerName: string, onPress?: () => void) => {
  showSuccessAlert(
    'تم إضافة العميل',
    `تم إضافة العميل ${customerName} بنجاح`,
    onPress
  );
};

/**
 * تنبيه المعدة المنشأة
 */
export const showEquipmentCreatedAlert = (
  equipmentName: string,
  onPress?: () => void
) => {
  showSuccessAlert(
    'تم إضافة المعدة',
    `تم إضافة المعدة ${equipmentName} بنجاح`,
    onPress
  );
};

/**
 * تنبيه المبالغ المتبقية
 */
export const showPendingPaymentsAlert = (totalRemaining: number) => {
  showWarningAlert(
    'تنبيه: مبالغ متبقية',
    `لديك مبالغ متبقية بقيمة ${totalRemaining.toLocaleString('en-US', { maximumFractionDigits: 0 })} ر.ي من العملاء`
  );
};

/**
 * تنبيه خطأ في الحفظ
 */
export const showSaveErrorAlert = (error?: string) => {
  showErrorAlert(
    'خطأ في الحفظ',
    error || 'حدث خطأ أثناء حفظ البيانات. يرجى المحاولة مرة أخرى.'
  );
};

/**
 * تنبيه خطأ في التحميل
 */
export const showLoadErrorAlert = (error?: string) => {
  showErrorAlert(
    'خطأ في التحميل',
    error || 'حدث خطأ أثناء تحميل البيانات. يرجى المحاولة مرة أخرى.'
  );
};

/**
 * تنبيه حقل مفقود
 */
export const showMissingFieldAlert = (fieldName: string) => {
  showErrorAlert('حقل مفقود', `يرجى ملء حقل ${fieldName}`);
};

/**
 * تنبيه بيانات غير صحيحة
 */
export const showInvalidDataAlert = (message: string) => {
  showErrorAlert('بيانات غير صحيحة', message);
};

/**
 * تنبيه تأكيد الحذف
 */
export const showDeleteConfirmAlert = (
  itemName: string,
  onConfirm?: () => void
) => {
  showWarningAlert(
    'تأكيد الحذف',
    `هل أنت متأكد من حذف ${itemName}؟ لا يمكن التراجع عن هذا الإجراء.`,
    onConfirm
  );
};

/**
 * تنبيه بدون اتصال بالإنترنت
 */
export const showOfflineAlert = () => {
  showInfoAlert(
    'بدون اتصال',
    'التطبيق يعمل بدون اتصال بالإنترنت. جميع البيانات محفوظة محلياً على جهازك.'
  );
};

/**
 * تنبيه النسخ الاحتياطية
 */
export const showBackupAlert = (onConfirm?: () => void) => {
  showWarningAlert(
    'نسخة احتياطية',
    'هل تريد عمل نسخة احتياطية من البيانات؟',
    onConfirm
  );
};

/**
 * تنبيه تصدير البيانات
 */
export const showExportAlert = (onConfirm?: () => void) => {
  showWarningAlert(
    'تصدير البيانات',
    'هل تريد تصدير جميع البيانات؟',
    onConfirm
  );
};

/**
 * تنبيه عام
 */
export const showAlert = (
  title: string,
  message: string,
  type: NotificationType = NotificationType.INFO,
  onPress?: () => void
) => {
  switch (type) {
    case NotificationType.SUCCESS:
      showSuccessAlert(title, message, onPress);
      break;
    case NotificationType.ERROR:
      showErrorAlert(title, message, onPress);
      break;
    case NotificationType.WARNING:
      showWarningAlert(title, message, onPress);
      break;
    case NotificationType.INFO:
    default:
      showInfoAlert(title, message, onPress);
      break;
  }
};
