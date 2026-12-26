import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Search, ShieldCheck } from 'lucide-react';
import {
  EMPTY_ADMIN_DATA,
  adminDeleteAlert,
  adminDeleteInvitation,
  adminDeleteLog,
  adminDeleteMachine,
  adminDeleteMember,
  adminDeleteTeamCascade,
  adminDeleteUserProfile,
  adminUpdateAlert,
  adminUpdateInvitation,
  adminUpdateLog,
  adminUpdateMachine,
  adminUpdateMember,
  adminUpdateTeam,
  adminUpdateUserProfile,
  grantSuperAdmin,
  revokeSuperAdmin,
  subscribeAdminData,
  type AdminData,
  type UserProfile,
} from '../lib/adminService';
import { describeFirestoreError, logFirestoreError, OperationType } from '../firebase';
import { ConfirmModal, MachineModal } from './Modals';
import { ADMIN_TABS, buildTeamNameMap, type AdminActions, type AdminTab } from './admin/shared';
import { OverviewPanel, ActivityPanel } from './admin/OverviewPanel';
import { TeamsPanel, UsersPanel } from './admin/PeoplePanels';
import { AlertsPanel, LogsPanel, MachinesPanel } from './admin/AssetPanels';
import { MachinesShiftPanel } from './admin/MachinesShiftPanel';
import {
  AlertEditModal,
  InvitationEditModal,
  LogEditModal,
  MemberEditModal,
  TeamEditModal,
  UserEditModal,
} from './admin/AdminEditModals';
import type {
  Machine,
  MachineLog,
  MaintenanceAlert,
  Team,
  TeamInvitation,
  TeamMember,
} from '../types';

type AdminEditTarget =
  | { kind: 'machine'; item: Machine }
  | { kind: 'log'; item: MachineLog }
  | { kind: 'alert'; item: MaintenanceAlert }
  | { kind: 'team'; item: Team }
  | { kind: 'member'; item: TeamMember }
  | { kind: 'invitation'; item: TeamInvitation }
  | { kind: 'user'; item: UserProfile };

interface AdminViewProps {
  currentUid: string;
  currentEmail?: string | null;
  onToast: (kind: 'success' | 'warning', text: string) => void;
  onAccessLost?: () => void;
}

const ALL_KEYS = ['users', 'teams', 'members', 'invitations', 'machines', 'logs', 'alerts', 'superAdmins'] as const;

const SEARCH_PLACEHOLDER: Record<AdminTab, string> = {
  overview: 'ค้นหาชื่อทีม เจ้าของทีม หรือกิจกรรม...',
  teams: 'ค้นหาชื่อทีม เจ้าของ สมาชิก หรืออีเมล...',
  users: 'ค้นหาชื่อผู้ใช้ อีเมล หรือ UID...',
  machines: 'ค้นหารหัส ชื่อเครื่อง โซน หมวดหมู่ หรือทีม...',
  logs: 'ค้นหาเครื่อง ผู้บันทึก วันที่ หมายเหตุ หรือทีม...',
  alerts: 'ค้นหาเครื่อง หัวข้อ ผู้รับผิดชอบ หรือทีม...',
  activity: 'ค้นหากิจกรรม ผู้ดำเนินการ หรือรายละเอียด...',
  machinesShift: 'ค้นหาชื่อเครื่องจักร หรืออัปเดตระดับกะ',
};

export function AdminView({ currentUid, currentEmail, onToast, onAccessLost }: AdminViewProps) {
  const [data, setData] = useState<AdminData>(EMPTY_ADMIN_DATA);
  const [loadedKeys, setLoadedKeys] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<string[]>([]);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [editTarget, setEditTarget] = useState<AdminEditTarget | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const accessLostRef = useRef(onAccessLost);
  accessLostRef.current = onAccessLost;
  const lostNotifiedRef = useRef(false);

  useEffect(() => {
    const unsub = subscribeAdminData(
      (key, rows) => {
        setData((prev) => ({ ...prev, [key]: rows } as AdminData));
        setLoadedKeys((prev) => {
          if (prev.has(key)) return prev;
          const next = new Set(prev);
          next.add(key);
          return next;
        });
      },
      (key, error) => {
        logFirestoreError(error, OperationType.LIST, `super_admin:${key}`);
        const msg = describeFirestoreError(error);
        setErrors((prev) => (prev.includes(msg) ? prev : [...prev, msg]));
        setLoadedKeys((prev) => {
          if (prev.has(key)) return prev;
          const next = new Set(prev);
          next.add(key);
          return next;
        });
        const code = String((error as { code?: string } | null)?.code || '');
        if (code.includes('permission-denied') && !lostNotifiedRef.current) {
          lostNotifiedRef.current = true;
          accessLostRef.current?.();
        }
      }
    );
    return unsub;
  }, []);

  const teamName = useMemo(() => buildTeamNameMap(data.teams), [data.teams]);

  const sortedTeams = useMemo(
    () => [...data.teams].sort((a, b) => a.name.localeCompare(b.name, 'th')),
    [data.teams]
  );

  const loading = ALL_KEYS.some((k) => !loadedKeys.has(k));

  // If the selected team filter no longer exists (deleted), fall back to all.
  useEffect(() => {
    if (teamFilter !== 'all' && loadedKeys.has('teams') && !data.teams.some((t) => t.id === teamFilter)) {
      setTeamFilter('all');
    }
  }, [teamFilter, data.teams, loadedKeys]);

  const handleTabChange = (next: AdminTab) => {
    setTab(next);
    setSearch('');
  };

  const handleOpenTeam = (teamId: string) => {
    setTeamFilter(teamId);
    setSearch('');
    setTab('teams');
  };

  const requestToggleSuperAdmin = (profile: UserProfile, grant: boolean) => {
    const targetUid = profile.uid || profile.id;
    const label = profile.email || profile.displayName || targetUid;
    if (grant) {
      setConfirmTarget({
        title: 'แต่งตั้งผู้ดูแลระบบสูงสุด (Super Admin)',
        message: `ให้สิทธิ์ "${label}" เป็นผู้ดูแลระบบหลังบ้าน เพื่อดูรายละเอียด แก้ไข และลบข้อมูลทุกทีม ทุกสายงาน และทุกการใช้งานในระบบ?`,
        confirmLabel: 'ให้สิทธิ์ Super Admin',
        onConfirm: async () => {
          await grantSuperAdmin({
            uid: targetUid,
            email: profile.email,
            displayName: profile.displayName,
          });
          onToast('success', `แต่งตั้ง ${label} เป็นผู้ดูแลระบบสูงสุดแล้ว`);
        },
      });
    } else {
      if (targetUid === currentUid) {
        onToast('warning', 'ไม่สามารถยกเลิกสิทธิ์ผู้ดูแลระบบของตัวเองได้');
        return;
      }
      setConfirmTarget({
        title: 'ยกเลิกสิทธิ์ผู้ดูแลระบบสูงสุด',
        message: `ต้องการยกเลิกสิทธิ์ผู้ดูแลระบบหลังบ้านของ "${label}" หรือไม่? ผู้ใช้นี้จะไม่สามารถเข้าถึงข้อมูลของทุกทีมได้อีก`,
        confirmLabel: 'ยกเลิกสิทธิ์',
        onConfirm: async () => {
          await revokeSuperAdmin(targetUid);
          onToast('success', `ยกเลิกสิทธิ์ผู้ดูแลระบบสูงสุดของ ${label} แล้ว`);
        },
      });
    }
  };

  const requestDeleteMachine = (machine: Machine) => {
    const relatedLogs = data.logs.filter((l) => l.machineId === machine.id).map((l) => l.id);
    const relatedAlerts = data.alerts.filter((a) => a.machineId === machine.id).map((a) => a.id);
    setConfirmTarget({
      title: `ลบเครื่องจักร ${machine.code}`,
      message: `ต้องการลบ "${machine.name}" (${teamName(machine.teamId)}) พร้อมบันทึกการทำงาน ${relatedLogs.length} รายการ และใบแจ้งซ่อม ${relatedAlerts.length} ใบของเครื่องนี้หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`,
      confirmLabel: 'ลบเครื่องจักร',
      onConfirm: async () => {
        await adminDeleteMachine(machine.id, relatedLogs, relatedAlerts);
        onToast('success', `ลบเครื่องจักร ${machine.code} และข้อมูลที่เกี่ยวข้องแล้ว`);
      },
    });
  };

  const requestDeleteLog = (log: MachineLog) => {
    setConfirmTarget({
      title: `ลบบันทึกการทำงาน ${log.machineCode}`,
      message: `ต้องการลบบันทึกวันที่ ${log.logDate} ของเครื่อง "${log.machineName}" (${teamName(log.teamId)}) หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`,
      confirmLabel: 'ลบบันทึก',
      onConfirm: async () => {
        await adminDeleteLog(log.id);
        onToast('success', `ลบบันทึกการทำงาน ${log.machineCode} วันที่ ${log.logDate} แล้ว`);
      },
    });
  };

  const requestDeleteAlert = (alert: MaintenanceAlert) => {
    setConfirmTarget({
      title: 'ลบใบแจ้งซ่อม',
      message: `ต้องการลบใบแจ้งซ่อม "${alert.title}" ของเครื่อง ${alert.machineCode} (${teamName(alert.teamId)}) หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`,
      confirmLabel: 'ลบใบแจ้งซ่อม',
      onConfirm: async () => {
        await adminDeleteAlert(alert.id);
        onToast('success', `ลบใบแจ้งซ่อม "${alert.title}" แล้ว`);
      },
    });
  };

  const requestDeleteTeam = (team: Team) => {
    const memberIds = data.members.filter((m) => m.teamId === team.id).map((m) => m.id);
    const invitationIds = data.invitations.filter((i) => i.teamId === team.id).map((i) => i.id);
    const teamMachines = data.machines.filter((m) => m.teamId === team.id);
    const machineIds = teamMachines.map((m) => m.id);
    const machineIdSet = new Set(machineIds);
    const logIds = data.logs
      .filter((l) => l.teamId === team.id || machineIdSet.has(l.machineId))
      .map((l) => l.id);
    const alertIds = data.alerts
      .filter((a) => a.teamId === team.id || machineIdSet.has(a.machineId))
      .map((a) => a.id);
    setConfirmTarget({
      title: `ลบทีม "${team.name}"`,
      message: `ต้องการลบทีมนี้และข้อมูลทั้งหมดในทีมหรือไม่? จะลบสมาชิก ${memberIds.length} คน, คำเชิญ ${invitationIds.length} รายการ, เครื่องจักร ${machineIds.length} เครื่อง, บันทึกการทำงาน ${logIds.length} รายการ และใบแจ้งซ่อม ${alertIds.length} ใบ — การดำเนินการนี้ไม่สามารถย้อนกลับได้`,
      confirmLabel: 'ลบทีมและข้อมูลทั้งหมด',
      onConfirm: async () => {
        await adminDeleteTeamCascade(team.id, {
          memberIds,
          invitationIds,
          machineIds,
          logIds,
          alertIds,
        });
        onToast('success', `ลบทีม "${team.name}" และข้อมูลในทีมทั้งหมดแล้ว`);
      },
    });
  };

  const requestDeleteMember = (member: TeamMember) => {
    const label = member.email || member.userId;
    setConfirmTarget({
      title: 'ลบสมาชิกออกจากทีม',
      message: `ต้องการลบ "${label}" ออกจากทีม "${teamName(member.teamId)}" หรือไม่? ผู้ใช้นี้จะไม่สามารถเข้าถึงข้อมูลของทีมนี้ได้อีก`,
      confirmLabel: 'ลบสมาชิก',
      onConfirm: async () => {
        await adminDeleteMember(member.id);
        onToast('success', `ลบสมาชิก ${label} ออกจากทีมแล้ว`);
      },
    });
  };

  const requestDeleteInvitation = (invitation: TeamInvitation) => {
    setConfirmTarget({
      title: 'ลบคำเชิญสมาชิก',
      message: `ต้องการลบคำเชิญของ "${invitation.email}" เข้าร่วมทีม "${teamName(invitation.teamId)}" หรือไม่?`,
      confirmLabel: 'ลบคำเชิญ',
      onConfirm: async () => {
        await adminDeleteInvitation(invitation.id);
        onToast('success', `ลบคำเชิญของ ${invitation.email} แล้ว`);
      },
    });
  };

  const requestDeleteUser = (profile: UserProfile) => {
    const targetUid = profile.uid || profile.id;
    if (targetUid === currentUid) {
      onToast('warning', 'ไม่สามารถลบโปรไฟล์ของผู้ดูแลระบบที่กำลังใช้งานอยู่ได้');
      return;
    }
    const label = profile.email || profile.displayName || targetUid;
    setConfirmTarget({
      title: 'ลบโปรไฟล์ผู้ใช้',
      message: `ต้องการลบเอกสารโปรไฟล์ของ "${label}" ออกจาก Firestore หรือไม่? บัญชีล็อกอิน Firebase Authentication จะยังอยู่ (ต้องลบผ่าน Firebase Console) และหากผู้ใช้นี้เข้าสู่ระบบอีกครั้ง ระบบจะสร้างโปรไฟล์ใหม่ให้`,
      confirmLabel: 'ลบโปรไฟล์',
      onConfirm: async () => {
        await adminDeleteUserProfile(targetUid);
        onToast('success', `ลบโปรไฟล์ผู้ใช้ ${label} แล้ว`);
      },
    });
  };

  const actions: AdminActions = {
    onEditMachine: (machine) => setEditTarget({ kind: 'machine', item: machine }),
    onDeleteMachine: requestDeleteMachine,
    onEditLog: (log) => setEditTarget({ kind: 'log', item: log }),
    onDeleteLog: requestDeleteLog,
    onEditAlert: (alert) => setEditTarget({ kind: 'alert', item: alert }),
    onDeleteAlert: requestDeleteAlert,
    onEditTeam: (team) => setEditTarget({ kind: 'team', item: team }),
    onDeleteTeam: requestDeleteTeam,
    onEditMember: (member) => setEditTarget({ kind: 'member', item: member }),
    onDeleteMember: requestDeleteMember,
    onEditInvitation: (invitation) => setEditTarget({ kind: 'invitation', item: invitation }),
    onDeleteInvitation: requestDeleteInvitation,
    onEditUser: (profile) => setEditTarget({ kind: 'user', item: profile }),
    onDeleteUser: requestDeleteUser,
  };

  const panelProps = {
    data,
    teamFilter,
    teamName,
    search,
    onToast,
    actions,
  };

  const hasFilter = teamFilter !== 'all' || search.trim() !== '';

  return (
    <div className="space-y-5">
      {/* Console header */}
      <div className="bg-[#0F172A] text-white rounded-lg px-5 py-5 sm:px-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-md bg-white/10 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold leading-tight">ระบบหลังบ้านผู้ดูแลระบบสูงสุด (Super Admin Console)</h2>
            <p className="text-xs text-white/70 mt-1 leading-relaxed">
              ดูรายละเอียด แก้ไข และลบข้อมูลทั้งหมดของทุกทีม ทุกสายงาน และทุกการใช้งานแบบเรียลไทม์
              {currentEmail ? ` • เข้าสู่ระบบในฐานะ ${currentEmail}` : ''}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] shrink-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-white/90">
            <span className={`w-1.5 h-1.5 rounded-full ${loading ? 'bg-[#FBBF24] animate-pulse' : 'bg-[#4ADE80]'}`} />
            {loading ? 'กำลังโหลดข้อมูล...' : 'อัปเดตแบบเรียลไทม์'}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-white/90">{data.teams.length} ทีม</span>
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-white/90">{data.users.length} ผู้ใช้</span>
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-white/90">{data.machines.length} เครื่องจักร</span>
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-white/90">{data.logs.length} บันทึก</span>
          <span className="px-2.5 py-1 rounded-full bg-white/10 text-white/90">{data.alerts.length} ใบแจ้งซ่อม</span>
        </div>
      </div>

      {errors.length > 0 && (
        <div className="flex items-start gap-2.5 px-4 py-3 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-xs text-[#B91C1C]" role="alert">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="font-medium">ไม่สามารถโหลดข้อมูลบางส่วนได้</p>
            <ul className="mt-1 list-disc list-inside space-y-0.5">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-col gap-3">
        <div className="inline-flex items-center p-1 bg-[#E2E8F0]/60 rounded-md overflow-x-auto max-w-full" role="tablist" aria-label="หมวดข้อมูลระบบหลังบ้าน">
          {ADMIN_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => handleTabChange(t.id)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded whitespace-nowrap transition-colors cursor-pointer ${
                tab === t.id ? 'bg-white text-[#0F172A] shadow-sm' : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={SEARCH_PLACEHOLDER[tab]}
              aria-label="ค้นหาในระบบหลังบ้าน"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>
          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            aria-label="กรองตามทีมหรือสายงาน"
            className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] cursor-pointer sm:max-w-xs"
          >
            <option value="all">ทุกทีม / ทุกสายงาน</option>
            {sortedTeams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {hasFilter && (
            <button
              type="button"
              onClick={() => {
                setTeamFilter('all');
                setSearch('');
              }}
              className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap cursor-pointer self-start sm:self-auto"
            >
              ล้างตัวกรอง
            </button>
          )}
        </div>
      </div>

      {/* Panel */}
      {tab === 'overview' && (
        <OverviewPanel {...panelProps} onOpenTeam={handleOpenTeam} onNavigate={handleTabChange} />
      )}
      {tab === 'teams' && <TeamsPanel {...panelProps} />}
      {tab === 'users' && (
        <UsersPanel
          {...panelProps}
          currentUid={currentUid}
          onRequestToggleSuperAdmin={requestToggleSuperAdmin}
        />
      )}
      {tab === 'machines' && <MachinesPanel {...panelProps} />}
      {tab === 'logs' && <LogsPanel {...panelProps} />}
      {tab === 'alerts' && <AlertsPanel {...panelProps} />}
      {tab === 'machinesShift' && <MachinesShiftPanel />}
      {tab === 'activity' && <ActivityPanel {...panelProps} />}

      {confirmTarget && (
        <ConfirmModal
          title={confirmTarget.title}
          message={confirmTarget.message}
          confirmLabel={confirmTarget.confirmLabel}
          onClose={() => setConfirmTarget(null)}
          onConfirm={confirmTarget.onConfirm}
        />
      )}

      {/* Edit modals */}
      {editTarget?.kind === 'machine' && (
        <MachineModal
          editing={editTarget.item}
          onClose={() => setEditTarget(null)}
          onSave={async (input) => {
            await adminUpdateMachine(editTarget.item.id, input);
            onToast('success', `อัปเดตข้อมูลเครื่องจักร ${input.code} แล้ว`);
          }}
        />
      )}
      {editTarget?.kind === 'log' && (
        <LogEditModal
          log={editTarget.item}
          teamLabel={teamName(editTarget.item.teamId)}
          onClose={() => setEditTarget(null)}
          onSave={async (input) => {
            await adminUpdateLog(editTarget.item.id, input);
            onToast('success', `อัปเดตบันทึกการทำงาน ${editTarget.item.machineCode} แล้ว`);
          }}
        />
      )}
      {editTarget?.kind === 'alert' && (
        <AlertEditModal
          alert={editTarget.item}
          teamLabel={teamName(editTarget.item.teamId)}
          onClose={() => setEditTarget(null)}
          onSave={async (input) => {
            await adminUpdateAlert(editTarget.item.id, input);
            onToast('success', `อัปเดตใบแจ้งซ่อม "${input.title}" แล้ว`);
          }}
        />
      )}
      {editTarget?.kind === 'team' && (
        <TeamEditModal
          team={editTarget.item}
          onClose={() => setEditTarget(null)}
          onSave={async (name) => {
            await adminUpdateTeam(editTarget.item.id, name);
            onToast('success', `อัปเดตชื่อทีม "${name}" แล้ว`);
          }}
        />
      )}
      {editTarget?.kind === 'member' && (
        <MemberEditModal
          member={editTarget.item}
          teamLabel={teamName(editTarget.item.teamId)}
          onClose={() => setEditTarget(null)}
          onSave={async (input) => {
            await adminUpdateMember(editTarget.item.id, input);
            onToast('success', `อัปเดตสมาชิก ${editTarget.item.email || editTarget.item.userId} แล้ว`);
          }}
        />
      )}
      {editTarget?.kind === 'invitation' && (
        <InvitationEditModal
          invitation={editTarget.item}
          teamLabel={teamName(editTarget.item.teamId)}
          onClose={() => setEditTarget(null)}
          onSave={async (input) => {
            await adminUpdateInvitation(editTarget.item.id, input);
            onToast('success', `อัปเดตคำเชิญของ ${editTarget.item.email} แล้ว`);
          }}
        />
      )}
      {editTarget?.kind === 'user' && (
        <UserEditModal
          profile={editTarget.item}
          onClose={() => setEditTarget(null)}
          onSave={async (input) => {
            await adminUpdateUserProfile(editTarget.item.uid || editTarget.item.id, input);
            onToast('success', `อัปเดตโปรไฟล์ ${input.displayName} แล้ว`);
          }}
        />
      )}
    </div>
  );
}
