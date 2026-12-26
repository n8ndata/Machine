import type {
  AlertFormInput,
  AlertPriority,
  AlertStatus,
  AlertType,
  LogFormInput,
  MachineFormInput,
  MachineStatus,
  ShiftType,
} from '../types';
import { offsetIsoDate, safeId } from './utils';

export interface SampleMachineSeed extends MachineFormInput {
  id: string;
  lastLogDate: string;
}

export interface SampleLogSeed extends Omit<LogFormInput, 'machineId'> {
  id: string;
  machineId: string;
  machineCode: string;
  machineName: string;
}

export interface SampleAlertSeed extends Omit<AlertFormInput, 'machineId'> {
  id: string;
  machineId: string;
  machineCode: string;
  machineName: string;
  alertType: AlertType;
  priority: AlertPriority;
  status: AlertStatus;
  resolutionNotes: string;
  resolvedAt: string;
}

export interface SampleFactoryBundle {
  machines: SampleMachineSeed[];
  logs: SampleLogSeed[];
  alerts: SampleAlertSeed[];
}

export function buildSampleFactoryData(operatorFallback: string): SampleFactoryBundle {
  const operator = (operatorFallback || 'ช่างเทคนิคสาย A').slice(0, 80);

  const sampleMachines: SampleMachineSeed[] = [
    {
      id: safeId('mch'),
      code: 'CNC-01',
      name: 'เครื่องกลึง CNC แกนคู่ 01',
      zone: 'สายการผลิต A (กลึง-กัด CNC)',
      category: 'เครื่องกลึง CNC',
      model: 'DMU-50 Eco',
      status: 'running',
      pmIntervalHours: 500,
      accumulatedHours: 2420,
      hoursSinceLastPm: 310,
      tempLimitC: 75,
      vibrationLimitMmS: 4.5,
      lastMaintenanceDate: offsetIsoDate(-38),
      lastLogDate: offsetIsoDate(0),
      notes: 'เครื่องหลักสำหรับงานกลึงเพลาละเอียด',
    },
    {
      id: safeId('mch'),
      code: 'CNC-02',
      name: 'เครื่องกัด CNC 5 แกน 02',
      zone: 'สายการผลิต A (กลึง-กัด CNC)',
      category: 'เครื่องกลึง CNC',
      model: 'VMC-850B',
      status: 'warning',
      pmIntervalHours: 400,
      accumulatedHours: 1865,
      hoursSinceLastPm: 378,
      tempLimitC: 72,
      vibrationLimitMmS: 4.0,
      lastMaintenanceDate: offsetIsoDate(-52),
      lastLogDate: offsetIsoDate(0),
      notes: 'อุณหภูมิแกน Spindle เริ่มสูงขึ้นเล็กน้อย ใกล้ครบ PM',
    },
    {
      id: safeId('mch'),
      code: 'PRS-01',
      name: 'เครื่องปั๊มไฮดรอลิก 200 ตัน',
      zone: 'สายการผลิต B (ปั๊มขึ้นรูป)',
      category: 'เครื่องปั๊มไฮดรอลิก',
      model: 'HP-200S',
      status: 'down',
      pmIntervalHours: 350,
      accumulatedHours: 3110,
      hoursSinceLastPm: 368,
      tempLimitC: 68,
      vibrationLimitMmS: 5.0,
      lastMaintenanceDate: offsetIsoDate(-64),
      lastLogDate: offsetIsoDate(0),
      notes: 'หยุดเครื่องรอเปลี่ยนซีลกระบอกไฮดรอลิกหลัก',
    },
    {
      id: safeId('mch'),
      code: 'WLD-01',
      name: 'แขนกลเชื่อมอัตโนมัติ R1',
      zone: 'สายการผลิต C (เชื่อม-ประกอบ)',
      category: 'แขนกลเชื่อมอัตโนมัติ',
      model: 'ARC-Mate 120i',
      status: 'running',
      pmIntervalHours: 600,
      accumulatedHours: 1540,
      hoursSinceLastPm: 225,
      tempLimitC: 85,
      vibrationLimitMmS: 3.5,
      lastMaintenanceDate: offsetIsoDate(-25),
      lastLogDate: offsetIsoDate(0),
      notes: 'เชื่อมโครงฐานเหล็กประจำวัน ทำงานเสถียรดี',
    },
    {
      id: safeId('mch'),
      code: 'CMP-01',
      name: 'ปั๊มลมสกรูอุตสาหกรรม 75kW',
      zone: 'ระบบสาธารณูปโภคโรงงาน',
      category: 'ปั๊มลมอุตสาหกรรม',
      model: 'GA-75 VSD',
      status: 'running',
      pmIntervalHours: 800,
      accumulatedHours: 4920,
      hoursSinceLastPm: 640,
      tempLimitC: 92,
      vibrationLimitMmS: 4.5,
      lastMaintenanceDate: offsetIsoDate(-45),
      lastLogDate: offsetIsoDate(-1),
      notes: 'จ่ายแรงดันลมหลักทั้งโรงงาน 7.2 bar',
    },
    {
      id: safeId('mch'),
      code: 'PKR-01',
      name: 'เครื่องบรรจุกล่องอัตโนมัติ',
      zone: 'สายบรรจุภัณฑ์และคลังสินค้า',
      category: 'เครื่องบรรจุอัตโนมัติ',
      model: 'PACK-PRO 40',
      status: 'idle',
      pmIntervalHours: 450,
      accumulatedHours: 980,
      hoursSinceLastPm: 145,
      tempLimitC: 65,
      vibrationLimitMmS: 3.0,
      lastMaintenanceDate: offsetIsoDate(-19),
      lastLogDate: offsetIsoDate(-1),
      notes: 'พักเครื่องรอเปลี่ยนล็อตบรรจุภัณฑ์ช่วงบ่าย',
    },
  ];

  const logs: SampleLogSeed[] = [];
  const shifts: ShiftType[] = ['morning', 'afternoon'];

  for (let dayOffset = -9; dayOffset <= 0; dayOffset++) {
    const dateStr = offsetIsoDate(dayOffset);
    const dayTargets = [
      {
        m: sampleMachines[0],
        run: 7.5,
        down: 0.5,
        out: 340,
        def: 4,
        temp: 58 + (dayOffset % 3) * 2,
        vib: 2.2 + ((dayOffset + 9) % 4) * 0.2,
        st: 'running' as MachineStatus,
      },
      {
        m: sampleMachines[1],
        run: 6.8 + (dayOffset % 2) * 0.4,
        down: dayOffset > -3 ? 1.2 : 0.4,
        out: 215,
        def: 5,
        temp: 62 + (dayOffset + 9) * 1.1,
        vib: 2.8 + (dayOffset + 9) * 0.14,
        st: dayOffset >= -1 ? ('warning' as MachineStatus) : ('running' as MachineStatus),
      },
      {
        m: sampleMachines[2],
        run: dayOffset === 0 ? 1.5 : 7.0 - (dayOffset > -4 ? 1.5 : 0),
        down: dayOffset === 0 ? 6.5 : dayOffset > -4 ? 2.5 : 0.5,
        out: dayOffset === 0 ? 48 : 260,
        def: dayOffset > -3 ? 12 : 3,
        temp: dayOffset > -3 ? 71 : 60,
        vib: dayOffset > -3 ? 5.2 : 3.1,
        st:
          dayOffset === 0
            ? ('down' as MachineStatus)
            : dayOffset > -3
            ? ('warning' as MachineStatus)
            : ('running' as MachineStatus),
      },
    ];

    dayTargets.forEach((t, idx) => {
      logs.push({
        id: safeId('log'),
        machineId: t.m.id,
        machineCode: t.m.code,
        machineName: t.m.name,
        logDate: dateStr,
        shift: shifts[idx % shifts.length],
        operatorName: idx === 0 ? operator : idx === 1 ? 'สมชาย ใจดี' : 'วิชัย ทองคำ',
        status: t.st,
        runningHours: Number(t.run.toFixed(1)),
        downtimeHours: Number(t.down.toFixed(1)),
        outputUnits: t.out,
        defectUnits: t.def,
        temperatureC: Number(t.temp.toFixed(1)),
        vibrationMmS: Number(t.vib.toFixed(2)),
        notes:
          t.st === 'down'
            ? 'พบน้ำมันไฮดรอลิกรั่วซึมที่กระบอกหลัก หยุดซ่อมด่วน'
            : t.st === 'warning'
            ? 'อุณหภูมิและเสียงสั่นสูงขึ้น แจ้งหัวหน้ากะเฝ้าระวัง'
            : 'เดินเครื่องปกติ ตรวจสอบระบบหล่อเย็นเรียบร้อย',
      });
    });
  }

  const alerts: SampleAlertSeed[] = [
    {
      id: safeId('alt'),
      machineId: sampleMachines[2].id,
      machineCode: sampleMachines[2].code,
      machineName: sampleMachines[2].name,
      alertType: 'corrective',
      priority: 'critical',
      status: 'open',
      title: 'เปลี่ยนซีลกระบอกไฮดรอลิกหลัก (PRS-01)',
      description:
        'เกิดการรั่วซึมของน้ำมันและแรงดันตก เครื่องหยุดเดินชั่วคราว ต้องเปลี่ยนชุดซีลและไล่อากาศในระบบ',
      dueDate: offsetIsoDate(-1),
      assignedTo: 'สมศักดิ์ ช่างกล',
      resolutionNotes: '',
      resolvedAt: '',
    },
    {
      id: safeId('alt'),
      machineId: sampleMachines[1].id,
      machineCode: sampleMachines[1].code,
      machineName: sampleMachines[1].name,
      alertType: 'preventive',
      priority: 'high',
      status: 'in_progress',
      title: 'บำรุงรักษาครบ 400 ชม. และตรวจเช็ค Spindle (CNC-02)',
      description:
        'ชั่วโมงทำงานสะสม 94.5% ของรอบ PM แนะนำเปลี่ยนถ่ายน้ำมันหล่อลื่นและปรับตั้งศูนย์เพลา',
      dueDate: offsetIsoDate(2),
      assignedTo: 'วิชัย ทองคำ',
      resolutionNotes: 'อยู่ระหว่างรออะไหล่ไส้กรองน้ำมันเข้าคลังช่วงบ่าย',
      resolvedAt: '',
    },
    {
      id: safeId('alt'),
      machineId: sampleMachines[4].id,
      machineCode: sampleMachines[4].code,
      machineName: sampleMachines[4].name,
      alertType: 'preventive',
      priority: 'normal',
      status: 'open',
      title: 'เปลี่ยนไส้กรองอากาศและเช็คสายพานปั๊มลม (CMP-01)',
      description:
        'สะสมชั่วโมงทำงาน 640 / 800 ชั่วโมง วางแผนหยุดเครื่องตรวจสอบช่วงวันหยุดประจำสัปดาห์',
      dueDate: offsetIsoDate(6),
      assignedTo: 'ทีมสาธารณูปโภค',
      resolutionNotes: '',
      resolvedAt: '',
    },
    {
      id: safeId('alt'),
      machineId: sampleMachines[0].id,
      machineCode: sampleMachines[0].code,
      machineName: sampleMachines[0].name,
      alertType: 'inspection',
      priority: 'normal',
      status: 'completed',
      title: 'สอบเทียบความแม่นยำแกน X/Y ประจำเดือน (CNC-01)',
      description: 'ตรวจวัดค่า Backlash และระบบหล่อลื่นอัตโนมัติตามแผนงานประจำเดือน',
      dueDate: offsetIsoDate(-8),
      assignedTo: 'สมชาย ใจดี',
      resolutionNotes: 'ค่าความคลาดเคลื่อนอยู่ในเกณฑ์ ±0.005 mm พร้อมใช้งานปกติ',
      resolvedAt: offsetIsoDate(-8),
    },
  ];

  return { machines: sampleMachines, logs, alerts };
}
