import { useEffect, type ReactNode } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { Pencil, Trash2, X } from 'lucide-react';
import {
  ALERT_PRIORITY_META,
  ALERT_STATUS_META,
  ALERT_TYPE_LABELS,
  MACHINE_STATUS_META,
} from '../../lib/constants';
import type { AdminData, UserProfile } from '../../lib/adminService';
import type {
  AlertStatus,
  Machine,
  MachineLog,
  MachineStatus,
  MaintenanceAlert,
  ShiftType,
  Team,
  TeamInvitation,
  TeamMember,
  TeamRole,
} from '../../types';

export type AdminTab =
  | 'overview'
  | 'teams'
  | 'users'
  | 'machines'
  | 'logs'
  | 'alerts'
  | 'activity'
  | 'machinesShift';

export const ADMIN_TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'overview', label: 'ภาพรวม' },
  { id: 'teams', label: 'สายงาน / ทีม' },
  { id: 'users', label: 'ผู้ใช้งาน' },
  { id: 'machines', label: 'เครื่องจักร' },
  { id: 'machinesShift', label: 'เครื่องจักร (กะ)' },
  { id: 'logs', label: 'บันทึกการทำงาน' },
  { id: 'alerts', label: 'ใบแจ้งซ่อม' },
  { id: 'activity', label: 'กิจกรรมการใช้งาน' },
];

export const ROLE_LABEL: Record<TeamRole, string> = {
  admin: 'ผู้ดูแลทีม',
  editor: 'ผู้แก้ไข',
  viewer: 'ผู้ดู',
};

export const MEMBER_STATUS_LABEL: Record<string, string> = {
  active: 'ใช้งานอยู่',
  invited: 'รอตอบรับ',
};

export const INVITE_STATUS_LABEL: Record<string, string> = {
  pending: 'รอตอบรับ',
  accepted: 'ยอมรับแล้ว',
  declined: 'ปฏิเสธ',
};

export const MACHINE_STATUS_LABEL: Record<MachineStatus, string> = {
  running: MACHINE_STATUS_META.running.label,
  warning: MACHINE_STATUS_META.warning.label,
  down: MACHINE_STATUS_META.down.label,
  idle: MACHINE_STATUS_META.idle.label,
};

export const ALERT_STATUS_LABEL: Record<AlertStatus, string> = {
  open: ALERT_STATUS_META.open.label,
  in_progress: ALERT_STATUS_META.in_progress.label,
  completed: ALERT_STATUS_META.completed.label,
};

export function toDate(value?: Timestamp | Date | string | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value;
  if (typeof value === 'string') {
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof (value as Timestamp).toDate === 'function') {
    try {
      return (value as Timestamp).toDate();
    } catch {
      return null;
    }
  }
  return null;
}

export function tsMillis(...values: Array<Timestamp | Date | string | null | undefined>): number {
  for (const v of values) {
    const d = toDate(v);
    if (d) return d.getTime();
  }
  return 0;
}

export function formatDateTime(value?: Timestamp | Date | string | null): string {
  const d = toDate(value);
  if (!d) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = d.getFullYear() + 543;
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yy} ${hh}:${mi}`;
}

export function buildTeamNameMap(teams: Team[]): (teamId?: string | null) => string {
  const map = new Map<string, string>();
  teams.forEach((t) => map.set(t.id, t.name));
  return (teamId?: string | null) => {
    if (!teamId) return 'ไม่ระบุทีม';
    return map.get(teamId) || `ทีมถูกลบ (${teamId.slice(0, 12)})`;
  };
}

export function shiftLabel(shift?: string): string {
  const map: Record<string, string> = {
    DAY: 'เช้า',
    NIGHT: 'กะดึก',
    morning: 'กะเช้า',
    afternoon: 'กะบ่าย',
    night: 'กะดึก',
  };
  return shift ? map[shift] || shift : '—';
}

export function alertTypeLabel(type?: string): string {
  if (!type) return '—';
  return ALERT_TYPE_LABELS[type as keyof typeof ALERT_TYPE_LABELS] || type;
}

export function alertPriorityLabel(priority?: string): string {
  if (!priority) return '—';
  return ALERT_PRIORITY_META[priority as keyof typeof ALERT_PRIORITY_META]?.label || priority;
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/* ---------- Activity feed ---------- */

export type ActivityKind = 'log' | 'alert' | 'machine' | 'team' | 'user' | 'invite' | 'member';

export interface ActivityEvent {
  id: string;
  time: number;
  kind: ActivityKind;
  teamId?: string;
  actor: string;
  title: string;
  detail: string;
}

export const ACTIVITY_KIND_LABEL: Record<ActivityKind, string> = {
  log: 'บันทึกการทำงาน',
  alert: 'ใบแจ้งซ่อม',
  machine: 'เครื่องจักร',
  team: 'ทีม',
  user: 'ผู้ใช้',
  invite: 'คำเชิญ',
  member: 'สมาชิก',
};

export function buildActivityFeed(data: AdminData, teamName: (teamId?: string | null) => string): ActivityEvent[] {
  const events: ActivityEvent[] = [];

  data.logs.forEach((l) => {
    events.push({
      id: `log_${l.id}`,
      time: tsMillis(l.createdAt, l.logDate),
      kind: 'log',
      teamId: l.teamId,
      actor: l.operatorName || '—',
      title: `บันทึกการทำงาน ${l.machineCode || ''} ${l.machineName || ''}`.trim(),
      detail: `${teamName(l.teamId)} • ${shiftLabel(l.shift)} • ${MACHINE_STATUS_LABEL[l.status] || l.status || '—'} • เดิน ${l.runningHours ?? 0} ชม. • ผลิต ${l.outputUnits ?? 0} ชิ้น`,
    });
  });

  data.alerts.forEach((a) => {
    events.push({
      id: `alert_${a.id}`,
      time: tsMillis(a.updatedAt, a.createdAt, a.dueDate),
      kind: 'alert',
      teamId: a.teamId,
      actor: a.assignedTo || '—',
      title: `ใบแจ้งซ่อม ${a.machineCode || ''}: ${a.title || ''}`,
      detail: `${teamName(a.teamId)} • ${alertTypeLabel(a.alertType)} • ${alertPriorityLabel(a.priority)} • ${ALERT_STATUS_LABEL[a.status] || a.status || '—'} • ครบกำหนด ${a.dueDate || '—'}`,
    });
  });

  data.machines.forEach((m) => {
    events.push({
      id: `machine_${m.id}`,
      time: tsMillis(m.updatedAt, m.createdAt, m.lastLogDate),
      kind: 'machine',
      teamId: m.teamId,
      actor: m.ownerId || '—',
      title: `เครื่องจักร ${m.code} ${m.name}`,
      detail: `${teamName(m.teamId)} • ${m.zone || '—'} • ${m.category || '—'} • ${MACHINE_STATUS_LABEL[m.status] || m.status || '—'}`,
    });
  });

  data.teams.forEach((t) => {
    events.push({
      id: `team_${t.id}`,
      time: tsMillis(t.updatedAt, t.createdAt),
      kind: 'team',
      teamId: t.id,
      actor: t.ownerId || '—',
      title: `ทีม ${t.name}`,
      detail: `เจ้าของทีม ${t.ownerId || '—'}`,
    });
  });

  data.members.forEach((m) => {
    events.push({
      id: `member_${m.id}`,
      time: tsMillis(m.updatedAt, m.createdAt),
      kind: 'member',
      teamId: m.teamId,
      actor: m.email || m.userId,
      title: `สมาชิก ${m.email || m.userId}`,
      detail: `${teamName(m.teamId)} • บทบาท ${ROLE_LABEL[m.role] || m.role} • ${MEMBER_STATUS_LABEL[m.status] || m.status || '—'}`,
    });
  });

  data.invitations.forEach((i) => {
    events.push({
      id: `invite_${i.id}`,
      time: tsMillis(i.createdAt),
      kind: 'invite',
      teamId: i.teamId,
      actor: i.invitedBy || '—',
      title: `เชิญ ${i.email} เข้าร่วมทีม ${teamName(i.teamId)}`,
      detail: `บทบาท ${ROLE_LABEL[i.role] || i.role} • สถานะ ${INVITE_STATUS_LABEL[i.status] || i.status}`,
    });
  });

  data.users.forEach((u) => {
    events.push({
      id: `user_${u.id}`,
      time: tsMillis(u.createdAt),
      kind: 'user',
      actor: u.email || u.id,
      title: `ผู้ใช้งาน ${u.displayName || u.email || u.id}`,
      detail: `${u.email || '—'} • uid ${u.uid || u.id}`,
    });
  });

  return events.sort((a, b) => b.time - a.time);
}

/* ---------- UI atoms ---------- */

export function KpiCard({
  label,
  value,
  hint,
  accent = 'text-[#0F172A]',
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: string;
}) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-4">
      <p className="text-[11px] font-medium text-[#64748B] uppercase tracking-wide">{label}</p>
      <p className={`mt-1.5 text-2xl font-semibold tabular-nums leading-none ${accent}`}>{value}</p>
      {hint && <p className="mt-2 text-[11px] text-[#64748B] leading-snug">{hint}</p>}
    </div>
  );
}

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet';
}) {
  const tones: Record<string, string> = {
    neutral: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
    green: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    amber: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    red: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    blue: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    violet: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded border whitespace-nowrap ${tones[tone]}`}
    >
      {label}
    </span>
  );
}

export function MachineStatusBadge({ status }: { status?: MachineStatus }) {
  const meta = status ? MACHINE_STATUS_META[status] : null;
  const tone =
    status === 'running' ? 'green' : status === 'warning' ? 'amber' : status === 'down' ? 'red' : 'neutral';
  return <StatusBadge label={meta ? meta.label : status || '—'} tone={tone} />;
}

export function AlertStatusBadge({ status }: { status?: AlertStatus }) {
  const tone = status === 'completed' ? 'green' : status === 'in_progress' ? 'amber' : 'red';
  return <StatusBadge label={status ? ALERT_STATUS_LABEL[status] || status : '—'} tone={status ? tone : 'neutral'} />;
}

export function RoleBadge({ role }: { role?: TeamRole }) {
  const tone = role === 'admin' ? 'violet' : role === 'editor' ? 'blue' : 'neutral';
  return <StatusBadge label={role ? ROLE_LABEL[role] || role : '—'} tone={tone} />;
}

export function PanelCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bg-white border border-[#E2E8F0] rounded-lg ${className}`}>{children}</div>;
}

export function EmptyRow({ colSpan, text = 'ไม่พบข้อมูลตามเงื่อนไขที่เลือก' }: { colSpan: number; text?: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-10 text-center text-sm text-[#64748B]">
        {text}
      </td>
    </tr>
  );
}

export function TableShell({ children }: { children: ReactNode }) {
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">{children}</table>
      </div>
    </div>
  );
}

export function Thead({ columns }: { columns: string[] }) {
  return (
    <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
      <tr>
        {columns.map((c) => (
          <th
            key={c}
            className="px-4 py-2.5 text-[11px] font-semibold text-[#64748B] uppercase tracking-wide whitespace-nowrap"
          >
            {c}
          </th>
        ))}
      </tr>
    </thead>
  );
}

/* ---------- Detail drawer ---------- */

export function DetailDrawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-[#0F172A]/40" onClick={onClose} aria-hidden="true" />
      <aside
        className="relative z-10 w-full max-w-xl h-full bg-white shadow-2xl overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="sticky top-0 z-10 bg-white border-b border-[#E2E8F0] px-5 py-4 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#0F172A] break-words">{title}</h2>
            {subtitle && <p className="text-xs text-[#64748B] mt-0.5 break-all">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดรายละเอียด"
            className="p-1.5 -mr-1.5 text-[#475569] hover:text-[#0F172A] rounded-md cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-5">{children}</div>
      </aside>
    </div>
  );
}

export function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wide mb-2.5">{title}</h3>
      {children}
    </section>
  );
}

export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-[#F1F5F9] last:border-b-0">
      <span className="text-xs text-[#64748B] shrink-0 w-36">{label}</span>
      <span className="text-sm text-[#0F172A] text-right break-words min-w-0">{children}</span>
    </div>
  );
}

export interface AdminActions {
  onEditMachine: (machine: Machine) => void;
  onDeleteMachine: (machine: Machine) => void;
  onEditLog: (log: MachineLog) => void;
  onDeleteLog: (log: MachineLog) => void;
  onEditAlert: (alert: MaintenanceAlert) => void;
  onDeleteAlert: (alert: MaintenanceAlert) => void;
  onEditTeam: (team: Team) => void;
  onDeleteTeam: (team: Team) => void;
  onEditMember: (member: TeamMember) => void;
  onDeleteMember: (member: TeamMember) => void;
  onEditInvitation: (invitation: TeamInvitation) => void;
  onDeleteInvitation: (invitation: TeamInvitation) => void;
  onEditUser: (profile: UserProfile) => void;
  onDeleteUser: (profile: UserProfile) => void;
}

export function DetailActions({
  onEdit,
  onDelete,
  editLabel = 'แก้ไขข้อมูล',
  deleteLabel = 'ลบข้อมูล',
  deleteDisabled = false,
  deleteHint,
  children,
}: {
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
  deleteDisabled?: boolean;
  deleteHint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-md cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" /> {editLabel}
          </button>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            disabled={deleteDisabled}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#B91C1C] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] disabled:opacity-50 disabled:cursor-not-allowed rounded-md cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> {deleteLabel}
          </button>
        )}
        {children}
      </div>
      {deleteHint && <p className="text-[11px] text-[#64748B] leading-relaxed">{deleteHint}</p>}
    </div>
  );
}

export interface PanelProps {
  data: AdminData;
  teamFilter: string;
  teamName: (teamId?: string | null) => string;
  search: string;
  onToast: (kind: 'success' | 'warning', text: string) => void;
  actions: AdminActions;
}
