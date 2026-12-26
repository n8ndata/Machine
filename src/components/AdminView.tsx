import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Search, ShieldCheck } from 'lucide-react';
import {
  EMPTY_ADMIN_DATA,
  grantSuperAdmin,
  revokeSuperAdmin,
  subscribeAdminData,
  type AdminData,
  type UserProfile,
} from '../lib/adminService';
import { describeFirestoreError, logFirestoreError, OperationType } from '../firebase';
import { ConfirmModal } from './Modals';
import { ADMIN_TABS, buildTeamNameMap, type AdminTab } from './admin/shared';
import { OverviewPanel, ActivityPanel } from './admin/OverviewPanel';
import { TeamsPanel, UsersPanel } from './admin/PeoplePanels';
import { AlertsPanel, LogsPanel, MachinesPanel } from './admin/AssetPanels';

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
};

export function AdminView({ currentUid, currentEmail, onToast, onAccessLost }: AdminViewProps) {
  const [data, setData] = useState<AdminData>(EMPTY_ADMIN_DATA);
  const [loadedKeys, setLoadedKeys] = useState<Set<string>>(new Set());
  const [errors, setErrors] = useState<string[]>([]);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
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
        message: `ให้สิทธิ์ "${label}" เป็นผู้ดูแลระบบหลังบ้าน เพื่อดูข้อมูลทุกทีม ทุกสายงาน และทุกการใช้งานในระบบ?`,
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

  const panelProps = {
    data,
    teamFilter,
    teamName,
    search,
    onToast,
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
              ดูรายละเอียดข้อมูลทั้งหมดของทุกทีม ทุกสายงาน และทุกการใช้งานแบบเรียลไทม์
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
    </div>
  );
}
