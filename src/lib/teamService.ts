import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateDocId, sanitizeText } from './validation';
import { ShopInvite, ShopRole, StoreMember, TeamRole, UserAccess } from '../types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase().slice(0, 120);
}

export function isValidEmailAddress(email: string): boolean {
  const clean = normalizeEmail(email);
  return clean.length >= 3 && clean.length <= 120 && EMAIL_PATTERN.test(clean);
}

export function subscribeUserAccess(
  userId: string,
  onData: (access: UserAccess | null) => void,
  onError: (err: Error) => void
) {
  const path = `userAccess/${userId}`;
  const ref = doc(db, 'userAccess', userId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(snap.data() as UserAccess);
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

export async function setUserActiveShop(
  userId: string,
  payload: {
    activeStoreId: string;
    role: ShopRole;
    storeName: string;
  }
): Promise<void> {
  const path = `userAccess/${userId}`;
  const ref = doc(db, 'userAccess', userId);
  try {
    await setDoc(ref, {
      userId,
      activeStoreId: payload.activeStoreId,
      role: payload.role,
      storeName: sanitizeText(payload.storeName, 80) || 'My Shop',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeStoreMembership(
  storeId: string,
  memberUid: string,
  onData: (member: StoreMember | null) => void,
  onError: (err: Error) => void
) {
  const path = `stores/${storeId}/members/${memberUid}`;
  const ref = doc(db, 'stores', storeId, 'members', memberUid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({
        id: snap.id,
        ...(snap.data() as Omit<StoreMember, 'id'>),
      });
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

export function subscribeStoreMembers(
  storeId: string,
  onData: (members: StoreMember[]) => void,
  onError: (err: Error) => void
) {
  const path = `stores/${storeId}/members`;
  const q = query(collection(db, 'stores', storeId, 'members'), where('storeId', '==', storeId));
  return onSnapshot(
    q,
    (snap) => {
      const list: StoreMember[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<StoreMember, 'id'>),
      }));
      list.sort((a, b) => a.email.localeCompare(b.email));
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

export function subscribeStoreInvites(
  storeId: string,
  onData: (invites: ShopInvite[]) => void,
  onError: (err: Error) => void
) {
  const path = 'shopInvites';
  const q = query(collection(db, path), where('storeId', '==', storeId));
  return onSnapshot(
    q,
    (snap) => {
      const list: ShopInvite[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ShopInvite, 'id'>),
      }));
      list.sort((a, b) => {
        const ta = a.createdAt ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt ? b.createdAt.toMillis() : 0;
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

export function subscribeIncomingInvites(
  userEmail: string,
  onData: (invites: ShopInvite[]) => void,
  onError: (err: Error) => void
) {
  const cleanEmail = normalizeEmail(userEmail);
  const path = 'shopInvites';
  const q = query(collection(db, path), where('inviteeEmail', '==', cleanEmail));
  return onSnapshot(
    q,
    (snap) => {
      const list: ShopInvite[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ShopInvite, 'id'>),
      }));
      list.sort((a, b) => {
        const ta = a.updatedAt ? a.updatedAt.toMillis() : 0;
        const tb = b.updatedAt ? b.updatedAt.toMillis() : 0;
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

export async function createShopInvite(params: {
  storeId: string;
  storeName: string;
  ownerEmail: string;
  inviteeEmail: string;
  inviteeName: string;
  role: TeamRole;
}): Promise<string> {
  const cleanInvitee = normalizeEmail(params.inviteeEmail);
  const cleanOwner = normalizeEmail(params.ownerEmail);
  if (!isValidEmailAddress(cleanInvitee)) {
    throw new Error('Please enter a valid Gmail or Google account email address.');
  }
  if (cleanInvitee === cleanOwner) {
    throw new Error('You are already the owner of this shop.');
  }

  const inviteId = generateDocId('inv');
  const path = `shopInvites/${inviteId}`;
  try {
    await setDoc(doc(db, 'shopInvites', inviteId), {
      storeId: params.storeId,
      storeName: sanitizeText(params.storeName, 80) || 'My Shop',
      ownerEmail: cleanOwner,
      inviteeEmail: cleanInvitee,
      inviteeName: sanitizeText(params.inviteeName, 80),
      role: params.role,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptShopInvite(params: {
  invite: ShopInvite;
  userUid: string;
  userEmail: string;
  userDisplayName: string;
}): Promise<void> {
  const { invite, userUid, userEmail, userDisplayName } = params;
  const cleanEmail = normalizeEmail(userEmail);
  const batch = writeBatch(db);

  const inviteRef = doc(db, 'shopInvites', invite.id);
  const memberRef = doc(db, 'stores', invite.storeId, 'members', userUid);
  const accessRef = doc(db, 'userAccess', userUid);

  batch.update(inviteRef, {
    status: 'accepted',
    memberUid: userUid,
    updatedAt: serverTimestamp(),
  });

  batch.set(memberRef, {
    storeId: invite.storeId,
    memberUid: userUid,
    email: cleanEmail,
    displayName: sanitizeText(userDisplayName || invite.inviteeName, 80),
    role: invite.role,
    inviteId: invite.id,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(accessRef, {
    userId: userUid,
    activeStoreId: invite.storeId,
    role: invite.role,
    storeName: sanitizeText(invite.storeName, 80) || 'Shared Shop',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shopInvites/${invite.id}`);
  }
}

export async function declineShopInvite(inviteId: string): Promise<void> {
  const path = `shopInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'shopInvites', inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updatePendingInviteRole(inviteId: string, role: TeamRole): Promise<void> {
  const path = `shopInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'shopInvites', inviteId), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelPendingInvite(inviteId: string): Promise<void> {
  const path = `shopInvites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'shopInvites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateMemberRole(params: {
  storeId: string;
  memberUid: string;
  inviteId: string;
  role: TeamRole;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'stores', params.storeId, 'members', params.memberUid), {
    role: params.role,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'shopInvites', params.inviteId), {
    role: params.role,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `stores/${params.storeId}/members/${params.memberUid}`
    );
  }
}

export async function revokeTeamMember(params: {
  storeId: string;
  memberUid: string;
  inviteId: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'stores', params.storeId, 'members', params.memberUid));
  batch.update(doc(db, 'shopInvites', params.inviteId), {
    status: 'revoked',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `stores/${params.storeId}/members/${params.memberUid}`
    );
  }
}

export async function leaveSharedShop(params: {
  storeId: string;
  memberUid: string;
  inviteId: string;
  ownStoreName: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'stores', params.storeId, 'members', params.memberUid));
  batch.update(doc(db, 'shopInvites', params.inviteId), {
    status: 'revoked',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'userAccess', params.memberUid), {
    userId: params.memberUid,
    activeStoreId: params.memberUid,
    role: 'owner',
    storeName: sanitizeText(params.ownStoreName, 80) || 'My Shop',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `stores/${params.storeId}/members/${params.memberUid}`
    );
  }
}
