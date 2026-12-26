import { useEffect, useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import {
  ALERT_TYPE_LABELS,
  DEFAULT_CATEGORIES,
  DEFAULT_ZONES,
  SCHEMA_LIMITS,
  SHIFT_LABELS,
} from '../lib/constants';
import { formatNumber, todayIsoDate } from '../lib/utils';
import { describeFirestoreError } from '../firebase';
import type {
  AlertFormInput,
  AlertPriority,
  AlertStatus,
  AlertType,
  LogFormInput,
  Machine,
  MachineFormInput,
  MachineStatus,
  MaintenanceAlert,
  ShiftType,
} from '../types';

export function ModalShell({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F172A]/45"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-start justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">{title}</h2>
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded-md cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}

export const inputCls =
  'w-full px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1D4ED8]';
export const labelCls = 'block text-xs font-medium text-[#334155] mb-1.5';

/* ================= Machine Create/Edit Modal ================= */
export function MachineModal({
  editing,
  onClose,
  onSave,
  sheetNames = [],
}: {
  editing: Machine | null;
  onClose: () => void;
  onSave: (data: MachineFormInput) => Promise<void>;
  sheetNames?: string[];
}) {
  const [form, setForm] = useState<MachineFormInput>({
    code: editing?.code ?? '',
    name: editing?.name ?? '',
    zone: editing?.zone ?? DEFAULT_ZONES[0],
    category: editing?.category ?? DEFAULT_CATEGORIES[0],
    model: editing?.model ?? '',
    status: editing?.status ?? 'running',
    pmIntervalHours: editing?.pmIntervalHours ?? 500,
    accumulatedHours: editing?.accumulatedHours ?? 0,
    hoursSinceLastPm: editing?.hoursSinceLastPm ?? 0,
    tempLimitC: editing?.tempLimitC ?? 75,
    vibrationLimitMmS: editing?.vibrationLimitMmS ?? 4.5,
    lastMaintenanceDate: editing?.lastMaintenanceDate ?? todayIsoDate(),
    notes: editing?.notes ?? '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const code = form.code.trim().toUpperCase();
    if (!code || !SCHEMA_LIMITS.CODE_PATTERN.test(code)) {
      setError('กรุณากรอกรหัสเครื่องจักรเป็นภาษาอังกฤษ ตัวเลข - หรือ _ เช่น CNC-01');
      return;
    }
    if (!form.name.trim()) {
      setError('กรุณากรอกชื่อเครื่องจักร');
      return;
    }
    setSaving(true);
    try {
      await onSave({ ...form, code });
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={editing ? `แก้ไขข้อมูลเครื่องจักร (${editing.code})` : 'เพิ่มเครื่องจักรใหม่'}
      subtitle="กำหนดข้อมูลพื้นฐานและเกณฑ์แจ้งเตือนซ่อมบำรุง (PM / อุณหภูมิ / ความสั่น)"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>รหัสเครื่องจักร *</label>
            <input
              type="text"
              required
              maxLength={SCHEMA_LIMITS.CODE_MAX}
              placeholder="เช่น CNC-01"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              className={`${inputCls} font-mono uppercase`}
            />
          </div>
          <div>
            <label className={labelCls}>สถานะปัจจุบัน</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as MachineStatus })}
              className={inputCls}
            >
              <option value="running">ทำงานปกติ</option>
              <option value="warning">เฝ้าระวัง</option>
              <option value="down">หยุดซ่อม</option>
              <option value="idle">พักเครื่อง</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>ชื่อเครื่องจักร *</label>
          <input
            type="text"
            required
            list="sheet-machine-names"
            maxLength={SCHEMA_LIMITS.NAME_MAX}
            placeholder="เช่น เครื่องกลึง CNC แกนคู่ 01"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputCls}
          />
          <datalist id="sheet-machine-names">
            {sheetNames.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>สายการผลิต / โซน *</label>
            <input
              type="text"
              required
              list="zone-suggestions"
              maxLength={SCHEMA_LIMITS.ZONE_MAX}
              value={form.zone}
              onChange={(e) => setForm({ ...form, zone: e.target.value })}
              className={inputCls}
            />
            <datalist id="zone-suggestions">
              {DEFAULT_ZONES.map((z) => (
                <option key={z} value={z} />
              ))}
            </datalist>
          </div>
          <div>
            <label className={labelCls}>ประเภทเครื่องจักร *</label>
            <input
              type="text"
              required
              list="cat-suggestions"
              maxLength={SCHEMA_LIMITS.CATEGORY_MAX}
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className={inputCls}
            />
            <datalist id="cat-suggestions">
              {DEFAULT_CATEGORIES.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>รุ่น / ผู้ผลิต</label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.MODEL_MAX}
              placeholder="เช่น DMU-50 Eco"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>วันที่ซ่อมบำรุงล่าสุด</label>
            <input
              type="date"
              value={form.lastMaintenanceDate}
              onChange={(e) => setForm({ ...form, lastMaintenanceDate: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[#E2E8F0]">
          <p className="text-xs font-semibold text-[#0F172A] mb-3">
            เกณฑ์ชั่วโมงซ่อมบำรุงและค่าตรวจวัด
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>รอบ PM (ชม.)</label>
              <input
                type="number"
                min={1}
                max={50000}
                step="1"
                required
                value={form.pmIntervalHours}
                onChange={(e) => setForm({ ...form, pmIntervalHours: Number(e.target.value) })}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelCls}>ชม. ตั้งแต่ PM ล่าสุด</label>
              <input
                type="number"
                min={0}
                max={1000000}
                step="0.1"
                required
                value={form.hoursSinceLastPm}
                onChange={(e) => setForm({ ...form, hoursSinceLastPm: Number(e.target.value) })}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelCls}>ชม. สะสมทั้งหมด</label>
              <input
                type="number"
                min={0}
                max={1000000}
                step="0.1"
                required
                value={form.accumulatedHours}
                onChange={(e) => setForm({ ...form, accumulatedHours: Number(e.target.value) })}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            <div>
              <label className={labelCls}>เกณฑ์อุณหภูมิสูงสุด (°C)</label>
              <input
                type="number"
                min={1}
                max={500}
                step="0.5"
                required
                value={form.tempLimitC}
                onChange={(e) => setForm({ ...form, tempLimitC: Number(e.target.value) })}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label className={labelCls}>เกณฑ์ความสั่นสะเทือน (mm/s)</label>
              <input
                type="number"
                min={0.1}
                max={100}
                step="0.1"
                required
                value={form.vibrationLimitMmS}
                onChange={(e) => setForm({ ...form, vibrationLimitMmS: Number(e.target.value) })}
                className={`${inputCls} font-mono tabular-nums`}
              />
            </div>
          </div>
        </div>

        <div>
          <label className={labelCls}>หมายเหตุ</label>
          <textarea
            rows={2}
            maxLength={SCHEMA_LIMITS.NOTES_SHORT_MAX}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="รายละเอียดเพิ่มเติมหรือตำแหน่งติดตั้ง..."
            className={inputCls}
          />
        </div>

        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] rounded-md cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-md cursor-pointer"
          >
            {saving ? 'กำลังบันทึก...' : editing ? 'บันทึกการแก้ไข' : 'เพิ่มเครื่องจักร'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ================= Operation Log Modal ================= */
export function LogModal({
  machines,
  defaultMachineId,
  defaultOperator,
  onClose,
  onSave,
  sheetMachineNames = [],
}: {
  machines: Machine[];
  defaultMachineId?: string;
  defaultOperator: string;
  onClose: () => void;
  onSave: (machine: Machine, data: LogFormInput) => Promise<void>;
  sheetMachineNames?: string[];
}) {
  const selectableMachines =
    sheetMachineNames.length > 0
      ? machines.filter((m) => sheetMachineNames.includes(m.name))
      : machines;
  const [form, setForm] = useState<LogFormInput>({
    machineId: defaultMachineId || selectableMachines[0]?.id || '',
    logDate: todayIsoDate(),
    shift: 'morning',
    operatorName: defaultOperator,
    status: 'running',
    runningHours: 7.5,
    downtimeHours: 0.5,
    outputUnits: 200,
    defectUnits: 2,
    temperatureC: 58,
    vibrationMmS: 2.3,
    notes: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedMachine = selectableMachines.find((m) => m.id === form.machineId);
  const projectedPmHours = selectedMachine
    ? selectedMachine.hoursSinceLastPm + (Number.isFinite(form.runningHours) ? form.runningHours : 0)
    : 0;
  const projectedPmPct = selectedMachine
    ? Math.round((projectedPmHours / selectedMachine.pmIntervalHours) * 100)
    : 0;

  const warnings: string[] = [];
  if (selectedMachine) {
    if (form.status === 'down') warnings.push('จะสร้างใบแจ้งซ่อมฉุกเฉินอัตโนมัติ');
    if (form.temperatureC > selectedMachine.tempLimitC) {
      warnings.push(`อุณหภูมิเกินเกณฑ์ ${selectedMachine.tempLimitC}°C`);
    }
    if (form.vibrationMmS > selectedMachine.vibrationLimitMmS) {
      warnings.push(`ความสั่นสะเทือนเกินเกณฑ์ ${selectedMachine.vibrationLimitMmS} mm/s`);
    }
    if (projectedPmPct >= 90) {
      warnings.push(`ชั่วโมงสะสมจะถึง ${projectedPmPct}% ของรอบ PM`);
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedMachine) {
      setError('กรุณาเลือกเครื่องจักร');
      return;
    }
    if (!form.operatorName.trim()) {
      setError('กรุณากรอกชื่อผู้บันทึก');
      return;
    }
    setSaving(true);
    try {
      await onSave(selectedMachine, form);
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="ลงบันทึกรายงานการทำงานเครื่องจักร"
      subtitle="ระบบจะอัปเดตชั่วโมงสะสม สถานะเครื่อง และสร้างแจ้งเตือนอัตโนมัติเมื่อเกินเกณฑ์"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>เครื่องจักร *</label>
          <select
            required
            value={form.machineId}
            onChange={(e) => setForm({ ...form, machineId: e.target.value })}
            className={inputCls}
          >
            {selectableMachines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name} (PM {formatNumber(m.hoursSinceLastPm, 1)}/{m.pmIntervalHours} ชม.)
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>วันที่ *</label>
            <input
              type="date"
              required
              value={form.logDate}
              onChange={(e) => setForm({ ...form, logDate: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>กะการทำงาน</label>
            <select
              value={form.shift}
              onChange={(e) => setForm({ ...form, shift: e.target.value as ShiftType })}
              className={inputCls}
            >
              {(Object.keys(SHIFT_LABELS) as ShiftType[]).map((s) => (
                <option key={s} value={s}>
                  {SHIFT_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>สถานะเครื่องในกะ</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as MachineStatus })}
              className={inputCls}
            >
              <option value="running">ทำงานปกติ</option>
              <option value="warning">เฝ้าระวัง</option>
              <option value="down">หยุดซ่อม</option>
              <option value="idle">พักเครื่อง</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>ชื่อผู้บันทึก / พนักงานควบคุม *</label>
          <input
            type="text"
            required
            maxLength={SCHEMA_LIMITS.OPERATOR_MAX}
            value={form.operatorName}
            onChange={(e) => setForm({ ...form, operatorName: e.target.value })}
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E2E8F0]">
          <div>
            <label className={labelCls}>เดินเครื่อง (ชม.)</label>
            <input
              type="number"
              min={0}
              max={24}
              step="0.1"
              required
              value={form.runningHours}
              onChange={(e) => setForm({ ...form, runningHours: Number(e.target.value) })}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>หยุดซ่อม (ชม.)</label>
            <input
              type="number"
              min={0}
              max={24}
              step="0.1"
              required
              value={form.downtimeHours}
              onChange={(e) => setForm({ ...form, downtimeHours: Number(e.target.value) })}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>ยอดผลิต (ชิ้น)</label>
            <input
              type="number"
              min={0}
              max={1000000}
              step="1"
              required
              value={form.outputUnits}
              onChange={(e) => setForm({ ...form, outputUnits: Number(e.target.value) })}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>ของเสีย (ชิ้น)</label>
            <input
              type="number"
              min={0}
              max={1000000}
              step="1"
              required
              value={form.defectUnits}
              onChange={(e) => setForm({ ...form, defectUnits: Number(e.target.value) })}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>
              อุณหภูมิตรวจวัด (°C)
              {selectedMachine ? ` — เกณฑ์ ${selectedMachine.tempLimitC}°C` : ''}
            </label>
            <input
              type="number"
              min={0}
              max={500}
              step="0.1"
              required
              value={form.temperatureC}
              onChange={(e) => setForm({ ...form, temperatureC: Number(e.target.value) })}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>
              ความสั่นสะเทือน (mm/s)
              {selectedMachine ? ` — เกณฑ์ ${selectedMachine.vibrationLimitMmS}` : ''}
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step="0.01"
              required
              value={form.vibrationMmS}
              onChange={(e) => setForm({ ...form, vibrationMmS: Number(e.target.value) })}
              className={`${inputCls} font-mono tabular-nums`}
            />
          </div>
        </div>

        {warnings.length > 0 && (
          <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-md p-3 text-xs text-[#92400E] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
            <div>
              <p className="font-semibold">ตรวจพบเงื่อนไขแจ้งเตือนซ่อมบำรุง</p>
              <p className="mt-0.5">{warnings.join(' · ')}</p>
            </div>
          </div>
        )}

        <div>
          <label className={labelCls}>หมายเหตุ / อาการผิดปกติ</label>
          <textarea
            rows={2}
            maxLength={SCHEMA_LIMITS.NOTES_LONG_MAX}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="ระบุอาการที่พบ การปรับตั้ง หรือข้อสังเกตสำหรับกะถัดไป..."
            className={inputCls}
          />
        </div>

        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] rounded-md cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-md cursor-pointer"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึกรายงาน'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ================= Create Maintenance Alert Modal ================= */
export function AlertCreateModal({
  machines,
  onClose,
  onSave,
  sheetMachineNames = [],
}: {
  machines: Machine[];
  onClose: () => void;
  onSave: (machine: Machine, data: AlertFormInput) => Promise<void>;
  sheetMachineNames?: string[];
}) {
  const selectableMachines =
    sheetMachineNames.length > 0
      ? machines.filter((m) => sheetMachineNames.includes(m.name))
      : machines;
  const [form, setForm] = useState<AlertFormInput>({
    machineId: selectableMachines[0]?.id || '',
    alertType: 'corrective',
    priority: 'high',
    title: '',
    description: '',
    dueDate: todayIsoDate(),
    assignedTo: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const machine = selectableMachines.find((m) => m.id === form.machineId);
    if (!machine) {
      setError('กรุณาเลือกเครื่องจักร');
      return;
    }
    if (!form.title.trim()) {
      setError('กรุณาระบุหัวข้อการแจ้งซ่อม');
      return;
    }
    setSaving(true);
    try {
      await onSave(machine, form);
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="สร้างใบแจ้งเตือนซ่อมบำรุง"
      subtitle="แจ้งซ่อมฉุกเฉิน วางแผน Preventive Maintenance หรือนัดหมายตรวจสอบ"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>เครื่องจักร *</label>
          <select
            required
            value={form.machineId}
            onChange={(e) => setForm({ ...form, machineId: e.target.value })}
            className={inputCls}
          >
            {selectableMachines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>ประเภทงาน</label>
            <select
              value={form.alertType}
              onChange={(e) => setForm({ ...form, alertType: e.target.value as AlertType })}
              className={inputCls}
            >
              {(Object.keys(ALERT_TYPE_LABELS) as AlertType[]).map((t) => (
                <option key={t} value={t}>
                  {ALERT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>ระดับความสำคัญ</label>
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value as AlertPriority })}
              className={inputCls}
            >
              <option value="critical">เร่งด่วนมาก</option>
              <option value="high">สูง</option>
              <option value="normal">ปกติ</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>หัวข้อแจ้งเตือน *</label>
          <input
            type="text"
            required
            maxLength={SCHEMA_LIMITS.TITLE_MAX}
            placeholder="เช่น เปลี่ยนสายพานขับเคลื่อนหลัก"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>กำหนดดำเนินการ *</label>
            <input
              type="date"
              required
              value={form.dueDate}
              onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>ช่าง / ทีมผู้รับผิดชอบ</label>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.OPERATOR_MAX}
              placeholder="เช่น ทีมช่างกล A"
              value={form.assignedTo}
              onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label className={labelCls}>รายละเอียดอาการ / แผนการแก้ไข</label>
          <textarea
            rows={3}
            maxLength={SCHEMA_LIMITS.NOTES_LONG_MAX}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={inputCls}
          />
        </div>

        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] rounded-md cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-md cursor-pointer"
          >
            {saving ? 'กำลังสร้าง...' : 'สร้างใบแจ้งซ่อม'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ================= Update Alert Status Modal ================= */
export function AlertUpdateModal({
  alert,
  onClose,
  onUpdate,
}: {
  alert: MaintenanceAlert;
  onClose: () => void;
  onUpdate: (
    nextStatus: AlertStatus,
    resolutionNotes: string,
    options: { resetMachinePm: boolean; assignedTo: string }
  ) => Promise<void>;
}) {
  const [nextStatus, setNextStatus] = useState<AlertStatus>(
    alert.status === 'open' ? 'in_progress' : 'completed'
  );
  const [assignedTo, setAssignedTo] = useState(alert.assignedTo);
  const [resolutionNotes, setResolutionNotes] = useState(alert.resolutionNotes);
  const [resetPm, setResetPm] = useState(alert.alertType === 'preventive');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onUpdate(nextStatus, resolutionNotes, {
        resetMachinePm: nextStatus === 'completed' && resetPm,
        assignedTo,
      });
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={`อัปเดตงานซ่อม (${alert.machineCode})`}
      subtitle={alert.title}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>สถานะการดำเนินการ</label>
          <select
            value={nextStatus}
            onChange={(e) => setNextStatus(e.target.value as AlertStatus)}
            className={inputCls}
          >
            <option value="open">รอดำเนินการ</option>
            <option value="in_progress">กำลังซ่อมบำรุง</option>
            <option value="completed">เสร็จสิ้น (ปิดงานถาวร)</option>
          </select>
        </div>

        <div>
          <label className={labelCls}>ช่าง / ผู้รับผิดชอบ</label>
          <input
            type="text"
            maxLength={SCHEMA_LIMITS.OPERATOR_MAX}
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            className={inputCls}
          />
        </div>

        <div>
          <label className={labelCls}>บันทึกความคืบหน้า / ผลการซ่อม</label>
          <textarea
            rows={3}
            maxLength={SCHEMA_LIMITS.NOTES_LONG_MAX}
            value={resolutionNotes}
            onChange={(e) => setResolutionNotes(e.target.value)}
            placeholder="ระบุอะไหล่ที่เปลี่ยน ผลการทดสอบ หรือหมายเหตุ..."
            className={inputCls}
          />
        </div>

        {nextStatus === 'completed' && (
          <label className="flex items-start gap-2.5 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md cursor-pointer">
            <input
              type="checkbox"
              checked={resetPm}
              onChange={(e) => setResetPm(e.target.checked)}
              className="mt-0.5 rounded border-[#CBD5E1]"
            />
            <span className="text-xs text-[#0F172A] leading-relaxed">
              รีเซ็ตชั่วโมงนับรอบ PM เป็น <span className="font-mono font-semibold">0</span> ชม.
              อัปเดตวันที่ซ่อมล่าสุดเป็นวันนี้ และตั้งสถานะเครื่องเป็น &ldquo;ทำงานปกติ&rdquo;
            </span>
          </label>
        )}

        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] rounded-md cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-md cursor-pointer"
          >
            {saving ? 'กำลังบันทึก...' : 'บันทึกสถานะ'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

/* ================= Confirm Delete Modal ================= */
export function ConfirmModal({
  title,
  message,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title={title} onClose={onClose}>
      <p className="text-sm text-[#475569] leading-relaxed mb-6">{message}</p>
      {error && (
        <p className="text-xs text-[#B91C1C] mb-4" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-[#475569] hover:text-[#0F172A] border border-[#E2E8F0] rounded-md cursor-pointer"
        >
          ยกเลิก
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={busy}
          className="px-4 py-2 text-sm font-medium text-white bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 rounded-md cursor-pointer"
        >
          {busy ? 'กำลังลบ...' : confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
