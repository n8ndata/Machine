import { useEffect, useState } from 'react';
import { X, UserPlus, Trash2, ShieldCheck, Eye, Pencil } from 'lucide-react';
import * as teamService from '../lib/teamService';
import type { Team, TeamMember, TeamRole } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  teams: Team[];
  currentTeamId: string | null;
  myRole: TeamRole | null;
  userId: string;
  userEmail: string;
  onSwitchTeam: (id: string) => void;
  onTeamsChanged: (teams: Team[]) => void;
  pendingInvites: { id: string; teamId: string; email: string; role: TeamRole }[];
  onInviteAccepted: (teamId: string, inviteId: string) => void;
}

export function TeamManagerModal({
  open,
  onClose,
  teams,
  currentTeamId,
  myRole,
  userId,
  userEmail,
  onSwitchTeam,
  onTeamsChanged,
  pendingInvites,
  onInviteAccepted,
}: Props) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamRole>('editor');
  const [newTeamName, setNewTeamName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isAdmin = myRole === 'admin';
  const currentTeam = teams.find((t) => t.id === currentTeamId) || null;

  const loadMembers = async () => {
    if (!currentTeamId) return;
    setMembersLoading(true);
    try {
      const list = await teamService.listMembers(currentTeamId);
      setMembers(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'โหลดสมาชิกไม่สำเร็จ');
    } finally {
      setMembersLoading(false);
    }
  };

  useEffect(() => {
    if (open && currentTeamId) {
      void loadMembers();
    }
  }, [open, currentTeamId]);

  if (!open) return null;

  const handleCreateTeam = async () => {
    if (!newTeamName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const user = { uid: userId, displayName: '', email: userEmail, emailVerified: true } as never;
      const id = await teamService.createTeam(newTeamName.trim(), user as never);
      const list = await teamService.listMyTeams(userId);
      onTeamsChanged(list);
      onSwitchTeam(id);
      setNewTeamName('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'สร้างทีมไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleInvite = async () => {
    if (!currentTeamId || !inviteEmail.trim() || !isAdmin) return;
    setBusy(true);
    setError(null);
    try {
      await teamService.inviteMember(currentTeamId, inviteEmail.trim(), inviteRole, userId);
      setInviteEmail('');
      await loadMembers();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เชิญสมาชิกไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleRoleChange = async (memberId: string, role: TeamRole) => {
    if (!isAdmin) return;
    setBusy(true);
    setError(null);
    try {
      await teamService.updateMemberRole(memberId, role);
      await loadMembers();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'เปลี่ยนบทบาทไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (member: TeamMember) => {
    if (!isAdmin) return;
    if (member.status === 'invited') {
      setBusy(true);
      try {
        await teamService.removePendingInvite(member.id);
        await loadMembers();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'ลบคำเชิญไม่สำเร็จ');
      } finally {
        setBusy(false);
      }
      return;
    }
    if (member.userId === userId) {
      setError('ไม่สามารถลบตัวเองออกได้');
      return;
    }
    setBusy(true);
    try {
      await teamService.removeMember(member.id);
      await loadMembers();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ลบสมาชิกไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async (inviteId: string) => {
    setBusy(true);
    setError(null);
    try {
      const user = { uid: userId, displayName: '', email: userEmail, emailVerified: true } as never;
      const tid = await teamService.acceptInvite(inviteId, user as never);
      onInviteAccepted(tid, inviteId);
      const list = await teamService.listMyTeams(userId);
      onTeamsChanged(list);
      if (tid) onSwitchTeam(tid);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ยอมรับคำเชิญไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleDeclineInvite = async (inviteId: string) => {
    setBusy(true);
    try {
      await teamService.declineInvite(inviteId);
      onInviteAccepted('', inviteId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ปฏิเสธคำเชิญไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#0F172A]/40" onClick={onClose} aria-hidden="true" />
      <div className="relative bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
          <h2 className="text-base font-semibold text-[#0F172A]">จัดการทีม</h2>
          <button type="button" onClick={onClose} className="p-1.5 text-[#475569] hover:text-[#0F172A] rounded-md">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {error && (
            <div className="text-xs text-[#B91C1C] bg-[#FEE2E2] border border-[#FECACA] rounded-md px-3 py-2">
              {error}
            </div>
          )}

          {pendingInvites.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-2">คำเชิญที่รอการตอบรับ</h3>
              <div className="space-y-2">
                {pendingInvites.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between gap-3 px-3 py-2 border border-[#E2E8F0] rounded-md">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#0F172A] truncate">{inv.email}</p>
                      <p className="text-[10px] text-[#64748B]">บทบาท: {inv.role}</p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleAcceptInvite(inv.id)}
                        className="px-3 py-1.5 text-xs font-medium bg-[#0F172A] text-white rounded-md disabled:opacity-50"
                      >
                        ยอมรับ
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeclineInvite(inv.id)}
                        className="px-3 py-1.5 text-xs font-medium border border-[#E2E8F0] rounded-md disabled:opacity-50"
                      >
                        ปฏิเสธ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <h3 className="text-sm font-semibold text-[#0F172A] mb-2">สร้างทีมใหม่</h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                placeholder="ชื่อทีม / โรงงาน"
                className="flex-1 text-sm px-3 py-2 border border-[#E2E8F0] rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F172A]/20"
              />
              <button
                type="button"
                disabled={busy || !newTeamName.trim()}
                onClick={handleCreateTeam}
                className="px-4 py-2 text-sm font-medium bg-[#0F172A] text-white rounded-md disabled:opacity-50"
              >
                สร้าง
              </button>
            </div>
          </section>

          {teams.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-[#0F172A] mb-2">เลือกทีมที่ใช้งาน</h3>
              <select
                value={currentTeamId || ''}
                onChange={(e) => onSwitchTeam(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-[#E2E8F0] rounded-md"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </section>
          )}

          {currentTeam && (
            <section>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  สมาชิก: {currentTeam.name}
                </h3>
                <span className="text-[10px] text-[#64748B]">
                  บทบาทของคุณ: {myRole === 'admin' ? 'ผู้ดูแล' : myRole === 'editor' ? 'ผู้แก้ไข' : 'ผู้ดู'}
                </span>
              </div>

              {isAdmin && (
                <div className="flex gap-2 mb-3">
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="อีเมลผู้ที่ต้องการเชิญ"
                    className="flex-1 text-sm px-3 py-2 border border-[#E2E8F0] rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F172A]/20"
                  />
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as TeamRole)}
                    className="text-sm px-2 py-2 border border-[#E2E8F0] rounded-md"
                  >
                    <option value="admin">ผู้ดูแล</option>
                    <option value="editor">ผู้แก้ไข</option>
                    <option value="viewer">ผู้ดู</option>
                  </select>
                  <button
                    type="button"
                    disabled={busy || !inviteEmail.trim()}
                    onClick={handleInvite}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium bg-[#0F172A] text-white rounded-md disabled:opacity-50"
                  >
                    <UserPlus className="w-4 h-4" />
                    เชิญ
                  </button>
                </div>
              )}

              {membersLoading ? (
                <p className="text-xs text-[#64748B]">กำลังโหลดสมาชิก...</p>
              ) : (
                <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#E2E8F0]">
                  {members.length === 0 && (
                    <p className="text-xs text-[#64748B] px-3 py-3">ยังไม่มีสมาชิก</p>
                  )}
                  {members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-[#0F172A] truncate">{m.email || m.userId || 'ผู้ใช้'}</p>
                        <p className="text-[10px] text-[#64748B]">
                          {m.status === 'invited' ? 'รอการตอบรับ' : m.role === 'admin' ? 'ผู้ดูแล' : m.role === 'editor' ? 'ผู้แก้ไข' : 'ผู้ดู'}
                        </p>
                      </div>
                      {isAdmin && m.status === 'active' && m.userId !== userId && (
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={m.role}
                            onChange={(e) => handleRoleChange(m.id, e.target.value as TeamRole)}
                            className="text-xs px-2 py-1 border border-[#E2E8F0] rounded-md"
                          >
                            <option value="admin">ผู้ดูแล</option>
                            <option value="editor">ผู้แก้ไข</option>
                            <option value="viewer">ผู้ดู</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRemove(m)}
                            className="p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2] rounded-md"
                            aria-label="ลบสมาชิก"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                      {isAdmin && m.status === 'invited' && (
                        <button
                          type="button"
                          onClick={() => handleRemove(m)}
                          className="p-1.5 text-[#B91C1C] hover:bg-[#FEE2E2] rounded-md"
                          aria-label="ยกเลิกคำเชิญ"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
