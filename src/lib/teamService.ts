import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  limit,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { clampString, safeId } from './utils';
import type { Team, TeamInvitation, TeamMember, TeamRole } from '../types';

const TEAMS_COLLECTION = 'teams';
const MEMBERS_COLLECTION = 'team_members';
const INVITATIONS_COLLECTION = 'team_invitations';

function memberDocId(teamId: string, userId: string): string {
  return `${teamId}_${userId}`;
}

export function canEdit(role: TeamRole | null | undefined): boolean {
  return role === 'admin' || role === 'editor';
}

export function canManage(role: TeamRole | null | undefined): boolean {
  return role === 'admin';
}

export async function listMyTeams(userId: string): Promise<Team[]> {
  try {
    const memberSnap = await getDocs(
      query(collection(db, MEMBERS_COLLECTION), where('userId', '==', userId), where('status', '==', 'active'))
    );
    const teamIds = memberSnap.docs.map((d) => (d.data() as { teamId: string }).teamId);
    if (teamIds.length === 0) return [];
    const teams: Team[] = [];
    for (const tid of teamIds) {
      const snap = await getDoc(doc(db, TEAMS_COLLECTION, tid));
      if (snap.exists()) {
        teams.push({ id: snap.id, ...(snap.data() as Omit<Team, 'id'>) });
      }
    }
    return teams;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, TEAMS_COLLECTION);
  }
}

export async function getMyMembership(teamId: string, userId: string): Promise<TeamMember | null> {
  try {
    const snap = await getDoc(doc(db, MEMBERS_COLLECTION, memberDocId(teamId, userId)));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<TeamMember, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, MEMBERS_COLLECTION);
  }
}

export async function listMembers(teamId: string): Promise<TeamMember[]> {
  try {
    const snap = await getDocs(
      query(collection(db, MEMBERS_COLLECTION), where('teamId', '==', teamId), where('status', '==', 'active'))
    );
    const members = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeamMember, 'id'>) }));
    const inviteSnap = await getDocs(
      query(collection(db, INVITATIONS_COLLECTION), where('teamId', '==', teamId), where('status', '==', 'pending'))
    );
    const invites = inviteSnap.docs.map((d) => {
      const data = d.data() as { teamId: string; email: string; role: TeamRole; invitedBy: string; createdAt?: unknown };
      return {
        id: d.id,
        teamId: data.teamId,
        userId: '',
        email: data.email,
        role: data.role,
        status: 'invited' as const,
        invitedBy: data.invitedBy,
        createdAt: data.createdAt as TeamMember['createdAt'],
      };
    });
    return [...members, ...invites];
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, MEMBERS_COLLECTION);
  }
}

export async function createTeam(name: string, user: User): Promise<string> {
  const teamId = safeId('team');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, TEAMS_COLLECTION, teamId), {
      name: clampString(name, 80) || 'โรงงานใหม่',
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, MEMBERS_COLLECTION, memberDocId(teamId, user.uid)), {
      teamId,
      userId: user.uid,
      email: clampString(user.email || '', 150),
      role: 'admin',
      status: 'active',
      invitedBy: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return teamId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, TEAMS_COLLECTION);
  }
}

export async function ensureDefaultTeam(user: User): Promise<string> {
  try {
    const snap = await getDocs(
      query(collection(db, MEMBERS_COLLECTION), where('userId', '==', user.uid), where('status', '==', 'active'), limit(1))
    );
    if (!snap.empty) {
      return (snap.docs[0].data() as { teamId: string }).teamId;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, MEMBERS_COLLECTION);
  }
  const name = user.displayName ? `โรงงานของ ${user.displayName}` : 'โรงงานของฉัน';
  return createTeam(name, user);
}

export async function inviteMember(
  teamId: string,
  email: string,
  role: TeamRole,
  invitedBy: string
): Promise<string> {
  const normalizedEmail = clampString(email.toLowerCase(), 150);
  const inviteId = `${teamId}_${normalizedEmail}`;
  try {
    await setDoc(doc(db, INVITATIONS_COLLECTION, inviteId), {
      teamId,
      email: normalizedEmail,
      role,
      invitedBy,
      status: 'pending',
      createdAt: serverTimestamp(),
    });
    return inviteId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, INVITATIONS_COLLECTION);
  }
}

export async function listPendingInvites(email: string): Promise<TeamInvitation[]> {
  if (!email) return [];
  try {
    const snap = await getDocs(
      query(collection(db, INVITATIONS_COLLECTION), where('email', '==', email.toLowerCase()), where('status', '==', 'pending'))
    );
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TeamInvitation, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, INVITATIONS_COLLECTION);
  }
}

export async function acceptInvite(inviteId: string, user: User): Promise<string> {
  try {
    const inviteRef = doc(db, INVITATIONS_COLLECTION, inviteId);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) throw new Error('ไม่พบคำเชิญ');
    const data = inviteSnap.data() as { teamId: string; email: string; role: TeamRole };
    if (data.email !== (user.email || '').toLowerCase()) {
      throw new Error('อีเมลไม่ตรงกับคำเชิญ');
    }
    const batch = writeBatch(db);
    batch.set(doc(db, MEMBERS_COLLECTION, memberDocId(data.teamId, user.uid)), {
      teamId: data.teamId,
      userId: user.uid,
      email: clampString(user.email || '', 150),
      role: data.role,
      status: 'active',
      invitedBy: (inviteSnap.data() as { invitedBy: string }).invitedBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(inviteRef, { status: 'accepted' });
    await batch.commit();
    return data.teamId;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, INVITATIONS_COLLECTION);
  }
}

export async function declineInvite(inviteId: string): Promise<void> {
  try {
    await updateDoc(doc(db, INVITATIONS_COLLECTION, inviteId), { status: 'declined' });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, INVITATIONS_COLLECTION);
  }
}

export async function updateMemberRole(memberId: string, role: TeamRole): Promise<void> {
  try {
    await updateDoc(doc(db, MEMBERS_COLLECTION, memberId), { role, updatedAt: serverTimestamp() });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, MEMBERS_COLLECTION);
  }
}

export async function removeMember(memberId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, MEMBERS_COLLECTION, memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, MEMBERS_COLLECTION);
  }
}

export async function removePendingInvite(inviteId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, INVITATIONS_COLLECTION, inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, INVITATIONS_COLLECTION);
  }
}

export async function migrateUserDataToTeam(userId: string, teamId: string): Promise<void> {
  try {
    for (const col of ['machines', 'machine_logs', 'maintenance_alerts']) {
      const snap = await getDocs(
        query(collection(db, col), where('ownerId', '==', userId))
      );
      const batch = writeBatch(db);
      let count = 0;
      snap.forEach((d) => {
        const data = d.data() as { teamId?: string };
        if (!data.teamId) {
          batch.update(d.ref, { teamId });
          count++;
        }
      });
      if (count > 0) await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'migration');
  }
}

export async function renameTeam(teamId: string, name: string): Promise<void> {
  try {
    await updateDoc(doc(db, TEAMS_COLLECTION, teamId), {
      name: clampString(name, 80) || 'โรงงาน',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, TEAMS_COLLECTION);
  }
}
