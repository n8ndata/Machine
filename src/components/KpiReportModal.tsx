import { useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import {
  ALERT_PRIORITY_META,
  ALERT_STATUS_META,
  MACHINE_STATUS_META,
} from '../lib/constants';
import {
  formatNumber,
  formatThaiDate,
  offsetIsoDate,
} from '../lib/utils';
import type { Machine, MachineLog, MaintenanceAlert, MachineStatus } from '../types';

interface KpiReportModalProps {
  machines: Machine[];
  logs: MachineLog[];
  alerts: MaintenanceAlert[];
  rangeDays: number;
  teamName?: string;
  preparedBy?: string;
  onClose: () => void;
}

type RangeDays = 7 | 14 | 30;

const STATUS_ORDER: MachineStatus[] = ['running', 'warning', 'down', 'idle'];

export function KpiReportModal({
  machines,
  logs,
  alerts,
  rangeDays,
  teamName,
  preparedBy,
  onClose,
}: KpiReportModalProps) {
  const [printing, setPrinting] = useState(false);

  const rangeStartIso = useMemo(() => offsetIsoDate(-(rangeDays - 1)), [rangeDays]);

  const filteredLogs = useMemo(
    () => logs.filter((l) => l.logDate >= rangeStartIso),
    [logs, rangeStartIso]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<MachineStatus, number> = { running: 0, warning: 0, down: 0, idle: 0 };
    machines.forEach((m) => {
      counts[m.status] += 1;
    });
    return counts;
  }, [machines]);

  const totalRunHours = useMemo(
    () => filteredLogs.reduce((s, l) => s + l.runningHours, 0),
    [filteredLogs]
  );
  const totalDownHours = useMemo(
    () => filteredLogs.reduce((s, l) => s + l.downtimeHours, 0),
    [filteredLogs]
  );
  const totalOutput = useMemo(
    () => filteredLogs.reduce((s, l) => s + l.outputUnits, 0),
    [filteredLogs]
  );
  const totalDefects = useMemo(
    () => filteredLogs.reduce((s, l) => s + l.defectUnits, 0),
    [filteredLogs]
  );
  const availabilityPct = useMemo(() => {
    const denom = totalRunHours + totalDownHours;
    if (denom <= 0) return 0;
    return (totalRunHours / denom) * 100;
  }, [totalRunHours, totalDownHours]);
  const defectRatePct = useMemo(() => {
    if (totalOutput <= 0) return 0;
    return (totalDefects / totalOutput) * 100;
  }, [totalOutput, totalDefects]);

  const openAlerts = useMemo(
    () => alerts.filter((a) => a.status !== 'completed'),
    [alerts]
  );

  const pmRows = useMemo(
    () =>
      [...machines]
        .map((m) => ({
          code: m.code,
          name: m.name,
          interval: m.pmIntervalHours,
          since: m.hoursSinceLastPm,
          pct: m.pmIntervalHours > 0 ? (m.hoursSinceLastPm / m.pmIntervalHours) * 100 : 0,
        }))
        .sort((a, b) => b.pct - a.pct)
        .slice(0, 6),
    [machines]
  );

  const handlePrint = () => {
    const el = document.getElementById('machlog-kpi-report');
    if (el) {
      const printableHeightPx = (297 - 20) * (96 / 25.4); // A4 minus 10mm margins top+bottom
      const body = document.getElementById('machlog-kpi-body');
      const contentHeight = body ? body.scrollHeight : el.scrollHeight;
      const scale =
        contentHeight > printableHeightPx
          ? Math.max(0.5, printableHeightPx / contentHeight)
          : 1;
      // Use zoom (affects layout) instead of transform (visual only),
      // so the browser paginates the scaled content on a single page.
      (el.style as any).zoom = String(scale);
    }
    setPrinting(true);
    const cleanup = () => {
      if (el) {
        (el.style as any).zoom = '';
      }
      setPrinting(false);
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.setTimeout(() => {
      window.print();
    }, 50);
  };

  const today = new Date();
  const printedAt = `${today.getDate()}/${today.getMonth() + 1}/${today.getFullYear() + 543}`;

  const kpiCards = [
    { label: 'อัตราพร้อมใช้งาน', value: `${formatNumber(availabilityPct, 1)}%` },
    { label: 'ชั่วโมงเดินเครื่อง', value: `${formatNumber(totalRunHours, 1)} ชม.` },
    { label: 'เวลาหยุดซ่อม', value: `${formatNumber(totalDownHours, 1)} ชม.` },
    { label: 'ยอดผลิตรวม', value: `${formatNumber(totalOutput)} ชิ้น` },
    { label: 'ของเสีย', value: `${formatNumber(totalDefects)} ชิ้น` },
    { label: 'อัตราของเสีย', value: `${formatNumber(defectRatePct, 2)}%` },
    { label: 'เครื่องทำงานปกติ', value: `${formatNumber(statusCounts.running)} เครื่อง` },
    { label: 'เครื่องหยุดซ่อม', value: `${formatNumber(statusCounts.down)} เครื่อง` },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 print:p-0 print:bg-white">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #machlog-kpi-report, #machlog-kpi-report * { visibility: visible !important; }
          #machlog-kpi-report {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100%;
            margin: 0 !important;
            padding: 8px !important;
            box-shadow: none !important;
          }
          .no-print { display: none !important; }
          @page { margin: 10mm; size: A4; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div
        id="machlog-kpi-report"
        className="bg-white w-full max-w-[900px] max-h-[90vh] overflow-auto rounded-lg shadow-2xl print:max-h-none print:overflow-visible print:max-w-none"
      >
        {/* Toolbar */}
        <div className="no-print flex items-center justify-between px-6 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          <p className="text-sm font-medium text-[#0F172A]">รายงาน KPI เครื่องจักร</p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              disabled={printing}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-md cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {printing ? 'กำลังเตรียม...' : 'พิมพ์ / บันทึก PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิด"
              className="p-2 text-[#64748B] hover:text-[#0F172A] hover:bg-[#E2E8F0] rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Report body */}
        <div id="machlog-kpi-body" className="px-6 py-4 text-[#0F172A] text-sm">
          {/* Header */}
          <div className="text-center border-b-2 border-[#0F172A] pb-3 mb-3">
            <p className="text-[11px] font-medium text-[#64748B] tracking-wide uppercase">
              MachLog — รายงานประสิทธิภาพเครื่องจักร (KPI)
            </p>
            <h1 className="text-lg font-bold mt-0.5">รายงาน KPI เครื่องจักรสำหรับหัวหน้างาน</h1>
            <p className="text-xs text-[#475569] mt-0.5">
              ช่วงข้อมูล: {formatThaiDate(rangeStartIso)} — {formatThaiDate(offsetIsoDate(0))}
              {' '}({rangeDays} วันล่าสุด)
            </p>
          </div>

          {/* Info grid */}
          <table className="w-full text-xs mb-3 border border-[#E2E8F0]">
            <tbody>
              <tr className="border-b border-[#E2E8F0]">
                <td className="px-2 py-1 font-medium bg-[#F8FAFC] w-1/4">ทีม/สายงาน</td>
                <td className="px-2 py-1 w-1/4">{teamName || '—'}</td>
                <td className="px-2 py-1 font-medium bg-[#F8FAFC] w-1/4">ผู้จัดทำ</td>
                <td className="px-2 py-1 w-1/4">{preparedBy || '—'}</td>
              </tr>
              <tr className="border-b border-[#E2E8F0]">
                <td className="px-2 py-1 font-medium bg-[#F8FAFC]">วันที่จัดทำ</td>
                <td className="px-2 py-1">{printedAt}</td>
                <td className="px-2 py-1 font-medium bg-[#F8FAFC]">จำนวนบันทึก</td>
                <td className="px-2 py-1">{formatNumber(filteredLogs.length)} รายการ</td>
              </tr>
              <tr>
                <td className="px-2 py-1 font-medium bg-[#F8FAFC]">จำนวนเครื่องจักร</td>
                <td className="px-2 py-1">{formatNumber(machines.length)} เครื่อง</td>
                <td className="px-2 py-1 font-medium bg-[#F8FAFC]">ใบแจ้งซ่อมค้าง</td>
                <td className="px-2 py-1">{formatNumber(openAlerts.length)} รายการ</td>
              </tr>
            </tbody>
          </table>

          {/* KPI section */}
          <h2 className="text-sm font-semibold border-b border-[#0F172A] pb-0.5 mb-2">
            1. สรุป KPI หลัก
          </h2>
          <div className="grid grid-cols-4 gap-2 mb-3">
            {kpiCards.map((k) => (
              <div key={k.label} className="border border-[#E2E8F0] rounded-md p-2">
                <p className="text-[10px] text-[#64748B] leading-tight">{k.label}</p>
                <p className="text-sm font-semibold font-mono tabular-nums mt-0.5">{k.value}</p>
              </div>
            ))}
          </div>

          {/* Two-column: status distribution + PM progress */}
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <h2 className="text-sm font-semibold border-b border-[#0F172A] pb-0.5 mb-2">
                2. สัดส่วนสถานะเครื่องจักร
              </h2>
              <table className="w-full text-xs border border-[#E2E8F0]">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[10px] font-medium text-[#475569]">
                    <th className="py-1 px-2 text-left">สถานะ</th>
                    <th className="py-1 px-2 text-right">จำนวน</th>
                    <th className="py-1 px-2 text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {STATUS_ORDER.map((st) => {
                    const count = statusCounts[st];
                    const pct = machines.length > 0 ? (count / machines.length) * 100 : 0;
                    return (
                      <tr key={st}>
                        <td className="py-1 px-2">{MACHINE_STATUS_META[st].label}</td>
                        <td className="py-1 px-2 text-right font-mono tabular-nums">{formatNumber(count)}</td>
                        <td className="py-1 px-2 text-right font-mono tabular-nums">{formatNumber(pct, 1)}%</td>
                      </tr>
                    );
                  })}
                  <tr className="font-medium bg-[#F8FAFC]">
                    <td className="py-1 px-2">รวม</td>
                    <td className="py-1 px-2 text-right font-mono tabular-nums">{formatNumber(machines.length)}</td>
                    <td className="py-1 px-2 text-right font-mono tabular-nums">100.0%</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <h2 className="text-sm font-semibold border-b border-[#0F172A] pb-0.5 mb-2">
                3. ความคืบหน้า PM (6 อันดับแรก)
              </h2>
              <table className="w-full text-xs border border-[#E2E8F0]">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[10px] font-medium text-[#475569]">
                    <th className="py-1 px-2 text-left">รหัส</th>
                    <th className="py-1 px-2 text-right">สะสม</th>
                    <th className="py-1 px-2 text-right">รอบ</th>
                    <th className="py-1 px-2 text-right">%</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {pmRows.map((r) => (
                    <tr key={r.code}>
                      <td className="py-1 px-2 font-mono text-[10px]">{r.code}</td>
                      <td className="py-1 px-2 text-right font-mono tabular-nums">{formatNumber(r.since, 0)}</td>
                      <td className="py-1 px-2 text-right font-mono tabular-nums">{formatNumber(r.interval)}</td>
                      <td className="py-1 px-2 text-right font-mono tabular-nums">{formatNumber(r.pct, 0)}%</td>
                    </tr>
                  ))}
                  {pmRows.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-2 text-center text-[#64748B]">ไม่มีข้อมูล</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Alerts */}
          <h2 className="text-sm font-semibold border-b border-[#0F172A] pb-0.5 mb-2">
            4. ใบแจ้งซ่อมค้าง ({openAlerts.length} รายการ)
          </h2>
          <table className="w-full text-xs border border-[#E2E8F0] mb-3">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[10px] font-medium text-[#475569]">
                <th className="py-1 px-2 text-left">เครื่อง</th>
                <th className="py-1 px-2 text-left">หัวข้อ</th>
                <th className="py-1 px-2 text-left">ประเภท</th>
                <th className="py-1 px-2 text-left">ระดับ</th>
                <th className="py-1 px-2 text-left">สถานะ</th>
                <th className="py-1 px-2 text-right">กำหนด</th>
                <th className="py-1 px-2 text-left">ผู้รับผิดชอบ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {openAlerts.slice(0, 6).map((a) => (
                <tr key={a.id}>
                  <td className="py-1 px-2 font-mono text-[10px]">{a.machineCode}</td>
                  <td className="py-1 px-2">{a.title}</td>
                  <td className="py-1 px-2">{a.alertType === 'preventive' ? 'PM' : a.alertType === 'corrective' ? 'CM' : 'ตรวจสอบ'}</td>
                  <td className="py-1 px-2">{ALERT_PRIORITY_META[a.priority].label}</td>
                  <td className="py-1 px-2">{ALERT_STATUS_META[a.status].label}</td>
                  <td className="py-1 px-2 text-right tabular-nums">{formatThaiDate(a.dueDate)}</td>
                  <td className="py-1 px-2">{a.assignedTo || '—'}</td>
                </tr>
              ))}
              {openAlerts.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-2 text-center text-[#64748B]">ไม่มีใบแจ้งซ่อมค้าง</td>
                </tr>
              )}
              {openAlerts.length > 6 && (
                <tr className="text-[#64748B] italic">
                  <td colSpan={7} className="py-1 px-2 text-center">... และอีก {openAlerts.length - 6} รายการ</td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Signatures */}
          <div className="grid grid-cols-2 gap-8 mt-3 pt-2">
            <div className="text-center">
              <div className="border-t border-[#0F172A] pt-1 mx-6" />
              <p className="text-[11px] text-[#475569] mt-0.5">ผู้จัดทำรายงาน</p>
              <p className="text-[10px] text-[#94A3B8] mt-0.5">( {preparedBy || '....................'} )</p>
            </div>
            <div className="text-center">
              <div className="border-t border-[#0F172A] pt-1 mx-6" />
              <p className="text-[11px] text-[#475569] mt-0.5">หัวหน้างาน / ผู้อนุมัติ</p>
              <p className="text-[10px] text-[#94A3B8] mt-0.5">( .................... )</p>
            </div>
          </div>

          <p className="text-[9px] text-[#94A3B8] text-center mt-2">
            สร้างโดยระบบ MachLog — {printedAt}
          </p>
        </div>
      </div>
    </div>
  );
}