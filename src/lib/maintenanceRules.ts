import type { LogFormInput, Machine, MaintenanceAlert } from '../types';
import { clampString, offsetIsoDate, todayIsoDate } from './utils';

export interface PlannedAutoAlert {
  alertType: 'preventive' | 'corrective';
  priority: 'critical' | 'high';
  title: string;
  description: string;
  dueDate: string;
}

export function planAutoAlert(
  machine: Machine,
  input: LogFormInput,
  existingAlerts: MaintenanceAlert[],
  newSincePm: number
): PlannedAutoAlert | null {
  const temperatureC = input.temperatureC;
  const vibrationMmS = input.vibrationMmS;

  const openMachineAlerts = existingAlerts.filter(
    (a) => a.machineId === machine.id && a.status !== 'completed'
  );
  const hasOpenCorrective = openMachineAlerts.some((a) => a.alertType === 'corrective');
  const hasOpenPm = openMachineAlerts.some((a) => a.alertType === 'preventive');

  if (input.status === 'down' && !hasOpenCorrective) {
    return {
      alertType: 'corrective',
      priority: 'critical',
      title: `เครื่องขัดข้องฉุกเฉิน: ${machine.code}`,
      description: `บันทึกสถานะหยุดซ่อมวันที่ ${input.logDate} อุณหภูมิ ${temperatureC}°C ความสั่น ${vibrationMmS} mm/s${
        input.notes ? ` — ${clampString(input.notes, 300)}` : ''
      }`,
      dueDate: todayIsoDate(),
    };
  }

  if (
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
    return {
      alertType: 'corrective',
      priority: 'high',
      title: `ค่าตรวจวัดเกินเกณฑ์: ${machine.code}`,
      description: `พบ${reasons.join(' และ ')} เมื่อวันที่ ${input.logDate} แนะนำตรวจสอบด่วน`,
      dueDate: offsetIsoDate(1),
    };
  }

  if (newSincePm >= machine.pmIntervalHours * 0.9 && !hasOpenPm) {
    const pct = Math.round((newSincePm / machine.pmIntervalHours) * 100);
    return {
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

  return null;
}
