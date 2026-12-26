import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  ALERT_STATUS_LABEL,
  AlertStatusBadge,
  DetailActions,
  DetailDrawer,
  DetailRow,
  DetailSection,
  EmptyRow,
  MachineStatusBadge,
  StatusBadge,
  TableShell,
  Thead,
  alertPriorityLabel,
  alertTypeLabel,
  exportRowsToCsv,
  formatDateTime,
  shiftLabel,
  tsMillis,
  type PanelProps,
} from './shared';
import {
  formatNumber,
  formatThaiDate,
  getPmProgressPercent,
  isAlertOverdue,
  todayIsoDate,
} from '../../lib/utils';
import type { AlertStatus, Machine, MachineLog, MaintenanceAlert } from '../../types';

/* ---------- Machines ---------- */

export function MachinesPanel({ data, teamFilter, teamName, search, actions }: PanelProps) {
  const q = search.trim().toLowerCase();
  const [statusFilter, setStatusFilter] = useState<'all' | Machine['status']>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return data.machines
      .filter((m) => (teamFilter === 'all' ? true : m.teamId === teamFilter))
      .filter((m) => (statusFilter === 'all' ? true : m.status === statusFilter))
      .filter((m) => {
        if (!q) return true;
        return `${m.code} ${m.name} ${m.zone} ${m.category} ${m.model} ${m.ownerId} ${teamName(m.teamId)}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => teamName(a.teamId).localeCompare(teamName(b.teamId), 'th') || a.code.localeCompare(b.code));
  }, [data.machines, teamFilter, statusFilter, q, teamName]);

  const selected = selectedId ? data.machines.find((m) => m.id === selectedId) || null : null;
  const relatedLogs = useMemo(
    () =>
      selected
        ? data.logs
            .filter((l) => l.machineId === selected.id)
            .sort((a, b) => b.logDate.localeCompare(a.logDate) || tsMillis(b.createdAt) - tsMillis(a.createdAt))
        : [],
    [data.logs, selected]
  );
  const relatedAlerts = useMemo(
    () =>
      selected
        ? data.alerts
            .filter((a) => a.machineId === selected.id)
            .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
        : [],
    [data.alerts, selected]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | Machine['status'])}
          aria-label="กรองตามสถานะเครื่องจักร"
          className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] cursor-pointer"
        >
          <option value="all">ทุกสถานะเครื่องจักร</option>
          <option value="running">ทำงานปกติ</option>
          <option value="warning">เฝ้าระวัง</option>
          <option value="down">หยุดซ่อม</option>
          <option value="idle">พักเครื่อง</option>
        </select>
        <span className="text-xs text-[#64748B]">ทั้งหมด {filtered.length} เครื่อง</span>
      </div>

      <TableShell>
        <Thead columns={['ทีม / สายงาน', 'รหัส / ชื่อเครื่องจักร', 'โซนการผลิต', 'หมวดหมู่', 'สถานะ', 'ความคืบหน้า PM', 'ชั่วโมงสะสม', 'PM ล่าสุด']} />
        <tbody>
          {filtered.length === 0 ? (
            <EmptyRow colSpan={8} />
          ) : (
            filtered.map((m) => {
              const pm = getPmProgressPercent(m);
              return (
                <tr
                  key={m.id}
                  onClick={() => setSelectedId(m.id)}
                  className="border-b border-[#F1F5F9] last:border-b-0 hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <td className="px-4 py-3 text-xs text-[#475569]">{teamName(m.teamId)}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#0F172A] font-mono text-xs">{m.code}</p>
                    <p className="text-xs text-[#475569]">{m.name}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569]">{m.zone || '—'}</td>
                  <td className="px-4 py-3 text-xs text-[#475569]">{m.category || '—'}</td>
                  <td className="px-4 py-3"><MachineStatusBadge status={m.status} /></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-1.5 bg-[#F1F5F9] rounded-full overflow-hidden">
                        <div
                          className={`h-full ${pm >= 100 ? 'bg-[#DC2626]' : pm >= 80 ? 'bg-[#D97706]' : 'bg-[#15803D]'}`}
                          style={{ width: `${Math.min(100, pm)}%` }}
                        />
                      </div>
                      <span className="text-xs tabular-nums text-[#475569]">{pm}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-[#475569] whitespace-nowrap">
                    {formatNumber(m.accumulatedHours, 1)} ชม.
                  </td>
                  <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">{formatThaiDate(m.lastMaintenanceDate)}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </TableShell>

      <DetailDrawer
        open={!!selected}
        title={selected ? `${selected.code} • ${selected.name}` : ''}
        subtitle={selected ? `Machine ID: ${selected.id}` : undefined}
        onClose={() => setSelectedId(null)}
      >
        {selected && (
          <>
            <DetailActions
              onEdit={() => actions.onEditMachine(selected)}
              onDelete={() => actions.onDeleteMachine(selected)}
              editLabel="แก้ไขเครื่องจักร"
              deleteLabel="ลบเครื่องจักร"
              deleteHint={`การลบเครื่องจักรจะลบบันทึกการทำงาน ${relatedLogs.length} รายการ และใบแจ้งซ่อม ${relatedAlerts.length} ใบของเครื่องนี้ทั้งหมดด้วย`}
            />

            <DetailSection title="ข้อมูลเครื่องจักร">
              <DetailRow label="ทีม / สายงาน">{teamName(selected.teamId)}</DetailRow>
              <DetailRow label="Team ID"><span className="font-mono text-xs">{selected.teamId || '—'}</span></DetailRow>
              <DetailRow label="รหัสเครื่อง">{selected.code}</DetailRow>
              <DetailRow label="ชื่อเครื่องจักร">{selected.name}</DetailRow>
              <DetailRow label="โซน / สายการผลิต">{selected.zone || '—'}</DetailRow>
              <DetailRow label="หมวดหมู่">{selected.category || '—'}</DetailRow>
              <DetailRow label="รุ่น / โมเดล">{selected.model || '—'}</DetailRow>
              <DetailRow label="สถานะ"><MachineStatusBadge status={selected.status} /></DetailRow>
              <DetailRow label="รอบ PM">{formatNumber(selected.pmIntervalHours, 1)} ชม.</DetailRow>
              <DetailRow label="ชั่วโมงสะสม">{formatNumber(selected.accumulatedHours, 1)} ชม.</DetailRow>
              <DetailRow label="ชั่วโมงตั้งแต่ PM ล่าสุด">{formatNumber(selected.hoursSinceLastPm, 1)} ชม. ({getPmProgressPercent(selected)}%)</DetailRow>
              <DetailRow label="ขีดจำกัดอุณหภูมิ">{formatNumber(selected.tempLimitC, 1)} °C</DetailRow>
              <DetailRow label="ขีดจำกัดความสั่นสะเทือน">{formatNumber(selected.vibrationLimitMmS, 2)} mm/s</DetailRow>
              <DetailRow label="บำรุงรักษาล่าสุด">{formatThaiDate(selected.lastMaintenanceDate)}</DetailRow>
              <DetailRow label="บันทึกล่าสุด">{formatThaiDate(selected.lastLogDate)}</DetailRow>
              <DetailRow label="หมายเหตุ">{selected.notes || '—'}</DetailRow>
              <DetailRow label="ผู้สร้าง (uid)"><span className="font-mono text-xs">{selected.ownerId || '—'}</span></DetailRow>
              <DetailRow label="สร้างเมื่อ">{formatDateTime(selected.createdAt)}</DetailRow>
              <DetailRow label="อัปเดตล่าสุด">{formatDateTime(selected.updatedAt)}</DetailRow>
            </DetailSection>

            <DetailSection title={`บันทึกการทำงานของเครื่องนี้ (${relatedLogs.length})`}>
              {relatedLogs.length === 0 ? (
                <p className="text-xs text-[#64748B]">ยังไม่มีบันทึก</p>
              ) : (
                <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#F1F5F9]">
                  {relatedLogs.slice(0, 8).map((l) => (
                    <div key={l.id} className="px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-[#0F172A]">{formatThaiDate(l.logDate)} • {shiftLabel(l.shift)}</p>
                        <MachineStatusBadge status={l.status} />
                      </div>
                      <p className="text-xs text-[#64748B] mt-1">
                        ผู้บันทึก {l.operatorName || '—'} • เดิน {l.runningHours} ชม. • หยุด {l.downtimeHours} ชม. • ผลิต {l.outputUnits} ชิ้น • เสีย {l.defectUnits} ชิ้น • {l.temperatureC}°C • {l.vibrationMmS} mm/s
                      </p>
                      {l.notes && <p className="text-xs text-[#475569] mt-1">หมายเหตุ: {l.notes}</p>}
                    </div>
                  ))}
                </div>
              )}
              {relatedLogs.length > 8 && (
                <p className="text-[11px] text-[#64748B] mt-2">แสดง 8 รายการล่าสุดจากทั้งหมด {relatedLogs.length} รายการ</p>
              )}
            </DetailSection>

            <DetailSection title={`ใบแจ้งซ่อมของเครื่องนี้ (${relatedAlerts.length})`}>
              {relatedAlerts.length === 0 ? (
                <p className="text-xs text-[#64748B]">ไม่มีใบแจ้งซ่อม</p>
              ) : (
                <div className="border border-[#E2E8F0] rounded-md divide-y divide-[#F1F5F9]">
                  {relatedAlerts.map((a) => (
                    <div key={a.id} className="px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm text-[#0F172A]">{a.title}</p>
                        <AlertStatusBadge status={a.status} />
                      </div>
                      <p className="text-xs text-[#64748B] mt-1">
                        {alertTypeLabel(a.alertType)} • {alertPriorityLabel(a.priority)} • ครบกำหนด {formatThaiDate(a.dueDate)}
                        {isAlertOverdue(a) ? ' (เลยกำหนด)' : ''}
                      </p>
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

/* ---------- Logs ---------- */

export function LogsPanel({ data, teamFilter, teamName, search, actions }: PanelProps) {
  const q = search.trim().toLowerCase();
  const [machineFilter, setMachineFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const scopedMachines = useMemo(
    () =>
      data.machines
        .filter((m) => (teamFilter === 'all' ? true : m.teamId === teamFilter))
        .sort((a, b) => a.code.localeCompare(b.code)),
    [data.machines, teamFilter]
  );

  const filtered = useMemo(() => {
    return data.logs
      .filter((l) => (teamFilter === 'all' ? true : l.teamId === teamFilter))
      .filter((l) => (machineFilter === 'all' ? true : l.machineId === machineFilter))
      .filter((l) => {
        if (!q) return true;
        return `${l.machineCode} ${l.machineName} ${l.operatorName} ${l.notes} ${l.logDate} ${shiftLabel(l.shift)} ${teamName(l.teamId)}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.logDate.localeCompare(a.logDate) || tsMillis(b.createdAt) - tsMillis(a.createdAt));
  }, [data.logs, teamFilter, machineFilter, q, teamName]);

  const summary = useMemo(() => {
    const run = filtered.reduce((s, l) => s + (l.runningHours || 0), 0);
    const down = filtered.reduce((s, l) => s + (l.downtimeHours || 0), 0);
    const out = filtered.reduce((s, l) => s + (l.outputUnits || 0), 0);
    const defect = filtered.reduce((s, l) => s + (l.defectUnits || 0), 0);
    return { run, down, out, defect, defectRate: out > 0 ? (defect / out) * 100 : 0 };
  }, [filtered]);

  const selected = selectedId ? data.logs.find((l) => l.id === selectedId) || null : null;

  const handleExport = () => {
    const headers = [
      'ทีม / สายงาน', 'Team ID', 'วันที่', 'กะ', 'รหัสเครื่อง', 'ชื่อเครื่อง', 'ผู้บันทึก', 'สถานะ',
      'ชั่วโมงเดินเครื่อง', 'ชั่วโมงหยุดซ่อม', 'ยอดผลิต', 'ของเสีย', 'อุณหภูมิ (°C)', 'ความสั่นสะเทือน (mm/s)', 'หมายเหตุ', 'เวลาบันทึก', 'UID ผู้บันทึก',
    ];
    const rows = filtered.map((l) => [
      teamName(l.teamId), l.teamId || '', l.logDate, shiftLabel(l.shift), l.machineCode, l.machineName, l.operatorName,
      l.status, l.runningHours, l.downtimeHours, l.outputUnits, l.defectUnits, l.temperatureC, l.vibrationMmS, l.notes || '',
      formatDateTime(l.createdAt), l.ownerId || '',
    ]);
    exportRowsToCsv(`machlog-all-logs-${todayIsoDate()}.csv`, headers, rows);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={machineFilter}
          onChange={(e) => setMachineFilter(e.target.value)}
          aria-label="กรองตามเครื่องจักร"
          className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] cursor-pointer max-w-xs"
        >
          <option value="all">ทุกเครื่องจักร</option>
          {scopedMachines.map((m) => (
            <option key={m.id} value={m.id}>{m.code} — {m.name}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleExport}
          disabled={filtered.length === 0}
          className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#0F172A] rounded-md disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> ส่งออก CSV ({filtered.length})
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3">
          <p className="text-[11px] text-[#64748B]">บันทึกทั้งหมด</p>
          <p className="text-lg font-semibold tabular-nums text-[#0F172A]">{formatNumber(filtered.length)}</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3">
          <p className="text-[11px] text-[#64748B]">ชั่วโมงเดินเครื่องรวม</p>
          <p className="text-lg font-semibold tabular-nums text-[#15803D]">{formatNumber(summary.run, 1)}</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3">
          <p className="text-[11px] text-[#64748B]">ชั่วโมงหยุดซ่อมรวม</p>
          <p className="text-lg font-semibold tabular-nums text-[#B91C1C]">{formatNumber(summary.down, 1)}</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3">
          <p className="text-[11px] text-[#64748B]">ยอดผลิตรวม (ชิ้น)</p>
          <p className="text-lg font-semibold tabular-nums text-[#0F172A]">{formatNumber(summary.out)}</p>
        </div>
        <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3">
          <p className="text-[11px] text-[#64748B]">ของเสียรวม / อัตราของเสีย</p>
          <p className="text-lg font-semibold tabular-nums text-[#0F172A]">
            {formatNumber(summary.defect)} <span className="text-xs font-normal text-[#64748B]">({summary.defectRate.toFixed(2)}%)</span>
          </p>
        </div>
      </div>

      <TableShell>
        <Thead columns={['ทีม / สายงาน', 'วันที่', 'กะ', 'เครื่องจักร', 'ผู้บันทึก', 'สถานะ', 'เดิน / หยุด (ชม.)', 'ผลิต / เสีย', 'อุณหภูมิ', 'ความสั่นสะเทือน']} />
        <tbody>
          {filtered.length === 0 ? (
            <EmptyRow colSpan={10} />
          ) : (
            filtered.slice(0, 500).map((l) => (
              <tr
                key={l.id}
                onClick={() => setSelectedId(l.id)}
                className="border-b border-[#F1F5F9] last:border-b-0 hover:bg-[#F8FAFC] cursor-pointer"
              >
                <td className="px-4 py-3 text-xs text-[#475569]">{teamName(l.teamId)}</td>
                <td className="px-4 py-3 text-xs text-[#0F172A] whitespace-nowrap">{formatThaiDate(l.logDate)}</td>
                <td className="px-4 py-3 text-xs text-[#475569] whitespace-nowrap">{shiftLabel(l.shift)}</td>
                <td className="px-4 py-3">
                  <p className="text-xs font-mono font-medium text-[#0F172A]">{l.machineCode}</p>
                  <p className="text-xs text-[#64748B]">{l.machineName}</p>
                </td>
                <td className="px-4 py-3 text-xs text-[#475569]">{l.operatorName || '—'}</td>
                <td className="px-4 py-3"><MachineStatusBadge status={l.status} /></td>
                <td className="px-4 py-3 text-xs tabular-nums text-[#475569] whitespace-nowrap">
                  {formatNumber(l.runningHours, 1)} / {formatNumber(l.downtimeHours, 1)}
                </td>
                <td className="px-4 py-3 text-xs tabular-nums text-[#475569] whitespace-nowrap">
                  {formatNumber(l.outputUnits)} / {formatNumber(l.defectUnits)}
                </td>
                <td className="px-4 py-3 text-xs tabular-nums text-[#475569] whitespace-nowrap">{formatNumber(l.temperatureC, 1)} °C</td>
                <td className="px-4 py-3 text-xs tabular-nums text-[#475569] whitespace-nowrap">{formatNumber(l.vibrationMmS, 2)} mm/s</td>
              </tr>
            ))
          )}
        </tbody>
      </TableShell>
      {filtered.length > 500 && (
        <p className="text-xs text-[#64748B]">แสดง 500 รายการล่าสุดจากทั้งหมด {formatNumber(filtered.length)} รายการ (ส่งออก CSV เพื่อดูทั้งหมด)</p>
      )}

      <DetailDrawer
        open={!!selected}
        title={selected ? `บันทึก ${selected.machineCode} • ${formatThaiDate(selected.logDate)}` : ''}
        subtitle={selected ? `Log ID: ${selected.id}` : undefined}
        onClose={() => setSelectedId(null)}
      >
        {selected && (
          <>
            <DetailActions
              onEdit={() => actions.onEditLog(selected)}
              onDelete={() => actions.onDeleteLog(selected)}
              editLabel="แก้ไขบันทึก"
              deleteLabel="ลบบันทึก"
              deleteHint="ลบรายงานการทำงานรายการนี้ถาวร (ไม่ปรับชั่วโมงสะสมของเครื่องจักรย้อนหลัง)"
            />

            <DetailSection title="รายละเอียดการบันทึก">
              <DetailRow label="ทีม / สายงาน">{teamName(selected.teamId)}</DetailRow>
              <DetailRow label="Team ID"><span className="font-mono text-xs">{selected.teamId || '—'}</span></DetailRow>
              <DetailRow label="วันที่บันทึก">{formatThaiDate(selected.logDate)} ({selected.logDate})</DetailRow>
              <DetailRow label="กะการทำงาน">{shiftLabel(selected.shift)}</DetailRow>
              <DetailRow label="รหัสเครื่อง">{selected.machineCode}</DetailRow>
              <DetailRow label="ชื่อเครื่องจักร">{selected.machineName}</DetailRow>
              <DetailRow label="ผู้บันทึก">{selected.operatorName || '—'}</DetailRow>
              <DetailRow label="สถานะ"><MachineStatusBadge status={selected.status} /></DetailRow>
              <DetailRow label="ชั่วโมงเดินเครื่อง">{formatNumber(selected.runningHours, 1)} ชม.</DetailRow>
              <DetailRow label="ชั่วโมงหยุดซ่อม">{formatNumber(selected.downtimeHours, 1)} ชม.</DetailRow>
              <DetailRow label="ยอดผลิต">{formatNumber(selected.outputUnits)} ชิ้น</DetailRow>
              <DetailRow label="ของเสีย">{formatNumber(selected.defectUnits)} ชิ้น</DetailRow>
              <DetailRow label="อุณหภูมิ">{formatNumber(selected.temperatureC, 1)} °C</DetailRow>
              <DetailRow label="ความสั่นสะเทือน">{formatNumber(selected.vibrationMmS, 2)} mm/s</DetailRow>
              <DetailRow label="หมายเหตุ">{selected.notes || '—'}</DetailRow>
              <DetailRow label="Machine ID"><span className="font-mono text-xs">{selected.machineId}</span></DetailRow>
              <DetailRow label="ผู้บันทึก (uid)"><span className="font-mono text-xs">{selected.ownerId || '—'}</span></DetailRow>
              <DetailRow label="เวลาที่บันทึก">{formatDateTime(selected.createdAt)}</DetailRow>
            </DetailSection>
          </>
        )}
      </DetailDrawer>
    </div>
  );
}

/* ---------- Alerts ---------- */

export function AlertsPanel({ data, teamFilter, teamName, search, actions }: PanelProps) {
  const q = search.trim().toLowerCase();
  const [statusFilter, setStatusFilter] = useState<'all' | AlertStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const order = { open: 0, in_progress: 1, completed: 2 } as const;
    return data.alerts
      .filter((a) => (teamFilter === 'all' ? true : a.teamId === teamFilter))
      .filter((a) => (statusFilter === 'all' ? true : a.status === statusFilter))
      .filter((a) => {
        if (!q) return true;
        return `${a.machineCode} ${a.machineName} ${a.title} ${a.description} ${a.assignedTo} ${a.resolutionNotes} ${teamName(a.teamId)} ${a.dueDate}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => order[a.status] - order[b.status] || a.dueDate.localeCompare(b.dueDate));
  }, [data.alerts, teamFilter, statusFilter, q, teamName]);

  const summary = useMemo(() => {
    const scoped = data.alerts.filter((a) => (teamFilter === 'all' ? true : a.teamId === teamFilter));
    return {
      total: scoped.length,
      open: scoped.filter((a) => a.status === 'open').length,
      inProgress: scoped.filter((a) => a.status === 'in_progress').length,
      completed: scoped.filter((a) => a.status === 'completed').length,
      overdue: scoped.filter((a) => isAlertOverdue(a)).length,
    };
  }, [data.alerts, teamFilter]);

  const selected = selectedId ? data.alerts.find((a) => a.id === selectedId) || null : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | AlertStatus)}
          aria-label="กรองตามสถานะใบแจ้งซ่อม"
          className="px-3 py-2 text-sm bg-white border border-[#E2E8F0] rounded-md text-[#0F172A] cursor-pointer"
        >
          <option value="all">ทุกสถานะ</option>
          <option value="open">รอดำเนินการ</option>
          <option value="in_progress">กำลังซ่อมบำรุง</option>
          <option value="completed">เสร็จสิ้น</option>
        </select>
        <div className="flex flex-wrap gap-2 text-xs">
          <StatusBadge label={`ทั้งหมด ${summary.total}`} tone="neutral" />
          <StatusBadge label={`รอดำเนินการ ${summary.open}`} tone="red" />
          <StatusBadge label={`กำลังซ่อม ${summary.inProgress}`} tone="amber" />
          <StatusBadge label={`เสร็จสิ้น ${summary.completed}`} tone="green" />
          <StatusBadge label={`เลยกำหนด ${summary.overdue}`} tone={summary.overdue > 0 ? 'red' : 'neutral'} />
        </div>
      </div>

      <TableShell>
        <Thead columns={['ทีม / สายงาน', 'เครื่องจักร', 'ประเภท', 'ความสำคัญ', 'สถานะ', 'หัวข้อ', 'ครบกำหนด', 'ผู้รับผิดชอบ']} />
        <tbody>
          {filtered.length === 0 ? (
            <EmptyRow colSpan={8} />
          ) : (
            filtered.map((a) => (
              <tr
                key={a.id}
                onClick={() => setSelectedId(a.id)}
                className="border-b border-[#F1F5F9] last:border-b-0 hover:bg-[#F8FAFC] cursor-pointer"
              >
                <td className="px-4 py-3 text-xs text-[#475569]">{teamName(a.teamId)}</td>
                <td className="px-4 py-3">
                  <p className="text-xs font-mono font-medium text-[#0F172A]">{a.machineCode}</p>
                  <p className="text-xs text-[#64748B]">{a.machineName}</p>
                </td>
                <td className="px-4 py-3 text-xs text-[#475569]">{alertTypeLabel(a.alertType)}</td>
                <td className="px-4 py-3">
                  <StatusBadge
                    label={alertPriorityLabel(a.priority)}
                    tone={a.priority === 'critical' ? 'red' : a.priority === 'high' ? 'amber' : 'neutral'}
                  />
                </td>
                <td className="px-4 py-3"><AlertStatusBadge status={a.status} /></td>
                <td className="px-4 py-3">
                  <p className="text-xs font-medium text-[#0F172A] max-w-[260px] truncate" title={a.title}>{a.title}</p>
                </td>
                <td className="px-4 py-3 text-xs whitespace-nowrap">
                  <span className={isAlertOverdue(a) ? 'text-[#B91C1C] font-medium' : 'text-[#475569]'}>
                    {formatThaiDate(a.dueDate)}{isAlertOverdue(a) ? ' (เลยกำหนด)' : ''}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-[#475569]">{a.assignedTo || '—'}</td>
              </tr>
            ))
          )}
        </tbody>
      </TableShell>

      <DetailDrawer
        open={!!selected}
        title={selected ? selected.title : ''}
        subtitle={selected ? `Alert ID: ${selected.id}` : undefined}
        onClose={() => setSelectedId(null)}
      >
        {selected && (
          <>
            <DetailActions
              onEdit={() => actions.onEditAlert(selected)}
              onDelete={() => actions.onDeleteAlert(selected)}
              editLabel="แก้ไขใบแจ้งซ่อม"
              deleteLabel="ลบใบแจ้งซ่อม"
              deleteHint="ลบใบแจ้งซ่อมนี้ถาวร รวมถึงประวัติการแก้ไขในเอกสารนี้"
            />

            <DetailSection title="รายละเอียดใบแจ้งซ่อม">
              <DetailRow label="ทีม / สายงาน">{teamName(selected.teamId)}</DetailRow>
              <DetailRow label="Team ID"><span className="font-mono text-xs">{selected.teamId || '—'}</span></DetailRow>
              <DetailRow label="เครื่องจักร">{selected.machineCode} • {selected.machineName}</DetailRow>
              <DetailRow label="Machine ID"><span className="font-mono text-xs">{selected.machineId}</span></DetailRow>
              <DetailRow label="ประเภท">{alertTypeLabel(selected.alertType)} ({selected.alertType})</DetailRow>
              <DetailRow label="ความสำคัญ">{alertPriorityLabel(selected.priority)} ({selected.priority})</DetailRow>
              <DetailRow label="สถานะ">
                <AlertStatusBadge status={selected.status} />
                <span className="ml-1 text-xs text-[#64748B]">({ALERT_STATUS_LABEL[selected.status] || selected.status})</span>
              </DetailRow>
              <DetailRow label="หัวข้อ">{selected.title}</DetailRow>
              <DetailRow label="รายละเอียด">{selected.description || '—'}</DetailRow>
              <DetailRow label="ครบกำหนด">
                <span className={isAlertOverdue(selected) ? 'text-[#B91C1C] font-medium' : ''}>
                  {formatThaiDate(selected.dueDate)} ({selected.dueDate}){isAlertOverdue(selected) ? ' • เลยกำหนด' : ''}
                </span>
              </DetailRow>
              <DetailRow label="ผู้รับผิดชอบ">{selected.assignedTo || '—'}</DetailRow>
              <DetailRow label="บันทึกการแก้ไข">{selected.resolutionNotes || '—'}</DetailRow>
              <DetailRow label="วันที่แก้ไขเสร็จ">{selected.resolvedAt ? formatThaiDate(selected.resolvedAt) : '—'}</DetailRow>
              <DetailRow label="ผู้สร้าง (uid)"><span className="font-mono text-xs">{selected.ownerId || '—'}</span></DetailRow>
              <DetailRow label="สร้างเมื่อ">{formatDateTime(selected.createdAt)}</DetailRow>
              <DetailRow label="อัปเดตล่าสุด">{formatDateTime(selected.updatedAt)}</DetailRow>
            </DetailSection>
          </>
        )}
      </DetailDrawer>
    </div>
  );
}
