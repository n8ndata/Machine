import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  BarChart,
  ReferenceLine,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { Plus, Database, ArrowRight, Wrench } from 'lucide-react';
import {
  ALERT_PRIORITY_META,
  ALERT_STATUS_META,
  MACHINE_STATUS_META,
  MAINTENANCE_IMAGE_PATH,
} from '../lib/constants';
import {
  formatNumber,
  formatShortDate,
  formatThaiDate,
  getPmProgressPercent,
  isAlertOverdue,
  offsetIsoDate,
} from '../lib/utils';
import { KpiReportModal } from './KpiReportModal';
import type { Machine, MachineLog, MaintenanceAlert, MachineStatus } from '../types';

interface DashboardViewProps {
  machines: Machine[];
  logs: MachineLog[];
  alerts: MaintenanceAlert[];
  teamName?: string;
  preparedBy?: string;
  onAddMachine: () => void;
  onAddLog: (machineId?: string) => void;
  onLoadSampleData: () => void;
  seeding: boolean;
  onNavigateAlerts: () => void;
  onOpenAlertUpdate: (alert: MaintenanceAlert) => void;
  canEdit?: boolean;
  sheetMachineNames?: string[];
}

type RangeDays = 7 | 14 | 30;

export function DashboardView({
  machines,
  logs,
  alerts,
  teamName,
  preparedBy,
  onAddMachine,
  onAddLog,
  onLoadSampleData,
  seeding,
  onNavigateAlerts,
  onOpenAlertUpdate,
  canEdit = true,
  sheetMachineNames = [],
}: DashboardViewProps) {
  const [rangeDays, setRangeDays] = useState<RangeDays>(14);
  const [selectedTrendMachineId, setSelectedTrendMachineId] = useState<string>('all');
  const [emptyImgFailed, setEmptyImgFailed] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const selectableMachines =
    sheetMachineNames.length > 0
      ? machines.filter((m) => sheetMachineNames.includes(m.name))
      : machines;

  const rangeStartIso = useMemo(() => offsetIsoDate(-(rangeDays - 1)), [rangeDays]);

  const filteredLogs = useMemo(
    () => logs.filter((l) => l.logDate >= rangeStartIso),
    [logs, rangeStartIso]
  );

  // KPIs
  const statusCounts = useMemo(() => {
    const counts: Record<MachineStatus, number> = {
      running: 0,
      warning: 0,
      down: 0,
      idle: 0,
    };
    machines.forEach((m) => {
      counts[m.status] += 1;
    });
    return counts;
  }, [machines]);

  const totalRunHours = useMemo(
    () => filteredLogs.reduce((sum, l) => sum + l.runningHours, 0),
    [filteredLogs]
  );
  const totalDownHours = useMemo(
    () => filteredLogs.reduce((sum, l) => sum + l.downtimeHours, 0),
    [filteredLogs]
  );
  const totalOutput = useMemo(
    () => filteredLogs.reduce((sum, l) => sum + l.outputUnits, 0),
    [filteredLogs]
  );
  const totalDefects = useMemo(
    () => filteredLogs.reduce((sum, l) => sum + l.defectUnits, 0),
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
  const overdueAlerts = useMemo(
    () => openAlerts.filter((a) => isAlertOverdue(a)),
    [openAlerts]
  );

  // Chart 1: Daily Running vs Downtime Hours
  const dailySeries = useMemo(() => {
    const map = new Map<string, { date: string; label: string; runningHours: number; downtimeHours: number; outputUnits: number }>();
    for (let i = -(rangeDays - 1); i <= 0; i++) {
      const iso = offsetIsoDate(i);
      map.set(iso, {
        date: iso,
        label: formatShortDate(iso),
        runningHours: 0,
        downtimeHours: 0,
        outputUnits: 0,
      });
    }
    filteredLogs.forEach((l) => {
      const row = map.get(l.logDate);
      if (row) {
        row.runningHours = Number((row.runningHours + l.runningHours).toFixed(1));
        row.downtimeHours = Number((row.downtimeHours + l.downtimeHours).toFixed(1));
        row.outputUnits += l.outputUnits;
      }
    });
    return Array.from(map.values());
  }, [filteredLogs, rangeDays]);

  // Chart 2: Machine Status Distribution
  const statusPieData = useMemo(() => {
    const keys: MachineStatus[] = ['running', 'warning', 'down', 'idle'];
    return keys
      .map((status) => ({
        status,
        name: MACHINE_STATUS_META[status].label,
        value: statusCounts[status],
        color: MACHINE_STATUS_META[status].chartColor,
      }))
      .filter((d) => d.value > 0);
  }, [statusCounts]);

  // Chart 3: PM Progress % per Machine
  const pmBarData = useMemo(() => {
    return [...machines]
      .map((m) => ({
        id: m.id,
        code: m.code,
        name: m.name,
        pct: getPmProgressPercent(m),
        hoursSince: m.hoursSinceLastPm,
        interval: m.pmIntervalHours,
      }))
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 8);
  }, [machines]);

  // Chart 4: Temperature & Vibration Trend
  const activeTrendMachine = useMemo(
    () => selectableMachines.find((m) => m.id === selectedTrendMachineId) || null,
    [selectableMachines, selectedTrendMachineId]
  );

  const telemetrySeries = useMemo(() => {
    const relevant =
      selectedTrendMachineId === 'all'
        ? filteredLogs
        : filteredLogs.filter((l) => l.machineId === selectedTrendMachineId);

    const byDate = new Map<string, { temps: number[]; vibs: number[] }>();
    relevant.forEach((l) => {
      const bucket = byDate.get(l.logDate) ?? { temps: [], vibs: [] };
      bucket.temps.push(l.temperatureC);
      bucket.vibs.push(l.vibrationMmS);
      byDate.set(l.logDate, bucket);
    });
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([iso, b]) => ({
        label: formatShortDate(iso),
        temp: Number((b.temps.reduce((s, x) => s + x, 0) / b.temps.length).toFixed(1)),
        vib: Number((b.vibs.reduce((s, x) => s + x, 0) / b.vibs.length).toFixed(2)),
      }));
  }, [filteredLogs, selectedTrendMachineId]);

  const urgentAlerts = useMemo(() => {
    const weight = { critical: 0, high: 1, normal: 2 };
    return [...openAlerts]
      .sort((a, b) => {
        const ao = isAlertOverdue(a) ? -1 : 0;
        const bo = isAlertOverdue(b) ? -1 : 0;
        if (ao !== bo) return ao - bo;
        if (weight[a.priority] !== weight[b.priority]) return weight[a.priority] - weight[b.priority];
        return a.dueDate.localeCompare(b.dueDate);
      })
      .slice(0, 6);
  }, [openAlerts]);

  // Empty state when user has no machines yet
  if (machines.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#475569] mb-2">เริ่มต้นใช้งานระบบ</p>
            <h2
              className="text-2xl sm:text-3xl font-semibold text-[#0F172A] tracking-tight mb-4"
              style={{ textWrap: 'balance' }}
            >
              ยังไม่มีข้อมูลเครื่องจักรในโรงงานของคุณ
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed mb-8 max-w-lg">
              เพิ่มเครื่องจักรรายการแรกเพื่อเริ่มบันทึกชั่วโมงทำงาน ตรวจวัดอุณหภูมิ/ความสั่นสะเทือน
              และรับแจ้งเตือนรอบซ่อมบำรุง หรือโหลดชุดข้อมูลตัวอย่าง 6 เครื่องเพื่อทดลองดูกราฟวิเคราะห์ได้ทันที
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {canEdit && (
                <button
                  type="button"
                  onClick={onAddMachine}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F172A] hover:bg-[#1E293B] text-white text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  เพิ่มเครื่องจักรแรก
                </button>
              )}
              {canEdit && (
                <button
                  type="button"
                  onClick={onLoadSampleData}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-[#F8FAFC] disabled:opacity-60 text-[#0F172A] border border-[#E2E8F0] text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Database className="w-4 h-4" />
                  {seeding ? 'กำลังโหลดข้อมูล...' : 'โหลดข้อมูลตัวอย่าง (6 เครื่อง)'}
                </button>
              )}
            </div>
          </div>
          <div className="lg:col-span-5 bg-[#E2E8F0] min-h-[240px] lg:min-h-[340px]">
            {!emptyImgFailed ? (
              <img
                src={MAINTENANCE_IMAGE_PATH}
                alt="อุปกรณ์ตรวจวัดและตรวจสอบซ่อมบำรุงเครื่องจักร"
                referrerPolicy="no-referrer"
                onError={() => setEmptyImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#F1F5F9] text-[#64748B]">
                <Wrench className="w-12 h-12" />
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Toolbar: Range filter */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-sm text-[#475569]">
          ข้อมูลสรุปช่วง <span className="font-medium text-[#0F172A] tabular-nums">{rangeDays}</span> วันล่าสุด
          <span className="mx-2 text-[#CBD5E1]" aria-hidden="true">·</span>
          บันทึกรวม <span className="font-mono tabular-nums text-[#0F172A]">{formatNumber(filteredLogs.length)}</span> รายการ
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            ส่งออกรายงาน KPI
          </button>
        </div>

        <div
          className="inline-flex items-center p-1 bg-[#E2E8F0]/60 rounded-md self-start sm:self-auto"
          role="group"
          aria-label="ช่วงเวลาของกราฟ"
        >
          {([7, 14, 30] as RangeDays[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setRangeDays(d)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                rangeDays === d
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {d} วัน
            </button>
          ))}
        </div>
      </div>

      {/* 4-column flat KPI strip separated by hairline borders */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-[#E2E8F0] rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-[#64748B]">เครื่องจักรทั้งหมด</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {formatNumber(machines.length)}
          </p>
          <p className="mt-2 text-xs text-[#475569] tabular-nums">
            ทำงาน <span className="font-medium text-[#15803D]">{statusCounts.running}</span>
            <span className="mx-1.5 text-[#CBD5E1]">·</span>
            เฝ้าระวัง <span className="font-medium text-[#B45309]">{statusCounts.warning}</span>
            <span className="mx-1.5 text-[#CBD5E1]">·</span>
            หยุดซ่อม <span className="font-medium text-[#B91C1C]">{statusCounts.down}</span>
          </p>
        </div>

        <div className="p-5 sm:p-6 sm:border-t xl:border-t-0 border-[#E2E8F0]">
          <p className="text-xs font-medium text-[#64748B]">อัตราพร้อมใช้งาน ({rangeDays} วัน)</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {formatNumber(availabilityPct, 1)}%
          </p>
          <p className="mt-2 text-xs text-[#475569] tabular-nums">
            ยอดผลิต {formatNumber(totalOutput)} ชิ้น
            <span className="mx-1.5 text-[#CBD5E1]">·</span>
            ของเสีย {formatNumber(defectRatePct, 1)}%
          </p>
        </div>

        <div className="p-5 sm:p-6 sm:border-t xl:border-t-0 border-[#E2E8F0]">
          <p className="text-xs font-medium text-[#64748B]">ชั่วโมงเดินเครื่องรวม</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {formatNumber(totalRunHours, 1)}
            <span className="text-sm font-normal text-[#64748B] ml-1">ชม.</span>
          </p>
          <p className="mt-2 text-xs text-[#475569] tabular-nums">
            เวลาหยุดซ่อมสะสม{' '}
            <span className={totalDownHours > 0 ? 'font-medium text-[#B91C1C]' : 'text-[#0F172A]'}>
              {formatNumber(totalDownHours, 1)} ชม.
            </span>
          </p>
        </div>

        <div className="p-5 sm:p-6 sm:border-t xl:border-t-0 border-[#E2E8F0]">
          <p className="text-xs font-medium text-[#64748B]">แจ้งเตือนซ่อมบำรุงค้าง</p>
          <p className="mt-2 text-3xl font-semibold font-mono tabular-nums text-[#0F172A]">
            {formatNumber(openAlerts.length)}
            <span className="text-sm font-normal text-[#64748B] ml-1">รายการ</span>
          </p>
          <p className="mt-2 text-xs text-[#475569] tabular-nums">
            {overdueAlerts.length > 0 ? (
              <span className="font-medium text-[#B91C1C]">
                เกินกำหนด {overdueAlerts.length} รายการ
              </span>
            ) : (
              <span>ไม่มีรายการเกินกำหนด</span>
            )}
          </p>
        </div>
      </section>

      {/* Row 1 Charts: Daily Operating Hours (2/3) + Status Breakdown Donut (1/3) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-8 bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                ชั่วโมงเดินเครื่องและเวลาหยุดซ่อมรายวัน
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                เปรียบเทียบชั่วโมงทำงานจริงกับ Downtime เพื่อติดตามประสิทธิภาพการผลิต
              </p>
            </div>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">หน่วย: ชั่วโมง</span>
          </div>

          <div className="h-[290px] w-full flex-1">
            {filteredLogs.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center border border-dashed border-[#E2E8F0] rounded-md p-6">
                <p className="text-sm text-[#475569] mb-3">ยังไม่มีบันทึกรายงานในช่วง {rangeDays} วันนี้</p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onAddLog()}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-md cursor-pointer"
                  >
                    บันทึกรายงานแรก
                  </button>
                )}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dailySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '6px',
                      fontSize: '12px',
                      boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      `${formatNumber(Number(value), 1)} ชม.`,
                      name === 'runningHours' ? 'ชั่วโมงเดินเครื่อง' : 'ชั่วโมงหยุดซ่อม',
                    ]}
                  />
                  <Legend
                    formatter={(value) =>
                      value === 'runningHours' ? 'ชั่วโมงเดินเครื่อง' : 'ชั่วโมงหยุดซ่อม'
                    }
                    wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  />
                  <Bar
                    dataKey="runningHours"
                    stackId="hours"
                    fill="#1D4ED8"
                    radius={[0, 0, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="downtimeHours"
                    stackId="hours"
                    fill="#DC2626"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={28}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="xl:col-span-4 bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#0F172A]">สัดส่วนสถานะเครื่องจักร</h2>
            <p className="text-xs text-[#64748B] mt-0.5">สถานะปัจจุบันของเครื่องจักรทั้งหมด</p>
          </div>

          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusPieData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={2}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                >
                  {statusPieData.map((entry) => (
                    <Cell key={entry.status} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    `${formatNumber(Number(value))} เครื่อง`,
                    String(name),
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 pt-4 border-t border-[#E2E8F0] space-y-2.5">
            {(['running', 'warning', 'down', 'idle'] as MachineStatus[]).map((st) => {
              const count = statusCounts[st];
              const pct = machines.length > 0 ? Math.round((count / machines.length) * 100) : 0;
              return (
                <div key={st} className="flex items-center justify-between text-sm">
                  <span className={`font-medium ${MACHINE_STATUS_META[st].textColor}`}>
                    {MACHINE_STATUS_META[st].label}
                  </span>
                  <span className="font-mono tabular-nums text-[#0F172A] text-xs">
                    {count} เครื่อง{' '}
                    <span className="text-[#64748B]">({pct}%)</span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Row 2 Charts: PM Threshold Progress + Temperature & Vibration Trend */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col">
          <div className="flex items-baseline justify-between gap-2 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                ชั่วโมงสะสมเทียบเกณฑ์ซ่อมบำรุง (PM)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                เครื่องที่เข้าใกล้ 90% หรือเกิน 100% ควรวางแผนหยุดซ่อมบำรุง
              </p>
            </div>
            <span className="text-xs font-mono text-[#64748B]">% ของรอบ PM</span>
          </div>

          <div className="h-[270px] w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={pmBarData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, (dataMax: number) => Math.max(110, dataMax)]}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis
                  type="category"
                  dataKey="code"
                  width={68}
                  tick={{ fontSize: 11, fill: '#0F172A', fontFamily: 'IBM Plex Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2E8F0',
                    borderRadius: '6px',
                    fontSize: '12px',
                  }}
                  formatter={(value: unknown, _name: unknown, props: { payload?: { hoursSince?: number; interval?: number } }) => [
                    `${formatNumber(Number(value))}% (${formatNumber(props.payload?.hoursSince ?? 0, 1)} / ${formatNumber(props.payload?.interval ?? 0)} ชม.)`,
                    'ความคืบหน้า PM',
                  ]}
                />
                <ReferenceLine x={90} stroke="#D97706" strokeDasharray="4 4" label={{ value: '90%', position: 'top', fontSize: 10, fill: '#B45309' }} />
                <ReferenceLine x={100} stroke="#DC2626" strokeDasharray="4 4" label={{ value: '100%', position: 'top', fontSize: 10, fill: '#B91C1C' }} />
                <Bar dataKey="pct" radius={[0, 3, 3, 0]} maxBarSize={20}>
                  {pmBarData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={entry.pct >= 100 ? '#DC2626' : entry.pct >= 90 ? '#D97706' : '#0F172A'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-[#E2E8F0] rounded-lg p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                แนวโน้มอุณหภูมิและความสั่นสะเทือน
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {activeTrendMachine
                  ? `เกณฑ์แจ้งเตือน: ${activeTrendMachine.tempLimitC}°C · ${activeTrendMachine.vibrationLimitMmS} mm/s`
                  : 'ค่าเฉลี่ยจากบันทึกทุกเครื่องในช่วงเวลาที่เลือก'}
              </p>
            </div>
            <select
              aria-label="เลือกเครื่องจักรสำหรับกราฟแนวโน้ม"
              value={selectedTrendMachineId}
              onChange={(e) => setSelectedTrendMachineId(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-[#E2E8F0] rounded-md cursor-pointer max-w-[200px]"
            >
              <option value="all">ทุกเครื่อง (ค่าเฉลี่ย)</option>
              {selectableMachines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.code} — {m.name}
                </option>
              ))}
            </select>
          </div>

          <div className="h-[270px] w-full flex-1">
            {telemetrySeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-[#64748B] border border-dashed border-[#E2E8F0] rounded-md">
                ไม่มีข้อมูลตรวจวัดสำหรับตัวกรองนี้
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={telemetrySeries} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="temp"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    yAxisId="vib"
                    orientation="right"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                    formatter={(value: unknown, name: unknown) => [
                      name === 'temp'
                        ? `${formatNumber(Number(value), 1)} °C`
                        : `${formatNumber(Number(value), 2)} mm/s`,
                      name === 'temp' ? 'อุณหภูมิเฉลี่ย' : 'ความสั่นสะเทือน',
                    ]}
                  />
                  <Legend
                    formatter={(value) =>
                      value === 'temp' ? 'อุณหภูมิ (°C)' : 'ความสั่นสะเทือน (mm/s)'
                    }
                    wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                  />
                  {activeTrendMachine && (
                    <ReferenceLine
                      yAxisId="temp"
                      y={activeTrendMachine.tempLimitC}
                      stroke="#DC2626"
                      strokeDasharray="4 4"
                    />
                  )}
                  <Line
                    yAxisId="temp"
                    type="monotone"
                    dataKey="temp"
                    stroke="#DC2626"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                  <Line
                    yAxisId="vib"
                    type="monotone"
                    dataKey="vib"
                    stroke="#1D4ED8"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>

      {/* Actionable Maintenance Queue Table */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              รายการแจ้งเตือนซ่อมบำรุงที่ต้องดำเนินการ
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              เรียงตามกำหนดวันและระดับความสำคัญ
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateAlerts}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>ดูทั้งหมด</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {urgentAlerts.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[#64748B]">
            ไม่มีรายการแจ้งเตือนซ่อมบำรุงค้างดำเนินการ เครื่องจักรอยู่ในสภาพพร้อมใช้งาน
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-medium text-[#475569]">
                  <th className="py-3 px-6 whitespace-nowrap">เครื่องจักร</th>
                  <th className="py-3 px-4 whitespace-nowrap">หัวข้อแจ้งเตือน</th>
                  <th className="py-3 px-4 whitespace-nowrap">ระดับความสำคัญ</th>
                  <th className="py-3 px-4 whitespace-nowrap">สถานะ</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">กำหนดดำเนินการ</th>
                  <th className="py-3 px-6 whitespace-nowrap text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {urgentAlerts.map((alert) => {
                  const overdue = isAlertOverdue(alert);
                  return (
                    <tr key={alert.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-6 whitespace-nowrap">
                        <span className="font-mono font-medium text-[#0F172A] text-xs">
                          {alert.machineCode}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 max-w-[320px]">
                        <p className="font-medium text-[#0F172A] truncate">{alert.title}</p>
                        <p className="text-xs text-[#64748B] truncate mt-0.5">
                          {alert.assignedTo || 'ยังไม่ระบุช่างผู้รับผิดชอบ'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`text-xs font-medium ${ALERT_PRIORITY_META[alert.priority].textColor}`}>
                          {ALERT_PRIORITY_META[alert.priority].label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={`text-xs font-medium ${ALERT_STATUS_META[alert.status].textColor}`}>
                          {ALERT_STATUS_META[alert.status].label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right font-mono tabular-nums text-xs">
                        <span className={overdue ? 'text-[#B91C1C] font-semibold' : 'text-[#475569]'}>
                          {formatThaiDate(alert.dueDate)}
                        </span>
                        {overdue && (
                          <span className="block text-[11px] text-[#B91C1C] font-sans">เกินกำหนด</span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 whitespace-nowrap text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onOpenAlertUpdate(alert)}
                            className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] cursor-pointer whitespace-nowrap"
                          >
                            อัปเดตงาน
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
      </section>

      {reportOpen && (
        <KpiReportModal
          machines={machines}
          logs={logs}
          alerts={alerts}
          rangeDays={rangeDays}
          teamName={teamName}
          preparedBy={preparedBy}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}
