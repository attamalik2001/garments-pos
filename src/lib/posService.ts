import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  buildItemSummary,
  clampInt,
  clampNumber,
  computeTotalStock,
  generateDocId,
  generateReceiptNumber,
  MAX_SIZES,
  sanitizeSku,
  sanitizeText,
} from './validation';
import {
  CartItem,
  CurrencySymbol,
  DailyBalanceStatus,
  DailyCashBalance,
  DiscountType,
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseRecord,
  Garment,
  GarmentCategory,
  HeldOrder,
  HeldOrderLineItem,
  LedgerEntry,
  LedgerEntryType,
  LedgerParty,
  LedgerPaymentMethod,
  PartyType,
  PaymentMethod,
  StaffMember,
  StaffPayType,
  StaffStatus,
  StoreSettings,
  TransactionLineItem,
  TransactionRecord,
} from '../types';
import { STARTER_GARMENTS } from '../data/starterCatalog';

export const DEFAULT_STORE_SETTINGS: Omit<StoreSettings, 'ownerId'> = {
  storeName: 'Loom & Ledger Apparel',
  address: '142 Mercer Street, Suite 1B',
  phone: '(555) 234-8910',
  taxRate: 8.0,
  currency: '$',
  receiptFooter: 'Exchanges and store credit accepted within 14 days with tags attached.',
  lowStockThreshold: 5,
};

export function subscribeStoreSettings(
  ownerId: string,
  onData: (settings: StoreSettings | null) => void,
  onError: (err: Error) => void
) {
  const path = `stores/${ownerId}`;
  const ref = doc(db, 'stores', ownerId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as StoreSettings);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function ensureStoreSettings(ownerId: string): Promise<void> {
  const path = `stores/${ownerId}`;
  const ref = doc(db, 'stores', ownerId);
  try {
    await setDoc(ref, {
      ownerId,
      storeName: DEFAULT_STORE_SETTINGS.storeName,
      address: DEFAULT_STORE_SETTINGS.address,
      phone: DEFAULT_STORE_SETTINGS.phone,
      taxRate: DEFAULT_STORE_SETTINGS.taxRate,
      currency: DEFAULT_STORE_SETTINGS.currency,
      receiptFooter: DEFAULT_STORE_SETTINGS.receiptFooter,
      lowStockThreshold: DEFAULT_STORE_SETTINGS.lowStockThreshold,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveStoreSettings(
  ownerId: string,
  exists: boolean,
  input: {
    storeName: string;
    address: string;
    phone: string;
    taxRate: number;
    currency: CurrencySymbol;
    receiptFooter: string;
    lowStockThreshold: number;
  }
): Promise<void> {
  const path = `stores/${ownerId}`;
  const ref = doc(db, 'stores', ownerId);
  const cleanPayload = {
    storeName: sanitizeText(input.storeName, 80) || DEFAULT_STORE_SETTINGS.storeName,
    address: sanitizeText(input.address, 200),
    phone: sanitizeText(input.phone, 32),
    taxRate: clampNumber(input.taxRate, 0, 30, 2),
    currency: input.currency,
    receiptFooter: sanitizeText(input.receiptFooter, 200),
    lowStockThreshold: clampInt(input.lowStockThreshold, 1, 500),
    updatedAt: serverTimestamp(),
  };

  try {
    if (!exists) {
      await setDoc(ref, {
        ownerId,
        ...cleanPayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, cleanPayload);
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export function subscribeGarments(
  ownerId: string,
  onData: (garments: Garment[]) => void,
  onError: (err: Error) => void
) {
  const path = 'garments';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => {
      const list: Garment[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Garment, 'id'>),
      }));
      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export interface GarmentInput {
  sku: string;
  name: string;
  category: GarmentCategory;
  color: string;
  price: number;
  cost: number;
  imageUrl: string;
  lowStockThreshold: number;
  sizes: string[];
  sizeStock: Record<string, number>;
}

function normalizeSizesAndStock(
  rawSizes: string[],
  rawSizeStock: Record<string, number>
): { sizes: string[]; sizeStock: Record<string, number>; totalStock: number } {
  const uniqueSizes = Array.from(
    new Set(
      rawSizes
        .map((s) => sanitizeText(s, 16))
        .filter((s) => s.length > 0)
    )
  ).slice(0, MAX_SIZES);

  const finalSizes = uniqueSizes.length > 0 ? uniqueSizes : ['OS'];
  const finalStock: Record<string, number> = {};
  for (const sz of finalSizes) {
    finalStock[sz] = clampInt(rawSizeStock[sz] ?? 0, 0, 10000);
  }
  return {
    sizes: finalSizes,
    sizeStock: finalStock,
    totalStock: computeTotalStock(finalStock),
  };
}

export async function createGarment(ownerId: string, input: GarmentInput): Promise<string> {
  const id = generateDocId('grm');
  const path = `garments/${id}`;
  const { sizes, sizeStock, totalStock } = normalizeSizesAndStock(input.sizes, input.sizeStock);

  try {
    await setDoc(doc(db, 'garments', id), {
      ownerId,
      sku: sanitizeSku(input.sku),
      name: sanitizeText(input.name, 100) || 'Untitled Garment',
      category: input.category,
      color: sanitizeText(input.color, 40) || 'Neutral',
      price: clampNumber(input.price, 0, 100000, 2),
      cost: clampNumber(input.cost, 0, 100000, 2),
      imageUrl: sanitizeText(input.imageUrl, 300),
      lowStockThreshold: clampInt(input.lowStockThreshold, 0, 500),
      sizes,
      sizeStock,
      totalStock,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGarment(
  garmentId: string,
  input: GarmentInput
): Promise<void> {
  const path = `garments/${garmentId}`;
  const { sizes, sizeStock, totalStock } = normalizeSizesAndStock(input.sizes, input.sizeStock);

  try {
    await updateDoc(doc(db, 'garments', garmentId), {
      sku: sanitizeSku(input.sku),
      name: sanitizeText(input.name, 100) || 'Untitled Garment',
      category: input.category,
      color: sanitizeText(input.color, 40) || 'Neutral',
      price: clampNumber(input.price, 0, 100000, 2),
      cost: clampNumber(input.cost, 0, 100000, 2),
      imageUrl: sanitizeText(input.imageUrl, 300),
      lowStockThreshold: clampInt(input.lowStockThreshold, 0, 500),
      sizes,
      sizeStock,
      totalStock,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adjustGarmentStock(
  garment: Garment,
  nextSizeStock: Record<string, number>
): Promise<void> {
  const path = `garments/${garment.id}`;
  const cleanStock: Record<string, number> = {};
  for (const sz of garment.sizes) {
    cleanStock[sz] = clampInt(nextSizeStock[sz] ?? garment.sizeStock[sz] ?? 0, 0, 10000);
  }
  const totalStock = computeTotalStock(cleanStock);
  try {
    await updateDoc(doc(db, 'garments', garment.id), {
      sizeStock: cleanStock,
      totalStock,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGarment(garmentId: string): Promise<void> {
  const path = `garments/${garmentId}`;
  try {
    await deleteDoc(doc(db, 'garments', garmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedStarterCatalog(ownerId: string): Promise<void> {
  const batch = writeBatch(db);
  for (const item of STARTER_GARMENTS) {
    const id = generateDocId('grm');
    const totalStock = computeTotalStock(item.sizeStock);
    batch.set(doc(db, 'garments', id), {
      ownerId,
      sku: item.sku,
      name: item.name,
      category: item.category,
      color: item.color,
      price: item.price,
      cost: item.cost,
      imageUrl: item.imageUrl,
      lowStockThreshold: item.lowStockThreshold,
      sizes: item.sizes,
      sizeStock: item.sizeStock,
      totalStock,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'garments');
  }
}

export function subscribeTransactions(
  ownerId: string,
  onData: (txs: TransactionRecord[]) => void,
  onError: (err: Error) => void
) {
  const path = 'transactions';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => {
      const list: TransactionRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<TransactionRecord, 'id'>),
      }));
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis() ?? Date.now();
        const tb = b.createdAt?.toMillis() ?? Date.now();
        return tb - ta;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function fetchTransactionLineItems(
  ownerId: string,
  transactionId: string
): Promise<TransactionLineItem[]> {
  const path = `transactions/${transactionId}/lineItems`;
  try {
    const q = query(
      collection(db, 'transactions', transactionId, 'lineItems'),
      where('ownerId', '==', ownerId),
      where('transactionId', '==', transactionId)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TransactionLineItem, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CheckoutInput {
  ownerId: string;
  cart: CartItem[];
  garmentsById: Map<string, Garment>;
  paymentMethod: PaymentMethod;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  amountTendered: number;
  changeDue: number;
  customer?: LedgerParty | null;
}

export async function completeSaleTransaction(
  input: CheckoutInput
): Promise<{ transaction: TransactionRecord; items: TransactionLineItem[] }> {
  const txId = generateDocId('tx');
  const receiptNumber = generateReceiptNumber();
  const batch = writeBatch(db);

  const itemCount = clampInt(
    input.cart.reduce((sum, item) => sum + item.qty, 0),
    1,
    500
  );
  const itemSummary = buildItemSummary(input.cart);

  // Aggregate stock deductions per garment and compute cost of goods sold (COGS)
  const garmentAdjustments = new Map<string, Record<string, number>>();
  const createdLineItems: TransactionLineItem[] = [];
  let rawTotalCost = 0;

  for (const cartItem of input.cart) {
    const liId = generateDocId('li');
    const qty = clampInt(cartItem.qty, 1, 500);
    const unitPrice = clampNumber(cartItem.unitPrice, 0, 100000, 2);
    const lineTotal = clampNumber(qty * unitPrice, 0, 1000000, 2);
    const garment = input.garmentsById.get(cartItem.garmentId);
    const unitCost = clampNumber(garment?.cost ?? 0, 0, 100000, 2);
    rawTotalCost += unitCost * qty;

    const linePayload = {
      ownerId: input.ownerId,
      transactionId: txId,
      garmentId: cartItem.garmentId,
      sku: sanitizeSku(cartItem.sku),
      name: sanitizeText(cartItem.name, 100),
      size: sanitizeText(cartItem.size, 16),
      color: sanitizeText(cartItem.color, 40),
      qty,
      unitPrice,
      unitCost,
      lineTotal,
      createdAt: serverTimestamp(),
    };

    batch.set(doc(db, 'transactions', txId, 'lineItems', liId), linePayload);

    createdLineItems.push({
      id: liId,
      ...linePayload,
      createdAt: null,
    });

    if (garment) {
      const currentStockMap = garmentAdjustments.get(garment.id) ?? { ...garment.sizeStock };
      const existingQty = currentStockMap[cartItem.size] ?? 0;
      currentStockMap[cartItem.size] = Math.max(0, clampInt(existingQty - qty, 0, 10000));
      garmentAdjustments.set(garment.id, currentStockMap);
    }
  }

  const cleanSubtotal = clampNumber(input.subtotal, 0, 1000000, 2);
  const cleanDiscountAmount = clampNumber(input.discountAmount, 0, 1000000, 2);
  const totalCost = clampNumber(rawTotalCost, 0, 1000000, 2);
  const grossProfit = clampNumber(
    Math.max(0, cleanSubtotal - cleanDiscountAmount) - totalCost,
    -1000000,
    1000000,
    2
  );

  const cleanTotal = clampNumber(input.total, 0, 1000000, 2);

  const txPayload: Record<string, unknown> = {
    ownerId: input.ownerId,
    receiptNumber,
    status: 'completed' as const,
    paymentMethod: input.paymentMethod,
    subtotal: cleanSubtotal,
    discountType: input.discountType,
    discountValue: clampNumber(input.discountValue, 0, 1000000, 2),
    discountAmount: cleanDiscountAmount,
    taxRate: clampNumber(input.taxRate, 0, 30, 2),
    taxAmount: clampNumber(input.taxAmount, 0, 1000000, 2),
    total: cleanTotal,
    amountTendered: clampNumber(input.amountTendered, 0, 1000000, 2),
    changeDue: clampNumber(input.changeDue, 0, 1000000, 2),
    itemCount,
    itemSummary,
    totalCost,
    grossProfit,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.customer) {
    txPayload.customerId = input.customer.id;
    txPayload.customerName = sanitizeText(input.customer.name, 80);
  }

  batch.set(doc(db, 'transactions', txId), txPayload);

  // If charged to a customer's credit ledger, post an atomic ledger debit entry
  if (input.paymentMethod === 'credit' && input.customer && cleanTotal > 0) {
    const entryId = generateDocId('led');
    const nextBalance = clampNumber(input.customer.balance + cleanTotal, -10000000, 10000000, 2);
    const nextBilled = clampNumber(input.customer.totalBilled + cleanTotal, 0, 100000000, 2);
    const nextEntryCount = clampInt(input.customer.entryCount + 1, 0, 100000);
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;

    batch.set(doc(db, 'ledgerParties', input.customer.id, 'entries', entryId), {
      ownerId: input.ownerId,
      partyId: input.customer.id,
      partyType: 'customer',
      entryType: 'charge',
      amount: cleanTotal,
      balanceAfter: nextBalance,
      paymentMethod: 'credit',
      reference: receiptNumber,
      note: sanitizeText(`POS Sale: ${itemSummary}`, 200),
      entryDate: todayIso,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'ledgerParties', input.customer.id), {
      balance: nextBalance,
      totalBilled: nextBilled,
      totalPaid: input.customer.totalPaid,
      entryCount: nextEntryCount,
      updatedAt: serverTimestamp(),
    });
  }

  for (const [garmentId, updatedSizeStock] of garmentAdjustments.entries()) {
    const totalStock = computeTotalStock(updatedSizeStock);
    batch.update(doc(db, 'garments', garmentId), {
      sizeStock: updatedSizeStock,
      totalStock,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transactions/${txId}`);
  }

  return {
    transaction: {
      id: txId,
      ownerId: input.ownerId,
      receiptNumber,
      status: 'completed',
      paymentMethod: input.paymentMethod,
      subtotal: cleanSubtotal,
      discountType: input.discountType,
      discountValue: clampNumber(input.discountValue, 0, 1000000, 2),
      discountAmount: cleanDiscountAmount,
      taxRate: clampNumber(input.taxRate, 0, 30, 2),
      taxAmount: clampNumber(input.taxAmount, 0, 1000000, 2),
      total: cleanTotal,
      amountTendered: clampNumber(input.amountTendered, 0, 1000000, 2),
      changeDue: clampNumber(input.changeDue, 0, 1000000, 2),
      itemCount,
      itemSummary,
      totalCost,
      grossProfit,
      ...(input.customer
        ? { customerId: input.customer.id, customerName: sanitizeText(input.customer.name, 80) }
        : {}),
      createdAt: null,
      updatedAt: null,
    },
    items: createdLineItems,
  };
}

export async function refundSaleTransaction(
  ownerId: string,
  transaction: TransactionRecord,
  lineItems: TransactionLineItem[],
  garmentsById: Map<string, Garment>,
  customer?: LedgerParty | null
): Promise<void> {
  if (transaction.status === 'refunded') return;
  const batch = writeBatch(db);

  batch.update(doc(db, 'transactions', transaction.id), {
    status: 'refunded',
    updatedAt: serverTimestamp(),
  });

  // Credit back customer ledger if this was a credit sale
  if (transaction.paymentMethod === 'credit' && customer && transaction.total > 0) {
    const entryId = generateDocId('led');
    const refundAmt = clampNumber(transaction.total, 0.01, 10000000, 2);
    const nextBalance = clampNumber(customer.balance - refundAmt, -10000000, 10000000, 2);
    const nextPaid = clampNumber(customer.totalPaid + refundAmt, 0, 100000000, 2);
    const nextEntryCount = clampInt(customer.entryCount + 1, 0, 100000);
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;

    batch.set(doc(db, 'ledgerParties', customer.id, 'entries', entryId), {
      ownerId,
      partyId: customer.id,
      partyType: 'customer',
      entryType: 'payment',
      amount: refundAmt,
      balanceAfter: nextBalance,
      paymentMethod: 'credit',
      reference: transaction.receiptNumber,
      note: sanitizeText(`Refund Credit: ${transaction.receiptNumber}`, 200),
      entryDate: todayIso,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'ledgerParties', customer.id), {
      balance: nextBalance,
      totalBilled: customer.totalBilled,
      totalPaid: nextPaid,
      entryCount: nextEntryCount,
      updatedAt: serverTimestamp(),
    });
  }

  const garmentRestores = new Map<string, Record<string, number>>();
  for (const item of lineItems) {
    const garment = garmentsById.get(item.garmentId);
    if (!garment) continue;
    const stockMap = garmentRestores.get(garment.id) ?? { ...garment.sizeStock };
    if (garment.sizes.includes(item.size)) {
      stockMap[item.size] = clampInt((stockMap[item.size] ?? 0) + item.qty, 0, 10000);
      garmentRestores.set(garment.id, stockMap);
    }
  }

  for (const [garmentId, restoredSizeStock] of garmentRestores.entries()) {
    batch.update(doc(db, 'garments', garmentId), {
      sizeStock: restoredSizeStock,
      totalStock: computeTotalStock(restoredSizeStock),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `transactions/${transaction.id}`);
  }
}

export function subscribeHeldOrders(
  ownerId: string,
  onData: (orders: HeldOrder[]) => void,
  onError: (err: Error) => void
) {
  const path = 'heldOrders';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => {
      const list: HeldOrder[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<HeldOrder, 'id'>),
      }));
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis() ?? Date.now();
        const tb = b.createdAt?.toMillis() ?? Date.now();
        return tb - ta;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function parkCartOrder(
  ownerId: string,
  label: string,
  cart: CartItem[],
  subtotal: number
): Promise<void> {
  if (cart.length === 0) return;
  const orderId = generateDocId('hold');
  const batch = writeBatch(db);

  const itemCount = clampInt(
    cart.reduce((sum, item) => sum + item.qty, 0),
    1,
    500
  );

  batch.set(doc(db, 'heldOrders', orderId), {
    ownerId,
    label: sanitizeText(label, 60) || 'Fitting Room',
    itemCount,
    subtotal: clampNumber(subtotal, 0, 1000000, 2),
    itemSummary: buildItemSummary(cart),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (const item of cart) {
    const liId = generateDocId('hli');
    batch.set(doc(db, 'heldOrders', orderId, 'lineItems', liId), {
      ownerId,
      orderId,
      garmentId: item.garmentId,
      sku: sanitizeSku(item.sku),
      name: sanitizeText(item.name, 100),
      size: sanitizeText(item.size, 16),
      color: sanitizeText(item.color, 40),
      qty: clampInt(item.qty, 1, 500),
      unitPrice: clampNumber(item.unitPrice, 0, 100000, 2),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `heldOrders/${orderId}`);
  }
}

export async function recallHeldOrder(
  ownerId: string,
  orderId: string
): Promise<HeldOrderLineItem[]> {
  const path = `heldOrders/${orderId}/lineItems`;
  try {
    const q = query(
      collection(db, 'heldOrders', orderId, 'lineItems'),
      where('ownerId', '==', ownerId),
      where('orderId', '==', orderId)
    );
    const snap = await getDocs(q);
    const items: HeldOrderLineItem[] = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<HeldOrderLineItem, 'id'>),
    }));

    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    batch.delete(doc(db, 'heldOrders', orderId));
    await batch.commit();

    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// Suppliers & Customers Ledgers
// =============================================================================

export function subscribeLedgerParties(
  ownerId: string,
  onData: (parties: LedgerParty[]) => void,
  onError: (err: Error) => void
) {
  const path = 'ledgerParties';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => {
      const list: LedgerParty[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LedgerParty, 'id'>),
      }));
      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export function subscribeLedgerEntries(
  ownerId: string,
  partyId: string,
  onData: (entries: LedgerEntry[]) => void,
  onError: (err: Error) => void
) {
  const path = `ledgerParties/${partyId}/entries`;
  const q = query(
    collection(db, 'ledgerParties', partyId, 'entries'),
    where('ownerId', '==', ownerId),
    where('partyId', '==', partyId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: LedgerEntry[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LedgerEntry, 'id'>),
      }));
      list.sort((a, b) => {
        if (a.entryDate !== b.entryDate) return b.entryDate.localeCompare(a.entryDate);
        const ta = a.createdAt?.toMillis() ?? Date.now();
        const tb = b.createdAt?.toMillis() ?? Date.now();
        return tb - ta;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export interface LedgerPartyInput {
  type: PartyType;
  name: string;
  phone: string;
  address: string;
  notes: string;
  openingBalance?: number;
}

export async function createLedgerParty(
  ownerId: string,
  input: LedgerPartyInput
): Promise<string> {
  const partyId = generateDocId(input.type === 'customer' ? 'cust' : 'supp');
  const opening = clampNumber(input.openingBalance ?? 0, 0, 10000000, 2);
  const batch = writeBatch(db);

  batch.set(doc(db, 'ledgerParties', partyId), {
    ownerId,
    type: input.type,
    name: sanitizeText(input.name, 80) || 'Unnamed Account',
    phone: sanitizeText(input.phone, 32),
    address: sanitizeText(input.address, 200),
    notes: sanitizeText(input.notes, 200),
    balance: opening,
    totalBilled: opening,
    totalPaid: 0,
    entryCount: opening > 0 ? 1 : 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  if (opening > 0) {
    const entryId = generateDocId('led');
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    batch.set(doc(db, 'ledgerParties', partyId, 'entries', entryId), {
      ownerId,
      partyId,
      partyType: input.type,
      entryType: 'charge',
      amount: opening,
      balanceAfter: opening,
      paymentMethod: 'credit',
      reference: 'OPENING',
      note: 'Opening balance brought forward',
      entryDate: todayIso,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return partyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ledgerParties/${partyId}`);
  }
}

export async function updateLedgerPartyProfile(
  partyId: string,
  input: { name: string; phone: string; address: string; notes: string }
): Promise<void> {
  const path = `ledgerParties/${partyId}`;
  try {
    await updateDoc(doc(db, 'ledgerParties', partyId), {
      name: sanitizeText(input.name, 80) || 'Unnamed Account',
      phone: sanitizeText(input.phone, 32),
      address: sanitizeText(input.address, 200),
      notes: sanitizeText(input.notes, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addLedgerEntry(
  ownerId: string,
  party: LedgerParty,
  input: {
    entryType: LedgerEntryType;
    amount: number;
    paymentMethod: LedgerPaymentMethod;
    reference: string;
    note: string;
    entryDate: string;
  }
): Promise<void> {
  const cleanAmount = clampNumber(input.amount, 0.01, 10000000, 2);
  const delta = input.entryType === 'charge' ? cleanAmount : -cleanAmount;
  const nextBalance = clampNumber(party.balance + delta, -10000000, 10000000, 2);
  const nextBilled =
    input.entryType === 'charge'
      ? clampNumber(party.totalBilled + cleanAmount, 0, 100000000, 2)
      : party.totalBilled;
  const nextPaid =
    input.entryType === 'payment'
      ? clampNumber(party.totalPaid + cleanAmount, 0, 100000000, 2)
      : party.totalPaid;
  const nextCount = clampInt(party.entryCount + 1, 0, 100000);

  const entryId = generateDocId('led');
  const batch = writeBatch(db);

  batch.set(doc(db, 'ledgerParties', party.id, 'entries', entryId), {
    ownerId,
    partyId: party.id,
    partyType: party.type,
    entryType: input.entryType,
    amount: cleanAmount,
    balanceAfter: nextBalance,
    paymentMethod: input.paymentMethod,
    reference: sanitizeText(input.reference, 40),
    note: sanitizeText(input.note, 200),
    entryDate: /^\d{4}-\d{2}-\d{2}$/.test(input.entryDate)
      ? input.entryDate
      : new Date().toISOString().slice(0, 10),
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'ledgerParties', party.id), {
    balance: nextBalance,
    totalBilled: nextBilled,
    totalPaid: nextPaid,
    entryCount: nextCount,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ledgerParties/${party.id}/entries/${entryId}`);
  }
}

export async function deleteLedgerEntry(
  party: LedgerParty,
  entry: LedgerEntry
): Promise<void> {
  const delta = entry.entryType === 'charge' ? -entry.amount : entry.amount;
  const nextBalance = clampNumber(party.balance + delta, -10000000, 10000000, 2);
  const nextBilled =
    entry.entryType === 'charge'
      ? clampNumber(Math.max(0, party.totalBilled - entry.amount), 0, 100000000, 2)
      : party.totalBilled;
  const nextPaid =
    entry.entryType === 'payment'
      ? clampNumber(Math.max(0, party.totalPaid - entry.amount), 0, 100000000, 2)
      : party.totalPaid;
  const nextCount = clampInt(Math.max(0, party.entryCount - 1), 0, 100000);

  const batch = writeBatch(db);
  batch.delete(doc(db, 'ledgerParties', party.id, 'entries', entry.id));
  batch.update(doc(db, 'ledgerParties', party.id), {
    balance: nextBalance,
    totalBilled: nextBilled,
    totalPaid: nextPaid,
    entryCount: nextCount,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `ledgerParties/${party.id}/entries/${entry.id}`
    );
  }
}

export async function deleteLedgerParty(ownerId: string, partyId: string): Promise<void> {
  const path = `ledgerParties/${partyId}`;
  try {
    const q = query(
      collection(db, 'ledgerParties', partyId, 'entries'),
      where('ownerId', '==', ownerId),
      where('partyId', '==', partyId)
    );
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    batch.delete(doc(db, 'ledgerParties', partyId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// Finance: Expenses, Custom Expense Categories & Staff Payroll
// =============================================================================

export const DEFAULT_EXPENSE_CATEGORIES: string[] = [
  'Rent of Shop',
  'Electricity Bill',
  'Internet',
  'Salaries of Staff',
  'Shop Supplies & Packaging',
  'Maintenance & Repairs',
  'Marketing & Advertising',
  'Miscellaneous',
];

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function subscribeExpenses(
  ownerId: string,
  onData: (expenses: ExpenseRecord[]) => void,
  onError: (err: Error) => void
) {
  const path = 'expenses';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => {
      const list: ExpenseRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ExpenseRecord, 'id'>),
      }));
      list.sort((a, b) => {
        if (b.expenseDate !== a.expenseDate) {
          return b.expenseDate.localeCompare(a.expenseDate);
        }
        const ta = a.createdAt?.toMillis() ?? Date.now();
        const tb = b.createdAt?.toMillis() ?? Date.now();
        return tb - ta;
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export interface ExpenseInput {
  category: string;
  title: string;
  amount: number;
  expenseDate: string;
  paymentMethod: ExpensePaymentMethod;
  staffId?: string;
  staffName?: string;
  note: string;
}

export async function createExpense(
  ownerId: string,
  input: ExpenseInput
): Promise<string> {
  const expenseId = generateDocId('exp');
  const path = `expenses/${expenseId}`;
  const cleanCategory = sanitizeText(input.category, 60) || 'Miscellaneous';
  const cleanTitle = sanitizeText(input.title, 120) || cleanCategory;
  const cleanAmount = clampNumber(input.amount, 0.01, 10000000, 2);
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(input.expenseDate)
    ? input.expenseDate
    : getTodayIsoDate();

  const payload: Record<string, unknown> = {
    ownerId,
    category: cleanCategory,
    title: cleanTitle,
    amount: cleanAmount,
    expenseDate: cleanDate,
    paymentMethod: input.paymentMethod,
    note: sanitizeText(input.note, 200),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.staffId && /^[a-zA-Z0-9_\-]+$/.test(input.staffId)) {
    payload.staffId = input.staffId.slice(0, 128);
    if (input.staffName) {
      payload.staffName = sanitizeText(input.staffName, 80);
    }
  }

  try {
    await setDoc(doc(db, 'expenses', expenseId), payload);
    return expenseId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExpense(
  expenseId: string,
  input: Omit<ExpenseInput, 'staffId' | 'staffName'>
): Promise<void> {
  const path = `expenses/${expenseId}`;
  const cleanCategory = sanitizeText(input.category, 60) || 'Miscellaneous';
  const cleanTitle = sanitizeText(input.title, 120) || cleanCategory;
  const cleanAmount = clampNumber(input.amount, 0.01, 10000000, 2);
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(input.expenseDate)
    ? input.expenseDate
    : getTodayIsoDate();

  try {
    await updateDoc(doc(db, 'expenses', expenseId), {
      category: cleanCategory,
      title: cleanTitle,
      amount: cleanAmount,
      expenseDate: cleanDate,
      paymentMethod: input.paymentMethod,
      note: sanitizeText(input.note, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const path = `expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeExpenseCategories(
  ownerId: string,
  onData: (categories: ExpenseCategory[]) => void,
  onError: (err: Error) => void
) {
  const path = 'expenseCategories';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => {
      const list: ExpenseCategory[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ExpenseCategory, 'id'>),
      }));
      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export async function createExpenseCategory(
  ownerId: string,
  name: string
): Promise<string> {
  const categoryId = generateDocId('cat');
  const path = `expenseCategories/${categoryId}`;
  const cleanName = sanitizeText(name, 60);
  if (!cleanName) throw new Error('Category name is required.');

  try {
    await setDoc(doc(db, 'expenseCategories', categoryId), {
      ownerId,
      name: cleanName,
      createdAt: serverTimestamp(),
    });
    return categoryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteExpenseCategory(categoryId: string): Promise<void> {
  const path = `expenseCategories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'expenseCategories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeStaffMembers(
  ownerId: string,
  onData: (staff: StaffMember[]) => void,
  onError: (err: Error) => void
) {
  const path = 'staffMembers';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => {
      const list: StaffMember[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<StaffMember, 'id'>),
      }));
      list.sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export interface StaffMemberInput {
  name: string;
  role: string;
  phone: string;
  payType: StaffPayType;
  payRate: number;
  status: StaffStatus;
  notes: string;
}

export async function createStaffMember(
  ownerId: string,
  input: StaffMemberInput
): Promise<string> {
  const staffId = generateDocId('stf');
  const path = `staffMembers/${staffId}`;
  const maxRate = input.payType === 'percentage' ? 100 : 10000000;

  try {
    await setDoc(doc(db, 'staffMembers', staffId), {
      ownerId,
      name: sanitizeText(input.name, 80) || 'Staff Member',
      role: sanitizeText(input.role, 60) || 'Sales Associate',
      phone: sanitizeText(input.phone, 32),
      payType: input.payType,
      payRate: clampNumber(input.payRate, 0, maxRate, 2),
      status: input.status,
      notes: sanitizeText(input.notes, 200),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return staffId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStaffMember(
  staffId: string,
  input: StaffMemberInput
): Promise<void> {
  const path = `staffMembers/${staffId}`;
  const maxRate = input.payType === 'percentage' ? 100 : 10000000;

  try {
    await updateDoc(doc(db, 'staffMembers', staffId), {
      name: sanitizeText(input.name, 80) || 'Staff Member',
      role: sanitizeText(input.role, 60) || 'Sales Associate',
      phone: sanitizeText(input.phone, 32),
      payType: input.payType,
      payRate: clampNumber(input.payRate, 0, maxRate, 2),
      status: input.status,
      notes: sanitizeText(input.notes, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleStaffStatus(
  staffId: string,
  nextStatus: StaffStatus
): Promise<void> {
  const path = `staffMembers/${staffId}`;
  try {
    await updateDoc(doc(db, 'staffMembers', staffId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStaffMember(staffId: string): Promise<void> {
  const path = `staffMembers/${staffId}`;
  try {
    await deleteDoc(doc(db, 'staffMembers', staffId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// =============================================================================
// Daily Opening & Closing Cash Drawer Balances
// =============================================================================

export function subscribeDailyBalances(
  ownerId: string,
  onData: (balances: DailyCashBalance[]) => void,
  onError: (err: Error) => void
) {
  const path = 'dailyBalances';
  const q = query(collection(db, path), where('ownerId', '==', ownerId));
  return onSnapshot(
    q,
    (snap) => {
      const list: DailyCashBalance[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<DailyCashBalance, 'id'>),
      }));
      list.sort((a, b) => b.balanceDate.localeCompare(a.balanceDate));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (e) {
        onError(e as Error);
      }
    }
  );
}

export interface DailyCashBalanceInput {
  balanceDate: string;
  openingBalance: number;
  cashSales: number;
  nonCashSales: number;
  cashExpenses: number;
  cashIn: number;
  cashOut: number;
  expectedClosing: number;
  actualClosing?: number | null;
  variance?: number | null;
  status: DailyBalanceStatus;
  note: string;
}

export async function saveDailyCashBalance(
  ownerId: string,
  existingId: string | null,
  input: DailyCashBalanceInput
): Promise<string> {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(input.balanceDate)
    ? input.balanceDate
    : getTodayIsoDate();
  const safeOwnerPrefix = ownerId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 64);
  const balanceId = existingId || `bal_${safeOwnerPrefix}_${cleanDate}`.slice(0, 128);
  const path = `dailyBalances/${balanceId}`;

  const cleanOpening = clampNumber(input.openingBalance, 0, 10000000, 2);
  const cleanCashSales = clampNumber(input.cashSales, 0, 10000000, 2);
  const cleanNonCashSales = clampNumber(input.nonCashSales, 0, 10000000, 2);
  const cleanCashExpenses = clampNumber(input.cashExpenses, 0, 10000000, 2);
  const cleanCashIn = clampNumber(input.cashIn, 0, 10000000, 2);
  const cleanCashOut = clampNumber(input.cashOut, 0, 10000000, 2);
  const cleanExpected = clampNumber(input.expectedClosing, -10000000, 10000000, 2);
  const cleanNote = sanitizeText(input.note, 200);

  const hasClosing =
    input.status === 'closed' &&
    typeof input.actualClosing === 'number' &&
    Number.isFinite(input.actualClosing);
  const cleanActual = hasClosing
    ? clampNumber(input.actualClosing as number, 0, 10000000, 2)
    : null;
  const cleanVariance = hasClosing
    ? clampNumber(
        typeof input.variance === 'number' && Number.isFinite(input.variance)
          ? input.variance
          : (cleanActual as number) - cleanExpected,
        -10000000,
        10000000,
        2
      )
    : null;

  try {
    if (existingId) {
      await updateDoc(doc(db, 'dailyBalances', balanceId), {
        openingBalance: cleanOpening,
        cashSales: cleanCashSales,
        nonCashSales: cleanNonCashSales,
        cashExpenses: cleanCashExpenses,
        cashIn: cleanCashIn,
        cashOut: cleanCashOut,
        expectedClosing: cleanExpected,
        actualClosing: cleanActual !== null ? cleanActual : deleteField(),
        variance: cleanVariance !== null ? cleanVariance : deleteField(),
        status: input.status,
        note: cleanNote,
        updatedAt: serverTimestamp(),
      });
    } else {
      const createPayload: Record<string, unknown> = {
        ownerId,
        balanceDate: cleanDate,
        openingBalance: cleanOpening,
        cashSales: cleanCashSales,
        nonCashSales: cleanNonCashSales,
        cashExpenses: cleanCashExpenses,
        cashIn: cleanCashIn,
        cashOut: cleanCashOut,
        expectedClosing: cleanExpected,
        status: input.status,
        note: cleanNote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanActual !== null && cleanVariance !== null) {
        createPayload.actualClosing = cleanActual;
        createPayload.variance = cleanVariance;
      }
      await setDoc(doc(db, 'dailyBalances', balanceId), createPayload);
    }
    return balanceId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteDailyCashBalance(balanceId: string): Promise<void> {
  const path = `dailyBalances/${balanceId}`;
  try {
    await deleteDoc(doc(db, 'dailyBalances', balanceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
