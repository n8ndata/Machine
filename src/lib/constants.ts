import type { AlertPriority, AlertStatus, AlertType, MachineStatus, ShiftType } from '../types';

export const SCHEMA_LIMITS = {
  CODE_MAX: 24,
  NAME_MAX: 120,
  ZONE_MAX: 80,
  CATEGORY_MAX: 80,
  MODEL_MAX: 100,
  OPERATOR_MAX: 80,
  TITLE_MAX: 140,
  NOTES_SHORT_MAX: 500,
  NOTES_LONG_MAX: 600,
  CODE_PATTERN: /^[A-Za-z0-9\-_]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
} as const;

export const MACHINE_STATUS_META: Record<
  MachineStatus,
  { label: string; textColor: string; chartColor: string; surfaceTint: string }
> = {
  running: {
    label: 'ทำงานปกติ',
    textColor: 'text-[#15803D]',
    chartColor: '#15803D',
    surfaceTint: 'bg-[#F0FDF4]',
  },
  warning: {
    label: 'เฝ้าระวัง',
    textColor: 'text-[#B45309]',
    chartColor: '#D97706',
    surfaceTint: 'bg-[#FFFBEB]',
  },
  down: {
    label: 'หยุดซ่อม',
    textColor: 'text-[#B91C1C]',
    chartColor: '#DC2626',
    surfaceTint: 'bg-[#FEF2F2]',
  },
  idle: {
    label: 'พักเครื่อง',
    textColor: 'text-[#475569]',
    chartColor: '#64748B',
    surfaceTint: 'bg-[#F8FAFC]',
  },
};

export const SHIFT_LABELS: Record<ShiftType, string> = {
  morning: 'กะเช้า (08:00–16:00)',
  afternoon: 'กะบ่าย (16:00–00:00)',
  night: 'กะดึก (00:00–08:00)',
};

export const SHIFT_SHORT_LABELS: Record<ShiftType, string> = {
  morning: 'กะเช้า',
  afternoon: 'กะบ่าย',
  night: 'กะดึก',
};

export const ALERT_TYPE_LABELS: Record<AlertType, string> = {
  preventive: 'บำรุงรักษาเชิงป้องกัน (PM)',
  corrective: 'ซ่อมแก้ไขฉุกเฉิน (CM)',
  inspection: 'ตรวจสอบประจำรอบ',
};

export const ALERT_PRIORITY_META: Record<
  AlertPriority,
  { label: string; textColor: string }
> = {
  critical: { label: 'เร่งด่วนมาก', textColor: 'text-[#B91C1C]' },
  high: { label: 'สูง', textColor: 'text-[#B45309]' },
  normal: { label: 'ปกติ', textColor: 'text-[#475569]' },
};

export const ALERT_STATUS_META: Record<
  AlertStatus,
  { label: string; textColor: string }
> = {
  open: { label: 'รอดำเนินการ', textColor: 'text-[#B91C1C]' },
  in_progress: { label: 'กำลังซ่อมบำรุง', textColor: 'text-[#B45309]' },
  completed: { label: 'เสร็จสิ้น', textColor: 'text-[#15803D]' },
};

export const DEFAULT_ZONES = [
  'สายการผลิต A (กลึง-กัด CNC)',
  'สายการผลิต B (ปั๊มขึ้นรูป)',
  'สายการผลิต C (เชื่อม-ประกอบ)',
  'สายบรรจุภัณฑ์และคลังสินค้า',
  'ระบบสาธารณูปโภคโรงงาน',
];

export const DEFAULT_CATEGORIES = [
  'เครื่องกลึง CNC',
  'เครื่องปั๊มไฮดรอลิก',
  'แขนกลเชื่อมอัตโนมัติ',
  'เครื่องฉีดพลาสติก',
  'ปั๊มลมอุตสาหกรรม',
  'เครื่องบรรจุอัตโนมัติ',
  'สายพานลำเลียง',
];

// Prefix with Vite's base URL so the images also load on GitHub Pages subpaths
// such as https://<user>.github.io/<repo>/.
const ASSET_BASE = import.meta.env.BASE_URL;

export const HERO_IMAGE_PATH = `${ASSET_BASE}src/assets/images/factory_hero_cnc_1798077820519.jpg`;
export const MAINTENANCE_IMAGE_PATH = `${ASSET_BASE}src/assets/images/maintenance_inspection_1798077822625.jpg`;
