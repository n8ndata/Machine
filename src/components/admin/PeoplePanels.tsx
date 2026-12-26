import { useMemo, useState } from 'react';
import { Pencil, ShieldCheck, ShieldOff, Trash2, Users } from 'lucide-react';
import {
  DetailActions,
  DetailDrawer,
  DetailRow,
  DetailSection,
  EmptyRow,
  INVITE_STATUS_LABEL,
  MEMBER_STATUS_LABEL,
  ROLE_LABEL,
  RoleBadge,
  StatusBadge,
  TableShell,
  Thead,
  buildTeamNameMap,
  formatDateTime,
  tsMillis,
  type PanelProps,
} from './shared';
import type { UserProfile } from '../../lib/adminService';
import type { TeamInvitation, TeamMember } from '../../types';

interface TeamsPanelProps extends PanelProps {
  onOpenTeam?: (teamId: string) => void;
}

export function TeamsPanel({ data, teamFilter, teamName, search, actions }: TeamsPanelProps) {
  const q = search.trim().toLowerCase();
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);

  const membersByTeam = useMemo(() => {
    const map = new Map<string, TeamMember[]>();
    data.members.forEach((m) => {
      const arr = map.get(m.teamId) || [];
      arr.push(m);
      map.set(m.teamId, arr);
    });
    return map;
  }, [data.members]);

  const invitesByTeam = useMemo(() => {
    const map = new Map<string, TeamInvitation[]>();
    data.invitations.forEach((i) => {
      const arr = map.get(i.teamId) || [];
      arr.push(i);
      map.set(i.teamId, arr);
    });
    return map;
  }, [data.invitations]);

  const userEmailMap = useMemo(() => {
    const map = new Map<string, string>();
    data.users.forEach((u) => map.set(u.uid || u.id, u.email || ''));
    return map;
  }, [data.users]);

  const filteredTeams = useMemo(() => {
    return data.teams
      .filter((t) => (teamFilter === 'all' ? true : t.id === teamFilter))
      .filter((t) => {
        if (!q) return true;
        const members = membersByTeam.get(t.id) || [];
        const text = `${t.name} ${t.id} ${t.ownerId} ${userEmailMap.get(t.ownerId) || ''} ${members
          .map((m) => `${m.email} ${m.role}`)
          .join(' ')}`;
        return text.toLowerCase().includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'th'));
  }, [data.teams, teamFilter, q, membersByTeam, userEmailMap]);

  const selectedTeam = selectedTeamId ? data.teams.find((t) => t.id === selectedTeamId) || null : null;
  const selectedMembers = selectedTeam ? membersByTeam.get(selectedTeam.id) || [] : [];
  const selectedInvites = selectedTeam ? invitesByTeam.get(selectedTeam.id) || [] : [];
  const selectedTeamMachines = selectedTeam
    ? data.machines.filter((m) => m.teamId === selectedTeam.id)
    : [];
  const selectedTeamLogs = selectedTeam
    ? data.logs.filter((l) => l.teamId === selectedTeam.id)
    : [];
  const selectedTeamAlerts = selectedTeam
    ? data.alerts.filter((a) => a.teamId === selectedTeam.id)
    : [];

  const filteredInvites = useMemo(() => {
    return data.invitations
      .filter((i) => (teamFilter === 'all' ? true : i.teamId === teamFilter))
      .filter((i) => {
        if (!q) return true;
        return `${i.email} ${i.role} ${i.status} ${teamName(i.teamId)}`.toLowerCase().includes(q);
      })
      .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  }, [data.invitations, teamFilter, q, teamName]);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-sm font-semibold text-[#0F172A] mb-3">ทีม / สายงานทั้งหมด ({filteredTeams.length})</h2>
        <TableShell>
          <Thead columns={['ทีม / สายงาน', 'เจ้าของทีม', 'สมาชิก', 'เครื่องจักร', 'บันทึก', 'แจ้งซ่อม', 'สร้างเมื่อ', '']} />
          <tbody>
            {filteredTeams.length === 0 ? (
              <EmptyRow colSpan={8} />
            ) : (
              filteredTeams.map((t) => {
                const members = membersByTeam.get(t.id) || [];
                const machines = data.machines.filter((m) => m.teamId === t.id).length;
                const logs = data.logs.filter((l) => l.teamId === t.id).length;
                const alerts = data.alerts.filter((a) => a.teamId === t.id).length;
                const ownerEmail = userEmailMap.get(t.ownerId) || '—';
                return (
                  <tr
                    key={t.id}
                    onClick={() => setSelectedTeamId(t.id)}
                    className="border-b border-[#F1F5F9] last:border-b-0 hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#0F172A]">{t.name}</p>
                      <p className="text-[11px] text-[#64748B] font-mono">{t.id}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-[#0F172A] text-xs">{ownerEmail}</p>
                      <p className="text-[11px] text-[#64748B] font-mono">{t.ownerId}</p>
                    </td>
                    <td className="px-4 py-3 tabular-nums">{members.length}</td>
                    <td className="px-4 py-3 tabular-nums">{machines}</td>
                    <td className="px-4 py-3 tabular-nums">{logs}</td>
                    <td className="px-4 py-3 tabular-nums">{alerts}</td>
                    <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">{formatDateTime(t.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className="text-xs font-medium text-[#1D4ED8] whitespace-nowrap">ดูรายละเอียด →</span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </TableShell>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-[#0F172A] mb-3">คำเชิญสมาชิกทั้งหมด ({filteredInvites.length})</h2>
        <TableShell>
          <Thead columns={['อีเมลผู้ถูกเชิญ', 'ทีม / สายงาน', 'บทบาท', 'สถานะ', 'ผู้เชิญ (uid)', 'วันที่เชิญ', 'จัดการ']} />
          <tbody>
            {filteredInvites.length === 0 ? (
              <EmptyRow colSpan={7} text="ไม่มีคำเชิญ" />
            ) : (
              filteredInvites.map((i) => (
                <tr key={i.id} className="border-b border-[#F1F5F9] last:border-b-0 hover:bg-[#F8FAFC]">
                  <td className="px-4 py-3 text-[#0F172A] break-all">{i.email}</td>
                  <td className="px-4 py-3 text-xs text-[#475569]">{teamName(i.teamId)}</td>
                  <td className="px-4 py-3"><RoleBadge role={i.role} /></td>
                  <td className="px-4 py-3">
                    <StatusBadge
                      label={INVITE_STATUS_LABEL[i.status] || i.status}
                      tone={i.status === 'accepted' ? 'green' : i.status === 'declined' ? 'neutral' : 'amber'}
                    />
                  </td>
                  <td className="px-4 py-3 text-[11px] font-mono text-[#64748B] break-all">{i.invitedBy}</td>
                  <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">{formatDateTime(i.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => actions.onEditInvitation(i)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0F172A] border border-[#E2E8F0] hover:bg-[#F1F5F9] rounded cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" /> แก้ไข
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.onDeleteInvitation(i)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> ลบ
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </TableShell>
      </div>

      <DetailDrawer
        open={!!selectedTeam}
        title={selectedTeam ? selectedTeam.name : ''}
        subtitle={selectedTeam ? `Team ID: ${selectedTeam.id}` : undefined}
        onClose={() => setSelectedTeamId(null)}
      >
        {selectedTeam && (
          <>
            <DetailActions
              onEdit={() => actions.onEditTeam(selectedTeam)}
              onDelete={() => actions.onDeleteTeam(selectedTeam)}
              editLabel="แก้ไขชื่อทีม"
              deleteLabel="ลบทีมและข้อมูลทั้งหมดในทีม"
              deleteHint={`ลบทีมนี้พร้อมสมาชิก ${selectedMembers.length} คน, คำเชิญ ${selectedInvites.length} รายการ, เครื่องจักร ${selectedTeamMachines.length} เครื่อง, บันทึก ${selectedTeamLogs.length} รายการ และใบแจ้งซ่อม ${selectedTeamAlerts.length} ใบ`}
            />

            <DetailSection title="ข้อมูลทีม">
              <DetailRow label="ชื่อทีม">{selectedTeam.name}</DetailRow>
              <DetailRow label="Team ID"><span className="font-mono text-xs">{selectedTeam.id}</span></DetailRow>
              <DetailRow label="เจ้าของทีม (uid)"><span className="font-mono text-xs">{selectedTeam.ownerId}</span></DetailRow>
              <DetailRow label="อีเมลเจ้าของทีม">{userEmailMap.get(selectedTeam.ownerId) || '—'}</DetailRow>
              <DetailRow label="สร้างเมื่อ">{formatDateTime(selectedTeam.createdAt)}</DetailRow>
              <DetailRow label="อัปเดตล่าสุด">{formatDateTime(selectedTeam.updatedAt)}</DetailRow>
              <DetailRow label="เครื่องจักร">{data.machines.filter((m) => m.teamId === selectedTeam.id).length} เครื่อง</DetailRow>
              <DetailRow label="บันทึกการทำงาน">{data.logs.filter((l) => l.teamId === selectedTeam.id).length} รายการ</DetailRow>
              <DetailRow label="ใบแจ้งซ่อม">{data.alerts.filter((a) => a.teamId === selectedTeam.id).length} ใบ</DetailRow>
            </DetailSection>

            <DetailSection title={`สมาชิกในทีม (${selectedMembers.length})`}>
              {selectedMembers.length === 0 ? (
                <p className="text-xs text-[#64748B]">ไม่มีสมาชิก</p>
              ) : (
                <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#F1F5F9]">
                  {selectedMembers.map((m) => (
                    <div key={m.id} className="px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-[#0F172A] break-all">{m.email || '—'}</p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <RoleBadge role={m.role} />
                          <StatusBadge
                            label={MEMBER_STATUS_LABEL[m.status] || m.status}
                            tone={m.status === 'active' ? 'green' : 'amber'}
                          />
                        </div>
                      </div>
                      <p className="text-[11px] text-[#64748B] font-mono mt-1 break-all">uid: {m.userId}</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        เข้าร่วม {formatDateTime(m.createdAt)}
                        {m.invitedBy ? ` • ผู้เชิญ ${m.invitedBy}` : ''}
                      </p>
                      <div className="flex items-center gap-1.5 mt-2">
                        <button
                          type="button"
                          onClick={() => actions.onEditMember(m)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0F172A] border border-[#E2E8F0] hover:bg-[#F1F5F9] rounded cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> แก้ไขบทบาท/สถานะ
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.onDeleteMember(m)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> ลบสมาชิก
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </DetailSection>

            <DetailSection title={`คำเชิญของทีม (${selectedInvites.length})`}>
              {selectedInvites.length === 0 ? (
                <p className="text-xs text-[#64748B]">ไม่มีคำเชิญ</p>
              ) : (
                <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#F1F5F9]">
                  {selectedInvites.map((i) => (
                    <div key={i.id} className="px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm text-[#0F172A] break-all">{i.email}</p>
                          <p className="text-[11px] text-[#64748B]">{formatDateTime(i.createdAt)}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <RoleBadge role={i.role} />
                          <StatusBadge
                            label={INVITE_STATUS_LABEL[i.status] || i.status}
                            tone={i.status === 'accepted' ? 'green' : i.status === 'declined' ? 'neutral' : 'amber'}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 mt-2">
                        <button
                          type="button"
                          onClick={() => actions.onEditInvitation(i)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0F172A] border border-[#E2E8F0] hover:bg-[#F1F5F9] rounded cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> แก้ไขคำเชิญ
                        </button>
                        <button
                          type="button"
                          onClick={() => actions.onDeleteInvitation(i)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> ลบคำเชิญ
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </DetailSection>
          </>
        )}
      </DetailDrawer>
    </div>
  );
}

interface UsersPanelProps extends PanelProps {
  currentUid: string;
  onRequestToggleSuperAdmin: (profile: UserProfile, grant: boolean) => void;
}

export function UsersPanel({ data, teamFilter, teamName, search, currentUid, actions, onRequestToggleSuperAdmin }: UsersPanelProps) {
  const q = search.trim().toLowerCase();
  const [selectedUid, setSelectedUid] = useState<string | null>(null);

  const superAdminIds = useMemo(() => new Set(data.superAdmins.map((s) => s.id)), [data.superAdmins]);

  const membershipsByUser = useMemo(() => {
    const map = new Map<string, TeamMember[]>();
    data.members.forEach((m) => {
      const arr = map.get(m.userId) || [];
      arr.push(m);
      map.set(m.userId, arr);
    });
    return map;
  }, [data.members]);

  const membersByEmail = useMemo(() => {
    const map = new Map<string, TeamMember[]>();
    data.members.forEach((m) => {
      const key = (m.email || '').toLowerCase();
      if (!key) return;
      const arr = map.get(key) || [];
      arr.push(m);
      map.set(key, arr);
    });
    return map;
  }, [data.members]);

  const filteredUsers = useMemo(() => {
    return data.users
      .filter((u) => {
        const uid = u.uid || u.id;
        const memberships = [...(membershipsByUser.get(uid) || []), ...(membersByEmail.get((u.email || '').toLowerCase()) || [])];
        if (teamFilter !== 'all') {
          const ownsTeam = data.teams.some((t) => t.id === teamFilter && t.ownerId === uid);
          const inTeam = memberships.some((m) => m.teamId === teamFilter);
          if (!ownsTeam && !inTeam) return false;
        }
        if (!q) return true;
        return `${u.displayName} ${u.email} ${uid}`.toLowerCase().includes(q);
      })
      .sort((a, b) => (a.email || '').localeCompare(b.email || ''));
  }, [data.users, data.teams, membershipsByUser, membersByEmail, teamFilter, q]);

  const selectedUser = selectedUid ? data.users.find((u) => (u.uid || u.id) === selectedUid) || null : null;
  const selectedUidValue = selectedUser ? selectedUser.uid || selectedUser.id : '';
  const selectedMemberships = selectedUser
    ? [
        ...(membershipsByUser.get(selectedUidValue) || []),
        ...(membersByEmail.get((selectedUser.email || '').toLowerCase()) || []),
      ].filter((m, idx, arr) => arr.findIndex((x) => x.id === m.id) === idx)
    : [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs text-[#64748B]">
        <Users className="w-4 h-4" />
        ผู้ใช้งานทั้งหมด {filteredUsers.length} บัญชี • ผู้ดูแลระบบสูงสุด {data.superAdmins.length} คน
      </div>
      <TableShell>
        <Thead columns={['ผู้ใช้งาน', 'อีเมล', 'UID', 'ทีม / บทบาท', 'สิทธิ์ผู้ดูแลระบบ', 'สร้างเมื่อ', '']} />
        <tbody>
          {filteredUsers.length === 0 ? (
            <EmptyRow colSpan={7} />
          ) : (
            filteredUsers.map((u) => {
              const uid = u.uid || u.id;
              const isSuper = superAdminIds.has(uid);
              const memberships = [
                ...(membershipsByUser.get(uid) || []),
                ...(membersByEmail.get((u.email || '').toLowerCase()) || []),
              ].filter((m, idx, arr) => arr.findIndex((x) => x.id === m.id) === idx);
              const ownedTeams = data.teams.filter((t) => t.ownerId === uid);
              return (
                <tr
                  key={u.id}
                  onClick={() => setSelectedUid(uid)}
                  className="border-b border-[#F1F5F9] last:border-b-0 hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#0F172A]">{u.displayName || '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569] break-all">{u.email || '—'}</td>
                  <td className="px-4 py-3 text-[11px] font-mono text-[#64748B] break-all max-w-[160px]">{uid}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {ownedTeams.length === 0 && memberships.length === 0 && <span className="text-xs text-[#64748B]">—</span>}
                      {ownedTeams.map((t) => (
                        <StatusBadge key={`own_${t.id}`} label={`เจ้าของ: ${t.name}`} tone="violet" />
                      ))}
                      {memberships
                        .filter((m) => !ownedTeams.some((t) => t.id === m.teamId))
                        .map((m) => (
                          <StatusBadge key={m.id} label={`${teamName(m.teamId)} (${ROLE_LABEL[m.role] || m.role})`} tone="neutral" />
                        ))}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {isSuper ? <StatusBadge label="Super Admin" tone="green" /> : <StatusBadge label="ผู้ใช้ทั่วไป" tone="neutral" />}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">{formatDateTime(u.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <span className="text-xs font-medium text-[#1D4ED8] whitespace-nowrap">ดูรายละเอียด →</span>
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </TableShell>

      <DetailDrawer
        open={!!selectedUser}
        title={selectedUser ? selectedUser.displayName || selectedUser.email || 'ผู้ใช้งาน' : ''}
        subtitle={selectedUser ? selectedUser.email || undefined : undefined}
        onClose={() => setSelectedUid(null)}
      >
        {selectedUser && (
          <>
            <DetailActions
              onEdit={() => actions.onEditUser(selectedUser)}
              onDelete={() => actions.onDeleteUser(selectedUser)}
              editLabel="แก้ไขโปรไฟล์"
              deleteLabel="ลบโปรไฟล์ผู้ใช้"
              deleteDisabled={selectedUidValue === currentUid}
              deleteHint={
                selectedUidValue === currentUid
                  ? 'ไม่สามารถลบโปรไฟล์ของผู้ดูแลระบบที่กำลังใช้งานอยู่ได้'
                  : 'ลบเฉพาะเอกสารโปรไฟล์ใน Firestore (บัญชีล็อกอิน Firebase Authentication ต้องลบผ่าน Firebase Console) หากผู้ใช้เข้าสู่ระบบอีกครั้งระบบจะสร้างโปรไฟล์ใหม่ให้'
              }
            />

            <DetailSection title="ข้อมูลบัญชี">
              <DetailRow label="ชื่อที่แสดง">{selectedUser.displayName || '—'}</DetailRow>
              <DetailRow label="อีเมล">{selectedUser.email || '—'}</DetailRow>
              <DetailRow label="UID"><span className="font-mono text-xs">{selectedUidValue}</span></DetailRow>
              <DetailRow label="Document ID"><span className="font-mono text-xs">{selectedUser.id}</span></DetailRow>
              <DetailRow label="สร้างเมื่อ">{formatDateTime(selectedUser.createdAt)}</DetailRow>
              <DetailRow label="อัปเดตล่าสุด">{formatDateTime(selectedUser.updatedAt)}</DetailRow>
              <DetailRow label="สิทธิ์ผู้ดูแลระบบ">
                {superAdminIds.has(selectedUidValue) ? (
                  <StatusBadge label="Super Admin" tone="green" />
                ) : (
                  <StatusBadge label="ผู้ใช้ทั่วไป" tone="neutral" />
                )}
              </DetailRow>
            </DetailSection>

            <DetailSection title={`ทีมและการเป็นสมาชิก (${selectedMemberships.length})`}>
              {selectedMemberships.length === 0 && data.teams.filter((t) => t.ownerId === selectedUidValue).length === 0 ? (
                <p className="text-xs text-[#64748B]">ยังไม่ได้อยู่ในทีมใด</p>
              ) : (
                <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#F1F5F9]">
                  {data.teams
                    .filter((t) => t.ownerId === selectedUidValue)
                    .map((t) => (
                      <div key={`own_${t.id}`} className="px-3 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm text-[#0F172A] break-words">{t.name}</p>
                          <p className="text-[11px] text-[#64748B] font-mono break-all">{t.id}</p>
                        </div>
                        <StatusBadge label="เจ้าของทีม" tone="violet" />
                      </div>
                    ))}
                  {selectedMemberships.map((m) => (
                    <div key={m.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm text-[#0F172A] break-words">{teamName(m.teamId)}</p>
                        <p className="text-[11px] text-[#64748B] font-mono break-all">{m.teamId}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <RoleBadge role={m.role} />
                        <StatusBadge label={MEMBER_STATUS_LABEL[m.status] || m.status} tone={m.status === 'active' ? 'green' : 'amber'} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </DetailSection>

            <DetailSection title="จัดการสิทธิ์ผู้ดูแลระบบ">
              {superAdminIds.has(selectedUidValue) ? (
                selectedUidValue === currentUid ? (
                  <p className="text-xs text-[#64748B]">คุณคือผู้ดูแลระบบสูงสุดที่กำลังใช้งานอยู่ ไม่สามารถยกเลิกสิทธิ์ของตัวเองได้</p>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRequestToggleSuperAdmin(selectedUser, false)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#B91C1C] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-md cursor-pointer"
                  >
                    <ShieldOff className="w-4 h-4" /> ยกเลิกสิทธิ์ Super Admin
                  </button>
                )
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onRequestToggleSuperAdmin(selectedUser, true)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-md cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" /> แต่งตั้งเป็น Super Admin
                  </button>
                  <p className="text-[11px] text-[#64748B] mt-2 leading-relaxed">
                    ผู้ดูแลระบบสูงสุดสามารถดู แก้ไข และลบข้อมูลทุกทีม ทุกสายงาน และทุกการใช้งานในระบบหลังบ้าน รวมถึงจัดการสิทธิ์ผู้ดูแลระบบคนอื่นได้
                  </p>
                </>
              )}
            </DetailSection>
          </>
        )}
      </DetailDrawer>
    </div>
  );
}

export function useTeamNameResolver(teams: PanelProps['data']['teams']) {
  return useMemo(() => buildTeamNameMap(teams), [teams]);
}
