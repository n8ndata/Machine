import { useEffect, useState } from 'react';
import { getMachineNames } from '../../lib/gsheets';

type MachineShift = {
  name: string;
  shift: 'DAY' | 'NIGHT';
};

export function MachinesShiftPanel() {
  const [machines, setMachines] = useState<MachineShift[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!loading) return;
    (async () => {
      try {
        const names = await getMachineNames();
        // เริ่มต้นให้ทุกเครื่องจักรเริ่มจาก DAY (เช้า)
        const machines: MachineShift[] = names.map((name: string, idx: number) => ({
          name,
          shift: idx % 2 === 0 ? 'DAY' : 'NIGHT',
        }));
        setMachines(machines);
      } catch (e) {
        console.error('Failed to load machine names from sheet:', e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return <p className="text-xs text-[#64748B] leading-relaxed">กำลังโหลดรายชื่อเครื่องจักรจาก Google Sheet…</p>;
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
