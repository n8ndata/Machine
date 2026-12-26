import { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, ClipboardPlus } from 'lucide-react';
import { MACHINE_STATUS_META } from '../lib/constants';
import {
  formatNumber,
  formatThaiDate,
  getPmProgressPercent,
  getPmRemainingHours,
} from '../lib/utils';
import type { Machine, MachineStatus } from '../types';

interface MachinesViewProps {
  machines: Machine[];
  onAddMachine: () => void;
  onEditMachine: (machine: Machine) => void;
  onDeleteMachine: (machine: Machine) => void;
  onQuickLog: (machineId: string) => void;
  canEdit?: boolean;
  canDelete?: boolean;
  onImportFromSheet?: () => void;
  importingFromSheet?: boolean;
  sheetMachineNames?: string[];
}

export function MachinesView({
  machines,
  onAddMachine,
  onEditMachine,
  onDeleteMachine,
  onQuickLog,
  canEdit = true,
  canDelete = true,
  onImportFromSheet,
  importingFromSheet = false,
  sheetMachineNames = [],
}: MachinesViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MachineStatus>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');

  const zones = useMemo(
    () => Array.from(new Set(machines.map((m) => m.zone))).sort(),
    [machines]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return machines.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (zoneFilter !== 'all' && m.zone !== zoneFilter) return false;
      if (
        q &&
        !`${m.code} ${m.name} ${m.zone} ${m.category} ${m.model}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [machines, search, statusFilter, zoneFilter]);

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
              placeholder="ค้นหารหัส ชื่อ หรือรุ่นเครื่องจักร..."
              aria-label="ค้นหาเครื่องจักร"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>

          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            aria-label="กรองตามสายการผลิต"
            className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] cursor-pointer"
          >
            <option value="all">ทุกสายการผลิต / โซน</option>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canEdit && onImportFromSheet && (
            <button
              type="button"
              onClick={onImportFromSheet}
              disabled={importingFromSheet}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="ดึงรายชื่อเครื่องจักรจาก Google Sheet มาสร้างในระบบ"
            >
              {importingFromSheet ? 'กำลังนำเข้า...' : 'นำเข้าจาก Google Sheet'}
            </button>
          )}
          <div
            className="inline-flex items-center p-1 bg-[#E2E8F0]/60 rounded-md overflow-x-auto"
            role="group"
            aria-label="กรองตามสถานะเครื่องจักร"
          >
            {(
              [
                ['all', 'ทั้งหมด'],
                ['running', 'ทำงาน'],
                ['warning', 'เฝ้าระวัง'],
                ['down', 'หยุดซ่อม'],
                ['idle', 'พัก'],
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
              onClick={onAddMachine}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              เพิ่มเครื่องจักร
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-sm text-[#475569] mb-4">
              {machines.length === 0
                ? 'ยังไม่มีเครื่องจักรในระบบ กด "นำเข้าจาก Google Sheet" เพื่อดึงรายชื่อจริง หรือกดเพิ่มเครื่องจักรเพื่อเริ่มต้นใช้งาน'
                : 'ไม่พบเครื่องจักรที่ตรงกับเงื่อนไขการค้นหา'}
            </p>
            {machines.length === 0 && canEdit && (
              <button
                type="button"
                onClick={onAddMachine}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-md cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                เพิ่มเครื่องจักรแรก
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                  <th className="py-3 px-5 whitespace-nowrap">รหัส</th>
                  <th className="py-3 px-4 whitespace-nowrap">ชื่อเครื่องจักร / สายผลิต</th>
                  <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                  <th className="py-3 px-4 whitespace-nowrap">ชั่วโมง PM ปัจจุบัน</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">ชั่วโมงสะสมรวม</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">ซ่อมบำรุงล่าสุด</th>
                  <th className="py-3 px-5 whitespace-nowrap text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filtered.map((m) => {
                  const pct = getPmProgressPercent(m);
                  const remain = getPmRemainingHours(m);
                  const barColor =
                    pct >= 100
                      ? 'bg-[#DC2626]'
                      : pct >= 90
                      ? 'bg-[#D97706]'
                      : 'bg-[#0F172A]';
                  return (
                    <tr key={m.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <span className="font-mono font-semibold text-xs text-[#0F172A]">
                          {m.code}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-[280px]">
                        <p className="font-medium text-[#0F172A] truncate">{m.name}</p>
                        <p className="text-xs text-[#64748B] truncate mt-0.5">
                          {m.zone}
                          {m.model ? ` · ${m.model}` : ''}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`text-xs font-medium ${MACHINE_STATUS_META[m.status].textColor}`}>
                          {MACHINE_STATUS_META[m.status].label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 min-w-[200px]">
                        <div className="flex items-center justify-between text-xs mb-1.5 font-mono tabular-nums">
                          <span className="text-[#0F172A]">
                            {formatNumber(m.hoursSinceLastPm, 1)} / {formatNumber(m.pmIntervalHours)} ชม.
                          </span>
                          <span
                            className={`font-semibold ${
                              pct >= 100
                                ? 'text-[#B91C1C]'
                                : pct >= 90
                                ? 'text-[#B45309]'
                                : 'text-[#475569]'
                            }`}
                          >
                            {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[#E2E8F0] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-1">
                          {pct >= 100
                            ? 'เกินกำหนดรอบ PM แล้ว'
                            : `เหลืออีก ${formatNumber(remain, 1)} ชม. ก่อนถึงรอบ PM`}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs text-[#0F172A]">
                        {formatNumber(m.accumulatedHours, 1)} ชม.
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right text-xs text-[#475569] tabular-nums">
                        {formatThaiDate(m.lastMaintenanceDate)}
                      </td>
                      <td className="py-3.5 px-5 whitespace-nowrap text-right">
                        {canEdit && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onQuickLog(m.id)}
                              title="ลงบันทึกรายงานเครื่องนี้"
                              aria-label={`ลงบันทึกรายงาน ${m.code}`}
                              className="p-2 text-[#1D4ED8] hover:bg-[#EFF6FF] rounded-md transition-colors cursor-pointer"
                            >
                              <ClipboardPlus className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditMachine(m)}
                              title="แก้ไขข้อมูล"
                              aria-label={`แก้ไข ${m.code}`}
                              className="p-2 text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-md transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => onDeleteMachine(m)}
                                title="ลบเครื่องจักร"
                                aria-label={`ลบ ${m.code}`}
                                className="p-2 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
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
