import AsyncStorage from '@react-native-async-storage/async-storage';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address?: string;
  createdAt: string;
}

export interface Equipment {
  id: string;
  name: string;
  dailyRate: number;
  description?: string;
  createdAt: string;
}

export interface Payment {
  id: string;
  date: string;
  amount: number;
  method: 'cash' | 'transfer' | 'card' | 'other';
  note?: string;
}

export interface InvoiceItem {
  id: string;
  equipmentId: string;
  equipmentName: string;
  quantity: number;
  pieces: number;
  /** السعر الأصلي من قائمة المعدات، ويُستخدم للإجمالي قبل الخصم. */
  defaultDailyRate?: number;
  /** السعر المعتمد داخل هذه الفاتورة، ويُستخدم للإجمالي بعد الخصم. */
  dailyRate: number;
  /** عدد القطع التي تم تسليمها فعلياً؛ الفواتير القديمة تعتبر مكتملة التسليم. */
  returnedPieces?: number;
  /** تاريخ تسليم القطع المسجلة، بصيغة ISO. */
  returnedAt?: string;
  /** تاريخ إضافة المعدة إلى الفاتورة، ويختلف عن تاريخ بدء الفاتورة عند الإضافة لاحقاً. */
  addedAt?: string;
  deliveryRecords?: Array<{ pieces: number; date: string }>;
}

export interface Invoice {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: InvoiceItem[];
  startDate: string;
  endDate: string;
  days: number;
  dayDiscountDays: number;
  subtotal: number;
  dayDiscount: number;
  cashDiscount: number;
  total: number;
  paid: number;
  remaining: number;
  payments: Payment[];
  notes: string;
  createdAt: string;
  /** تاريخ اكتمال سداد الفاتورة بالكامل، ويستخدم لتصنيف التقارير الشهرية. */
  completionDate?: string;
  status: 'active' | 'completed' | 'cancelled';
}

const safeNumber = (value: unknown, fallback = 0): number => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  const normalized = String(value ?? '')
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[٬,]/g, '')
    .replace(/٫/g, '.')
    .replace(/[^0-9.+-]/g, '');
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const safeString = (value: unknown, fallback = ''): string =>
  value === null || value === undefined ? fallback : String(value);

export const normalizeCustomerPhone = (phone: string) =>
  String(phone ?? '').replace(/\D/g, '').replace(/^00967/, '967').replace(/^0/, '967');

/**
 * توحيد الفواتير القديمة قبل عرضها.
 * يحمي التطبيق من ملفات backup أو بيانات AsyncStorage التي لا تحتوي
 * على بعض الحقول أو تحتوي أرقامًا محفوظة كنصوص.
 */
export const normalizeInvoice = (raw: unknown, index = 0): Invoice => {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = (...keys: string[]) => keys.map(key => source[key]).find(value => value !== undefined && value !== null);
  const items = Array.isArray(pick('items', 'equipmentItems', 'rentalItems', 'invoiceItems'))
    ? (pick('items', 'equipmentItems', 'rentalItems', 'invoiceItems') as unknown[])
    : [];
  const normalizedItems: InvoiceItem[] = items.map((item, itemIndex) => {
    const current = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const itemPick = (...keys: string[]) =>
      keys.map(key => current[key]).find(value => value !== undefined && value !== null);
    return {
      id: safeString(itemPick('id', 'itemId'), `${Date.now()}-${index}-${itemIndex}`),
      equipmentId: safeString(itemPick('equipmentId', 'equipment_id')),
      equipmentName: safeString(itemPick('equipmentName', 'name', 'equipment'), 'معدات غير محددة'),
      // الكمية القديمة محفوظة للتوافق فقط؛ التطبيق يعتمد الآن على عدد القطع.
      quantity: 1,
      pieces: safeNumber(itemPick('pieces', 'count', 'pieceCount', 'quantity', 'qty'), 1),
      defaultDailyRate: safeNumber(itemPick('defaultDailyRate', 'listDailyRate', 'equipmentDailyRate', 'dailyRate', 'dailyPrice', 'pricePerDay', 'price', 'rate')),
      dailyRate: safeNumber(itemPick('dailyRate', 'rentalPrice', 'unitPrice', 'pricePerDay', 'dailyPrice', 'price', 'rate')),
      returnedPieces: Math.min(
        safeNumber(itemPick('pieces', 'count', 'pieceCount', 'quantity', 'qty'), 1),
        itemPick('returnedPieces', 'deliveredPieces', 'returnedCount') === undefined
          ? safeNumber(itemPick('pieces', 'count', 'pieceCount', 'quantity', 'qty'), 1)
          : Math.max(0, safeNumber(itemPick('returnedPieces', 'deliveredPieces', 'returnedCount'))),
      ),
      returnedAt: safeString(itemPick('returnedAt', 'deliveryDate', 'deliveredAt')) || undefined,
      addedAt: safeString(itemPick('addedAt', 'rentalStartDate', 'itemStartDate')) || undefined,
      deliveryRecords: Array.isArray(itemPick('deliveryRecords', 'deliveries'))
        ? (itemPick('deliveryRecords', 'deliveries') as unknown[]).map(record => {
            const value = (record && typeof record === 'object' ? record : {}) as Record<string, unknown>;
            return { pieces: Math.max(0, safeNumber(value.pieces)), date: safeString(value.date, new Date().toISOString()) };
          })
        : undefined,
    };
  });

  const days = safeNumber(pick('days', 'rentalDays', 'duration'), 1);
  const calculatedSubtotal = normalizedItems.reduce(
    (sum, item) => sum + item.dailyRate * item.pieces * days,
    0
  );
  const storedSubtotal = safeNumber(pick('subtotal', 'subTotal', 'grossTotal', 'beforeDiscount', 'totalBeforeDiscount'));
  const subtotal = storedSubtotal > 0 ? storedSubtotal : calculatedSubtotal;
  const dayDiscountDays = safeNumber(pick('dayDiscountDays', 'discountDays'));
  const storedDayDiscount = safeNumber(pick('dayDiscount', 'dayDiscountAmount', 'discountAmount'));
  const dayDiscount = storedDayDiscount > 0
    ? storedDayDiscount
    : normalizedItems.reduce((sum, item) => sum + item.dailyRate * item.pieces, 0) * dayDiscountDays;
  const cashDiscount = safeNumber(pick('cashDiscount', 'cashDiscountAmount', 'cashDiscountValue'));
  const calculatedTotal = Math.max(0, subtotal - dayDiscount - cashDiscount);
  const storedTotal = safeNumber(pick('total', 'finalTotal', 'netTotal', 'afterDiscount', 'totalAfterDiscount'));
  const total = storedTotal > 0 ? storedTotal : calculatedTotal;
  const paid = safeNumber(pick('paid', 'paidAmount', 'amountPaid'));
  const storedRemaining = safeNumber(pick('remaining', 'remainingAmount', 'amountRemaining'));
  const rawPayments = pick('payments', 'paymentHistory', 'paymentsHistory');
  const normalizedPayments: Payment[] = Array.isArray(rawPayments)
    ? rawPayments.map((payment, paymentIndex) => {
        const current = (payment && typeof payment === 'object' ? payment : {}) as Record<string, unknown>;
        const method = safeString(current.method, 'other') as Payment['method'];
        return {
          id: safeString(current.id, `payment-${index}-${paymentIndex}`),
          date: safeString(current.date, safeString(current.createdAt, new Date().toISOString())),
          amount: safeNumber(current.amount ?? current.value),
          method: ['cash', 'transfer', 'card', 'other'].includes(method) ? method : 'other',
          note: safeString(current.note),
        };
      }).filter(payment => payment.amount > 0)
    : paid > 0
      ? [{ id: `legacy-payment-${index}`, date: safeString(pick('createdAt', 'date', 'invoiceDate'), new Date().toISOString()), amount: paid, method: 'other', note: 'دفعة سابقة قبل تفعيل سجل الدفعات' }]
      : [];
  const effectivePaid = normalizedPayments.length > 0
    ? normalizedPayments.reduce((sum, payment) => sum + payment.amount, 0)
    : paid;

  const allItemsReturned = normalizedItems.every(item => (item.returnedPieces ?? item.pieces) >= item.pieces);
  const status = allItemsReturned && effectivePaid >= total && total > 0 ? 'completed' : 'active';

  return {
    id: safeString(pick('id', 'invoiceId', 'number'), `${Date.now()}-${index}`),
    customerId: safeString(pick('customerId', 'customer_id')),
    customerName: safeString(pick('customerName', 'customer', 'name'), 'عميل غير محدد'),
    customerPhone: safeString(pick('customerPhone', 'phone', 'customer_phone')),
    items: normalizedItems,
    startDate: safeString(pick('startDate', 'rentalStartDate', 'fromDate'), new Date().toISOString()),
    endDate: safeString(pick('endDate', 'rentalEndDate', 'toDate'), new Date().toISOString()),
    days,
    dayDiscountDays,
    subtotal,
    dayDiscount,
    cashDiscount,
    total,
    paid: effectivePaid,
    remaining: Math.max(0, total - effectivePaid),
    payments: normalizedPayments,
    notes: safeString(pick('notes', 'note')),
    createdAt: safeString(pick('createdAt', 'date', 'invoiceDate'), new Date().toISOString()),
    completionDate: safeString(pick('completionDate', 'completedAt', 'paidAt')) || undefined,
    status,
  };
};

// Customers
export const addCustomer = async (customer: Omit<Customer, 'id' | 'createdAt'>) => {
  try {
    const customers = await getCustomers();
    const normalizedPhone = normalizeCustomerPhone(customer.phone);
    const duplicate = customers.find(existing => normalizeCustomerPhone(existing.phone) === normalizedPhone);
    if (normalizedPhone && duplicate) {
      throw new Error('CUSTOMER_PHONE_EXISTS');
    }
    const newCustomer: Customer = {
      ...customer,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    };
    customers.push(newCustomer);
    await AsyncStorage.setItem('customers', JSON.stringify(customers));
    return newCustomer;
  } catch (error) {
    console.error('Error adding customer:', error);
    throw error;
  }
};

/** يحفظ العميل المدخل مباشرة داخل الفاتورة أو يحدّث بياناته إذا كان الهاتف مسجلاً. */
export const saveCustomerFromInvoice = async (customer: Omit<Customer, 'id' | 'createdAt'>) => {
  const name = customer.name.trim();
  const phone = customer.phone.trim();
  if (!name || !phone) throw new Error('CUSTOMER_DATA_REQUIRED');
  const customers = await getCustomers();
  const normalizedPhone = normalizeCustomerPhone(phone);
  const existing = customers.find(item => normalizedPhone && normalizeCustomerPhone(item.phone) === normalizedPhone);
  if (existing) {
    if (existing.name !== name || existing.phone !== phone) {
      return (await updateCustomer(existing.id, { name, phone })) ?? { ...existing, name, phone };
    }
    return existing;
  }
  return addCustomer({ ...customer, name, phone });
};

export const getCustomers = async (): Promise<Customer[]> => {
  try {
    const data = await AsyncStorage.getItem('customers');
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Error getting customers:', error);
    return [];
  }
};

export const updateCustomer = async (id: string, updates: Partial<Customer>) => {
  try {
    const customers = await getCustomers();
    if (updates.phone !== undefined) {
      const normalizedPhone = normalizeCustomerPhone(updates.phone);
      const duplicate = customers.find(existing => existing.id !== id && normalizeCustomerPhone(existing.phone) === normalizedPhone);
      if (normalizedPhone && duplicate) {
        throw new Error('CUSTOMER_PHONE_EXISTS');
      }
    }
    const index = customers.findIndex(c => c.id === id);
    if (index !== -1) {
      customers[index] = { ...customers[index], ...updates };
      await AsyncStorage.setItem('customers', JSON.stringify(customers));
      return customers[index];
    }
  } catch (error) {
    console.error('Error updating customer:', error);
    throw error;
  }
};

export const deleteCustomer = async (id: string) => {
  try {
    const customers = await getCustomers();
    const filtered = customers.filter(c => c.id !== id);
    await AsyncStorage.setItem('customers', JSON.stringify(filtered));
  } catch (error) {
    console.error('Error deleting customer:', error);
    throw error;
  }
};

// Equipment
export const addEquipment = async (equipment: Omit<Equipment, 'id' | 'createdAt'>) => {
  try {
    const equipments = await getEquipments();
    const newEquipment: Equipment = {
      ...equipment,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    };
    equipments.push(newEquipment);
    await AsyncStorage.setItem('equipments', JSON.stringify(equipments));
    return newEquipment;
  } catch (error) {
    console.error('Error adding equipment:', error);
    throw error;
  }
};

export const getEquipments = async (): Promise<Equipment[]> => {
  try {
    const data = await AsyncStorage.getItem('equipments');
    const parsed = data ? JSON.parse(data) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((raw, index) => {
      const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      return {
        id: safeString(item.id, `equipment-${index}`),
        name: safeString(item.name, 'معدات غير محددة'),
        dailyRate: safeNumber(item.dailyRate ?? item.dailyPrice ?? item.price),
        description: safeString(item.description),
        createdAt: safeString(item.createdAt, new Date().toISOString()),
      } satisfies Equipment;
    });
  } catch (error) {
    console.error('Error getting equipments:', error);
    return [];
  }
};

export const updateEquipment = async (id: string, updates: Partial<Equipment>) => {
  try {
    const equipments = await getEquipments();
    const index = equipments.findIndex(e => e.id === id);
    if (index !== -1) {
      equipments[index] = { ...equipments[index], ...updates };
      await AsyncStorage.setItem('equipments', JSON.stringify(equipments));
      return equipments[index];
    }
  } catch (error) {
    console.error('Error updating equipment:', error);
    throw error;
  }
};

export const deleteEquipment = async (id: string) => {
  try {
    const equipments = await getEquipments();
    const filtered = equipments.filter(e => e.id !== id);
    await AsyncStorage.setItem('equipments', JSON.stringify(filtered));
  } catch (error) {
    console.error('Error deleting equipment:', error);
    throw error;
  }
};

// Invoices
export const addInvoice = async (invoice: Omit<Invoice, 'id' | 'createdAt'>) => {
  try {
    const invoices = await getInvoices();
    const completionDate = new Date().toISOString();
    const paymentComplete = invoice.total > 0 && invoice.paid >= invoice.total;
    const normalizedItems = invoice.items.map(item => {
      const returnedPieces = Math.max(0, Math.min(item.pieces, item.returnedPieces ?? 0));
      if (!paymentComplete || returnedPieces >= item.pieces) return { ...item, returnedPieces, deliveryRecords: item.deliveryRecords ?? [] };
      const remainingPieces = item.pieces - returnedPieces;
      return { ...item, returnedPieces: item.pieces, returnedAt: completionDate, deliveryRecords: [...(item.deliveryRecords ?? []), { pieces: remainingPieces, date: completionDate }] };
    });
    const newInvoice: Invoice = {
      ...invoice,
      items: normalizedItems,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
      completionDate: paymentComplete ? completionDate : undefined,
    };
    newInvoice.remaining = Math.max(0, newInvoice.total - newInvoice.paid);
    newInvoice.status = paymentComplete && newInvoice.total > 0 ? 'completed' : 'active';
    invoices.push(newInvoice);
    await AsyncStorage.setItem('invoices', JSON.stringify(invoices));
    return newInvoice;
  } catch (error) {
    console.error('Error adding invoice:', error);
    throw error;
  }
};

export const getInvoices = async (): Promise<Invoice[]> => {
  try {
    const data = await AsyncStorage.getItem('invoices');
    const parsed = data ? JSON.parse(data) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.map(normalizeInvoice);
  } catch (error) {
    console.error('Error getting invoices:', error);
    return [];
  }
};

export const getInvoiceById = async (id: string): Promise<Invoice | null> => {
  try {
    const invoices = await getInvoices();
    return invoices.find(i => i.id === id) || null;
  } catch (error) {
    console.error('Error getting invoice:', error);
    return null;
  }
};

export const updateInvoice = async (id: string, updates: Partial<Invoice>) => {
  try {
    const invoices = await getInvoices();
    const index = invoices.findIndex(i => i.id === id);
    if (index !== -1) {
      const previousInvoice = invoices[index];
      const nextInvoice = { ...previousInvoice, ...updates };
      const paymentComplete = nextInvoice.status !== 'cancelled'
        && nextInvoice.total > 0
        && nextInvoice.paid >= nextInvoice.total;
      if (paymentComplete && !nextInvoice.completionDate && previousInvoice.status !== 'completed') {
        nextInvoice.completionDate = new Date().toISOString();
        const completionDate = nextInvoice.completionDate;
        nextInvoice.items = nextInvoice.items.map(item => {
          const returnedPieces = Math.max(0, Math.min(item.pieces, item.returnedPieces ?? 0));
          const remainingPieces = Math.max(0, item.pieces - returnedPieces);
          if (remainingPieces === 0) return item;
          return {
            ...item,
            returnedPieces: item.pieces,
            returnedAt: completionDate,
            deliveryRecords: [
              ...(item.deliveryRecords ?? []),
              { pieces: remainingPieces, date: completionDate },
            ],
          };
        });
      }
      const allItemsReturned = nextInvoice.items.every(item => (item.returnedPieces ?? item.pieces) >= item.pieces);
      nextInvoice.remaining = Math.max(0, nextInvoice.total - nextInvoice.paid);
      nextInvoice.status = allItemsReturned && nextInvoice.paid >= nextInvoice.total && nextInvoice.total > 0
        ? 'completed'
        : 'active';
      invoices[index] = nextInvoice;
      await AsyncStorage.setItem('invoices', JSON.stringify(invoices));
      return invoices[index];
    }
  } catch (error) {
    console.error('Error updating invoice:', error);
    throw error;
  }
};

export const addPayment = async (invoiceId: string, payment: Omit<Payment, 'id'>) => {
  const invoices = await getInvoices();
  const index = invoices.findIndex(invoice => invoice.id === invoiceId);
  if (index === -1) throw new Error('INVOICE_NOT_FOUND');
  const invoice = invoices[index];
  const newPayment: Payment = { ...payment, id: `payment-${Date.now()}` };
  const payments = [...invoice.payments, newPayment];
  const paid = payments.reduce((sum, item) => sum + item.amount, 0);
  const remaining = Math.max(0, invoice.total - paid);
  const allItemsReturned = invoice.items.every(item => (item.returnedPieces ?? item.pieces) >= item.pieces);
  const completedNow = allItemsReturned && paid >= invoice.total && invoice.total > 0;
  invoices[index] = {
    ...invoice,
    payments,
    paid,
    remaining,
    status: completedNow ? 'completed' : 'active',
    completionDate: completedNow && invoice.status !== 'completed' ? new Date().toISOString() : invoice.completionDate,
  };
  await AsyncStorage.setItem('invoices', JSON.stringify(invoices));
  return invoices[index];
};

export const deleteInvoice = async (id: string) => {
  try {
    const invoices = await getInvoices();
    const filtered = invoices.filter(i => i.id !== id);
    await AsyncStorage.setItem('invoices', JSON.stringify(filtered));
  } catch (error) {
    console.error('Error deleting invoice:', error);
    throw error;
  }
};

// Calculate days between two dates
export const calculateDays = (startDate: string, endDate: string): number => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = Math.abs(end.getTime() - start.getTime());
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(1, diffDays);
};

/** عدد أيام الجمعة الواقعة ضمن مدة الإيجار، مع احتساب يوم البداية. */
export const countFridaysInRentalPeriod = (startDate: string, endDate: string): number => {
  const start = new Date(startDate);
  const end = new Date(endDate);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return 0;

  const rentalDays = calculateDays(startDate, endDate);
  const cursor = new Date(start);
  cursor.setHours(12, 0, 0, 0);
  let fridays = 0;

  for (let day = 0; day < rentalDays; day += 1) {
    if (cursor.getDay() === 5) fridays += 1;
    cursor.setDate(cursor.getDate() + 1);
  }

  return fridays;
};

// Calculate invoice totals
export const calculateInvoiceTotals = (
  items: InvoiceItem[],
  dayDiscount: number = 0,
  cashDiscount: number = 0
) => {
  // الإجمالي قبل الخصم = عدد الأيام (مضمّن في dailyRate) × عدد القطع × السعر اليومي.
  const subtotal = items.reduce((sum, item) => {
    return sum + (item.dailyRate * item.pieces);
  }, 0);

  // الإجمالي بعد الخصم = الإجمالي قبل الخصم - خصم المدة - الخصم النقدي.
  const total = Math.max(0, subtotal - Math.max(0, dayDiscount) - Math.max(0, cashDiscount));
  return {
    subtotal,
    total,
    dayDiscount,
    cashDiscount,
  };
};

export const getItemDefaultDailyRate = (item: InvoiceItem): number =>
  Math.max(0, item.defaultDailyRate ?? item.dailyRate);

/** عدد أيام الإيجار لمعدة، مع احتساب يوم البداية كأول يوم. */
export const calculateItemRentalDays = (startDate: string, endDate: string): number => {
  const start = new Date(startDate).getTime();
  const end = new Date(endDate).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 1;
  return Math.max(1, Math.ceil((Math.max(start, end) - start) / (1000 * 60 * 60 * 24)));
};

export const getInvoiceItemCharge = (item: InvoiceItem, invoice: Invoice, asOf = new Date()): number => {
  const returnedPieces = Math.max(0, Math.min(item.pieces, item.returnedPieces ?? item.pieces));
  const activePieces = Math.max(0, item.pieces - returnedPieces);
  const records = item.deliveryRecords?.length
    ? item.deliveryRecords
    : returnedPieces > 0
      ? [{ pieces: returnedPieces, date: item.returnedAt || invoice.endDate }]
      : [];
  const returnedCharge = records.reduce(
    (sum, record) => sum + item.dailyRate * Math.min(record.pieces, item.pieces) * calculateItemRentalDays(invoice.startDate, record.date),
    0,
  );
  const activeDays = activePieces > 0
    ? calculateItemRentalDays(invoice.startDate, asOf.toISOString())
    : 0;
  return returnedCharge + item.dailyRate * activePieces * activeDays;
};

/** يحسب المستحق الحالي: القطع المسلّمة تُغلق بتاريخ تسليمها والبقية حتى تاريخ الفحص. */
export const calculateAccruedInvoiceTotals = (invoice: Invoice, asOf = new Date()) => {
  const subtotal = invoice.items.reduce((sum, item) => sum + getInvoiceItemCharge(item, invoice, asOf), 0);
  const total = Math.max(0, subtotal - Math.max(0, invoice.dayDiscount) - Math.max(0, invoice.cashDiscount));
  return {
    subtotal,
    total,
    remaining: Math.max(0, total - invoice.paid),
    allItemsReturned: invoice.items.every(item => (item.returnedPieces ?? item.pieces) >= item.pieces),
  };
};
