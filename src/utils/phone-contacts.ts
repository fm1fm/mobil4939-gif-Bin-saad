import * as Contacts from 'expo-contacts';

export type PhoneContact = {
  id: string;
  name: string;
  phone: string;
  address: string;
};

export const normalizePhone = (phone: string) =>
  String(phone ?? '').replace(/\D/g, '').replace(/^00967/, '967').replace(/^0/, '967');

export const getPhoneContacts = async (): Promise<PhoneContact[]> => {
  if (!(await Contacts.isAvailableAsync())) {
    throw new Error('CONTACTS_UNAVAILABLE');
  }
  const currentPermission = await Contacts.getPermissionsAsync();
  const permission = currentPermission.status === 'granted'
    ? currentPermission
    : await Contacts.requestPermissionsAsync();
  if (permission.status !== 'granted') {
    throw new Error('CONTACTS_PERMISSION_DENIED');
  }

  // نطلب أرقام الهاتف فقط؛ بعض إصدارات Android تفشل عند طلب العناوين معها.
  let result: Awaited<ReturnType<typeof Contacts.getContactsAsync>>;
  try {
    // لا نرسل pageSize أو sort؛ بعض إصدارات Android تفشل عند تمريرها إلى
    // getContactsAsync رغم أنها موجودة في تعريف TypeScript.
    result = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] });
  } catch (error) {
    console.error('Contacts read error:', error);
    try {
      // احتياطي للأجهزة التي لا تتعامل مع طلب fields بشكل صحيح.
      result = await Contacts.getContactsAsync();
    } catch (fallbackError) {
      console.error('Contacts fallback read error:', fallbackError);
      throw new Error('CONTACTS_READ_FAILED');
    }
  }

  return (result.data || [])
    .map(contact => {
      const phoneNumbers = Array.isArray(contact.phoneNumbers) ? contact.phoneNumbers : [];
      const phoneEntry = phoneNumbers.find(item => item?.number || item?.digits);
      const phone = String(phoneEntry?.number || phoneEntry?.digits || '').trim();
      return {
        id: contact.id || `${contact.name}-${phone}`,
        name: contact.name?.trim() || 'جهة اتصال بدون اسم',
        phone,
        address: '',
      };
    })
    .filter(contact => contact.phone.length > 0);
};

/**
 * يفتح منتقي جهات الاتصال الأصلي في Android ويعيد جهة واحدة فقط.
 * هذا يتجاوز مشاكل بعض الأجهزة عند قراءة القائمة كاملة عبر getContactsAsync.
 */
export const pickPhoneContact = async (): Promise<PhoneContact | null> => {
  if (!(await Contacts.isAvailableAsync())) {
    throw new Error('CONTACTS_UNAVAILABLE');
  }
  const contact = await Contacts.presentContactPickerAsync();
  if (!contact) return null;
  const phoneNumbers = Array.isArray(contact.phoneNumbers) ? contact.phoneNumbers : [];
  const phoneEntry = phoneNumbers.find(item => item?.number || item?.digits);
  const phone = String(phoneEntry?.number || phoneEntry?.digits || '').trim();
  if (!phone) throw new Error('CONTACT_WITHOUT_PHONE');
  return {
    id: contact.id || `${contact.name}-${phone}`,
    name: contact.name?.trim() || 'جهة اتصال بدون اسم',
    phone,
    address: '',
  };
};
