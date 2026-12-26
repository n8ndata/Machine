import { useState } from 'react';
import { inputCls, labelCls, ModalShell } from '../Modals';
import { ALERT_TYPE_LABELS, SCHEMA_LIMITS, SHIFT_LABELS } from '../../lib/constants';
import { describeFirestoreError } from '../../firebase';
import { todayIsoDate } from '../../lib/utils';
import type { AdminAlertInput, AdminLogInput, UserProfile } from '../../lib/adminService';
import type {
  AlertPriority,
  AlertStatus,
  AlertType,
  MachineLog,
  MachineStatus,
  MaintenanceAlert,
  ShiftType,
  Team,
  TeamInvitation,
  TeamMember,
  TeamRole,
} from '../../types';
import { INVITE_STATUS_LABEL, ROLE_LABEL } from './shared';

function ModalActions({
  saving,
  onClose,
  submitLabel,
  savingLabel,
}: {
  saving: boolean;
  onClose: () => void;
  submitLabel: string;
  savingLabel: string;
}) {
  return (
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
        {saving ? savingLabel : submitLabel}
      </button>
    </div>
  );
}

function ContextBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-3 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-xs text-[#475569] space-y-1">
      {children}
    </div>
  );
}

/* ================= Edit Log ================= */

export function LogEditModal({
  log,
  teamLabel,
  onClose,
  onSave,
}: {
  log: MachineLog;
  teamLabel: string;
  onClose: () => void;
  onSave: (input: AdminLogInput) => Promise<void>;
}) {
  const [form, setForm] = useState<AdminLogInput>({
    logDate: log.logDate || todayIsoDate(),
    shift: (log.shift as ShiftType) || 'DAY',
    operatorName: log.operatorName || '',
    status: log.status || 'running',
    runningHours: log.runningHours ?? 0,
    downtimeHours: log.downtimeHours ?? 0,
    outputUnits: log.outputUnits ?? 0,
    defectUnits: log.defectUnits ?? 0,
    temperatureC: log.temperatureC ?? 0,
    vibrationMmS: log.vibrationMmS ?? 0,
    notes: log.notes || '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.operatorName.trim()) {
      setError('กรุณากรอกชื่อผู้บันทึก');
      return;
    }
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={`แก้ไขบันทึกการทำงาน (${log.machineCode})`}
      subtitle={`${teamLabel} • ${log.machineName} • Log ID: ${log.id}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ContextBox>
          <p>
            แก้ไขเฉพาะข้อมูลรายงานย้อนหลัง ไม่กระทบชั่วโมงสะสมหรือสถานะปัจจุบันของเครื่องจักร
          </p>
        </ContextBox>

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
            <label className={labelCls}>อุณหภูมิตรวจวัด (°C)</label>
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
            <label className={labelCls}>ความสั่นสะเทือน (mm/s)</label>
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

        <div>
          <label className={labelCls}>หมายเหตุ / อาการผิดปกติ</label>
          <textarea
            rows={2}
            maxLength={SCHEMA_LIMITS.NOTES_LONG_MAX}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className={inputCls}
          />
        </div>

        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}

        <ModalActions saving={saving} onClose={onClose} submitLabel="บันทึกการแก้ไข" savingLabel="กำลังบันทึก..." />
      </form>
    </ModalShell>
  );
}

/* ================= Edit Alert ================= */

export function AlertEditModal({
  alert,
  teamLabel,
  onClose,
  onSave,
}: {
  alert: MaintenanceAlert;
  teamLabel: string;
  onClose: () => void;
  onSave: (input: AdminAlertInput) => Promise<void>;
}) {
  const [form, setForm] = useState<AdminAlertInput>({
    alertType: alert.alertType || 'corrective',
    priority: alert.priority || 'normal',
    status: alert.status || 'open',
    title: alert.title || '',
    description: alert.description || '',
    dueDate: alert.dueDate || todayIsoDate(),
    assignedTo: alert.assignedTo || '',
    resolutionNotes: alert.resolutionNotes || '',
    resolvedAt: alert.resolvedAt || '',
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleStatusChange = (next: AlertStatus) => {
    setForm((prev) => ({
      ...prev,
      status: next,
      resolvedAt: next === 'completed' ? prev.resolvedAt || todayIsoDate() : '',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.title.trim()) {
      setError('กรุณาระบุหัวข้อการแจ้งซ่อม');
      return;
    }
    setSaving(true);
    try {
      await onSave(form);
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title={`แก้ไขใบแจ้งซ่อม (${alert.machineCode})`}
      subtitle={`${teamLabel} • ${alert.machineName} • Alert ID: ${alert.id}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
          <div>
            <label className={labelCls}>สถานะ</label>
            <select
              value={form.status}
              onChange={(e) => handleStatusChange(e.target.value as AlertStatus)}
              className={inputCls}
            >
              <option value="open">รอดำเนินการ</option>
              <option value="in_progress">กำลังซ่อมบำรุง</option>
              <option value="completed">เสร็จสิ้น</option>
            </select>
          </div>
        </div>

        <div>
          <label className={labelCls}>หัวข้อแจ้งเตือน *</label>
          <input
            type="text"
            required
            maxLength={SCHEMA_LIMITS.TITLE_MAX}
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

        <div className="pt-3 border-t border-[#E2E8F0] space-y-3">
          <div>
            <label className={labelCls}>บันทึกการแก้ไข / ผลการซ่อม</label>
            <textarea
              rows={2}
              maxLength={SCHEMA_LIMITS.NOTES_LONG_MAX}
              value={form.resolutionNotes}
              onChange={(e) => setForm({ ...form, resolutionNotes: e.target.value })}
              className={inputCls}
            />
          </div>
          {form.status === 'completed' && (
            <div className="sm:w-1/2">
              <label className={labelCls}>วันที่แก้ไขเสร็จ</label>
              <input
                type="date"
                value={form.resolvedAt}
                onChange={(e) => setForm({ ...form, resolvedAt: e.target.value })}
                className={inputCls}
              />
            </div>
          )}
        </div>

        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}

        <ModalActions saving={saving} onClose={onClose} submitLabel="บันทึกการแก้ไข" savingLabel="กำลังบันทึก..." />
      </form>
    </ModalShell>
  );
}

/* ================= Edit Team ================= */

export function TeamEditModal({
  team,
  onClose,
  onSave,
}: {
  team: Team;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(team.name || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('กรุณากรอกชื่อทีม / สายงาน');
      return;
    }
    setSaving(true);
    try {
      await onSave(name);
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell title="แก้ไขชื่อทีม / สายงาน" subtitle={`Team ID: ${team.id}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>ชื่อทีม / สายงาน *</label>
          <input
            type="text"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputCls}
            autoFocus
          />
        </div>
        <ContextBox>
          <p>เจ้าของทีม (uid): {team.ownerId}</p>
        </ContextBox>
        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}
        <ModalActions saving={saving} onClose={onClose} submitLabel="บันทึกการแก้ไข" savingLabel="กำลังบันทึก..." />
      </form>
    </ModalShell>
  );
}

/* ================= Edit Member ================= */

export function MemberEditModal({
  member,
  teamLabel,
  onClose,
  onSave,
}: {
  member: TeamMember;
  teamLabel: string;
  onClose: () => void;
  onSave: (input: { role: TeamRole; status: TeamMember['status'] }) => Promise<void>;
}) {
  const [role, setRole] = useState<TeamRole>(member.role || 'viewer');
  const [status, setStatus] = useState<TeamMember['status']>(member.status || 'active');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave({ role, status });
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="แก้ไขสมาชิกในทีม"
      subtitle={`${teamLabel} • Member ID: ${member.id}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ContextBox>
          <p>อีเมล: {member.email || '—'}</p>
          <p className="font-mono break-all">uid: {member.userId}</p>
        </ContextBox>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>บทบาทในทีม</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as TeamRole)}
              className={inputCls}
            >
              {(Object.keys(ROLE_LABEL) as TeamRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>สถานะสมาชิก</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TeamMember['status'])}
              className={inputCls}
            >
              <option value="active">ใช้งานอยู่</option>
              <option value="invited">รอตอบรับ</option>
            </select>
          </div>
        </div>
        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}
        <ModalActions saving={saving} onClose={onClose} submitLabel="บันทึกการแก้ไข" savingLabel="กำลังบันทึก..." />
      </form>
    </ModalShell>
  );
}

/* ================= Edit Invitation ================= */

export function InvitationEditModal({
  invitation,
  teamLabel,
  onClose,
  onSave,
}: {
  invitation: TeamInvitation;
  teamLabel: string;
  onClose: () => void;
  onSave: (input: { role: TeamRole; status: TeamInvitation['status'] }) => Promise<void>;
}) {
  const [role, setRole] = useState<TeamRole>(invitation.role || 'viewer');
  const [status, setStatus] = useState<TeamInvitation['status']>(invitation.status || 'pending');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onSave({ role, status });
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="แก้ไขคำเชิญสมาชิก"
      subtitle={`${teamLabel} • Invite ID: ${invitation.id}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ContextBox>
          <p>อีเมลผู้ถูกเชิญ: {invitation.email}</p>
        </ContextBox>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelCls}>บทบาทที่จะได้รับ</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as TeamRole)}
              className={inputCls}
            >
              {(Object.keys(ROLE_LABEL) as TeamRole[]).map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>สถานะคำเชิญ</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TeamInvitation['status'])}
              className={inputCls}
            >
              {(Object.keys(INVITE_STATUS_LABEL) as TeamInvitation['status'][]).map((s) => (
                <option key={s} value={s}>
                  {INVITE_STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
        </div>
        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}
        <ModalActions saving={saving} onClose={onClose} submitLabel="บันทึกการแก้ไข" savingLabel="กำลังบันทึก..." />
      </form>
    </ModalShell>
  );
}

/* ================= Edit User Profile ================= */

export function UserEditModal({
  profile,
  onClose,
  onSave,
}: {
  profile: UserProfile;
  onClose: () => void;
  onSave: (input: { displayName: string; email: string }) => Promise<void>;
}) {
  const [displayName, setDisplayName] = useState(profile.displayName || '');
  const [email, setEmail] = useState(profile.email || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!displayName.trim()) {
      setError('กรุณากรอกชื่อที่แสดง');
      return;
    }
    if (email.trim().length < 3) {
      setError('กรุณากรอกอีเมลให้ถูกต้อง');
      return;
    }
    setSaving(true);
    try {
      await onSave({ displayName, email });
      onClose();
    } catch (err) {
      setError(describeFirestoreError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      title="แก้ไขข้อมูลผู้ใช้งาน"
      subtitle={`UID: ${profile.uid || profile.id} • Document ID: ${profile.id}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>ชื่อที่แสดง *</label>
          <input
            type="text"
            required
            maxLength={100}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label className={labelCls}>อีเมล *</label>
          <input
            type="email"
            required
            maxLength={150}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputCls}
          />
        </div>
        <ContextBox>
          <p>
            แก้ไขเอกสารโปรไฟล์ใน Firestore เท่านั้น ไม่ได้เปลี่ยนอีเมลหรือรหัสผ่านของบัญชี Firebase Authentication
          </p>
        </ContextBox>
        {error && (
          <p className="text-xs text-[#B91C1C]" role="alert">
            {error}
          </p>
        )}
        <ModalActions saving={saving} onClose={onClose} submitLabel="บันทึกการแก้ไข" savingLabel="กำลังบันทึก..." />
      </form>
    </ModalShell>
  );
}
