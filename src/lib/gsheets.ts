/**
 * ฟังก์ชันดึงรายชื่อเครื่องจักรจาก Google Apps Script Web App
 * URL ต้อง Deploy แล้วมีฟังก์ชัน doGet ที่คืน JSON array ของชื่อ
 */
export const SHEET_API_URL =
  'https://script.google.com/macros/s/AKfycbzHV6rgkcbf_5uz1xwCKDoJw97NadcNhv-B5gMRIz348BjIfbZDYHRYlnGtQJmFIrWH8Q/exec';

export async function getMachineNames(): Promise<string[]> {
  const res = await fetch(SHEET_API_URL, { method: 'GET' });
  if (!res.ok) {
    throw new Error('ไม่สามารถดึงข้อมูลจาก Google Sheet ได้ – ตรวจสอบการ Deploy ของ Script (HTTP ' + res.status + ')');
  }
  let data: unknown;
  try {
    data = await res.json();
  } catch {
    throw new Error('ผลลัพธ์จาก Google Apps Script ไม่ใช่ JSON – ตรวจสอบว่า Script มีฟังก์ชัน doGet และ Deploy เป็น Web app (Anyone)');
  }
  if (!Array.isArray(data)) {
    throw new Error('ผลลัพธ์จาก Google Apps Script ไม่ใช่ array ของชื่อเครื่องจักร');
  }
  return (data as string[]).filter((n: string) => n && String(n).trim().length > 0).map((n) => String(n).trim());
}
