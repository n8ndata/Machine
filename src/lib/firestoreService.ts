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
import { SCHEMA_LIMITS } from './constants';
import { clampNumber, clampString, offsetIsoDate, safeId, todayIsoDate } from './utils';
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

export async function createMachine(ownerId: string, input: MachineFormInput): Promise<string> {
  const id = safeId('mch');
  const path = `machines/${id}`;
  const code = clampString(input.code.toUpperCase(), SCHEMA_LIMITS.CODE_MAX);
  if (!SCHEMA_LIMITS.CODE_PATTERN.test(code)) {
    throw new Error('รหัสเครื่องจักรต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข - หรือ _ เท่านั้น');
  }
  const ref = doc(db, 'machines', id);
  try {
    await setDoc(ref, {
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

export async function deleteMachineWithRecords(ownerId: string, machineId: string): Promise<void> {
  const path = `machines/${machineId}`;
  try {
    // Clean up linked logs and alerts first (bounded)
    const [logsSnap, alertsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'machine_logs'),
          where('ownerId', '==', ownerId),
          where('machineId', '==', machineId),
          limit(200)
        )
      ),
      getDocs(
        query(
          collection(db, 'maintenance_alerts'),
          where('ownerId', '==', ownerId),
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

  // Determine whether an automatic maintenance alert should be created
  const openMachineAlerts = existingAlerts.filter(
    (a) => a.machineId === machine.id && a.status !== 'completed'
  );
  const hasOpenCorrective = openMachineAlerts.some((a) => a.alertType === 'corrective');
  const hasOpenPm = openMachineAlerts.some((a) => a.alertType === 'preventive');

  let autoAlert: {
    alertType: 'preventive' | 'corrective';
    priority: 'critical' | 'high';
    title: string;
    description: string;
    dueDate: string;
  } | null = null;

  if (input.status === 'down' && !hasOpenCorrective) {
    autoAlert = {
      alertType: 'corrective',
      priority: 'critical',
      title: `เครื่องขัดข้องฉุกเฉิน: ${machine.code}`,
      description: `บันทึกสถานะหยุดซ่อมวันที่ ${input.logDate} อุณหภูมิ ${temperatureC}°C ความสั่น ${vibrationMmS} mm/s${input.notes ? ` — ${clampString(input.notes, 300)}` : ''}`,
      dueDate: todayIsoDate(),
    };
  } else if (
    (temperatureC > machine.tempLimitC || vibrationMmS > machine.vibrationLimitMmS) &&
    !hasOpenCorrective
  ) {
    const reasons: string[] = [];
    if (temperatureC > machine.tempLimitC) {
      reasons.push(`อุณหภูมิ ${temperatureC}°C เกินเกณฑ์ (${machine.tempLimitC}°C)`);
    }
    if (vibrationMmS > machine.vibrationLimitMmS) {
      reasons.push(`ความสั่น ${vibrationMmS} mm/s เกินเกณฑ์ (${machine.vibrationLimitMmS} mm/s)`);
    }
    autoAlert = {
      alertType: 'corrective',
      priority: 'high',
      title: `ค่าตรวจวัดเกินเกณฑ์: ${machine.code}`,
      description: `พบ${reasons.join(' และ ')} เมื่อวันที่ ${input.logDate} แนะนำตรวจสอบด่วน`,
      dueDate: offsetIsoDate(1),
    };
  } else if (newSincePm >= machine.pmIntervalHours * 0.9 && !hasOpenPm) {
    const pct = Math.round((newSincePm / machine.pmIntervalHours) * 100);
    autoAlert = {
      alertType: 'preventive',
      priority: pct >= 100 ? 'critical' : 'high',
      title:
        pct >= 100
          ? `เกินกำหนดซ่อมบำรุง PM: ${machine.code}`
          : `ใกล้ถึงรอบซ่อมบำรุง PM (${pct}%): ${machine.code}`,
      description: `ชั่วโมงทำงานสะสมตั้งแต่ PM ล่าสุดอยู่ที่ ${newSincePm} / ${machine.pmIntervalHours} ชั่วโมง กรุณาวางแผนบำรุงรักษา`,
      dueDate: pct >= 100 ? todayIsoDate() : offsetIsoDate(3),
    };
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'machine_logs', logId), {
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

    // Action 2 on machines: sync from operation log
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
  ownerId: string,
  machine: Machine,
  input: AlertFormInput
): Promise<string> {
  const alertId = safeId('alt');
  const path = `maintenance_alerts/${alertId}`;
  try {
    await setDoc(doc(db, 'maintenance_alerts', alertId), {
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
      // Action 3 on machines: Reset PM counter upon completed maintenance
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

// Re-export type guard helper if needed
export type { MachineLog };
