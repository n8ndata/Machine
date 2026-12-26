import { useMemo, useState } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import {
  ALERT_PRIORITY_META,
  ALERT_STATUS_META,
  ALERT_TYPE_LABELS,
} from '../lib/constants';
import { formatThaiDate, isAlertOverdue } from '../lib/utils';
import type { AlertPriority, AlertStatus, Machine, MaintenanceAlert } from '../types';

interface AlertsViewProps {
  machines: Machine[];
  alerts: MaintenanceAlert[];
  onAddAlert: () => void;
  onUpdateAlert: (alert: MaintenanceAlert) => void;
  onDeleteAlert: (alert: MaintenanceAlert) => void;
  canEdit?: boolean;
}

export function AlertsView({
  machines,
  alerts,
  onAddAlert,
  onUpdateAlert,
  onDeleteAlert,
  canEdit = true,
}: AlertsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | AlertPriority>('all');

  const counts = useMemo(() => {
    const c = { open: 0, in_progress: 0, completed: 0, overdue: 0 };
    alerts.forEach((a) => {
      c[a.status] += 1;
      if (isAlertOverdue(a)) c.overdue += 1;
    });
    return c;
  }, [alerts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const weight = { critical: 0, high: 1, normal: 2 };
    return alerts
      .filter((a) => {
        if (statusFilter !== 'all' && a.status !== statusFilter) return false;
        if (priorityFilter !== 'all' && a.priority !== priorityFilter) return false;
        if (
          q &&
          !`${a.machineCode} ${a.machineName} ${a.title} ${a.assignedTo} ${a.description}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (a.status !== 'completed' && b.status === 'completed') return -1;
        const ao = isAlertOverdue(a) ? -1 : 0;
        const bo = isAlertOverdue(b) ? -1 : 0;
        if (ao !== bo) return ao - bo;
        if (weight[a.priority] !== weight[b.priority]) return weight[a.priority] - weight[b.priority];
        return a.dueDate.localeCompare(b.dueDate);
      });
  }, [alerts, search, statusFilter, priorityFilter]);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาหัวข้อ รหัสเครื่อง หรือช่างผู้รับผิดชอบ..."
              aria-label="ค้นหาการแจ้งเตือน"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | AlertPriority)}
            aria-label="กรองตามระดับความสำคัญ"
            className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] cursor-pointer"
          >
            <option value="all">ทุกระดับความสำคัญ</option>
            <option value="critical">เร่งด่วนมาก</option>
            <option value="high">สูง</option>
            <option value="normal">ปกติ</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex items-center p-1 bg-[#E2E8F0]/60 rounded-md overflow-x-auto"
            role="group"
            aria-label="กรองตามสถานะงานซ่อม"
          >
            {(
              [
                ['all', 'ทั้งหมด'],
                ['open', `รอดำเนินการ (${counts.open})`],
                ['in_progress', `กำลังซ่อม (${counts.in_progress})`],
                ['completed', `เสร็จสิ้น (${counts.completed})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === key
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={onAddAlert}
              disabled={machines.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              สร้างใบแจ้งซ่อม
            </button>
          )}
        </div>
      </div>

      {/* Inline summary metadata */}
      {counts.overdue > 0 && (
        <p className="text-xs font-medium text-[#B91C1C] tabular-nums">
          มีรายการแจ้งเตือนซ่อมบำรุงเกินกำหนด {counts.overdue} รายการ กรุณาเร่งดำเนินการตรวจสอบ
        </p>
      )}

      {/* Alerts List Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-[#475569]">
            {alerts.length === 0
              ? 'ยังไม่มีรายการแจ้งเตือนซ่อมบำรุง'
              : 'ไม่พบรายการแจ้งเตือนที่ตรงกับเงื่อนไข'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                  <th className="py-3 px-5 whitespace-nowrap">เครื่องจักร</th>
                  <th className="py-3 px-4 whitespace-nowrap">รายละเอียดงานซ่อมบำรุง</th>
                  <th className="py-3 px-4 whitespace-nowrap">ความสำคัญ</th>
                  <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">กำหนดวัน</th>
                  <th className="py-3 px-5 whitespace-nowrap text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filtered.map((a) => {
                  const overdue = isAlertOverdue(a);
                  return (
                    <tr key={a.id} className="hover:bg-[#F8FAFC] transition-colors align-top">
                      <td className="py-4 px-5 whitespace-nowrap">
                        <p className="font-mono font-semibold text-xs text-[#0F172A]">
                          {a.machineCode}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-0.5 max-w-[140px] truncate">
                          {a.machineName}
                        </p>
                      </td>
                      <td className="py-4 px-4 max-w-[380px]">
                        <p className="font-medium text-[#0F172A]">{a.title}</p>
                        <p className="text-xs text-[#64748B] mt-1">
                          {ALERT_TYPE_LABELS[a.alertType]}
                          <span className="mx-1.5 text-[#CBD5E1]">·</span>
                          ผู้รับผิดชอบ: {a.assignedTo || 'ยังไม่ระบุ'}
                        </p>
                        {a.description && (
                          <p className="text-xs text-[#475569] mt-1.5 leading-relaxed">
                            {a.description}
                          </p>
                        )}
                        {a.resolutionNotes && (
                          <p className="text-xs text-[#15803D] mt-1.5">
                            บันทึกการแก้ไข: {a.resolutionNotes}
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className={`text-xs font-medium ${ALERT_PRIORITY_META[a.priority].textColor}`}>
                          {ALERT_PRIORITY_META[a.priority].label}
                        </span>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className={`text-xs font-medium ${ALERT_STATUS_META[a.status].textColor}`}>
                          {ALERT_STATUS_META[a.status].label}
                        </span>
                        {a.status === 'completed' && a.resolvedAt && (
                          <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                            ปิดงาน {formatThaiDate(a.resolvedAt)}
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs">
                        <span className={overdue ? 'text-[#B91C1C] font-semibold' : 'text-[#475569]'}>
                          {formatThaiDate(a.dueDate)}
                        </span>
                        {overdue && (
                          <span className="block text-[11px] text-[#B91C1C] font-sans mt-0.5">
                            เกินกำหนด
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-5 whitespace-nowrap text-right">
                        {canEdit && (
                          <div className="inline-flex items-center gap-2">
                            {a.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() => onUpdateAlert(a)}
                                className="px-3 py-1.5 text-xs font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                              >
                                อัปเดตงาน
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteAlert(a)}
                              aria-label={`ลบแจ้งเตือน ${a.title}`}
                              className="p-2 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
