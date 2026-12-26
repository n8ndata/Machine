import { useEffect, useState } from 'react';
import { getMachineNames } from '../../lib/gsheets';

type MachineShift = {
  name: string;
  shift: 'DAY' | 'NIGHT';
};

export function MachinesShiftPanel() {
  const [machines, setMachines] = useState<MachineShift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const names = await getMachineNames();
      const machines: MachineShift[] = names.map((name: string, idx: number) => ({
        name,
        shift: idx % 2 === 0 ? 'DAY' : 'NIGHT',
      }));
      setMachines(machines);
    } catch (e) {
      console.error('Failed to load machine names from sheet:', e);
      setError(e instanceof Error ? e.message : 'ไม่สามารถดึงข้อมูลได้');
      setMachines([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return <p className="text-xs text-[#64748B] leading-relaxed">กำลังโหลดรายชื่อเครื่องจักรจาก Google Sheet…</p>;
  }

  if (error) {
    return (
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-[#0F172A] mb-3">เครื่องจักร (กะ) – รายชื่อจาก Google Sheet</h2>
        <p className="text-xs text-red-600 leading-relaxed">{error}</p>
        <p className="text-xs text-[#64748B] leading-relaxed">
          ตรวจสอบว่า Google Apps Script มีฟังก์ชัน doGet และ Deploy เป็น Web app (Anyone) แล้ว ดูโค้ดในไฟล์ apps-script/Code.gs
        </p>
        <button
          type="button"
          onClick={load}
          className="text-xs px-3 py-1.5 rounded border border-[#E2E8F0] text-[#0F172A] hover:bg-[#F8FAFC]"
        >
          ลองใหม่
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold text-[#0F172A] mb-3">เครื่องจักร (กะ) – รายชื่อจาก Google Sheet</h2>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="border p-2 text-left">ชื่อเครื่องจักร</th>
            <th className="border p-2 text-left">กะ</th>
          </tr>
        </thead>
        <tbody>
          {machines.map((m) => (
            <tr key={m.name}>
              <td className="px-4 py-3 border-b border-[#E2E8F0]">{m.name}</td>
              <td className="px-4 py-3 border-b border-[#E2E8F0]">
                {m.shift === 'DAY' ? 'เช้า (DAY)' : 'ดึก (NIGHT)'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
