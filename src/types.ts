import type { Timestamp } from 'firebase/firestore';

export type MachineStatus = 'running' | 'warning' | 'down' | 'idle';
export type ShiftType = 'morning' | 'afternoon' | 'night';
export type AlertType = 'preventive' | 'corrective' | 'inspection';
export type AlertPriority = 'critical' | 'high' | 'normal';
export type AlertStatus = 'open' | 'in_progress' | 'completed';

export type AppView = 'dashboard' | 'machines' | 'logs' | 'alerts';

export interface Machine {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  zone: string;
  category: string;
  model: string;
  status: MachineStatus;
  pmIntervalHours: number;
  accumulatedHours: number;
  hoursSinceLastPm: number;
  tempLimitC: number;
  vibrationLimitMmS: number;
  lastMaintenanceDate: string;
  lastLogDate: string;
  notes: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MachineLog {
  id: string;
  ownerId: string;
  machineId: string;
  machineCode: string;
  machineName: string;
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
  createdAt?: Timestamp | null;
}

export interface MaintenanceAlert {
  id: string;
  ownerId: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  alertType: AlertType;
  priority: AlertPriority;
  status: AlertStatus;
  title: string;
  description: string;
  dueDate: string;
  assignedTo: string;
  resolutionNotes: string;
  resolvedAt: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MachineFormInput {
  code: string;
  name: string;
  zone: string;
  category: string;
  model: string;
  status: MachineStatus;
  pmIntervalHours: number;
  accumulatedHours: number;
  hoursSinceLastPm: number;
  tempLimitC: number;
  vibrationLimitMmS: number;
  lastMaintenanceDate: string;
  notes: string;
}

export interface LogFormInput {
  machineId: string;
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

export interface AlertFormInput {
  machineId: string;
  alertType: AlertType;
  priority: AlertPriority;
  title: string;
  description: string;
  dueDate: string;
  assignedTo: string;
}
