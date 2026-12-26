import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  Machine,
  MachineLog,
  MaintenanceAlert,
  Team,
  TeamInvitation,
  TeamMember,
} from '../types';

export interface UserProfile {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface SuperAdminRecord {
  id: string;
  uid?: string;
  email?: string;
  displayName?: string;
  createdBy?: string;
  createdAt?: Timestamp | null;
}

export interface AdminData {
  users: UserProfile[];
  teams: Team[];
  members: TeamMember[];
  invitations: TeamInvitation[];
  machines: Machine[];
  logs: MachineLog[];
  alerts: MaintenanceAlert[];
  superAdmins: SuperAdminRecord[];
}

export const EMPTY_ADMIN_DATA: AdminData = {
  users: [],
  teams: [],
  members: [],
  invitations: [],
  machines: [],
  logs: [],
  alerts: [],
  superAdmins: [],
};

type AdminCollectionKey = keyof AdminData;

const ADMIN_COLLECTIONS: Array<{ key: AdminCollectionKey; path: string }> = [
  { key: 'users', path: 'users' },
  { key: 'teams', path: 'teams' },
  { key: 'members', path: 'team_members' },
  { key: 'invitations', path: 'team_invitations' },
  { key: 'machines', path: 'machines' },
  { key: 'logs', path: 'machine_logs' },
  { key: 'alerts', path: 'maintenance_alerts' },
  { key: 'superAdmins', path: 'super_admins' },
];

/** Returns true when the signed-in user has a document in `super_admins/{uid}`. */
export async function checkIsSuperAdmin(uid: string): Promise<boolean> {
  if (!uid) return false;
  try {
    const snap = await getDoc(doc(db, 'super_admins', uid));
    return snap.exists();
  } catch (error) {
    // Non-admins are allowed to read their own (missing) doc -> 404 is not an
    // error here; any real failure simply means "not a super admin".
    console.warn('Unable to verify super admin role:', error);
    return false;
  }
}

/**
 * Subscribes to every collection the admin console needs. Rules allow this
 * only for users listed in `super_admins`; everyone else gets PERMISSION_DENIED.
 */
export function subscribeAdminData(
  onCollection: <K extends AdminCollectionKey>(key: K, rows: AdminData[K]) => void,
  onError: (label: string, error: unknown) => void
): () => void {
  const unsubscribers = ADMIN_COLLECTIONS.map(({ key, path }) =>
    onSnapshot(
      collection(db, path),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));
        onCollection(key, rows as AdminData[typeof key]);
      },
      (error) => onError(key, error)
    )
  );
  return () => {
    unsubscribers.forEach((unsub) => unsub());
  };
}

export async function grantSuperAdmin(user: {
  uid: string;
  email?: string | null;
  displayName?: string | null;
}): Promise<void> {
  const path = `super_admins/${user.uid}`;
  try {
    await setDoc(doc(db, 'super_admins', user.uid), {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || '',
      createdBy: auth.currentUser?.uid || '',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeSuperAdmin(uid: string): Promise<void> {
  const path = `super_admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'super_admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
