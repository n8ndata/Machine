import type { Machine, MachineLog, MaintenanceAlert } from '../types';

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetIsoDate(daysOffset: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysOffset);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatThaiDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  const months = [
    'ม.ค.',
    'ก.พ.',
    'มี.ค.',
    'เม.ย.',
    'พ.ค.',
    'มิ.ย.',
    'ก.ค.',
    'ส.ค.',
    'ก.ย.',
    'ต.ค.',
    'พ.ย.',
    'ธ.ค.',
  ];
  return `${d} ${months[m - 1] ?? ''} ${y + 543}`;
}

export function formatShortDate(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [, m, d] = iso.split('-').map(Number);
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `${d} ${months[m - 1] ?? ''}`;
}

export function formatNumber(n: number, decimals = 0): string {
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('th-TH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function getPmProgressPercent(machine: Machine): number {
  if (machine.pmIntervalHours <= 0) return 0;
  return Math.min(150, Math.round((machine.hoursSinceLastPm / machine.pmIntervalHours) * 100));
}

export function getPmRemainingHours(machine: Machine): number {
  return Math.max(0, Number((machine.pmIntervalHours - machine.hoursSinceLastPm).toFixed(1)));
}

export function isAlertOverdue(alert: MaintenanceAlert): boolean {
  if (alert.status === 'completed') return false;
  return alert.dueDate < todayIsoDate();
}

export function safeId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

export function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function clampNumber(value: number, min: number, max: number, fallback = 0): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function exportLogsToCsv(logs: MachineLog[]): void {
  const headers = [
    'วันที่',
    'กะการทำงาน',
    'รหัสเครื่อง',
    'ชื่อเครื่องจักร',
    'ผู้บันทึก',
    'สถานะ',
    'ชั่วโมงเดินเครื่อง (ชม.)',
    'ชั่วโมงหยุดซ่อม (ชม.)',
    'ยอดผลิต (ชิ้น)',
    'ของเสีย (ชิ้น)',
    'อุณหภูมิ (°C)',
    'ความสั่นสะเทือน (mm/s)',
    'หมายเหตุ',
  ];
  const shiftMap: Record<string, string> = {
    DAY: 'เช้า (DAY)',
    NIGHT: 'กะดึก (NIGHT)',
    morning: 'กะเช้า',
    afternoon: 'กะบ่าย',
    night: 'กะดึก',
  };
  const statusMap: Record<string, string> = {
    running: 'ทำงานปกติ',
    warning: 'เฝ้าระวัง',
    down: 'หยุดซ่อม',
    idle: 'พักเครื่อง',
  };
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = logs.map((l) =>
    [
      l.logDate,
      shiftMap[l.shift] ?? l.shift,
      l.machineCode,
      l.machineName,
      l.operatorName,
      statusMap[l.status] ?? l.status,
      l.runningHours,
      l.downtimeHours,
      l.outputUnits,
      l.defectUnits,
      l.temperatureC,
      l.vibrationMmS,
      l.notes,
    ]
      .map(esc)
      .join(',')
  );
  const csvContent = '\uFEFF' + [headers.map(esc).join(','), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `machlog-reports-${todayIsoDate()}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
