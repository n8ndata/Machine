import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { SCHEMA_LIMITS } from './constants';
import { clampNumber, clampString, todayIsoDate } from './utils';
import type {
  AlertPriority,
  AlertStatus,
  AlertType,
  Machine,
  MachineFormInput,
  MachineLog,
  MachineStatus,
  MaintenanceAlert,
  ShiftType,
  Team,
  TeamInvitation,
  TeamMember,
  TeamRole,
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

/* ============================================================
 * Super admin write operations (edit / delete across all teams)
 * ============================================================ */

function validDateOr(value: string, fallback: string): string {
  return SCHEMA_LIMITS.DATE_PATTERN.test(value) ? value : fallback;
}

export async function adminUpdateMachine(machineId: string, input: MachineFormInput): Promise<void> {
  const path = `machines/${machineId}`;
  const code = clampString(input.code.toUpperCase(), SCHEMA_LIMITS.CODE_MAX);
  if (!SCHEMA_LIMITS.CODE_PATTERN.test(code)) {
    throw new Error('รหัสเครื่องจักรต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข - หรือ _ เท่านั้น');
  }
  try {
    await updateDoc(doc(db, 'machines', machineId), {
      code,
      name: clampString(input.name, SCHEMA_LIMITS.NAME_MAX) || code,
      zone: clampString(input.zone, SCHEMA_LIMITS.ZONE_MAX) || 'ไม่ระบุ',
      category: clampString(input.category, SCHEMA_LIMITS.CATEGORY_MAX) || 'ไม่ระบุ',
      model: clampString(input.model, SCHEMA_LIMITS.MODEL_MAX),
      status: input.status,
      pmIntervalHours: clampNumber(input.pmIntervalHours, 1, 50000, 500),
      accumulatedHours: clampNumber(input.accumulatedHours, 0, 1000000, 0),
      hoursSinceLastPm: clampNumber(input.hoursSinceLastPm, 0, 1000000, 0),
      tempLimitC: clampNumber(input.tempLimitC, 1, 500, 80),
      vibrationLimitMmS: clampNumber(input.vibrationLimitMmS, 0.1, 100, 4.5),
      lastMaintenanceDate: SCHEMA_LIMITS.DATE_PATTERN.test(input.lastMaintenanceDate)
        ? input.lastMaintenanceDate
        : '',
      notes: clampString(input.notes, SCHEMA_LIMITS.NOTES_SHORT_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Firestore caps a single write batch at 500 operations. Deleting a whole team
 * (or a machine with years of logs) can exceed that, so deletes are chunked.
 */
async function deleteDocsInChunks(targets: Array<{ collection: string; id: string }>): Promise<void> {
  const CHUNK_SIZE = 450;
  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    targets.slice(i, i + CHUNK_SIZE).forEach(({ collection: col, id }) => {
      batch.delete(doc(db, col, id));
    });
    await batch.commit();
  }
}

export async function adminDeleteMachine(
  machineId: string,
  relatedLogIds: string[],
  relatedAlertIds: string[]
): Promise<void> {
  const path = `machines/${machineId}`;
  try {
    await deleteDocsInChunks([
      ...relatedLogIds.map((id) => ({ collection: 'machine_logs', id })),
      ...relatedAlertIds.map((id) => ({ collection: 'maintenance_alerts', id })),
      { collection: 'machines', id: machineId },
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface AdminLogInput {
  logDate: string;
  shift: ShiftType;
  operatorName: string;
  status: MachineStatus;
  runningHours: number;
  downtimeHours: number;
  outputUnits: number;
  defectUnits: number;
  temperatureC: number;
  vibrationMmS: number;
  notes: string;
}

export async function adminUpdateLog(logId: string, input: AdminLogInput): Promise<void> {
  const path = `machine_logs/${logId}`;
  try {
    await updateDoc(doc(db, 'machine_logs', logId), {
      logDate: validDateOr(input.logDate, todayIsoDate()),
      shift: input.shift,
      operatorName: clampString(input.operatorName, SCHEMA_LIMITS.OPERATOR_MAX) || 'ไม่ระบุ',
      status: input.status,
      runningHours: Number(clampNumber(input.runningHours, 0, 24, 0).toFixed(2)),
      downtimeHours: Number(clampNumber(input.downtimeHours, 0, 24, 0).toFixed(2)),
      outputUnits: Math.round(clampNumber(input.outputUnits, 0, 1000000, 0)),
      defectUnits: Math.round(clampNumber(input.defectUnits, 0, 1000000, 0)),
      temperatureC: Number(clampNumber(input.temperatureC, 0, 500, 0).toFixed(2)),
      vibrationMmS: Number(clampNumber(input.vibrationMmS, 0, 100, 0).toFixed(2)),
      notes: clampString(input.notes, SCHEMA_LIMITS.NOTES_LONG_MAX),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteLog(logId: string): Promise<void> {
  const path = `machine_logs/${logId}`;
  try {
    await deleteDoc(doc(db, 'machine_logs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface AdminAlertInput {
  alertType: AlertType;
  priority: AlertPriority;
  status: AlertStatus;
  title: string;
  description: string;
  dueDate: string;
  assignedTo: string;
  resolutionNotes: string;
  resolvedAt: string;
}

export async function adminUpdateAlert(alertId: string, input: AdminAlertInput): Promise<void> {
  const path = `maintenance_alerts/${alertId}`;
  const title = clampString(input.title, SCHEMA_LIMITS.TITLE_MAX);
  if (!title) {
    throw new Error('กรุณาระบุหัวข้อการแจ้งซ่อม');
  }
  const completed = input.status === 'completed';
  const resolvedAt = completed ? validDateOr(input.resolvedAt, todayIsoDate()) : '';
  try {
    await updateDoc(doc(db, 'maintenance_alerts', alertId), {
      alertType: input.alertType,
      priority: input.priority,
      status: input.status,
      title,
      description: clampString(input.description, SCHEMA_LIMITS.NOTES_LONG_MAX),
      dueDate: validDateOr(input.dueDate, todayIsoDate()),
      assignedTo: clampString(input.assignedTo, SCHEMA_LIMITS.OPERATOR_MAX),
      resolutionNotes: clampString(input.resolutionNotes, SCHEMA_LIMITS.NOTES_LONG_MAX),
      resolvedAt,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteAlert(alertId: string): Promise<void> {
  const path = `maintenance_alerts/${alertId}`;
  try {
    await deleteDoc(doc(db, 'maintenance_alerts', alertId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateTeam(teamId: string, name: string): Promise<void> {
  const path = `teams/${teamId}`;
  const nextName = clampString(name, 80);
  if (!nextName) throw new Error('กรุณากรอกชื่อทีม / สายงาน');
  try {
    await updateDoc(doc(db, 'teams', teamId), {
      name: nextName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteTeamCascade(
  teamId: string,
  related: {
    memberIds: string[];
    invitationIds: string[];
    machineIds: string[];
    logIds: string[];
    alertIds: string[];
  }
): Promise<void> {
  const path = `teams/${teamId}`;
  try {
    // Delete children first, then the team document itself as the final step.
    await deleteDocsInChunks([
      ...related.alertIds.map((id) => ({ collection: 'maintenance_alerts', id })),
      ...related.logIds.map((id) => ({ collection: 'machine_logs', id })),
      ...related.machineIds.map((id) => ({ collection: 'machines', id })),
      ...related.invitationIds.map((id) => ({ collection: 'team_invitations', id })),
      ...related.memberIds.map((id) => ({ collection: 'team_members', id })),
      { collection: 'teams', id: teamId },
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateMember(
  memberId: string,
  input: { role: TeamRole; status: TeamMember['status'] }
): Promise<void> {
  const path = `team_members/${memberId}`;
  try {
    await updateDoc(doc(db, 'team_members', memberId), {
      role: input.role,
      status: input.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteMember(memberId: string): Promise<void> {
  const path = `team_members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'team_members', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateInvitation(
  inviteId: string,
  input: { role: TeamRole; status: TeamInvitation['status'] }
): Promise<void> {
  const path = `team_invitations/${inviteId}`;
  try {
    await updateDoc(doc(db, 'team_invitations', inviteId), {
      role: input.role,
      status: input.status,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteInvitation(inviteId: string): Promise<void> {
  const path = `team_invitations/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'team_invitations', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function adminUpdateUserProfile(
  userId: string,
  input: { displayName: string; email: string }
): Promise<void> {
  const path = `users/${userId}`;
  const displayName = clampString(input.displayName, 100);
  const email = clampString(input.email, 150);
  if (!displayName) throw new Error('กรุณากรอกชื่อที่แสดง');
  if (email.length < 3) throw new Error('กรุณากรอกอีเมลให้ถูกต้อง');
  try {
    await updateDoc(doc(db, 'users', userId), {
      displayName,
      email,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteUserProfile(userId: string): Promise<void> {
  const path = `users/${userId}`;
  try {
    await deleteDoc(doc(db, 'users', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
