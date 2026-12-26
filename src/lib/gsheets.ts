/**
 * ฟังก์ชันดึงรายชื่อเครื่องจักรจาก Google Apps Script Web App
 * URL ต้อง Deploy แล้วมีฟังก์ชัน doGet ที่คืน JSON array ของชื่อ
 */
export const SHEET_API_URL =
  'https://script.google.com/macros/s/AKfycbztRr0B1EyBMyfwBv8gBQML2eXCkF12rijZkirLqiXllaCdA-sllcobwCTx9OaJNUmI/exec';

export async function getMachineNames(): Promise<string[]> {
  const res = await fetch(SHEET_API_URL, { method: 'GET' });
  if (!res.ok) {
    throw new Error('ไม่สามารถดึงข้อมูลจาก Google Sheet ได้ – ตรวจสอบการ Deploy ของ Script');
  }
  const data = (await res.json()) as string[]; // คาดหวังว่าเป็น ["ชื่อ1","ชื่อ2",…]
  return data.filter((n: string) => n && n.trim().length > 0);
}
