import {
  LayoutDashboard,
  Cog,
  ClipboardList,
  Wrench,
  LogOut,
  Factory,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AppView } from '../types';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  openAlertCount: number;
  overdueAlertCount: number;
  user: User;
  isDemo?: boolean;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'แดชบอร์ด', icon: LayoutDashboard },
  { id: 'machines', label: 'เครื่องจักร', icon: Cog },
  { id: 'logs', label: 'บันทึกการทำงาน', icon: ClipboardList },
  { id: 'alerts', label: 'แจ้งเตือนซ่อมบำรุง', icon: Wrench },
];

export function Sidebar({
  activeView,
  onSelectView,
  openAlertCount,
  overdueAlertCount,
  user,
  isDemo = false,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (view: AppView) => {
    onSelectView(view);
    onCloseMobile();
  };

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0]">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-[#E2E8F0] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-md bg-[#0F172A] text-white flex items-center justify-center shrink-0">
            <Factory className="w-4 h-4" />
          </div>
          <span className="text-[16px] font-bold tracking-tight text-[#0F172A] whitespace-nowrap">
            MachLog
          </span>
          {isDemo && (
            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] whitespace-nowrap">
              สาธิต
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="ปิดเมนู"
          className="lg:hidden p-1.5 text-[#475569] hover:text-[#0F172A] rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="เมนูหลัก">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-[#0F172A] text-white'
                  : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'alerts' && openAlertCount > 0 && (
                <span
                  className={`font-mono tabular-nums text-xs font-semibold ${
                    isActive
                      ? 'text-white/90'
                      : overdueAlertCount > 0
                      ? 'text-[#B91C1C]'
                      : 'text-[#64748B]'
                  }`}
                >
                  {openAlertCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-[#E2E8F0] shrink-0">
        {isDemo && (
          <p className="mb-3 px-2.5 py-2 text-[11px] leading-relaxed text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] rounded-md">
            โหมดสาธิต: ข้อมูลถูกเก็บไว้ในเบราว์เซอร์นี้ ไม่มีการส่งขึ้นคลาวด์
          </p>
        )}
        <div className="flex items-center gap-3 mb-3 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'ผู้ใช้งาน'}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-[#E2E8F0] shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#E2E8F0] text-[#0F172A] flex items-center justify-center text-xs font-semibold shrink-0">
              {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-[#0F172A] truncate">
              {user.displayName || 'ผู้ดูแลเครื่องจักร'}
            </p>
            <p className="text-xs text-[#64748B] truncate">{user.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] border border-[#E2E8F0] rounded-md transition-colors whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span>{isDemo ? 'ออกจากโหมดสาธิต' : 'ออกจากระบบ'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {content}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] h-full shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
