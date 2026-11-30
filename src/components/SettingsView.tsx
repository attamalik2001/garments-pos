import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  LogOut,
  Mail,
  Shield,
  Sparkles,
  Store,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  CurrencySymbol,
  ShopInvite,
  ShopRole,
  StoreMember,
  StoreSettings,
  TeamRole,
} from '../types';
import { CURRENCY_OPTIONS } from '../lib/validation';

interface SettingsViewProps {
  settings: StoreSettings;
  userEmail: string;
  activeRole: ShopRole;
  isOwnShop: boolean;
  garmentCount: number;
  seeding: boolean;
  teamMembers: StoreMember[];
  sentInvites: ShopInvite[];
  pendingIncomingInvites: ShopInvite[];
  acceptedSharedShops: ShopInvite[];
  activeStoreId: string;
  switchingShop: boolean;
  onSaveSettings: (input: {
    storeName: string;
    address: string;
    phone: string;
    taxRate: number;
    currency: CurrencySymbol;
    receiptFooter: string;
    lowStockThreshold: number;
  }) => Promise<void>;
  onSeedCatalog: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onInviteMember: (input: {
    inviteeEmail: string;
    inviteeName: string;
    role: TeamRole;
  }) => Promise<void>;
  onUpdateMemberRole: (member: StoreMember, role: TeamRole) => Promise<void>;
  onRemoveMember: (member: StoreMember) => Promise<void>;
  onUpdatePendingInviteRole: (inviteId: string, role: TeamRole) => Promise<void>;
  onCancelInvite: (inviteId: string) => Promise<void>;
  onAcceptInvite: (invite: ShopInvite) => Promise<void>;
  onDeclineInvite: (invite: ShopInvite) => Promise<void>;
  onSwitchToOwnShop: () => Promise<void>;
  onSwitchToSharedShop: (invite: ShopInvite) => Promise<void>;
  onLeaveActiveSharedShop: () => Promise<void>;
}

const ROLE_LABELS: Record<ShopRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  cashier: 'Cashier',
};

export function SettingsView({
  settings,
  userEmail,
  activeRole,
  isOwnShop,
  garmentCount,
  seeding,
  teamMembers,
  sentInvites,
  pendingIncomingInvites,
  acceptedSharedShops,
  activeStoreId,
  switchingShop,
  onSaveSettings,
  onSeedCatalog,
  onSignOut,
  onInviteMember,
  onUpdateMemberRole,
  onRemoveMember,
  onUpdatePendingInviteRole,
  onCancelInvite,
  onAcceptInvite,
  onDeclineInvite,
  onSwitchToOwnShop,
  onSwitchToSharedShop,
  onLeaveActiveSharedShop,
}: SettingsViewProps) {
  const [storeName, setStoreName] = useState(settings.storeName);
  const [address, setAddress] = useState(settings.address);
  const [phone, setPhone] = useState(settings.phone);
  const [taxRate, setTaxRate] = useState(String(settings.taxRate));
  const [currency, setCurrency] = useState<CurrencySymbol>(settings.currency);
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(settings.lowStockThreshold)
  );
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Team invite form state (Owner only)
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamRole>('cashier');
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [confirmRemoveUid, setConfirmRemoveUid] = useState<string | null>(null);
  const [busyMemberUid, setBusyMemberUid] = useState<string | null>(null);
  const [busyInviteId, setBusyInviteId] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [leavingShop, setLeavingShop] = useState(false);

  const isOwner = activeRole === 'owner' && isOwnShop;
  const canSeedCatalog = activeRole === 'owner' || activeRole === 'manager';

  const pendingSentInvites = sentInvites.filter((inv) => inv.status === 'pending');

  useEffect(() => {
    setStoreName(settings.storeName);
    setAddress(settings.address);
    setPhone(settings.phone);
    setTaxRate(String(settings.taxRate));
    setCurrency(settings.currency);
    setLowStockThreshold(String(settings.lowStockThreshold));
    setReceiptFooter(settings.receiptFooter);
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveSettings({
        storeName,
        address,
        phone,
        taxRate: parseFloat(taxRate) || 0,
        currency,
        receiptFooter,
        lowStockThreshold: parseInt(lowStockThreshold, 10) || 5,
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    const trimmedEmail = inviteEmail.trim().toLowerCase();
    if (!trimmedEmail) {
      setInviteError('Enter the team member’s Gmail address.');
      return;
    }
    if (trimmedEmail === userEmail.trim().toLowerCase()) {
      setInviteError('You are already the owner of this shop.');
      return;
    }
    const alreadyMember = teamMembers.some((m) => m.email.toLowerCase() === trimmedEmail);
    if (alreadyMember) {
      setInviteError('This Gmail address already has access to your shop.');
      return;
    }
    const alreadyPending = pendingSentInvites.some(
      (inv) => inv.inviteeEmail.toLowerCase() === trimmedEmail
    );
    if (alreadyPending) {
      setInviteError('An active invitation is already pending for this Gmail address.');
      return;
    }

    setInviting(true);
    try {
      await onInviteMember({
        inviteeEmail: trimmedEmail,
        inviteeName: inviteName.trim(),
        role: inviteRole,
      });
      setInviteEmail('');
      setInviteName('');
      setInviteRole('cashier');
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : 'Unable to send invitation.');
    } finally {
      setInviting(false);
    }
  };

  const handleMemberRoleChange = async (member: StoreMember, role: TeamRole) => {
    if (member.role === role) return;
    setBusyMemberUid(member.memberUid);
    try {
      await onUpdateMemberRole(member, role);
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handleMemberRemove = async (member: StoreMember) => {
    setBusyMemberUid(member.memberUid);
    try {
      await onRemoveMember(member);
      setConfirmRemoveUid(null);
    } finally {
      setBusyMemberUid(null);
    }
  };

  const handlePendingRoleChange = async (invite: ShopInvite, role: TeamRole) => {
    if (invite.role === role) return;
    setBusyInviteId(invite.id);
    try {
      await onUpdatePendingInviteRole(invite.id, role);
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleCancelPending = async (inviteId: string) => {
    setBusyInviteId(inviteId);
    try {
      await onCancelInvite(inviteId);
    } finally {
      setBusyInviteId(null);
    }
  };

  const handleLeaveShop = async () => {
    setLeavingShop(true);
    try {
      await onLeaveActiveSharedShop();
      setConfirmLeave(false);
    } finally {
      setLeavingShop(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Shop Settings &amp; Team Access
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Configure receipt details, sales tax, currency, and multi-user staff access for your
            shop.
          </p>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700">
          <Shield className="h-3.5 w-3.5 text-slate-500" />
          Role: {ROLE_LABELS[activeRole]}
        </span>
      </div>

      {/* Pending Incoming Shop Invitations */}
      {pendingIncomingInvites.length > 0 && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-emerald-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Pending Shop Invitations ({pendingIncomingInvites.length})
            </h2>
          </div>
          <div className="space-y-2.5">
            {pendingIncomingInvites.map((invite) => (
              <div
                key={invite.id}
                className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {invite.storeName}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Invited by {invite.ownerEmail} as{' '}
                    <span className="font-semibold text-slate-900">
                      {ROLE_LABELS[invite.role]}
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={switchingShop}
                    onClick={() => onAcceptInvite(invite)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Join Shop
                  </button>
                  <button
                    type="button"
                    disabled={switchingShop}
                    onClick={() => onDeclineInvite(invite)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                  >
                    <X className="h-3.5 w-3.5" />
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Workspace / Shop Switcher (when user belongs to one or more shared shops) */}
      {(acceptedSharedShops.length > 0 || !isOwnShop) && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Store className="h-4 w-4 text-slate-500" />
                Active Shop Workspace
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Switch between shared shops you have been invited to and your own personal shop.
              </p>
            </div>
            {!isOwnShop && (
              <div className="shrink-0">
                {confirmLeave ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmLeave(false)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={leavingShop}
                      onClick={handleLeaveShop}
                      className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
                    >
                      {leavingShop ? 'Leaving...' : 'Confirm Leave'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmLeave(true)}
                    className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                  >
                    Leave Shared Shop
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              disabled={switchingShop || isOwnShop}
              onClick={onSwitchToOwnShop}
              className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors ${
                isOwnShop
                  ? 'border-slate-900 bg-slate-50'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-slate-900">My Own Shop</p>
                <p className="mt-0.5 text-[11px] text-slate-500">Owner · Full control</p>
              </div>
              {isOwnShop && (
                <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                  Active
                </span>
              )}
            </button>

            {acceptedSharedShops.map((invite) => {
              const isCurrent = activeStoreId === invite.storeId;
              return (
                <button
                  key={invite.id}
                  type="button"
                  disabled={switchingShop || isCurrent}
                  onClick={() => onSwitchToSharedShop(invite)}
                  className={`flex items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors ${
                    isCurrent
                      ? 'border-slate-900 bg-slate-50'
                      : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0 pr-2">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {invite.storeName}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {ROLE_LABELS[invite.role]} · {invite.ownerEmail}
                    </p>
                  </div>
                  {isCurrent && (
                    <span className="shrink-0 rounded bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-white">
                      Active
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Multi-User Team Access (Owner Only) */}
      {isOwner && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Users className="h-4 w-4 text-slate-500" />
              Team &amp; Multi-User Shop Access
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Invite managers or cashiers using their Gmail address so multiple people can work in
              the same shop simultaneously using their own Google login.
            </p>
          </div>

          {/* Role permissions summary */}
          <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs sm:grid-cols-2">
            <div>
              <p className="font-semibold text-slate-900">Cashier</p>
              <p className="mt-0.5 text-slate-600">
                POS checkout, park/recall carts, view stock &amp; receipts, and record customer
                credit sales/payments. Cannot view Finance or edit prices.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900">Manager</p>
              <p className="mt-0.5 text-slate-600">
                Full shop operations including Inventory editing/restocking, Refunds, Ledgers, and
                Finance. Only the Owner can change Shop Settings or Team Access.
              </p>
            </div>
          </div>

          {/* Invite Member Form */}
          <form onSubmit={handleInviteSubmit} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-700">
                  Team Member Gmail Address
                </label>
                <input
                  type="email"
                  required
                  maxLength={120}
                  value={inviteEmail}
                  onChange={(e) => {
                    setInviteEmail(e.target.value);
                    if (inviteError) setInviteError(null);
                  }}
                  placeholder="cashier@gmail.com"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700">
                  Name (optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Ali Counter 1"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700">Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as TeamRole)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  <option value="cashier">Cashier</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
            </div>

            {inviteError && (
              <p className="text-xs font-medium text-red-700">{inviteError}</p>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] text-slate-500">
                After inviting, your team member simply signs in with their Gmail at your app URL
                and clicks <strong>Join Shop</strong>.
              </p>
              <button
                type="submit"
                disabled={inviting}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {inviting ? 'Sending Invite...' : 'Invite Member'}
              </button>
            </div>
          </form>

          {/* Active Team Members */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Active Team Members ({teamMembers.length})
            </h3>
            {teamMembers.length === 0 ? (
              <p className="text-xs text-slate-500">
                No team members have joined yet. Invite a manager or cashier above.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {teamMembers.map((member) => {
                  const isBusy = busyMemberUid === member.memberUid;
                  return (
                    <div
                      key={member.memberUid}
                      className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {member.displayName || member.email}
                        </p>
                        <p className="truncate text-xs text-slate-500">{member.email}</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Role for ${member.email}`}
                          disabled={isBusy}
                          value={member.role}
                          onChange={(e) =>
                            handleMemberRoleChange(member, e.target.value as TeamRole)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none disabled:opacity-60"
                        >
                          <option value="cashier">Cashier</option>
                          <option value="manager">Manager</option>
                        </select>

                        {confirmRemoveUid === member.memberUid ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveUid(null)}
                              className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleMemberRemove(member)}
                              className="rounded bg-red-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-800 disabled:opacity-60"
                            >
                              {isBusy ? 'Removing...' : 'Remove'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmRemoveUid(member.memberUid)}
                            aria-label={`Remove ${member.email}`}
                            title="Revoke shop access immediately"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pending Sent Invitations */}
          {pendingSentInvites.length > 0 && (
            <div className="border-t border-slate-200 pt-4 space-y-3">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                Pending Invitations ({pendingSentInvites.length})
              </h3>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {pendingSentInvites.map((invite) => {
                  const isBusy = busyInviteId === invite.id;
                  return (
                    <div
                      key={invite.id}
                      className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {invite.inviteeName || invite.inviteeEmail}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {invite.inviteeEmail} · Waiting to sign in &amp; join
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label={`Pending role for ${invite.inviteeEmail}`}
                          disabled={isBusy}
                          value={invite.role}
                          onChange={(e) =>
                            handlePendingRoleChange(invite, e.target.value as TeamRole)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none disabled:opacity-60"
                        >
                          <option value="cashier">Cashier</option>
                          <option value="manager">Manager</option>
                        </select>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCancelPending(invite.id)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Shop Profile Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        {!isOwner && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
            You are viewing <strong>{settings.storeName}</strong> as a{' '}
            <strong>{ROLE_LABELS[activeRole]}</strong>. Only the shop owner can edit store profile
            settings or manage team members.
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">Shop Name</label>
            <input
              type="text"
              required
              disabled={!isOwner}
              maxLength={80}
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">
              Shop Street Address (shown on receipts)
            </label>
            <input
              type="text"
              disabled={!isOwner}
              maxLength={200}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Phone Number</label>
            <input
              type="text"
              disabled={!isOwner}
              maxLength={32}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">Currency</label>
            <select
              disabled={!isOwner}
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencySymbol)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
            >
              {CURRENCY_OPTIONS.map((opt) => (
                <option key={opt.symbol} value={opt.symbol}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Default Sales Tax Rate (%)
            </label>
            <input
              type="number"
              disabled={!isOwner}
              step="0.01"
              min="0"
              max="30"
              value={taxRate}
              onChange={(e) => setTaxRate(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Default Low-Stock Alert (units)
            </label>
            <input
              type="number"
              disabled={!isOwner}
              min="1"
              max="500"
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">
              Receipt Return Policy / Footer Note
            </label>
            <textarea
              rows={2}
              disabled={!isOwner}
              maxLength={200}
              value={receiptFooter}
              onChange={(e) => setReceiptFooter(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>
        </div>

        {isOwner && (
          <div className="flex items-center justify-between border-t border-slate-200 pt-4">
            <div className="text-xs text-emerald-700">
              {savedNotice && (
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Check className="h-3.5 w-3.5" />
                  Settings saved
                </span>
              )}
            </div>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        )}
      </form>

      {/* Catalog & Account Section */}
      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
        {canSeedCatalog && (
          <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Starter Garment Collection</h2>
              <p className="mt-1 text-xs text-slate-500">
                This shop currently has {garmentCount} garment style(s). Add 10 sample apparel
                styles with sizes and stock counts.
              </p>
            </div>
            <button
              type="button"
              onClick={onSeedCatalog}
              disabled={seeding}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {seeding ? 'Adding Styles...' : 'Add Sample Garments'}
            </button>
          </div>
        )}

        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Signed-In Account</h2>
            <p className="mt-1 text-xs text-slate-500">{userEmail}</p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
