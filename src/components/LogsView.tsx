import { useMemo, useState } from 'react';
import { Download, Plus, Search, Trash2 } from 'lucide-react';
import { MACHINE_STATUS_META, SHIFT_SHORT_LABELS } from '../lib/constants';
import { exportLogsToCsv, formatNumber, formatThaiDate } from '../lib/utils';
import type { Machine, MachineLog, ShiftType } from '../types';

interface LogsViewProps {
  machines: Machine[];
  logs: MachineLog[];
  onAddLog: () => void;
  onDeleteLog: (log: MachineLog) => void;
  canEdit?: boolean;
  sheetMachineNames?: string[];
}

export function LogsView({ machines, logs, onAddLog, onDeleteLog, canEdit = true, sheetMachineNames = [] }: LogsViewProps) {
  const selectableMachines =
    sheetMachineNames.length > 0
      ? machines.filter((m) => sheetMachineNames.includes(m.name))
      : machines;
  const [search, setSearch] = useState('');
  const [machineFilter, setMachineFilter] = useState('all');
  const [shiftFilter, setShiftFilter] = useState<'all' | ShiftType>('all');

  const machineMap = useMemo(() => {
    const map = new Map<string, Machine>();
    machines.forEach((m) => map.set(m.id, m));
    return map;
  }, [machines]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (machineFilter !== 'all' && l.machineId !== machineFilter) return false;
      if (shiftFilter !== 'all' && l.shift !== shiftFilter) return false;
      if (
        q &&
        !`${l.machineCode} ${l.machineName} ${l.operatorName} ${l.notes}`.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logs, search, machineFilter, shiftFilter]);

  const summary = useMemo(() => {
    const run = filtered.reduce((s, l) => s + l.runningHours, 0);
    const down = filtered.reduce((s, l) => s + l.downtimeHours, 0);
    const out = filtered.reduce((s, l) => s + l.outputUnits, 0);
    return { run, down, out };
  }, [filtered]);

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
              placeholder="ค้นหาเครื่องจักร ผู้บันทึก หรือหมายเหตุ..."
              aria-label="ค้นหาบันทึกรายงาน"
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] placeholder:text-[#94A3B8]"
            />
          </div>

          <select
            value={machineFilter}
            onChange={(e) => setMachineFilter(e.target.value)}
            aria-label="กรองตามเครื่องจักร"
            className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] cursor-pointer"
          >
            <option value="all">ทุกเครื่องจักร</option>
            {selectableMachines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.code} — {m.name}
              </option>
            ))}
          </select>

          <select
            value={shiftFilter}
            onChange={(e) => setShiftFilter(e.target.value as 'all' | ShiftType)}
            aria-label="กรองตามกะการทำงาน"
            className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] cursor-pointer"
          >
            <option value="all">ทุกกะการทำงาน</option>
            <option value="morning">กะเช้า</option>
            <option value="afternoon">กะบ่าย</option>
            <option value="night">กะดึก</option>
          </select>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => exportLogsToCsv(filtered)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#0F172A] bg-white hover:bg-[#F8FAFC] disabled:opacity-50 border border-[#E2E8F0] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-4 h-4" />
            ส่งออก CSV
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={onAddLog}
              disabled={machines.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              บันทึกรายงาน
            </button>
          )}
        </div>
      </div>

      {/* Inline summary metadata */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#475569] tabular-nums">
        <span>
          แสดง <strong className="text-[#0F172A] font-mono">{formatNumber(filtered.length)}</strong> รายการ
        </span>
        <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
        <span>
          เดินเครื่องรวม <strong className="text-[#0F172A] font-mono">{formatNumber(summary.run, 1)}</strong> ชม.
        </span>
        <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
        <span>
          หยุดซ่อมรวม <strong className="text-[#B91C1C] font-mono">{formatNumber(summary.down, 1)}</strong> ชม.
        </span>
        <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
        <span>
          ยอดผลิตรวม <strong className="text-[#0F172A] font-mono">{formatNumber(summary.out)}</strong> ชิ้น
        </span>
      </div>

      {/* Data Grid */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center text-sm text-[#475569]">
            {logs.length === 0
              ? 'ยังไม่มีประวัติการบันทึกรายงานเครื่องจักร'
              : 'ไม่พบบันทึกที่ตรงกับตัวกรอง'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                  <th className="py-3 px-5 whitespace-nowrap">วันที่ / กะ</th>
                  <th className="py-3 px-4 whitespace-nowrap">เครื่องจักร</th>
                  <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">เดินเครื่อง</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">หยุดซ่อม</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">ยอดผลิต / เสีย</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">อุณหภูมิ / ความสั่น</th>
                  <th className="py-3 px-4 whitespace-nowrap">ผู้บันทึก / หมายเหตุ</th>
                  <th className="py-3 px-5 whitespace-nowrap text-right">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filtered.map((l) => {
                  const m = machineMap.get(l.machineId);
                  const tempHigh = m ? l.temperatureC > m.tempLimitC : false;
                  const vibHigh = m ? l.vibrationMmS > m.vibrationLimitMmS : false;
                  return (
                    <tr key={l.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3 px-5 whitespace-nowrap">
                        <p className="text-xs font-medium text-[#0F172A] tabular-nums">
                          {formatThaiDate(l.logDate)}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          {SHIFT_SHORT_LABELS[l.shift]}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono font-medium text-xs text-[#0F172A]">{l.machineCode}</p>
                        <p className="text-[11px] text-[#64748B] max-w-[160px] truncate">
                          {l.machineName}
                        </p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className={`text-xs font-medium ${MACHINE_STATUS_META[l.status].textColor}`}>
                          {MACHINE_STATUS_META[l.status].label}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs text-[#0F172A]">
                        {formatNumber(l.runningHours, 1)} ชม.
                      </td>
                      <td
                        className={`py-3 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs ${
                          l.downtimeHours > 0 ? 'text-[#B91C1C] font-medium' : 'text-[#64748B]'
                        }`}
                      >
                        {formatNumber(l.downtimeHours, 1)} ชม.
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs">
                        <span className="text-[#0F172A]">{formatNumber(l.outputUnits)}</span>
                        <span className="text-[#94A3B8]"> / </span>
                        <span className={l.defectUnits > 0 ? 'text-[#B45309]' : 'text-[#64748B]'}>
                          {formatNumber(l.defectUnits)}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs">
                        <span className={tempHigh ? 'text-[#B91C1C] font-semibold' : 'text-[#0F172A]'}>
                          {formatNumber(l.temperatureC, 1)}°C
                        </span>
                        <span className="text-[#94A3B8]"> · </span>
                        <span className={vibHigh ? 'text-[#B91C1C] font-semibold' : 'text-[#475569]'}>
                          {formatNumber(l.vibrationMmS, 2)}
                        </span>
                      </td>
                      <td className="py-3 px-4 max-w-[220px]">
                        <p className="text-xs font-medium text-[#0F172A] truncate">{l.operatorName}</p>
                        {l.notes && (
                          <p className="text-[11px] text-[#64748B] truncate mt-0.5">{l.notes}</p>
                        )}
                      </td>
                      <td className="py-3 px-5 whitespace-nowrap text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onDeleteLog(l)}
                            aria-label={`ลบบันทึก ${l.machineCode} ${l.logDate}`}
                            className="p-2 text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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
