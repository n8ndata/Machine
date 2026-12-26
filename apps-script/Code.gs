/**
 * Google Apps Script — ดึงรายชื่อเครื่องจักรจาก Google Sheet
 *
 * วิธีใช้:
 * 1. เปิด Google Sheet ที่ต้องการ (tab ชื่อ "machine" มีรายชื่อเครื่องจักรในคอลัมน์ A ตั้งแต่บรรทัดที่ 2)
 * 2. เมนู Extensions → Apps Script
 * 3. วางโค้ดนี้ทับ Code.gs แล้วกด Save
 * 4. Deploy → New deployment → Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. คัดลอก URL ที่ได้ แล้วอัปเดตค่า SHEET_API_URL ใน src/lib/gsheets.ts
 *
 * ค่าเริ่มต้น: sheet = "machine", คอลัมน์ A, ข้อมูลเริ่มบรรทัดที่ 2
 * สามารถ override ด้วย query string: ?sheet=<ชื่อชีต>&col=<ตัวอักษรคอลัมน์>
 */
function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const sheetName = params.sheet || 'machine';
    const colLetter = (params.col || 'A').toUpperCase();

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      return ContentService.createTextOutput(
        JSON.stringify({ error: 'Sheet not found: ' + sheetName })
      ).setMimeType(ContentService.MimeType.JSON);
    }

    const colIndex = columnLetterToIndex(colLetter);
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return ContentService.createTextOutput(JSON.stringify([]))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const values = sheet.getRange(2, colIndex, lastRow - 1, 1).getValues();
    const names = values
      .map(function (row) { return row[0]; })
      .filter(function (n) { return n !== null && n !== undefined && String(n).trim().length > 0; })
      .map(function (n) { return String(n).trim(); });

    return ContentService.createTextOutput(JSON.stringify(names))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(
      JSON.stringify({ error: String(err) })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}

function columnLetterToIndex(letter) {
  let result = 0;
  for (let i = 0; i < letter.length; i++) {
    result = result * 26 + (letter.charCodeAt(i) - 64);
  }
  return result || 1;
}
