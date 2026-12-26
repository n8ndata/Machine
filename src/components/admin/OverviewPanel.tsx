import { useMemo, useState } from 'react';
import { Activity as ActivityIcon, ArrowRight, Clock } from 'lucide-react';
import {
  ACTIVITY_KIND_LABEL,
  KpiCard,
  PanelCard,
  StatusBadge,
  TableShell,
  Thead,
  EmptyRow,
  buildActivityFeed,
  formatDateTime,
  tsMillis,
  type ActivityKind,
  type AdminTab,
  type PanelProps,
} from './shared';
import type { Team, TeamMember } from '../../types';

interface OverviewPanelProps extends PanelProps {
  onOpenTeam: (teamId: string) => void;
  onNavigate: (tab: AdminTab) => void;
}

interface TeamStat {
  team: Team;
  ownerEmail: string;
  ownerName: string;
  activeMembers: number;
  machines: number;
  logs: number;
  alerts: number;
  openAlerts: number;
  lastActivity: number;
}

export function OverviewPanel({
  data,
  teamFilter,
  teamName,
  search,
  onOpenTeam,
  onNavigate,
}: OverviewPanelProps) {
  const q = search.trim().toLowerCase();

  const teamStats = useMemo<TeamStat[]>(() => {
    const userMap = new Map(data.users.map((u) => [u.uid || u.id, u]));
    const memberMap = new Map<string, TeamMember[]>();
    data.members.forEach((m) => {
      const arr = memberMap.get(m.teamId) || [];
      arr.push(m);
      memberMap.set(m.teamId, arr);
    });
    return data.teams
      .map((team) => {
        const owner = userMap.get(team.ownerId);
        const members = memberMap.get(team.id) || [];
        const machines = data.machines.filter((m) => m.teamId === team.id);
        const logs = data.logs.filter((l) => l.teamId === team.id);
        const alerts = data.alerts.filter((a) => a.teamId === team.id);
        const times = [
          tsMillis(team.updatedAt, team.createdAt),
          ...logs.map((l) => tsMillis(l.createdAt, l.logDate)),
          ...alerts.map((a) => tsMillis(a.updatedAt, a.createdAt, a.dueDate)),
          ...machines.map((m) => tsMillis(m.updatedAt, m.createdAt)),
        ];
        return {
          team,
          ownerEmail: owner?.email || members.find((m) => m.userId === team.ownerId)?.email || '—',
          ownerName: owner?.displayName || '—',
          activeMembers: members.filter((m) => m.status === 'active').length,
          machines: machines.length,
          logs: logs.length,
          alerts: alerts.length,
          openAlerts: alerts.filter((a) => a.status !== 'completed').length,
          lastActivity: Math.max(0, ...times),
        };
      })
      .sort((a, b) => b.logs - a.logs || a.team.name.localeCompare(b.team.name, 'th'));
  }, [data]);

  const visibleStats = useMemo(
    () =>
      teamStats.filter((s) => {
        if (teamFilter !== 'all' && s.team.id !== teamFilter) return false;
        if (!q) return true;
        return `${s.team.name} ${s.ownerEmail} ${s.ownerName} ${s.team.id}`.toLowerCase().includes(q);
      }),
    [teamStats, teamFilter, q]
  );

  const totals = useMemo(() => {
    const scoped = teamFilter === 'all' ? data : {
      ...data,
      machines: data.machines.filter((m) => m.teamId === teamFilter),
      logs: data.logs.filter((l) => l.teamId === teamFilter),
      alerts: data.alerts.filter((a) => a.teamId === teamFilter),
    };
    const statusCount = { running: 0, warning: 0, down: 0, idle: 0 };
    scoped.machines.forEach((m) => {
      statusCount[m.status] = (statusCount[m.status] || 0) + 1;
    });
    const alertCount = { open: 0, in_progress: 0, completed: 0 };
    scoped.alerts.forEach((a) => {
      alertCount[a.status] = (alertCount[a.status] || 0) + 1;
    });
    return {
      machines: scoped.machines.length,
      logs: scoped.logs.length,
      alerts: scoped.alerts.length,
      openAlerts: alertCount.open + alertCount.in_progress,
      overdueAlerts: scoped.alerts.filter((a) => a.status !== 'completed' && a.dueDate < new Date().toISOString().slice(0, 10)).length,
      statusCount,
      alertCount,
      pendingInvites: data.invitations.filter((i) => i.status === 'pending').length,
      activeUsers: data.users.length,
      teams: data.teams.length,
      superAdmins: data.superAdmins.length,
    };
  }, [data, teamFilter]);

  const recentEvents = useMemo(() => {
    const events = buildActivityFeed(data, teamName);
    return events
      .filter((e) => (teamFilter === 'all' ? true : e.teamId === teamFilter))
      .filter((e) => (!q ? true : `${e.title} ${e.detail} ${e.actor}`.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [data, teamName, teamFilter, q]);

  const statusRows = [
    { key: 'running', label: 'ทำงานปกติ', count: totals.statusCount.running, cls: 'bg-[#15803D]' },
    { key: 'warning', label: 'เฝ้าระวัง', count: totals.statusCount.warning, cls: 'bg-[#D97706]' },
    { key: 'down', label: 'หยุดซ่อม', count: totals.statusCount.down, cls: 'bg-[#DC2626]' },
    { key: 'idle', label: 'พักเครื่อง', count: totals.statusCount.idle, cls: 'bg-[#64748B]' },
  ];
  const machineTotal = Math.max(1, totals.machines);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard label="ทีม / สายงาน" value={totals.teams} hint={`ผู้ดูแลระบบสูงสุด ${totals.superAdmins} คน`} />
        <KpiCard label="ผู้ใช้งานทั้งหมด" value={totals.activeUsers} hint="บัญชีที่ลงทะเบียนในระบบ" />
        <KpiCard label="เครื่องจักร" value={totals.machines} hint={`${totals.statusCount.running} ปกติ • ${totals.statusCount.down} หยุดซ่อม`} />
        <KpiCard label="บันทึกการทำงาน" value={totals.logs} hint="รายงานประจำกะทั้งหมด" />
        <KpiCard
          label="ใบแจ้งซ่อม"
          value={totals.alerts}
          hint={`ค้างอยู่ ${totals.openAlerts} • เลยกำหนด ${totals.overdueAlerts}`}
          accent={totals.overdueAlerts > 0 ? 'text-[#B91C1C]' : 'text-[#0F172A]'}
        />
        <KpiCard label="คำเชิญรอตอบรับ" value={totals.pendingInvites} hint="เชิญสมาชิกข้ามทีม" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <PanelCard className="xl:col-span-8 p-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">สรุปข้อมูลรายทีม / สายงาน</h2>
              <p className="text-xs text-[#64748B] mt-0.5">คลิกที่แถวเพื่อดูรายละเอียดสมาชิกและคำเชิญของทีมนั้น</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('teams')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer shrink-0"
            >
              ดูทุกทีม <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <TableShell>
            <Thead columns={['ทีม / สายงาน', 'เจ้าของทีม', 'สมาชิก', 'เครื่องจักร', 'บันทึก', 'แจ้งซ่อม (ค้าง)', 'ใช้งานล่าสุด']} />
            <tbody>
              {visibleStats.length === 0 ? (
                <EmptyRow colSpan={7} />
              ) : (
                visibleStats.map((s) => (
                  <tr
                    key={s.team.id}
                    onClick={() => onOpenTeam(s.team.id)}
                    className="border-b border-[#F1F5F9] last:border-b-0 hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0F172A]">{s.team.name}</p>
                      <p className="text-[11px] text-[#64748B] font-mono">{s.team.id}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[#0F172A]">{s.ownerName}</p>
                      <p className="text-[11px] text-[#64748B]">{s.ownerEmail}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{s.activeMembers}</td>
                    <td className="px-4 py-3 tabular-nums">{s.machines}</td>
                    <td className="px-4 py-3 tabular-nums">{s.logs}</td>
                    <td className="px-4 py-3 tabular-nums">
                      {s.alerts} <span className="text-[#64748B]">({s.openAlerts})</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">
                      {s.lastActivity ? formatDateTime(new Date(s.lastActivity)) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </TableShell>
        </PanelCard>

        <div className="xl:col-span-4 space-y-5">
          <PanelCard className="p-5">
            <h2 className="text-sm font-semibold text-[#0F172A] mb-3">สถานะเครื่องจักรทั้งระบบ</h2>
            <div className="flex h-2.5 rounded-full overflow-hidden bg-[#F1F5F9] mb-4">
              {statusRows.map((r) =>
                r.count > 0 ? (
                  <div key={r.key} className={r.cls} style={{ width: `${(r.count / machineTotal) * 100}%` }} title={`${r.label} ${r.count}`} />
                ) : null
              )}
            </div>
            <div className="space-y-2">
              {statusRows.map((r) => (
                <div key={r.key} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-[#475569]">
                    <span className={`w-2.5 h-2.5 rounded-sm ${r.cls}`} />
                    {r.label}
                  </span>
                  <span className="tabular-nums font-medium text-[#0F172A]">{r.count}</span>
                </div>
              ))}
            </div>
          </PanelCard>

          <PanelCard className="p-5">
            <h2 className="text-sm font-semibold text-[#0F172A] mb-3">สถานะใบแจ้งซ่อม</h2>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#475569]">รอดำเนินการ</span>
                <StatusBadge label={String(totals.alertCount.open)} tone="red" />
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#475569]">กำลังซ่อมบำรุง</span>
                <StatusBadge label={String(totals.alertCount.in_progress)} tone="amber" />
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#475569]">เสร็จสิ้น</span>
                <StatusBadge label={String(totals.alertCount.completed)} tone="green" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer"
            >
              ดูใบแจ้งซ่อมทั้งหมด <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </PanelCard>
        </div>
      </div>

      <PanelCard className="p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <ActivityIcon className="w-4 h-4 text-[#475569]" /> กิจกรรมล่าสุด
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">ทุกความเคลื่อนไหวจากทุกทีมและทุกสายงาน</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('activity')}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline cursor-pointer shrink-0"
          >
            ดูกิจกรรมทั้งหมด <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
        {recentEvents.length === 0 ? (
          <p className="text-sm text-[#64748B] py-6 text-center">ยังไม่มีกิจกรรม</p>
        ) : (
          <ul className="divide-y divide-[#F1F5F9]">
            {recentEvents.map((e) => (
              <li key={e.id} className="py-3 flex items-start gap-3">
                <StatusBadge label={ACTIVITY_KIND_LABEL[e.kind]} tone={kindTone(e.kind)} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-[#0F172A] font-medium break-words">{e.title}</p>
                  <p className="text-xs text-[#64748B] mt-0.5 break-words">{e.detail}</p>
                </div>
                <span className="text-[11px] text-[#64748B] whitespace-nowrap flex items-center gap-1 shrink-0">
                  <Clock className="w-3 h-3" /> {e.time ? formatDateTime(new Date(e.time)) : '—'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  );
}

export function kindTone(kind: ActivityKind): 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet' {
  switch (kind) {
    case 'log':
      return 'blue';
    case 'alert':
      return 'amber';
    case 'machine':
      return 'green';
    case 'team':
      return 'violet';
    case 'user':
      return 'neutral';
    case 'invite':
      return 'blue';
    case 'member':
      return 'violet';
    default:
      return 'neutral';
  }
}

const KIND_OPTIONS: Array<'all' | ActivityKind> = ['all', 'log', 'alert', 'machine', 'team', 'member', 'invite', 'user'];

export function ActivityPanel({ data, teamFilter, teamName, search }: PanelProps) {
  const [kindFilter, setKindFilter] = useState<'all' | ActivityKind>('all');
  const q = search.trim().toLowerCase();

  const events = useMemo(() => {
    return buildActivityFeed(data, teamName)
      .filter((e) => (teamFilter === 'all' ? true : e.teamId === teamFilter))
      .filter((e) => (kindFilter === 'all' ? true : e.kind === kindFilter))
      .filter((e) => (!q ? true : `${e.title} ${e.detail} ${e.actor}`.toLowerCase().includes(q)));
  }, [data, teamName, teamFilter, kindFilter, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as 'all' | ActivityKind)}
          aria-label="กรองตามประเภทกิจกรรม"
          className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] cursor-pointer"
        >
          <option value="all">ทุกประเภทกิจกรรม</option>
          {KIND_OPTIONS.filter((k) => k !== 'all').map((k) => (
            <option key={k} value={k}>
              {ACTIVITY_KIND_LABEL[k as ActivityKind]}
            </option>
          ))}
        </select>
        <span className="text-xs text-[#64748B]">ทั้งหมด {events.length.toLocaleString('th-TH')} รายการ</span>
      </div>

      <TableShell>
        <Thead columns={['เวลา', 'ประเภท', 'รายละเอียด', 'ผู้ดำเนินการ / เจ้าของ', 'ทีม / สายงาน']} />
        <tbody>
          {events.length === 0 ? (
            <EmptyRow colSpan={5} />
          ) : (
            events.slice(0, 1000).map((e) => (
              <tr key={e.id} className="border-b border-[#F1F5F9] last:border-b-0 hover:bg-[#F8FAFC]">
                <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">
                  {e.time ? formatDateTime(new Date(e.time)) : '—'}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge label={ACTIVITY_KIND_LABEL[e.kind]} tone={kindTone(e.kind)} />
                </td>
                <td className="px-4 py-3">
                  <p className="text-[#0F172A] font-medium">{e.title}</p>
                  <p className="text-xs text-[#64748B] mt-0.5">{e.detail}</p>
                </td>
                <td className="px-4 py-3 text-xs text-[#475569] break-all">{e.actor || '—'}</td>
                <td className="px-4 py-3 text-xs text-[#475569]">{teamName(e.teamId)}</td>
              </tr>
            ))
          )}
        </tbody>
      </TableShell>
      {events.length > 1000 && (
        <p className="text-xs text-[#64748B]">แสดง 1,000 รายการล่าสุดจากทั้งหมด {events.length.toLocaleString('th-TH')} รายการ</p>
      )}
    </div>
  );
}
