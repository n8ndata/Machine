import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { SCHEMA_LIMITS, DEFAULT_ZONES, DEFAULT_CATEGORIES } from './constants';
import { getMachineNames } from './gsheets';
import { planAutoAlert } from './maintenanceRules';
import { clampNumber, clampString, safeId, todayIsoDate } from './utils';
import type {
  AlertFormInput,
  AlertStatus,
  LogFormInput,
  Machine,
  MachineFormInput,
  MachineLog,
  MaintenanceAlert,
} from '../types';

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: clampString(user.displayName || 'ผู้ใช้งานโรงงาน', 100),
        email: clampString(user.email || 'user@example.com', 150),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createMachine(teamId: string, ownerId: string, input: MachineFormInput): Promise<string> {
  const id = safeId('mch');
  const path = `machines/${id}`;
  const code = clampString(input.code.toUpperCase(), SCHEMA_LIMITS.CODE_MAX);
  if (!SCHEMA_LIMITS.CODE_PATTERN.test(code)) {
    throw new Error('รหัสเครื่องจักรต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข - หรือ _ เท่านั้น');
  }
  const ref = doc(db, 'machines', id);
  try {
    await setDoc(ref, {
      teamId,
      ownerId,
      code,
      name: clampString(input.name, SCHEMA_LIMITS.NAME_MAX),
      zone: clampString(input.zone, SCHEMA_LIMITS.ZONE_MAX),
      category: clampString(input.category, SCHEMA_LIMITS.CATEGORY_MAX),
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
      lastLogDate: '',
      notes: clampString(input.notes, SCHEMA_LIMITS.NOTES_SHORT_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMachine(machineId: string, input: MachineFormInput): Promise<void> {
  const path = `machines/${machineId}`;
  const code = clampString(input.code.toUpperCase(), SCHEMA_LIMITS.CODE_MAX);
  if (!SCHEMA_LIMITS.CODE_PATTERN.test(code)) {
    throw new Error('รหัสเครื่องจักรต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข - หรือ _ เท่านั้น');
  }
  const ref = doc(db, 'machines', machineId);
  try {
    await updateDoc(ref, {
      code,
      name: clampString(input.name, SCHEMA_LIMITS.NAME_MAX),
      zone: clampString(input.zone, SCHEMA_LIMITS.ZONE_MAX),
      category: clampString(input.category, SCHEMA_LIMITS.CATEGORY_MAX),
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

export async function deleteMachineWithRecords(teamId: string, ownerId: string, machineId: string): Promise<void> {
  const path = `machines/${machineId}`;
  try {
    const [logsSnap, alertsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'machine_logs'),
          where('teamId', '==', teamId),
          where('machineId', '==', machineId),
          limit(200)
        )
      ),
      getDocs(
        query(
          collection(db, 'maintenance_alerts'),
          where('teamId', '==', teamId),
          where('machineId', '==', machineId),
          limit(200)
        )
      ),
    ]);
    const batch = writeBatch(db);
    logsSnap.forEach((d) => batch.delete(d.ref));
    alertsSnap.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'machines', machineId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface LogSubmissionResult {
  logId: string;
  autoAlertCreated: boolean;
  autoAlertReason?: string;
}

export async function createMachineLogAndSync(
  teamId: string,
  ownerId: string,
  machine: Machine,
  input: LogFormInput,
  existingAlerts: MaintenanceAlert[]
): Promise<LogSubmissionResult> {
  const logId = safeId('log');
  const runningHours = clampNumber(input.runningHours, 0, 24, 0);
  const downtimeHours = clampNumber(input.downtimeHours, 0, 24, 0);
  const temperatureC = clampNumber(input.temperatureC, 0, 500, 0);
  const vibrationMmS = clampNumber(input.vibrationMmS, 0, 100, 0);
  const newAccumulated = Number((machine.accumulatedHours + runningHours).toFixed(1));
  const newSincePm = Number((machine.hoursSinceLastPm + runningHours).toFixed(1));
  const nextLastLogDate =
    !machine.lastLogDate || input.logDate >= machine.lastLogDate ? input.logDate : machine.lastLogDate;

  const autoAlert = planAutoAlert(machine, input, existingAlerts, newSincePm);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'machine_logs', logId), {
      teamId,
      ownerId,
      machineId: machine.id,
      machineCode: machine.code,
      machineName: machine.name,
      logDate: input.logDate,
      shift: input.shift,
      operatorName: clampString(input.operatorName, SCHEMA_LIMITS.OPERATOR_MAX),
      status: input.status,
      runningHours,
      downtimeHours,
      outputUnits: Math.round(clampNumber(input.outputUnits, 0, 1000000, 0)),
      defectUnits: Math.round(clampNumber(input.defectUnits, 0, 1000000, 0)),
      temperatureC,
      vibrationMmS,
      notes: clampString(input.notes, SCHEMA_LIMITS.NOTES_LONG_MAX),
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'machines', machine.id), {
      status: input.status,
      accumulatedHours: newAccumulated,
      hoursSinceLastPm: newSincePm,
      lastLogDate: nextLastLogDate,
      updatedAt: serverTimestamp(),
    });

    if (autoAlert) {
      const alertId = safeId('alt');
      batch.set(doc(db, 'maintenance_alerts', alertId), {
        teamId,
        ownerId,
        machineId: machine.id,
        machineCode: machine.code,
        machineName: machine.name,
        alertType: autoAlert.alertType,
        priority: autoAlert.priority,
        status: 'open',
        title: clampString(autoAlert.title, SCHEMA_LIMITS.TITLE_MAX),
        description: clampString(autoAlert.description, SCHEMA_LIMITS.NOTES_LONG_MAX),
        dueDate: autoAlert.dueDate,
        assignedTo: '',
        resolutionNotes: '',
        resolvedAt: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      logId,
      autoAlertCreated: Boolean(autoAlert),
      autoAlertReason: autoAlert?.title,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `machine_logs/${logId}`);
  }
}

export async function deleteMachineLog(logId: string): Promise<void> {
  const path = `machine_logs/${logId}`;
  try {
    await deleteDoc(doc(db, 'machine_logs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMaintenanceAlert(
  teamId: string,
  ownerId: string,
  machine: Machine,
  input: AlertFormInput
): Promise<string> {
  const alertId = safeId('alt');
  const path = `maintenance_alerts/${alertId}`;
  try {
    await setDoc(doc(db, 'maintenance_alerts', alertId), {
      teamId,
      ownerId,
      machineId: machine.id,
      machineCode: machine.code,
      machineName: machine.name,
      alertType: input.alertType,
      priority: input.priority,
      status: 'open',
      title: clampString(input.title, SCHEMA_LIMITS.TITLE_MAX),
      description: clampString(input.description, SCHEMA_LIMITS.NOTES_LONG_MAX),
      dueDate: input.dueDate,
      assignedTo: clampString(input.assignedTo, SCHEMA_LIMITS.OPERATOR_MAX),
      resolutionNotes: '',
      resolvedAt: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return alertId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMaintenanceAlertStatus(
  alert: MaintenanceAlert,
  nextStatus: AlertStatus,
  resolutionNotes: string,
  options?: { resetMachinePm?: boolean; assignedTo?: string }
): Promise<void> {
  const path = `maintenance_alerts/${alert.id}`;
  const isCompleting = nextStatus === 'completed';
  try {
    const batch = writeBatch(db);
    const alertPayload: Record<string, unknown> = {
      status: nextStatus,
      resolutionNotes: clampString(resolutionNotes, SCHEMA_LIMITS.NOTES_LONG_MAX),
      resolvedAt: isCompleting ? todayIsoDate() : '',
      updatedAt: serverTimestamp(),
    };
    if (options?.assignedTo !== undefined) {
      alertPayload.assignedTo = clampString(options.assignedTo, SCHEMA_LIMITS.OPERATOR_MAX);
    }
    batch.update(doc(db, 'maintenance_alerts', alert.id), alertPayload);

    if (isCompleting && options?.resetMachinePm) {
      batch.update(doc(db, 'machines', alert.machineId), {
        hoursSinceLastPm: 0,
        lastMaintenanceDate: todayIsoDate(),
        status: 'running',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteMaintenanceAlert(alertId: string): Promise<void> {
  const path = `maintenance_alerts/${alertId}`;
  try {
    await deleteDoc(doc(db, 'maintenance_alerts', alertId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importMachinesFromSheet(teamId: string, ownerId: string): Promise<number> {
  const names = await getMachineNames();
  if (!names.length) return 0;

  const snap = await getDocs(
    query(collection(db, 'machines'), where('teamId', '==', teamId), limit(500))
  );
  const existingNames = new Set(
    snap.docs.map((d) => String((d.data() as { name?: string }).name || '').trim())
  );
  const existingCodes = new Set(
    snap.docs.map((d) => String((d.data() as { code?: string }).code || '').trim())
  );

  let created = 0;
  for (const rawName of names) {
    const name = String(rawName).trim();
    if (!name || existingNames.has(name)) continue;

    const codeBase = name
      .toUpperCase()
      .replace(/[^A-Z0-9\-_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, SCHEMA_LIMITS.CODE_MAX) || 'MACHINE';
    let code = codeBase;
    let i = 2;
    while (existingCodes.has(code)) {
      code = `${codeBase}_${i}`.slice(0, SCHEMA_LIMITS.CODE_MAX);
      i += 1;
    }
    existingCodes.add(code);
    existingNames.add(name);

    await createMachine(teamId, ownerId, {
      code,
      name,
      zone: DEFAULT_ZONES[0],
      category: DEFAULT_CATEGORIES[0],
      model: '',
      status: 'running',
      pmIntervalHours: 500,
      accumulatedHours: 0,
      hoursSinceLastPm: 0,
      tempLimitC: 75,
      vibrationLimitMmS: 4.5,
      lastMaintenanceDate: '',
      notes: 'นำเข้าจาก Google Sheet',
    });
    created += 1;
  }
  return created;
}

export type { MachineLog };
