import { Timestamp } from 'firebase/firestore';

export type GarmentCategory =
  | 'Tops'
  | 'Bottoms'
  | 'Outerwear'
  | 'Dresses'
  | 'Accessories';

export type CurrencySymbol = '$' | '€' | '£' | '₹' | '₱' | '¥' | 'A$' | 'C$' | 'PKR';

export type PaymentMethod = 'cash' | 'card' | 'mobile' | 'credit';

export type DiscountType = 'none' | 'percent' | 'fixed';

export type TransactionStatus = 'completed' | 'refunded';

export type AppView = 'register' | 'inventory' | 'sales' | 'ledgers' | 'finance' | 'settings';

export type PartyType = 'customer' | 'supplier';

export type LedgerEntryType = 'charge' | 'payment';

export type LedgerPaymentMethod = 'cash' | 'bank' | 'card' | 'mobile' | 'credit';

export type ExpensePaymentMethod = 'cash' | 'bank' | 'card' | 'mobile';

export type StaffPayType = 'daily' | 'weekly' | 'monthly' | 'percentage';

export type StaffStatus = 'active' | 'inactive';

export interface StoreSettings {
  ownerId: string;
  storeName: string;
  address: string;
  phone: string;
  taxRate: number;
  currency: CurrencySymbol;
  receiptFooter: string;
  lowStockThreshold: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Garment {
  id: string;
  ownerId: string;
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
  totalStock: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CartItem {
  key: string; // garmentId::size
  garmentId: string;
  sku: string;
  name: string;
  size: string;
  color: string;
  unitPrice: number;
  qty: number;
  maxStock: number;
  imageUrl: string;
}

export interface TransactionRecord {
  id: string;
  ownerId: string;
  receiptNumber: string;
  status: TransactionStatus;
  paymentMethod: PaymentMethod;
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  amountTendered: number;
  changeDue: number;
  itemCount: number;
  itemSummary: string;
  totalCost?: number;
  grossProfit?: number;
  customerId?: string;
  customerName?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface TransactionLineItem {
  id: string;
  ownerId: string;
  transactionId: string;
  garmentId: string;
  sku: string;
  name: string;
  size: string;
  color: string;
  qty: number;
  unitPrice: number;
  unitCost?: number;
  lineTotal: number;
  createdAt?: Timestamp | null;
}

export interface HeldOrder {
  id: string;
  ownerId: string;
  label: string;
  itemCount: number;
  subtotal: number;
  itemSummary: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface HeldOrderLineItem {
  id: string;
  ownerId: string;
  orderId: string;
  garmentId: string;
  sku: string;
  name: string;
  size: string;
  color: string;
  qty: number;
  unitPrice: number;
  createdAt?: Timestamp | null;
}

export interface ReceiptModalData {
  transaction: TransactionRecord;
  items: TransactionLineItem[];
}

export interface LedgerParty {
  id: string;
  ownerId: string;
  type: PartyType;
  name: string;
  phone: string;
  address: string;
  notes: string;
  balance: number;
  totalBilled: number;
  totalPaid: number;
  entryCount: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface LedgerEntry {
  id: string;
  ownerId: string;
  partyId: string;
  partyType: PartyType;
  entryType: LedgerEntryType;
  amount: number;
  balanceAfter: number;
  paymentMethod: LedgerPaymentMethod;
  reference: string;
  note: string;
  entryDate: string;
  createdAt?: Timestamp | null;
}

export interface ExpenseRecord {
  id: string;
  ownerId: string;
  category: string;
  title: string;
  amount: number;
  expenseDate: string;
  paymentMethod: ExpensePaymentMethod;
  staffId?: string;
  staffName?: string;
  note: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface ExpenseCategory {
  id: string;
  ownerId: string;
  name: string;
  createdAt?: Timestamp | null;
}

export interface StaffMember {
  id: string;
  ownerId: string;
  name: string;
  role: string;
  phone: string;
  payType: StaffPayType;
  payRate: number;
  status: StaffStatus;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type DailyBalanceStatus = 'open' | 'closed';

export interface DailyCashBalance {
  id: string;
  ownerId: string;
  balanceDate: string;
  openingBalance: number;
  cashSales: number;
  nonCashSales: number;
  cashExpenses: number;
  cashIn: number;
  cashOut: number;
  expectedClosing: number;
  actualClosing?: number;
  variance?: number;
  status: DailyBalanceStatus;
  note: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type ShopRole = 'owner' | 'manager' | 'cashier';

export type TeamRole = 'manager' | 'cashier';

export type ShopInviteStatus = 'pending' | 'accepted' | 'revoked';

export interface ShopInvite {
  id: string;
  storeId: string;
  storeName: string;
  ownerEmail: string;
  inviteeEmail: string;
  inviteeName: string;
  role: TeamRole;
  status: ShopInviteStatus;
  memberUid?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface StoreMember {
  id: string;
  storeId: string;
  memberUid: string;
  email: string;
  displayName: string;
  role: TeamRole;
  inviteId: string;
  joinedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserAccess {
  userId: string;
  activeStoreId: string;
  role: ShopRole;
  storeName: string;
  updatedAt?: Timestamp | null;
}
