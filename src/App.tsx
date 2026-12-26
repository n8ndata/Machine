import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Menu, Plus, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import {
  auth,
  db,
  describeFirestoreError,
  logFirestoreError,
  OperationType,
  signInWithAdminCredentials,
  signInWithFirebasePopup,
  signInWithGoogle,
  testConnection,
} from './firebase';
import * as cloudService from './lib/firestoreService';
import * as teamService from './lib/teamService';
import * as demoService from './lib/demoStore';
import { checkIsSuperAdmin } from './lib/adminService';
import { seedSampleFactoryData } from './lib/seedData';
import { isAlertOverdue } from './lib/utils';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar } from './components/Sidebar';
import { AdminView } from './components/AdminView';
import { TeamManagerModal } from './components/TeamManagerModal';
import { DashboardView } from './components/DashboardView';
import { MachinesView } from './components/MachinesView';
import { LogsView } from './components/LogsView';
import { AlertsView } from './components/AlertsView';
import {
  AlertCreateModal,
  AlertUpdateModal,
  ConfirmModal,
  LogModal,
  MachineModal,
} from './components/Modals';
import type {
  AlertFormInput,
  AlertStatus,
  AppView,
  LogFormInput,
  Machine,
  MachineFormInput,
  MachineLog,
  MaintenanceAlert,
  Team,
  TeamMember,
  TeamRole,
} from './types';

interface ToastMessage {
  id: number;
  kind: 'success' | 'warning';
  text: string;
}

const VIEW_TITLES: Record<AppView, { section: string; description: string }> = {
  dashboard: {
    section: 'แดชบอร์ดภาพรวม',
    description: 'สรุปสถานะเครื่องจักร ประสิทธิภาพการทำงาน และการแจ้งเตือนซ่อมบำรุง',
  },
  machines: {
    section: 'ทะเบียนเครื่องจักร',
    description: 'จัดการข้อมูลเครื่องจักร เกณฑ์ PM และติดตามชั่วโมงสะสม',
  },
  logs: {
    section: 'บันทึกการทำงาน',
    description: 'ประวัติการเดินเครื่องประจำกะ ยอดผลิต และค่าตรวจวัดอุณหภูมิ/ความสั่น',
  },
  alerts: {
    section: 'แจ้งเตือนซ่อมบำรุง',
    description: 'ติดตามใบแจ้งซ่อม กำหนดการ PM และสถานะการแก้ไข',
  },
  machinesShift: {
    section: 'เครื่องจักร (กะ)',
    description: 'ดึงรายชื่อเครื่องจักรจาก Google Sheet และแสดงกะเช้า/กะดึก',
  },
  admin: {
    section: 'ระบบหลังบ้าน (Super Admin)',
    description: 'ดูรายละเอียด แก้ไข และลบข้อมูลทั้งหมดของทุกทีม ทุกสายงาน และทุกการใช้งานในระบบ',
  },
};

const DEMO_USER = {
  uid: 'demo-user',
  displayName: 'ช่างประจำกะ (โหมดสาธิต)',
  email: 'demo@machlog.local',
  emailVerified: true,
  photoURL: null,
} as unknown as User;

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [adminSigningIn, setAdminSigningIn] = useState(false);
  const [demoMode, setDemoMode] = useState<boolean>(() => demoService.isDemoModeEnabled());
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const service = demoMode ? demoService : cloudService;

  const [teams, setTeams] = useState<Team[]>([]);
  const [currentTeamId, setCurrentTeamId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('machlog_current_team') || null;
    } catch {
      return null;
    }
  });
  const [myRole, setMyRole] = useState<TeamRole | null>(null);
  const [pendingInvites, setPendingInvites] = useState<
    { id: string; teamId: string; email: string; role: TeamRole }[]
  >([]);
  const [teamManagerOpen, setTeamManagerOpen] = useState(false);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [machines, setMachines] = useState<Machine[]>([]);
  const [logs, setLogs] = useState<MachineLog[]>([]);
  const [sheetMachineNames, setSheetMachineNames] = useState<string[]>([]);
  const [importingFromSheet, setImportingFromSheet] = useState(false);
  const [alerts, setAlerts] = useState<MaintenanceAlert[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Modals
  const [machineModalState, setMachineModalState] = useState<{ open: boolean; editing: Machine | null }>({
    open: false,
    editing: null,
  });
  const [logModalState, setLogModalState] = useState<{ open: boolean; machineId?: string }>({
    open: false,
  });
  const [alertCreateOpen, setAlertCreateOpen] = useState(false);
  const [alertUpdateTarget, setAlertUpdateTarget] = useState<MaintenanceAlert | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const autoImportedRef = useRef(false);

  const pushToast = useCallback((kind: 'success' | 'warning', text: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  // Boot connection check
  useEffect(() => {
    testConnection();
  }, []);

  // Load machine names from Google Sheet (used for suggestions and import)
  useEffect(() => {
    let cancelled = false;
    import('./lib/gsheets').then(({ getMachineNames }) => {
      getMachineNames()
        .then((names) => {
          if (!cancelled) setSheetMachineNames(names);
        })
        .catch((err) => {
          console.warn('Failed to load machine names from sheet:', err);
        });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        setAuthError(null);
        cloudService.ensureUserProfile(currentUser).catch((err) => {
          console.error('Failed to sync user profile:', err);
        });
        checkIsSuperAdmin(currentUser.uid)
          .then((ok) => {
            if (auth.currentUser?.uid === currentUser.uid) setIsSuperAdmin(ok);
          })
          .catch(() => {
            if (auth.currentUser?.uid === currentUser.uid) setIsSuperAdmin(false);
          });
        if (!demoService.isDemoModeEnabled()) {
          teamService
            .ensureDefaultTeam(currentUser)
            .then(async (tid) => {
              const list = await teamService.listMyTeams(currentUser.uid);
              setTeams(list);
              setCurrentTeamId((prev) =>
                prev && list.some((t) => t.id === prev) ? prev : list[0]?.id ?? tid
              );
              try {
                const invites = await teamService.listPendingInvites(currentUser.email || '');
                setPendingInvites(
                  invites.map((i) => ({ id: i.id, teamId: i.teamId, email: i.email, role: i.role }))
                );
              } catch (inviteErr) {
                console.error('Failed to load invitations:', inviteErr);
              }
            })
            .catch((err) => {
              console.error('Team init failed:', err);
              setTeams([]);
              setCurrentTeamId(null);
              pushToast('warning', `เริ่มต้นทีมงานไม่สำเร็จ: ${describeFirestoreError(err)}`);
            });
        }
      } else if (!demoService.isDemoModeEnabled()) {
        setMachines([]);
        setLogs([]);
        setAlerts([]);
        setTeams([]);
        setCurrentTeamId(null);
        setPendingInvites([]);
        setIsSuperAdmin(false);
      }
    });
    return unsub;
  }, [pushToast]);

  const effectiveUser: User | null = demoMode ? DEMO_USER : user;

  // Persist current team selection
  useEffect(() => {
    try {
      if (currentTeamId) window.localStorage.setItem('machlog_current_team', currentTeamId);
      else window.localStorage.removeItem('machlog_current_team');
    } catch {
      // ignore
    }
  }, [currentTeamId]);

  // Load my role for current team
  useEffect(() => {
    if (demoMode || !user || !currentTeamId) {
      setMyRole(null);
      return;
    }
    let cancelled = false;
    setMyRole(null);
    teamService
      .getMyMembership(currentTeamId, user.uid)
      .then((m) => {
        if (!cancelled) setMyRole(m ? m.role : 'viewer');
      })
      .catch(() => {
        if (!cancelled) setMyRole(null);
      });
    return () => {
      cancelled = true;
    };
  }, [demoMode, user, currentTeamId]);
  const isReady = demoMode || authReady;
  const canEdit = demoMode || myRole === 'admin' || myRole === 'editor';
  const canManageTeam = demoMode || myRole === 'admin';
  const showAdmin = isSuperAdmin && !demoMode && !!user;
  // In cloud mode, only subscribe once the selected team is confirmed to be
  // one of the user's teams (avoids stale localStorage ids from another user).
  const hasActiveTeam = demoMode || (!!currentTeamId && teams.some((t) => t.id === currentTeamId));
  const waitingForTeam = !demoMode && !!user && !hasActiveTeam;

  // Real-time data listeners (strictly gated on uid / team)
  const uid = effectiveUser?.uid;

  // Auto-import machines from Google Sheet once when the list is empty
  useEffect(() => {
    if (autoImportedRef.current) return;
    if (!uid) return;
    if (demoMode) {
      // demo: import when no machines
      if (machines.length > 0) return;
      if (sheetMachineNames.length === 0) return;
      if (dataLoading) return;
      autoImportedRef.current = true;
      handleImportFromSheet().catch(() => undefined);
      return;
    }
    if (!hasActiveTeam || !currentTeamId) return;
    if (machines.length > 0) return;
    if (sheetMachineNames.length === 0) return;
    if (dataLoading) return;
    autoImportedRef.current = true;
    handleImportFromSheet().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, demoMode, hasActiveTeam, currentTeamId, machines.length, sheetMachineNames.length, dataLoading]);
  useEffect(() => {
    if (!uid) return;
    if (!hasActiveTeam) return;
    if (!demoMode && !currentTeamId) return;
    setDataLoading(true);

    if (demoMode) {
      demoService.ensureDemoSeeded(uid, DEMO_USER.displayName || 'ช่างประจำกะ');
      const unsubDemo = demoService.subscribeDemoData(uid, (snapshot) => {
        setMachines([...snapshot.machines].sort((a, b) => a.code.localeCompare(b.code)));
        setLogs(
          [...snapshot.logs].sort((a, b) => {
            if (a.logDate !== b.logDate) return b.logDate.localeCompare(a.logDate);
            const at = a.createdAt?.toMillis?.() ?? 0;
            const bt = b.createdAt?.toMillis?.() ?? 0;
            return bt - at;
          })
        );
        setAlerts(
          [...snapshot.alerts].sort((a, b) => b.dueDate.localeCompare(a.dueDate))
        );
        setDataLoading(false);
      });
      return unsubDemo;
    }

    const teamId = currentTeamId as string;
    let readyCount = 0;
    const markLoaded = () => {
      readyCount += 1;
      if (readyCount >= 3) setDataLoading(false);
    };
    const fail = (label: string, error: unknown) => {
      logFirestoreError(error, OperationType.LIST, label);
      pushToast('warning', `โหลดข้อมูล ${label} ไม่สำเร็จ: ${describeFirestoreError(error)}`);
      markLoaded();
    };

    const machinesQuery = query(
      collection(db, 'machines'),
      where('teamId', '==', teamId),
      limit(100)
    );
    const logsQuery = query(
      collection(db, 'machine_logs'),
      where('teamId', '==', teamId),
      limit(200)
    );
    const alertsQuery = query(
      collection(db, 'maintenance_alerts'),
      where('teamId', '==', teamId),
      limit(150)
    );

    const unsubMachines = onSnapshot(
      machinesQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Machine, 'id'>) }))
          .sort((a, b) => a.code.localeCompare(b.code));
        setMachines(list);
        markLoaded();
      },
      (error) => fail('machines', error)
    );

    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MachineLog, 'id'>) }))
          .sort((a, b) => {
            if (a.logDate !== b.logDate) return b.logDate.localeCompare(a.logDate);
            const at = a.createdAt?.toMillis?.() ?? 0;
            const bt = b.createdAt?.toMillis?.() ?? 0;
            return bt - at;
          });
        setLogs(list);
        markLoaded();
      },
      (error) => fail('machine_logs', error)
    );

    const unsubAlerts = onSnapshot(
      alertsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MaintenanceAlert, 'id'>) }))
          .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
        setAlerts(list);
        markLoaded();
      },
      (error) => fail('maintenance_alerts', error)
    );

    return () => {
      unsubMachines();
      unsubLogs();
      unsubAlerts();
    };
  }, [uid, demoMode, hasActiveTeam, currentTeamId, pushToast]);

  const openAlertCount = useMemo(
    () => alerts.filter((a) => a.status !== 'completed').length,
    [alerts]
  );
  const overdueAlertCount = useMemo(
    () => alerts.filter((a) => isAlertOverdue(a)).length,
    [alerts]
  );

  const formatAuthError = (error: unknown): string => {
    const msg = error instanceof Error ? error.message : String(error || '');
    const lower = msg.toLowerCase();
    if (lower.includes('missing initial state') || lower.includes('missing-initial-state')) {
      return 'เบราว์เซอร์บล็อกหรือแยกพื้นที่จัดเก็บ sessionStorage ชั่วคราวระหว่างยืนยันตัวตน กรุณากดเปิดแอปในแท็บใหม่ด้านล่างแล้วเข้าสู่ระบบอีกครั้งครับ';
    }
    if (lower.includes('popup-closed') || lower.includes('popup_closed')) {
      return 'ปิดหน้าต่างเข้าสู่ระบบก่อนดำเนินการเสร็จสิ้น';
    }
    if (lower.includes('popup-blocked') || lower.includes('popup_failed_to_open')) {
      return 'เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาตป๊อปอัปสำหรับเว็บนี้แล้วลองใหม่ หรือกดเปิดแอปในแท็บใหม่ครับ';
    }
    if (lower.includes('unauthorized-domain')) {
      return 'โดเมนของเว็บนี้ยังไม่ได้รับอนุญาตใน Firebase Authentication (Authorized domains) กรุณาแจ้งผู้ดูแลระบบให้เพิ่มโดเมนนี้';
    }
    if (lower.includes('operation-not-allowed')) {
      return 'ยังไม่ได้เปิดใช้ Google Sign-In ใน Firebase Authentication (Sign-in method) กรุณาแจ้งผู้ดูแลระบบ';
    }
    if (lower.includes('origin_mismatch') || lower.includes('redirect_uri_mismatch')) {
      return 'OAuth Client ID ยังไม่ได้อนุญาต origin ของเว็บนี้ กรุณาเพิ่ม origin ใน Google Cloud Console หรือกด "ลองเข้าสู่ระบบด้วยวิธีสำรอง"';
    }
    if (lower.includes('access_denied')) {
      return 'คุณยกเลิกการอนุญาตเข้าถึงบัญชี Google กรุณาลองเข้าสู่ระบบอีกครั้ง';
    }
    if (lower.includes('network')) {
      return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้ กรุณาตรวจสอบเครือข่ายแล้วลองใหม่';
    }
    if (lower.includes('cancelled-popup-request')) {
      return 'มีการเปิดหน้าต่างเข้าสู่ระบบซ้อนกัน กรุณารอสักครู่แล้วลองใหม่';
    }
    return 'ไม่สามารถเข้าสู่ระบบด้วย Google ได้ กรุณาลองกดวิธีสำรองหรือเปิดแอปในแท็บใหม่ครับ';
  };

  const handleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      console.error('Google Sign-In error:', error);
      setAuthError(formatAuthError(error));
    } finally {
      setSigningIn(false);
    }
  };

  const handleFallbackPopupSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithFirebasePopup();
    } catch (error) {
      console.error('Firebase Popup Sign-In error:', error);
      setAuthError(formatAuthError(error));
    } finally {
      setSigningIn(false);
    }
  };

  const formatAdminAuthError = (error: unknown): string => {
    const code = (error as { code?: string } | null)?.code || '';
    const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/invalid-login-credentials' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-email' ||
      msg.includes('invalid_login_credentials') ||
      msg.includes('invalid-credential') ||
      msg.includes('wrong-password') ||
      msg.includes('user-not-found')
    ) {
      return 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง';
    }
    if (code === 'auth/too-many-requests') {
      return 'ลองเข้าสู่ระบบผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่';
    }
    if (code === 'auth/user-disabled') {
      return 'บัญชีผู้ดูแลนี้ถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'ยังไม่ได้เปิดใช้การเข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่านใน Firebase Authentication';
    }
    if (code === 'auth/network-request-failed' || msg.includes('network')) {
      return 'เชื่อมต่ออินเทอร์เน็ตไม่ได้ กรุณาตรวจสอบเครือข่ายแล้วลองใหม่';
    }
    if (msg.includes('admin/empty-username')) {
      return 'กรุณากรอกชื่อผู้ใช้';
    }
    return 'ไม่สามารถเข้าสู่ระบบผู้ดูแลได้ กรุณาลองใหม่อีกครั้ง';
  };

  const handleAdminSignIn = async (username: string, password: string) => {
    setAdminAuthError(null);
    setSigningIn(false);
    setAdminSigningIn(true);
    try {
      await signInWithAdminCredentials(username, password);
    } catch (error) {
      console.error('Admin Sign-In error:', error);
      setAdminAuthError(formatAdminAuthError(error));
    } finally {
      setAdminSigningIn(false);
    }
  };

  const handleEnterDemo = () => {
    setAuthError(null);
    setAdminAuthError(null);
    demoService.setDemoModeEnabled(true);
    demoService.ensureDemoSeeded(DEMO_USER.uid, DEMO_USER.displayName || 'ช่างประจำกะ');
    setDemoMode(true);
  };

  const handleAdminAccessLost = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) return;
    const ok = await checkIsSuperAdmin(current.uid).catch(() => false);
    if (!ok) {
      setIsSuperAdmin(false);
      setActiveView((v) => (v === 'admin' ? 'dashboard' : v));
      pushToast('warning', 'สิทธิ์ผู้ดูแลระบบสูงสุดของคุณถูกยกเลิกแล้ว');
    }
  }, [pushToast]);

  // Never leave the app on the admin view without super-admin permission.
  useEffect(() => {
    if (activeView === 'admin' && !showAdmin) {
      setActiveView('dashboard');
    }
  }, [activeView, showAdmin]);

  const handleSignOut = async () => {
    if (demoMode) {
      demoService.setDemoModeEnabled(false);
      setDemoMode(false);
      setMachines([]);
      setLogs([]);
      setAlerts([]);
      return;
    }
    await signOut(auth);
  };

  const handleImportFromSheet = async () => {
    if (!uid) return;
    setImportingFromSheet(true);
    try {
      const created = demoMode
        ? await demoService.importMachinesFromSheet(uid)
        : await cloudService.importMachinesFromSheet(currentTeamId!, uid);
      if (created > 0) {
        pushToast('success', `นำเข้าเครื่องจักรจาก Google Sheet ${created} เครื่องเรียบร้อยแล้ว`);
      } else {
        pushToast('warning', 'ไม่มีเครื่องจักรใหม่ให้นำเข้า (อาจนำเข้าแล้ว)');
      }
    } catch (err) {
      pushToast('warning', `นำเข้าไม่สำเร็จ: ${describeFirestoreError(err)}`);
    } finally {
      setImportingFromSheet(false);
    }
  };

  const handleLoadSampleData = async () => {
    if (!uid) return;
    setSeeding(true);
    try {
      await (demoMode
        ? demoService.seedDemoData(uid, effectiveUser?.displayName || 'ช่างประจำกะ')
        : seedSampleFactoryData(currentTeamId!, uid, effectiveUser?.displayName || 'ช่างประจำกะ'));
      pushToast('success', 'โหลดข้อมูลตัวอย่าง 6 เครื่องจักร พร้อมรายงานและแจ้งเตือนเรียบร้อยแล้ว');
    } catch (err) {
      pushToast('warning', `โหลดข้อมูลตัวอย่างไม่สำเร็จ: ${describeFirestoreError(err)}`);
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveMachine = async (input: MachineFormInput) => {
    if (!uid) return;
    if (machineModalState.editing) {
      if (demoMode) {
        await demoService.updateMachine(machineModalState.editing.id, input);
      } else {
        await cloudService.updateMachine(machineModalState.editing.id, input);
      }
      pushToast('success', `อัปเดตข้อมูลเครื่องจักร ${input.code} แล้ว`);
    } else {
      if (demoMode) {
        await demoService.createMachine(uid, input);
      } else {
        await cloudService.createMachine(currentTeamId!, uid, input);
      }
      pushToast('success', `เพิ่มเครื่องจักร ${input.code} เรียบร้อยแล้ว`);
    }
  };

  const handleSaveLog = async (machine: Machine, input: LogFormInput) => {
    if (!uid) return;
    const result = demoMode
      ? await demoService.createMachineLogAndSync(uid, machine, input, alerts)
      : await cloudService.createMachineLogAndSync(currentTeamId!, uid, machine, input, alerts);
    if (result.autoAlertCreated) {
      pushToast(
        'warning',
        `บันทึกรายงานแล้ว และสร้างแจ้งเตือนอัตโนมัติ: ${result.autoAlertReason}`
      );
    } else {
      pushToast('success', `บันทึกรายงานเครื่องจักร ${machine.code} เรียบร้อยแล้ว`);
    }
  };

  const handleCreateAlert = async (machine: Machine, input: AlertFormInput) => {
    if (!uid) return;
    if (demoMode) {
      await demoService.createMaintenanceAlert(uid, machine, input);
    } else {
      await cloudService.createMaintenanceAlert(currentTeamId!, uid, machine, input);
    }
    pushToast('success', `สร้างใบแจ้งซ่อมสำหรับ ${machine.code} เรียบร้อยแล้ว`);
  };

  const handleUpdateAlert = async (
    nextStatus: AlertStatus,
    resolutionNotes: string,
    options: { resetMachinePm: boolean; assignedTo: string }
  ) => {
    if (!alertUpdateTarget) return;
    if (demoMode) {
      await demoService.updateMaintenanceAlertStatus(alertUpdateTarget, nextStatus, resolutionNotes, options);
    } else {
      await cloudService.updateMaintenanceAlertStatus(alertUpdateTarget, nextStatus, resolutionNotes, options);
    }
    pushToast(
      'success',
      nextStatus === 'completed' && options.resetMachinePm
        ? `ปิดงานซ่อม ${alertUpdateTarget.machineCode} และรีเซ็ตชั่วโมง PM เป็น 0 แล้ว`
        : `อัปเดตสถานะงานซ่อม ${alertUpdateTarget.machineCode} เรียบร้อยแล้ว`
    );
  };

  if (!isReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-[#E2E8F0] border-t-[#0F172A] rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-[#475569]">กำลังเตรียมระบบ...</p>
        </div>
      </div>
    );
  }

  if (!effectiveUser) {
    return (
      <AuthGate
        onSignIn={handleSignIn}
        onFallbackPopupSignIn={handleFallbackPopupSignIn}
        onAdminSignIn={handleAdminSignIn}
        onClearAdminError={() => setAdminAuthError(null)}
        onEnterDemo={handleEnterDemo}
        error={authError}
        adminError={adminAuthError}
        signingIn={signingIn}
        adminSigningIn={adminSigningIn}
      />
    );
  }

  const headerInfo = VIEW_TITLES[activeView];

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        openAlertCount={openAlertCount}
        overdueAlertCount={overdueAlertCount}
        user={effectiveUser}
        isDemo={demoMode}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        teams={teams}
        currentTeamId={currentTeamId}
        myRole={myRole}
        onSwitchTeam={(id) => setCurrentTeamId(id)}
        onOpenTeamManager={() => setTeamManagerOpen(true)}
        isSuperAdmin={showAdmin}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar inside main workspace */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-[#E2E8F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="เปิดเมนู"
              className="lg:hidden p-2 -ml-2 text-[#475569] hover:text-[#0F172A] rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[17px] font-semibold text-[#0F172A] truncate leading-tight">
                {headerInfo.section}
              </h1>
              <p className="hidden sm:block text-xs text-[#64748B] truncate mt-0.5">
                {headerInfo.description}
              </p>
            </div>
          </div>

          {canEdit && activeView !== 'admin' && (
            <button
              type="button"
              onClick={() => {
                if (machines.length === 0) {
                  setMachineModalState({ open: true, editing: null });
                } else {
                  setLogModalState({ open: true });
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{machines.length === 0 ? 'เพิ่มเครื่องจักร' : 'บันทึกรายงาน'}</span>
            </button>
          )}
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {!demoMode && pendingInvites.length > 0 && (
            <div className="mb-4 flex items-center justify-between gap-3 px-4 py-3 bg-[#EFF6FF] border border-[#BFDBFE] rounded-md">
              <p className="text-xs text-[#1D4ED8]">
                คุณมีคำเชิญเข้าร่วมทีม {pendingInvites.length} รายการ รอการตอบรับ
              </p>
              <button
                type="button"
                onClick={() => setTeamManagerOpen(true)}
                className="text-xs font-medium text-[#1D4ED8] underline shrink-0"
              >
                ดูคำเชิญ
              </button>
            </div>
          )}
          {activeView === 'admin' && showAdmin ? (
            <AdminView
              currentUid={uid || ''}
              currentEmail={effectiveUser.email}
              onToast={pushToast}
              onAccessLost={handleAdminAccessLost}
            />
          ) : dataLoading || waitingForTeam ? (
            <div className="space-y-6 animate-pulse">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-28 bg-white border border-[#E2E8F0] rounded-lg" />
                ))}
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-8 h-80 bg-white border border-[#E2E8F0] rounded-lg" />
                <div className="xl:col-span-4 h-80 bg-white border border-[#E2E8F0] rounded-lg" />
              </div>
            </div>
          ) : (
            <>
              {activeView === 'dashboard' && (
                <DashboardView
                  machines={machines}
                  logs={logs}
                  alerts={alerts}
                  teamName={teams.find((t) => t.id === currentTeamId)?.name}
                  preparedBy={effectiveUser.displayName || effectiveUser.email || ''}
                  sheetMachineNames={sheetMachineNames}
                  onAddMachine={() => setMachineModalState({ open: true, editing: null })}
                  onAddLog={(machineId) => setLogModalState({ open: true, machineId })}
                  onLoadSampleData={handleLoadSampleData}
                  seeding={seeding}
                  onNavigateAlerts={() => setActiveView('alerts')}
                  onOpenAlertUpdate={(alert) => setAlertUpdateTarget(alert)}
                  canEdit={canEdit}
                />
              )}

              {activeView === 'machines' && (
                <MachinesView
                  machines={machines}
                  onAddMachine={() => setMachineModalState({ open: true, editing: null })}
                  onEditMachine={(m) => setMachineModalState({ open: true, editing: m })}
                  onDeleteMachine={(m) =>
                    setConfirmTarget({
                      title: `ลบเครื่องจักร ${m.code}`,
                      message: `ต้องการลบ "${m.name}" พร้อมประวัติการบันทึกและแจ้งเตือนที่เกี่ยวข้องทั้งหมดหรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`,
                      confirmLabel: 'ลบเครื่องจักร',
                      onConfirm: async () => {
                        if (!uid) return;
                        if (demoMode) {
                          await demoService.deleteMachineWithRecords(uid, m.id);
                        } else {
                          await cloudService.deleteMachineWithRecords(currentTeamId!, uid, m.id);
                        }
                        pushToast('success', `ลบเครื่องจักร ${m.code} เรียบร้อยแล้ว`);
                      },
                    })
                  }
                  onQuickLog={(machineId) => setLogModalState({ open: true, machineId })}
                  canEdit={canEdit}
                  canDelete={canManageTeam}
                  onImportFromSheet={handleImportFromSheet}
                  importingFromSheet={importingFromSheet}
                  sheetMachineNames={sheetMachineNames}
                />
              )}

              {activeView === 'logs' && (
                <LogsView
                  machines={machines}
                  logs={logs}
                  sheetMachineNames={sheetMachineNames}
                  onAddLog={() => setLogModalState({ open: true })}
                  onDeleteLog={(l) =>
                    setConfirmTarget({
                      title: `ลบบันทึกรายงาน ${l.machineCode}`,
                      message: `ต้องการลบบันทึกการทำงานวันที่ ${l.logDate} ของเครื่อง ${l.machineName} หรือไม่?`,
                      confirmLabel: 'ลบบันทึก',
                      onConfirm: async () => {
                        if (demoMode) {
                          await demoService.deleteMachineLog(l.id);
                        } else {
                          await cloudService.deleteMachineLog(l.id);
                        }
                        pushToast('success', 'ลบบันทึกรายงานเรียบร้อยแล้ว');
                      },
                    })
                  }
                  canEdit={canEdit}
                />
              )}

              {activeView === 'alerts' && (
                <AlertsView
                  machines={machines}
                  alerts={alerts}
                  onAddAlert={() => setAlertCreateOpen(true)}
                  onUpdateAlert={(a) => setAlertUpdateTarget(a)}
                  onDeleteAlert={(a) =>
                    setConfirmTarget({
                      title: `ลบใบแจ้งเตือนซ่อมบำรุง`,
                      message: `ต้องการลบรายการ "${a.title}" ออกจากระบบหรือไม่?`,
                      confirmLabel: 'ลบรายการ',
                      onConfirm: async () => {
                        if (demoMode) {
                          await demoService.deleteMaintenanceAlert(a.id);
                        } else {
                          await cloudService.deleteMaintenanceAlert(a.id);
                        }
                        pushToast('success', 'ลบใบแจ้งเตือนซ่อมบำรุงเรียบร้อยแล้ว');
                      },
                    })
                  }
                  canEdit={canEdit}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {machineModalState.open && (
        <MachineModal
          editing={machineModalState.editing}
          onClose={() => setMachineModalState({ open: false, editing: null })}
          onSave={handleSaveMachine}
          sheetNames={sheetMachineNames}
        />
      )}

      {logModalState.open && machines.length > 0 && (
        <LogModal
          machines={machines}
          defaultMachineId={logModalState.machineId}
          sheetMachineNames={sheetMachineNames}
          defaultOperator={effectiveUser.displayName || 'พนักงานควบคุมเครื่อง'}
          onClose={() => setLogModalState({ open: false })}
          onSave={handleSaveLog}
        />
      )}

      {alertCreateOpen && machines.length > 0 && (
        <AlertCreateModal
          machines={machines}
          sheetMachineNames={sheetMachineNames}
          onClose={() => setAlertCreateOpen(false)}
          onSave={handleCreateAlert}
        />
      )}

      {alertUpdateTarget && (
        <AlertUpdateModal
          alert={alertUpdateTarget}
          onClose={() => setAlertUpdateTarget(null)}
          onUpdate={handleUpdateAlert}
        />
      )}

      {confirmTarget && (
        <ConfirmModal
          title={confirmTarget.title}
          message={confirmTarget.message}
          confirmLabel={confirmTarget.confirmLabel}
          onClose={() => setConfirmTarget(null)}
          onConfirm={confirmTarget.onConfirm}
        />
      )}

      {/* Team manager modal */}
      <TeamManagerModal
        open={teamManagerOpen}
        onClose={() => setTeamManagerOpen(false)}
        teams={teams}
        currentTeamId={currentTeamId}
        myRole={myRole}
        userId={uid || ''}
        userEmail={effectiveUser?.email || ''}
        onSwitchTeam={(id) => setCurrentTeamId(id)}
        onTeamsChanged={(list) => setTeams(list)}
        pendingInvites={pendingInvites}
        onInviteAccepted={(tid, inviteId) => {
          setPendingInvites((prev) => prev.filter((i) => i.id !== inviteId));
          if (tid) {
            teamService.listMyTeams(uid || '').then(setTeams).catch(() => undefined);
          }
        }}
      />

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto bg-white border border-[#E2E8F0] rounded-md shadow-lg px-4 py-3 flex items-start gap-2.5 text-sm text-[#0F172A]"
              role="status"
            >
              {t.kind === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
              )}
              <span className="flex-1 text-xs leading-relaxed">{t.text}</span>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                aria-label="ปิดการแจ้งเตือน"
                className="text-[#94A3B8] hover:text-[#475569] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
