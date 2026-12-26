import type { Timestamp } from 'firebase/firestore';
import type {
  AlertFormInput,
  AlertStatus,
  LogFormInput,
  Machine,
  MachineFormInput,
  MachineLog,
  MaintenanceAlert,
} from '../types';
import { SCHEMA_LIMITS } from './constants';
import { planAutoAlert } from './maintenanceRules';
import { buildSampleFactoryData } from './sampleFactoryData';
import { clampNumber, clampString, safeId, todayIsoDate } from './utils';
import { getMachineNames } from './gsheets';
import { DEFAULT_ZONES, DEFAULT_CATEGORIES } from './constants';
import type { LogSubmissionResult } from './firestoreService';

const STORAGE_KEY = 'machlog_demo_v1';
const UPDATE_EVENT = 'machlog-demo-update';

interface StoredMachine extends Omit<Machine, 'createdAt' | 'updatedAt'> {
  createdAtMs: number;
  updatedAtMs: number;
}
interface StoredLog extends Omit<MachineLog, 'createdAt'> {
  createdAtMs: number;
}
interface StoredAlert extends Omit<MaintenanceAlert, 'createdAt' | 'updatedAt'> {
  createdAtMs: number;
  updatedAtMs: number;
}

interface DemoDatabase {
  machines: StoredMachine[];
  logs: StoredLog[];
  alerts: StoredAlert[];
}

const EMPTY_DB: DemoDatabase = { machines: [], logs: [], alerts: [] };

let memoryDb: DemoDatabase | null = null;

function isDatabase(value: unknown): value is DemoDatabase {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<DemoDatabase>;
  return Array.isArray(v.machines) && Array.isArray(v.logs) && Array.isArray(v.alerts);
}

function loadDb(): DemoDatabase {
  if (typeof window === 'undefined') return memoryDb ?? EMPTY_DB;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return memoryDb ?? EMPTY_DB;
    const parsed: unknown = JSON.parse(raw);
    if (!isDatabase(parsed)) return memoryDb ?? EMPTY_DB;
    memoryDb = parsed;
    return parsed;
  } catch {
    return memoryDb ?? EMPTY_DB;
  }
}

function saveDb(db: DemoDatabase): void {
  memoryDb = db;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Storage can be blocked (private mode); keep working from memory.
  }
  window.dispatchEvent(new Event(UPDATE_EVENT));
}

function toTimestamp(ms: number): Timestamp {
  return {
    seconds: Math.floor(ms / 1000),
    nanoseconds: (ms % 1000) * 1_000_000,
    toMillis: () => ms,
    toDate: () => new Date(ms),
  } as unknown as Timestamp;
}

function hydrateMachine(m: StoredMachine): Machine {
  const { createdAtMs, updatedAtMs, ...rest } = m;
  return { ...rest, createdAt: toTimestamp(createdAtMs), updatedAt: toTimestamp(updatedAtMs) };
}

function hydrateLog(l: StoredLog): MachineLog {
  const { createdAtMs, ...rest } = l;
  return { ...rest, createdAt: toTimestamp(createdAtMs) };
}

function hydrateAlert(a: StoredAlert): MaintenanceAlert {
  const { createdAtMs, updatedAtMs, ...rest } = a;
  return { ...rest, createdAt: toTimestamp(createdAtMs), updatedAt: toTimestamp(updatedAtMs) };
}

function normalizeCode(input: MachineFormInput): string {
  const code = clampString(input.code.toUpperCase(), SCHEMA_LIMITS.CODE_MAX);
  if (!SCHEMA_LIMITS.CODE_PATTERN.test(code)) {
    throw new Error('รหัสเครื่องจักรต้องเป็นตัวอักษรภาษาอังกฤษ ตัวเลข - หรือ _ เท่านั้น');
  }
  return code;
}

function machineFields(input: MachineFormInput) {
  return {
    code: normalizeCode(input),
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
  };
}

export function isDemoModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem('machlog_demo_mode') === '1';
  } catch {
    return false;
  }
}

export function setDemoModeEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('machlog_demo_mode', enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

export async function seedDemoData(ownerId: string, operatorFallback: string): Promise<void> {
  const bundle = buildSampleFactoryData(operatorFallback);
  const now = Date.now();
  const db = loadDb();
  saveDb({
    machines: [
      ...db.machines,
      ...bundle.machines.map<StoredMachine>((m) => {
        const { id, ...rest } = m;
        return {
          id,
          ownerId,
          ...rest,
          createdAtMs: now,
          updatedAtMs: now,
        };
      }),
    ],
    logs: [
      ...db.logs,
      ...bundle.logs.map<StoredLog>((l) => ({ ...l, ownerId, createdAtMs: now })),
    ],
    alerts: [
      ...db.alerts,
      ...bundle.alerts.map<StoredAlert>((a) => ({
        ...a,
        ownerId,
        createdAtMs: now,
        updatedAtMs: now,
      })),
    ],
  });
}

/** Fills the demo store with sample data the first time the demo is opened. */
export function ensureDemoSeeded(ownerId: string, operatorFallback: string): void {
  if (typeof window !== 'undefined') {
    try {
      if (window.localStorage.getItem(STORAGE_KEY)) return;
    } catch {
      // fall through to memory check
    }
  }
  const db = loadDb();
  if (db.machines.length > 0 || db.logs.length > 0 || db.alerts.length > 0) return;
  void seedDemoData(ownerId, operatorFallback);
}

export interface DemoSnapshot {
  machines: Machine[];
  logs: MachineLog[];
  alerts: MaintenanceAlert[];
}

export function subscribeDemoData(
  ownerId: string,
  onChange: (snapshot: DemoSnapshot) => void
): () => void {
  const emit = () => {
    const db = loadDb();
    onChange({
      machines: db.machines.filter((m) => m.ownerId === ownerId).map(hydrateMachine),
      logs: db.logs.filter((l) => l.ownerId === ownerId).map(hydrateLog),
      alerts: db.alerts.filter((a) => a.ownerId === ownerId).map(hydrateAlert),
    });
  };

  emit();
  if (typeof window === 'undefined') return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) emit();
  };
  window.addEventListener(UPDATE_EVENT, emit);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(UPDATE_EVENT, emit);
    window.removeEventListener('storage', onStorage);
  };
}

export function resetDemoData(): void {
  saveDb({ machines: [], logs: [], alerts: [] });
}

export async function createMachine(ownerId: string, input: MachineFormInput): Promise<string> {
  const id = safeId('mch');
  const now = Date.now();
  const db = loadDb();
  saveDb({
    ...db,
    machines: [
      ...db.machines,
      {
        id,
        ownerId,
        ...machineFields(input),
        lastLogDate: '',
        createdAtMs: now,
        updatedAtMs: now,
      },
    ],
  });
  return id;
}

export async function updateMachine(machineId: string, input: MachineFormInput): Promise<void> {
  const db = loadDb();
  const fields = machineFields(input);
  saveDb({
    ...db,
    machines: db.machines.map((m) =>
      m.id === machineId ? { ...m, ...fields, updatedAtMs: Date.now() } : m
    ),
  });
}

export async function deleteMachineWithRecords(ownerId: string, machineId: string): Promise<void> {
  const db = loadDb();
  saveDb({
    machines: db.machines.filter((m) => m.id !== machineId),
    logs: db.logs.filter((l) => !(l.ownerId === ownerId && l.machineId === machineId)),
    alerts: db.alerts.filter((a) => !(a.ownerId === ownerId && a.machineId === machineId)),
  });
}

export async function createMachineLogAndSync(
  ownerId: string,
  machine: Machine,
  input: LogFormInput,
  existingAlerts: MaintenanceAlert[]
): Promise<LogSubmissionResult> {
  const db = loadDb();
  const now = Date.now();
  const runningHours = clampNumber(input.runningHours, 0, 24, 0);
  const downtimeHours = clampNumber(input.downtimeHours, 0, 24, 0);
  const temperatureC = clampNumber(input.temperatureC, 0, 500, 0);
  const vibrationMmS = clampNumber(input.vibrationMmS, 0, 100, 0);
  const newAccumulated = Number((machine.accumulatedHours + runningHours).toFixed(1));
  const newSincePm = Number((machine.hoursSinceLastPm + runningHours).toFixed(1));
  const nextLastLogDate =
    !machine.lastLogDate || input.logDate >= machine.lastLogDate
      ? input.logDate
      : machine.lastLogDate;

  const autoAlert = planAutoAlert(machine, input, existingAlerts, newSincePm);
  const logId = safeId('log');

  const newLog: StoredLog = {
    id: logId,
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
    createdAtMs: now,
  };

  const nextMachines = db.machines.map((m) =>
    m.id === machine.id
      ? {
          ...m,
          status: input.status,
          accumulatedHours: newAccumulated,
          hoursSinceLastPm: newSincePm,
          lastLogDate: nextLastLogDate,
          updatedAtMs: now,
        }
      : m
  );

  const nextAlerts = autoAlert
    ? [
        ...db.alerts,
        {
          id: safeId('alt'),
          ownerId,
          machineId: machine.id,
          machineCode: machine.code,
          machineName: machine.name,
          alertType: autoAlert.alertType,
          priority: autoAlert.priority,
          status: 'open' as AlertStatus,
          title: clampString(autoAlert.title, SCHEMA_LIMITS.TITLE_MAX),
          description: clampString(autoAlert.description, SCHEMA_LIMITS.NOTES_LONG_MAX),
          dueDate: autoAlert.dueDate,
          assignedTo: '',
          resolutionNotes: '',
          resolvedAt: '',
          createdAtMs: now,
          updatedAtMs: now,
        },
      ]
    : db.alerts;

  saveDb({ machines: nextMachines, logs: [...db.logs, newLog], alerts: nextAlerts });

  return {
    logId,
    autoAlertCreated: Boolean(autoAlert),
    autoAlertReason: autoAlert?.title,
  };
}

export async function deleteMachineLog(logId: string): Promise<void> {
  const db = loadDb();
  saveDb({ ...db, logs: db.logs.filter((l) => l.id !== logId) });
}

export async function createMaintenanceAlert(
  ownerId: string,
  machine: Machine,
  input: AlertFormInput
): Promise<string> {
  const alertId = safeId('alt');
  const now = Date.now();
  const db = loadDb();
  saveDb({
    ...db,
    alerts: [
      ...db.alerts,
      {
        id: alertId,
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
        createdAtMs: now,
        updatedAtMs: now,
      },
    ],
  });
  return alertId;
}

export async function updateMaintenanceAlertStatus(
  alert: MaintenanceAlert,
  nextStatus: AlertStatus,
  resolutionNotes: string,
  options?: { resetMachinePm?: boolean; assignedTo?: string }
): Promise<void> {
  const db = loadDb();
  const now = Date.now();
  const isCompleting = nextStatus === 'completed';

  const nextAlerts = db.alerts.map((a) =>
    a.id === alert.id
      ? {
          ...a,
          status: nextStatus,
          resolutionNotes: clampString(resolutionNotes, SCHEMA_LIMITS.NOTES_LONG_MAX),
          resolvedAt: isCompleting ? todayIsoDate() : '',
          assignedTo:
            options?.assignedTo !== undefined
              ? clampString(options.assignedTo, SCHEMA_LIMITS.OPERATOR_MAX)
              : a.assignedTo,
          updatedAtMs: now,
        }
      : a
  );

  const nextMachines =
    isCompleting && options?.resetMachinePm
      ? db.machines.map((m) =>
          m.id === alert.machineId
            ? {
                ...m,
                hoursSinceLastPm: 0,
                lastMaintenanceDate: todayIsoDate(),
                status: 'running' as const,
                updatedAtMs: now,
              }
            : m
        )
      : db.machines;

  saveDb({ ...db, machines: nextMachines, alerts: nextAlerts });
}

export async function deleteMaintenanceAlert(alertId: string): Promise<void> {
  const db = loadDb();
  saveDb({ ...db, alerts: db.alerts.filter((a) => a.id !== alertId) });
}

export async function importMachinesFromSheet(ownerId: string): Promise<number> {
  const names = await getMachineNames();
  if (!names.length) return 0;
  const db = loadDb();
  const existingNames = new Set(db.machines.filter((m) => m.ownerId === ownerId).map((m) => m.name.trim()));
  const existingCodes = new Set(db.machines.map((m) => m.code.trim()));
  let created = 0;
  const now = Date.now();
  const nextMachines = [...db.machines];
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
    nextMachines.push({
      id: safeId('mch'),
      ownerId,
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
      lastLogDate: '',
      notes: 'นำเข้าจาก Google Sheet',
      createdAtMs: now,
      updatedAtMs: now,
    });
    created += 1;
  }
  saveDb({ ...db, machines: nextMachines });
  return created;
}
