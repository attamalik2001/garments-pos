import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  Plus,
  ReceiptText,
  Settings,
  Store,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import {
  adjustGarmentStock,
  completeSaleTransaction,
  createGarment,
  DEFAULT_STORE_SETTINGS,
  deleteGarment,
  ensureStoreSettings,
  fetchTransactionLineItems,
  GarmentInput,
  parkCartOrder,
  recallHeldOrder,
  refundSaleTransaction,
  saveStoreSettings,
  seedStarterCatalog,
  subscribeDailyBalances,
  subscribeExpenseCategories,
  subscribeExpenses,
  subscribeGarments,
  subscribeHeldOrders,
  subscribeLedgerParties,
  subscribeStaffMembers,
  subscribeStoreSettings,
  subscribeTransactions,
  updateGarment,
} from './lib/posService';
import {
  acceptShopInvite,
  cancelPendingInvite,
  createShopInvite,
  declineShopInvite,
  leaveSharedShop,
  revokeTeamMember,
  setUserActiveShop,
  subscribeIncomingInvites,
  subscribeStoreInvites,
  subscribeStoreMembers,
  subscribeStoreMembership,
  subscribeUserAccess,
  updateMemberRole,
  updatePendingInviteRole,
} from './lib/teamService';
import {
  AppView,
  CartItem,
  CurrencySymbol,
  DailyCashBalance,
  DiscountType,
  ExpenseCategory,
  ExpenseRecord,
  Garment,
  HeldOrder,
  LedgerParty,
  PaymentMethod,
  ReceiptModalData,
  ShopInvite,
  ShopRole,
  StaffMember,
  StoreMember,
  StoreSettings,
  TeamRole,
  TransactionRecord,
  UserAccess,
} from './types';
import { AuthScreen } from './components/AuthScreen';
import { RegisterView } from './components/RegisterView';
import { InventoryView } from './components/InventoryView';
import { SalesView } from './components/SalesView';
import { LedgersView } from './components/LedgersView';
import { FinanceView } from './components/FinanceView';
import { SettingsView } from './components/SettingsView';
import { SizePickerModal } from './components/SizePickerModal';
import { ReceiptModal } from './components/ReceiptModal';
import { GarmentFormModal } from './components/GarmentFormModal';
import { RestockModal } from './components/RestockModal';

function HeaderClock() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const formattedDate = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <div className="flex flex-col items-end border-l border-slate-200 pl-2.5 text-right sm:pl-3">
      <span className="font-mono text-[11px] font-semibold leading-tight text-slate-900 tabular-nums sm:text-xs">
        {formattedTime}
      </span>
      <span className="mt-0.5 text-[10px] leading-tight text-slate-500 whitespace-nowrap sm:text-[11px]">
        {formattedDate}
      </span>
    </div>
  );
}

const ROLE_BADGE_LABELS: Record<ShopRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  cashier: 'Cashier',
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [activeView, setActiveView] = useState<AppView>('register');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth >= 1024;
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = window.localStorage.getItem('loom_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage restrictions
    }
    return 'light';
  });

  // Multi-user access & team state
  const [userAccess, setUserAccess] = useState<UserAccess | null>(null);
  const [accessReady, setAccessReady] = useState(false);
  const [switchingShop, setSwitchingShop] = useState(false);
  const [liveMembership, setLiveMembership] = useState<StoreMember | null>(null);
  const [membershipCheckedStoreId, setMembershipCheckedStoreId] = useState<string | null>(null);
  const [incomingInvites, setIncomingInvites] = useState<ShopInvite[]>([]);
  const [teamMembers, setTeamMembers] = useState<StoreMember[]>([]);
  const [sentInvites, setSentInvites] = useState<ShopInvite[]>([]);

  // Firestore synced shop state
  const [settingsDoc, setSettingsDoc] = useState<StoreSettings | null>(null);
  const [garments, setGarments] = useState<Garment[]>([]);
  const [loadingGarments, setLoadingGarments] = useState(true);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [heldOrders, setHeldOrders] = useState<HeldOrder[]>([]);
  const [ledgerParties, setLedgerParties] = useState<LedgerParty[]>([]);
  const [loadingParties, setLoadingParties] = useState(true);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [loadingExpenses, setLoadingExpenses] = useState(true);
  const [customCategories, setCustomCategories] = useState<ExpenseCategory[]>([]);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>([]);
  const [dailyBalances, setDailyBalances] = useState<DailyCashBalance[]>([]);

  // Local register cart & UI modals
  const [cart, setCart] = useState<CartItem[]>([]);
  const [sizePickerGarment, setSizePickerGarment] = useState<Garment | null>(null);
  const [receiptModal, setReceiptModal] = useState<ReceiptModalData | null>(null);
  const [garmentFormOpen, setGarmentFormOpen] = useState(false);
  const [editingGarment, setEditingGarment] = useState<Garment | null>(null);
  const [restockGarment, setRestockGarment] = useState<Garment | null>(null);

  // Action states & toast feedback
  const [seeding, setSeeding] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setUserAccess(null);
        setAccessReady(false);
        setLiveMembership(null);
        setMembershipCheckedStoreId(null);
        setIncomingInvites([]);
        setTeamMembers([]);
        setSentInvites([]);
        setSettingsDoc(null);
        setGarments([]);
        setTransactions([]);
        setHeldOrders([]);
        setLedgerParties([]);
        setExpenses([]);
        setCustomCategories([]);
        setStaffMembers([]);
        setDailyBalances([]);
        setCart([]);
      }
    });
    return () => unsub();
  }, []);

  // Multi-user pointer, invites, and owner's team roster subscriptions
  useEffect(() => {
    if (!authReady || !user) return;
    setAccessReady(false);

    const unsubAccess = subscribeUserAccess(
      user.uid,
      (access) => {
        setUserAccess(access);
        setAccessReady(true);
      },
      (err) => setFatalError(err)
    );

    const unsubMembers = subscribeStoreMembers(
      user.uid,
      (members) => setTeamMembers(members),
      (err) => setFatalError(err)
    );

    const unsubSent = subscribeStoreInvites(
      user.uid,
      (invites) => setSentInvites(invites),
      (err) => setFatalError(err)
    );

    let unsubIncoming = () => {};
    if (user.email) {
      unsubIncoming = subscribeIncomingInvites(
        user.email,
        (invites) => setIncomingInvites(invites),
        (err) => setFatalError(err)
      );
    }

    return () => {
      unsubAccess();
      unsubMembers();
      unsubSent();
      unsubIncoming();
    };
  }, [authReady, user]);

  // Derived active shop context
  const activeStoreId = useMemo(() => {
    if (!user) return '';
    return userAccess?.activeStoreId || user.uid;
  }, [user, userAccess]);

  const isOwnShop = Boolean(user && activeStoreId === user.uid);

  // Live membership monitor when working inside a shared shop (handles role updates & instant revocation)
  useEffect(() => {
    if (!authReady || !user || !accessReady) return;
    if (isOwnShop || !activeStoreId) {
      setLiveMembership(null);
      setMembershipCheckedStoreId(user.uid);
      return;
    }

    let revokedHandled = false;
    setMembershipCheckedStoreId(null);

    const unsub = subscribeStoreMembership(
      activeStoreId,
      user.uid,
      (member) => {
        setLiveMembership(member);
        setMembershipCheckedStoreId(activeStoreId);
        if (!member && !revokedHandled) {
          revokedHandled = true;
          setSwitchingShop(true);
          void setUserActiveShop(user.uid, {
            activeStoreId: user.uid,
            role: 'owner',
            storeName: DEFAULT_STORE_SETTINGS.storeName,
          })
            .then(() => {
              setCart([]);
              setReceiptModal(null);
              showToast('Shared shop access ended. Returned to your own shop.');
            })
            .catch((err) => setFatalError(err as Error))
            .finally(() => setSwitchingShop(false));
        }
      },
      (err) => setFatalError(err)
    );

    return () => unsub();
  }, [authReady, user, accessReady, isOwnShop, activeStoreId, showToast]);

  const activeRole: ShopRole = useMemo(() => {
    if (isOwnShop) return 'owner';
    if (liveMembership && membershipCheckedStoreId === activeStoreId) {
      return liveMembership.role;
    }
    return userAccess?.role === 'manager' ? 'manager' : 'cashier';
  }, [isOwnShop, liveMembership, membershipCheckedStoreId, activeStoreId, userAccess]);

  const canManageShop = activeRole === 'owner' || activeRole === 'manager';
  const isOwner = activeRole === 'owner' && isOwnShop;

  // Redirect Cashier away from Finance if role changes or switching into a cashier shop
  useEffect(() => {
    if (!canManageShop && activeView === 'finance') {
      setActiveView('register');
    }
  }, [canManageShop, activeView]);

  const shopContextReady =
    authReady &&
    Boolean(user) &&
    accessReady &&
    !switchingShop &&
    Boolean(activeStoreId) &&
    (isOwnShop || (membershipCheckedStoreId === activeStoreId && liveMembership !== null));

  // Firestore real-time shop subscriptions scoped to activeStoreId
  useEffect(() => {
    if (!shopContextReady || !user || !activeStoreId) return;
    let initializedSettings = false;

    setLoadingGarments(true);
    setLoadingTransactions(true);
    setLoadingParties(true);
    if (canManageShop) {
      setLoadingExpenses(true);
    } else {
      setExpenses([]);
      setCustomCategories([]);
      setStaffMembers([]);
      setDailyBalances([]);
      setLoadingExpenses(false);
    }

    // Soft-handle permission errors on shared shops so live revocation redirects cleanly
    const handleSubError = (err: Error) => {
      if (!isOwnShop && err.message.toLowerCase().includes('permission')) {
        return;
      }
      setFatalError(err);
    };

    const unsubSettings = subscribeStoreSettings(
      activeStoreId,
      (docData) => {
        setSettingsDoc(docData);
        if (!docData && isOwnShop && !initializedSettings) {
          initializedSettings = true;
          void ensureStoreSettings(user.uid).catch((err) => setFatalError(err as Error));
        }
      },
      handleSubError
    );

    const unsubGarments = subscribeGarments(
      activeStoreId,
      (list) => {
        setGarments(list);
        setLoadingGarments(false);
      },
      handleSubError
    );

    const unsubTransactions = subscribeTransactions(
      activeStoreId,
      (list) => {
        setTransactions(list);
        setLoadingTransactions(false);
      },
      handleSubError
    );

    const unsubHeld = subscribeHeldOrders(
      activeStoreId,
      (list) => setHeldOrders(list),
      handleSubError
    );

    const unsubParties = subscribeLedgerParties(
      activeStoreId,
      (list) => {
        setLedgerParties(list);
        setLoadingParties(false);
      },
      handleSubError
    );

    let unsubExpenses = () => {};
    let unsubCategories = () => {};
    let unsubStaff = () => {};
    let unsubBalances = () => {};

    if (canManageShop) {
      unsubExpenses = subscribeExpenses(
        activeStoreId,
        (list) => {
          setExpenses(list);
          setLoadingExpenses(false);
        },
        handleSubError
      );

      unsubCategories = subscribeExpenseCategories(
        activeStoreId,
        (list) => setCustomCategories(list),
        handleSubError
      );

      unsubStaff = subscribeStaffMembers(
        activeStoreId,
        (list) => setStaffMembers(list),
        handleSubError
      );

      unsubBalances = subscribeDailyBalances(
        activeStoreId,
        (list) => setDailyBalances(list),
        handleSubError
      );
    }

    return () => {
      unsubSettings();
      unsubGarments();
      unsubTransactions();
      unsubHeld();
      unsubParties();
      unsubExpenses();
      unsubCategories();
      unsubStaff();
      unsubBalances();
    };
  }, [shopContextReady, user, activeStoreId, isOwnShop, canManageShop]);

  const pendingIncomingInvites = useMemo(
    () => incomingInvites.filter((inv) => inv.status === 'pending'),
    [incomingInvites]
  );

  const acceptedSharedShops = useMemo(() => {
    const seen = new Set<string>();
    const list: ShopInvite[] = [];
    for (const inv of incomingInvites) {
      if (inv.status === 'accepted' && inv.storeId !== user?.uid && !seen.has(inv.storeId)) {
        seen.add(inv.storeId);
        list.push(inv);
      }
    }
    return list;
  }, [incomingInvites, user?.uid]);

  const settings: StoreSettings = useMemo(() => {
    if (settingsDoc) return settingsDoc;
    return {
      ownerId: activeStoreId || user?.uid || '',
      ...DEFAULT_STORE_SETTINGS,
      storeName: userAccess?.storeName || DEFAULT_STORE_SETTINGS.storeName,
    };
  }, [settingsDoc, activeStoreId, user?.uid, userAccess?.storeName]);

  const garmentsById = useMemo(() => {
    const map = new Map<string, Garment>();
    for (const g of garments) map.set(g.id, g);
    return map;
  }, [garments]);

  const customers = useMemo(
    () => ledgerParties.filter((p) => p.type === 'customer'),
    [ledgerParties]
  );

  const cartQuantityByKey = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of cart) map[item.key] = item.qty;
    return map;
  }, [cart]);

  // Team & Multi-User Handlers
  const clearTransientWorkspaceUi = useCallback(() => {
    setCart([]);
    setSizePickerGarment(null);
    setReceiptModal(null);
    setGarmentFormOpen(false);
    setEditingGarment(null);
    setRestockGarment(null);
  }, []);

  const handleInviteMember = useCallback(
    async (input: { inviteeEmail: string; inviteeName: string; role: TeamRole }) => {
      if (!user || !isOwner) return;
      await createShopInvite({
        storeId: user.uid,
        storeName: settings.storeName,
        ownerEmail: user.email ?? 'owner@shop.local',
        inviteeEmail: input.inviteeEmail,
        inviteeName: input.inviteeName,
        role: input.role,
      });
      showToast(`Invited ${input.inviteeEmail} as ${ROLE_BADGE_LABELS[input.role]}.`);
    },
    [user, isOwner, settings.storeName, showToast]
  );

  const handleUpdateMemberRole = useCallback(
    async (member: StoreMember, role: TeamRole) => {
      if (!user || !isOwner) return;
      await updateMemberRole({
        storeId: user.uid,
        memberUid: member.memberUid,
        inviteId: member.inviteId,
        role,
      });
      showToast(`Updated ${member.displayName || member.email} to ${ROLE_BADGE_LABELS[role]}.`);
    },
    [user, isOwner, showToast]
  );

  const handleRemoveMember = useCallback(
    async (member: StoreMember) => {
      if (!user || !isOwner) return;
      await revokeTeamMember({
        storeId: user.uid,
        memberUid: member.memberUid,
        inviteId: member.inviteId,
      });
      showToast(`Removed ${member.displayName || member.email} from your shop.`);
    },
    [user, isOwner, showToast]
  );

  const handleUpdatePendingInviteRole = useCallback(
    async (inviteId: string, role: TeamRole) => {
      if (!user || !isOwner) return;
      await updatePendingInviteRole(inviteId, role);
      showToast(`Updated pending invitation to ${ROLE_BADGE_LABELS[role]}.`);
    },
    [user, isOwner, showToast]
  );

  const handleCancelInvite = useCallback(
    async (inviteId: string) => {
      if (!user || !isOwner) return;
      await cancelPendingInvite(inviteId);
      showToast('Invitation cancelled.');
    },
    [user, isOwner, showToast]
  );

  const handleAcceptInvite = useCallback(
    async (invite: ShopInvite) => {
      if (!user || !user.email) return;
      setSwitchingShop(true);
      try {
        clearTransientWorkspaceUi();
        await acceptShopInvite({
          invite,
          userUid: user.uid,
          userEmail: user.email,
          userDisplayName: user.displayName ?? '',
        });
        setActiveView('register');
        showToast(`Joined ${invite.storeName} as ${ROLE_BADGE_LABELS[invite.role]}.`);
      } finally {
        setSwitchingShop(false);
      }
    },
    [user, clearTransientWorkspaceUi, showToast]
  );

  const handleDeclineInvite = useCallback(
    async (invite: ShopInvite) => {
      await declineShopInvite(invite.id);
      showToast(`Declined invitation from ${invite.storeName}.`);
    },
    [showToast]
  );

  const handleSwitchToOwnShop = useCallback(async () => {
    if (!user || isOwnShop) return;
    setSwitchingShop(true);
    try {
      clearTransientWorkspaceUi();
      await setUserActiveShop(user.uid, {
        activeStoreId: user.uid,
        role: 'owner',
        storeName: DEFAULT_STORE_SETTINGS.storeName,
      });
      showToast('Switched to your own shop.');
    } finally {
      setSwitchingShop(false);
    }
  }, [user, isOwnShop, clearTransientWorkspaceUi, showToast]);

  const handleSwitchToSharedShop = useCallback(
    async (invite: ShopInvite) => {
      if (!user || activeStoreId === invite.storeId) return;
      setSwitchingShop(true);
      try {
        clearTransientWorkspaceUi();
        await setUserActiveShop(user.uid, {
          activeStoreId: invite.storeId,
          role: invite.role,
          storeName: invite.storeName,
        });
        if (invite.role === 'cashier' && activeView === 'finance') {
          setActiveView('register');
        }
        showToast(`Switched to ${invite.storeName} (${ROLE_BADGE_LABELS[invite.role]}).`);
      } finally {
        setSwitchingShop(false);
      }
    },
    [user, activeStoreId, activeView, clearTransientWorkspaceUi, showToast]
  );

  const handleLeaveActiveSharedShop = useCallback(async () => {
    if (!user || isOwnShop || !liveMembership) return;
    setSwitchingShop(true);
    try {
      clearTransientWorkspaceUi();
      await leaveSharedShop({
        storeId: activeStoreId,
        memberUid: user.uid,
        inviteId: liveMembership.inviteId,
        ownStoreName: DEFAULT_STORE_SETTINGS.storeName,
      });
      showToast('Left shared shop. Returned to your own shop.');
    } finally {
      setSwitchingShop(false);
    }
  }, [user, isOwnShop, liveMembership, activeStoreId, clearTransientWorkspaceUi, showToast]);

  // POS & Inventory Handlers (all scoped to activeStoreId)
  const addGarmentSizeToCart = useCallback(
    (garment: Garment, size: string) => {
      const available = garment.sizeStock[size] ?? 0;
      if (available <= 0) {
        showToast(`${garment.name} (${size}) is out of stock.`);
        return;
      }
      const key = `${garment.id}::${size}`;
      setCart((prev) => {
        const existing = prev.find((item) => item.key === key);
        if (existing) {
          if (existing.qty >= available) {
            showToast(`Only ${available} left in size ${size}.`);
            return prev;
          }
          return prev.map((item) =>
            item.key === key ? { ...item, qty: item.qty + 1, maxStock: available } : item
          );
        }
        return [
          ...prev,
          {
            key,
            garmentId: garment.id,
            sku: garment.sku,
            name: garment.name,
            size,
            color: garment.color,
            unitPrice: garment.price,
            qty: 1,
            maxStock: available,
            imageUrl: garment.imageUrl,
          },
        ];
      });
    },
    [showToast]
  );

  const handleSelectGarment = useCallback(
    (garment: Garment) => {
      if (garment.sizes.length === 1) {
        addGarmentSizeToCart(garment, garment.sizes[0]);
      } else {
        setSizePickerGarment(garment);
      }
    },
    [addGarmentSizeToCart]
  );

  const handleUpdateCartQty = useCallback((key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.key !== key) return item;
          const nextQty = Math.min(item.maxStock, item.qty + delta);
          return { ...item, qty: nextQty };
        })
        .filter((item) => item.qty > 0)
    );
  }, []);

  const handleRemoveCartItem = useCallback((key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const handleClearCart = useCallback(() => {
    setCart([]);
  }, []);

  const handleParkOrder = useCallback(
    async (label: string) => {
      if (!activeStoreId || cart.length === 0) return;
      const subtotal = cart.reduce((s, i) => s + i.unitPrice * i.qty, 0);
      await parkCartOrder(activeStoreId, label, cart, subtotal);
      setCart([]);
      showToast(`Parked cart under "${label}".`);
    },
    [activeStoreId, cart, showToast]
  );

  const handleRecallOrder = useCallback(
    async (order: HeldOrder) => {
      if (!activeStoreId) return;
      const lineItems = await recallHeldOrder(activeStoreId, order.id);
      const nextCart: CartItem[] = [];
      for (const li of lineItems) {
        const garment = garmentsById.get(li.garmentId);
        const liveStock = garment ? garment.sizeStock[li.size] ?? 0 : li.qty;
        if (liveStock <= 0) continue;
        nextCart.push({
          key: `${li.garmentId}::${li.size}`,
          garmentId: li.garmentId,
          sku: li.sku,
          name: li.name,
          size: li.size,
          color: li.color,
          unitPrice: garment ? garment.price : li.unitPrice,
          qty: Math.min(li.qty, liveStock),
          maxStock: liveStock,
          imageUrl: garment?.imageUrl ?? '',
        });
      }
      setCart(nextCart);
      showToast(`Recalled "${order.label}".`);
    },
    [activeStoreId, garmentsById, showToast]
  );

  const handleCheckout = useCallback(
    async (params: {
      paymentMethod: PaymentMethod;
      discountType: DiscountType;
      discountValue: number;
      discountAmount: number;
      subtotal: number;
      taxAmount: number;
      total: number;
      amountTendered: number;
      changeDue: number;
      customer?: LedgerParty | null;
    }) => {
      if (!activeStoreId || cart.length === 0) return;
      setCheckingOut(true);
      try {
        const result = await completeSaleTransaction({
          ownerId: activeStoreId,
          cart,
          garmentsById,
          paymentMethod: params.paymentMethod,
          discountType: params.discountType,
          discountValue: params.discountValue,
          discountAmount: params.discountAmount,
          subtotal: params.subtotal,
          taxRate: settings.taxRate,
          taxAmount: params.taxAmount,
          total: params.total,
          amountTendered: params.amountTendered,
          changeDue: params.changeDue,
          customer: params.customer,
        });
        setCart([]);
        setReceiptModal(result);
        showToast(
          params.customer
            ? `Charged ${result.transaction.receiptNumber} to ${params.customer.name}'s ledger.`
            : `Sale ${result.transaction.receiptNumber} completed.`
        );
      } finally {
        setCheckingOut(false);
      }
    },
    [activeStoreId, cart, garmentsById, settings.taxRate, showToast]
  );

  const handleInspectTransaction = useCallback(
    async (tx: TransactionRecord) => {
      if (!activeStoreId) return;
      const items = await fetchTransactionLineItems(activeStoreId, tx.id);
      setReceiptModal({ transaction: tx, items });
    },
    [activeStoreId]
  );

  const handleRefundTransaction = useCallback(
    async (data: ReceiptModalData) => {
      if (!activeStoreId || !canManageShop) return;
      const linkedCustomer = data.transaction.customerId
        ? ledgerParties.find((p) => p.id === data.transaction.customerId) ?? null
        : null;
      await refundSaleTransaction(
        activeStoreId,
        data.transaction,
        data.items,
        garmentsById,
        linkedCustomer
      );
      setReceiptModal({
        ...data,
        transaction: { ...data.transaction, status: 'refunded' },
      });
      showToast(`Refunded ${data.transaction.receiptNumber} and restored stock.`);
    },
    [activeStoreId, canManageShop, garmentsById, ledgerParties, showToast]
  );

  const handleSaveGarment = useCallback(
    async (input: GarmentInput, garmentId?: string) => {
      if (!activeStoreId || !canManageShop) return;
      if (garmentId) {
        await updateGarment(garmentId, input);
        showToast(`Updated "${input.name}".`);
      } else {
        await createGarment(activeStoreId, input);
        showToast(`Added "${input.name}" to inventory.`);
      }
    },
    [activeStoreId, canManageShop, showToast]
  );

  const handleRestockSave = useCallback(
    async (garment: Garment, nextSizeStock: Record<string, number>) => {
      if (!canManageShop) return;
      await adjustGarmentStock(garment, nextSizeStock);
      showToast(`Updated stock for "${garment.name}".`);
    },
    [canManageShop, showToast]
  );

  const handleDeleteGarment = useCallback(
    async (garmentId: string) => {
      if (!canManageShop) return;
      await deleteGarment(garmentId);
      setCart((prev) => prev.filter((item) => item.garmentId !== garmentId));
      showToast('Garment removed from inventory.');
    },
    [canManageShop, showToast]
  );

  const handleSeedCatalog = useCallback(async () => {
    if (!activeStoreId || !canManageShop || seeding) return;
    setSeeding(true);
    try {
      await seedStarterCatalog(activeStoreId);
      showToast('Added 10 starter garments to your rack.');
    } finally {
      setSeeding(false);
    }
  }, [activeStoreId, canManageShop, seeding, showToast]);

  const handleSaveSettings = useCallback(
    async (input: {
      storeName: string;
      address: string;
      phone: string;
      taxRate: number;
      currency: CurrencySymbol;
      receiptFooter: string;
      lowStockThreshold: number;
    }) => {
      if (!user || !isOwner) return;
      await saveStoreSettings(user.uid, Boolean(settingsDoc), input);
      showToast('Shop settings updated.');
    },
    [user, isOwner, settingsDoc, showToast]
  );

  const handleSignOut = useCallback(async () => {
    await signOut(auth);
  }, []);

  useEffect(() => {
    if (user && settings.storeName) {
      document.title = `${settings.storeName} — POS`;
    } else {
      document.title = 'Loom & Ledger — Garment Shop POS';
    }
  }, [user, settings.storeName]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('loom_theme', theme);
    } catch {
      // Ignore storage restrictions
    }
  }, [theme]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && window.innerWidth < 1024) {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f9fa]">
        <p className="font-display text-sm font-medium text-slate-500">
          Loading Loom &amp; Ledger...
        </p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const navItems: {
    id: AppView;
    label: string;
    icon: typeof LayoutDashboard;
  }[] = [
    { id: 'register', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'inventory', label: 'Inventory', icon: Package },
    { id: 'sales', label: 'Sales', icon: ReceiptText },
    { id: 'ledgers', label: 'Ledgers', icon: BookOpen },
    ...(canManageShop ? [{ id: 'finance' as AppView, label: 'Finance', icon: Wallet }] : []),
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleSelectView = (view: AppView) => {
    setActiveView(view);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f9fa] text-slate-900">
      {/* Top Header Bar: Menu Toggle + Shop Info + Dashboard + Theme Switch + Date/Time */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="flex min-h-16 items-center justify-between gap-3 px-4 py-2 sm:gap-4 sm:px-6">
          {/* Left: Side Menu Toggle + Shop Name, Role Badge, Address & Phone */}
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              aria-label={sidebarOpen ? 'Hide side menu' : 'Expand side menu'}
              aria-expanded={sidebarOpen}
              title={sidebarOpen ? 'Hide menu' : 'Expand menu'}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
            >
              {sidebarOpen ? (
                <PanelLeftClose className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelectView('register')}
              title={[settings.storeName, settings.address, settings.phone]
                .filter(Boolean)
                .join(' — ')}
              className="flex min-w-0 max-w-[175px] flex-col text-left sm:max-w-[300px] md:max-w-[400px]"
            >
              <div className="flex items-center gap-2">
                <span className="truncate font-display text-base font-bold leading-tight tracking-tight text-slate-900 sm:text-lg">
                  {settings.storeName}
                </span>
                {!isOwnShop && (
                  <span className="shrink-0 rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                    {ROLE_BADGE_LABELS[activeRole]}
                  </span>
                )}
              </div>
              {(settings.address || settings.phone) && (
                <span className="mt-0.5 truncate text-[11px] leading-tight text-slate-500">
                  {[settings.address, settings.phone].filter(Boolean).join(' · ')}
                </span>
              )}
            </button>
          </div>

          {/* Right: Always-visible Dashboard Button + Theme Switch + Top-Right Date & Time */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => handleSelectView('register')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                activeView === 'register'
                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                  : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Dark</span>
                </>
              ) : (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">Light</span>
                </>
              )}
            </button>

            <HeaderClock />
          </div>
        </div>
      </header>

      {/* Body Shell: Collapsible Side Menu + Active Workspace */}
      <div className="relative flex flex-1">
        {/* Mobile Backdrop when side menu is open */}
        {sidebarOpen && (
          <div
            aria-hidden="true"
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-30 bg-slate-950/35 lg:hidden"
          />
        )}

        {/* Side Menu */}
        <aside
          aria-label="Primary navigation"
          className={`no-print fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 ease-out lg:sticky lg:top-16 lg:z-20 lg:h-[calc(100vh-4rem)] ${
            sidebarOpen
              ? 'w-60 translate-x-0 opacity-100'
              : 'pointer-events-none w-60 -translate-x-full opacity-0 lg:w-0 lg:overflow-hidden lg:border-r-0'
          }`}
        >
          {/* Side Menu Header */}
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Navigation
            </span>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Hide side menu"
              title="Hide menu"
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
              <span>Hide</span>
            </button>
          </div>

          {/* Active Shop Switcher (shown when user has shared shop access) */}
          {(acceptedSharedShops.length > 0 || !isOwnShop) && (
            <div className="border-b border-slate-100 p-3">
              <label className="mb-1.5 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <Store className="h-3 w-3" />
                Active Shop
              </label>
              <select
                aria-label="Switch active shop"
                disabled={switchingShop}
                value={isOwnShop ? '__own__' : activeStoreId}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__own__') {
                    void handleSwitchToOwnShop();
                  } else {
                    const target = acceptedSharedShops.find((inv) => inv.storeId === val);
                    if (target) void handleSwitchToSharedShop(target);
                  }
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-900 focus:border-slate-900 focus:outline-none disabled:opacity-60"
              >
                <option value="__own__">My Own Shop (Owner)</option>
                {acceptedSharedShops.map((inv) => (
                  <option key={inv.id} value={inv.storeId}>
                    {inv.storeName} ({ROLE_BADGE_LABELS[inv.role]})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Navigation Items */}
          <nav className="flex-1 space-y-1 overflow-y-auto p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectView(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-white' : 'text-slate-400'
                    }`}
                  />
                  <span className="flex-1">{item.label}</span>
                  {item.id === 'settings' && pendingIncomingInvites.length > 0 && (
                    <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      {pendingIncomingInvites.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Side Menu Footer */}
          <div className="border-t border-slate-100 p-3">
            {canManageShop && (
              <button
                type="button"
                onClick={() => {
                  setEditingGarment(null);
                  setGarmentFormOpen(true);
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                    setSidebarOpen(false);
                  }
                }}
                className="mb-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add New Garment</span>
              </button>
            )}
            <div className="flex items-center justify-between gap-2 px-2">
              <p className="truncate text-[11px] text-slate-500" title={user.email ?? ''}>
                {user.email ?? 'Signed-in account'}
              </p>
              <span className="shrink-0 text-[10px] font-semibold uppercase text-slate-500">
                {ROLE_BADGE_LABELS[activeRole]}
              </span>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="mt-1.5 flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-400" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Active Workspace View */}
        <main className="flex min-w-0 flex-1 flex-col">
          {/* Pending Shop Invitation Banner (visible immediately after invited staff signs in) */}
          {pendingIncomingInvites.length > 0 && activeView !== 'settings' && (
            <div className="no-print border-b border-emerald-200 bg-emerald-50 px-4 py-3 sm:px-6">
              <div className="mx-auto flex max-w-[1440px] flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Mail className="h-4 w-4 shrink-0 text-emerald-700" />
                  <p className="truncate text-xs text-slate-800 sm:text-sm">
                    <strong>{pendingIncomingInvites[0].storeName}</strong> invited you to join as{' '}
                    <strong>{ROLE_BADGE_LABELS[pendingIncomingInvites[0].role]}</strong>
                    {pendingIncomingInvites.length > 1 &&
                      ` (+${pendingIncomingInvites.length - 1} more)`}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={switchingShop}
                    onClick={() => handleAcceptInvite(pendingIncomingInvites[0])}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Join Shop
                  </button>
                  <button
                    type="button"
                    disabled={switchingShop}
                    onClick={() => handleDeclineInvite(pendingIncomingInvites[0])}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                  >
                    <X className="h-3.5 w-3.5" />
                    Decline
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeView === 'register' && (
            <RegisterView
              garments={garments}
              loadingGarments={loadingGarments || switchingShop}
              settings={settings}
              cart={cart}
              heldOrders={heldOrders}
              customers={customers}
              seeding={seeding}
              checkingOut={checkingOut}
              onSelectGarment={handleSelectGarment}
              onUpdateCartQty={handleUpdateCartQty}
              onRemoveCartItem={handleRemoveCartItem}
              onClearCart={handleClearCart}
              onParkOrder={handleParkOrder}
              onRecallOrder={handleRecallOrder}
              onCheckout={handleCheckout}
              onSeedCatalog={handleSeedCatalog}
              onOpenAddGarment={() => {
                if (!canManageShop) {
                  showToast('Only the shop owner or manager can add new garments.');
                  return;
                }
                setEditingGarment(null);
                setGarmentFormOpen(true);
              }}
              onOpenLedgers={() => setActiveView('ledgers')}
            />
          )}

          {activeView === 'inventory' && (
            <InventoryView
              garments={garments}
              loading={loadingGarments || switchingShop}
              settings={settings}
              seeding={seeding}
              canEdit={canManageShop}
              onAddGarment={() => {
                setEditingGarment(null);
                setGarmentFormOpen(true);
              }}
              onEditGarment={(g) => {
                setEditingGarment(g);
                setGarmentFormOpen(true);
              }}
              onRestockGarment={(g) => setRestockGarment(g)}
              onDeleteGarment={handleDeleteGarment}
              onSeedCatalog={handleSeedCatalog}
            />
          )}

          {activeView === 'sales' && (
            <SalesView
              ownerId={activeStoreId}
              transactions={transactions}
              garmentsById={garmentsById}
              loading={loadingTransactions || switchingShop}
              settings={settings}
              onInspectTransaction={handleInspectTransaction}
              onGoToRegister={() => setActiveView('register')}
            />
          )}

          {activeView === 'ledgers' && (
            <LedgersView
              ownerId={activeStoreId}
              parties={ledgerParties}
              loadingParties={loadingParties || switchingShop}
              settings={settings}
              canManageParties={canManageShop}
              onNotify={showToast}
              onFatalError={setFatalError}
            />
          )}

          {activeView === 'finance' && canManageShop && (
            <FinanceView
              ownerId={activeStoreId}
              transactions={transactions}
              garmentsById={garmentsById}
              expenses={expenses}
              customCategories={customCategories}
              staffMembers={staffMembers}
              dailyBalances={dailyBalances}
              loading={loadingTransactions || loadingExpenses || switchingShop}
              settings={settings}
              onNotify={showToast}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={settings}
              userEmail={user.email ?? 'Signed-in account'}
              activeRole={activeRole}
              isOwnShop={isOwnShop}
              garmentCount={garments.length}
              seeding={seeding}
              teamMembers={teamMembers}
              sentInvites={sentInvites}
              pendingIncomingInvites={pendingIncomingInvites}
              acceptedSharedShops={acceptedSharedShops}
              activeStoreId={activeStoreId}
              switchingShop={switchingShop}
              onSaveSettings={handleSaveSettings}
              onSeedCatalog={handleSeedCatalog}
              onSignOut={handleSignOut}
              onInviteMember={handleInviteMember}
              onUpdateMemberRole={handleUpdateMemberRole}
              onRemoveMember={handleRemoveMember}
              onUpdatePendingInviteRole={handleUpdatePendingInviteRole}
              onCancelInvite={handleCancelInvite}
              onAcceptInvite={handleAcceptInvite}
              onDeclineInvite={handleDeclineInvite}
              onSwitchToOwnShop={handleSwitchToOwnShop}
              onSwitchToSharedShop={handleSwitchToSharedShop}
              onLeaveActiveSharedShop={handleLeaveActiveSharedShop}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <SizePickerModal
        garment={sizePickerGarment}
        currency={settings.currency}
        cartQuantities={cartQuantityByKey}
        onSelectSize={addGarmentSizeToCart}
        onClose={() => setSizePickerGarment(null)}
      />

      <ReceiptModal
        data={receiptModal}
        settings={settings}
        onClose={() => setReceiptModal(null)}
        onRefund={canManageShop ? handleRefundTransaction : undefined}
      />

      <GarmentFormModal
        open={garmentFormOpen}
        editingGarment={editingGarment}
        currency={settings.currency}
        defaultLowStockThreshold={settings.lowStockThreshold}
        onSave={handleSaveGarment}
        onClose={() => {
          setGarmentFormOpen(false);
          setEditingGarment(null);
        }}
      />

      <RestockModal
        garment={restockGarment}
        onSave={handleRestockSave}
        onClose={() => setRestockGarment(null)}
      />

      {/* Transient Feedback Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
