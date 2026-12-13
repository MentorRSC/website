// Create a new PRIVATE Google Sheet > Extensions > Apps Script, paste this,
// then Deploy > Web app (Execute as: Me, Access: Anyone) and copy the URL into scripts/idea.js
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = book.getSheetByName('Ideas') || book.insertSheet('Ideas');
    const safe = v => /^[=+\-@]/.test(v) ? "'" + v : v;
    const headers = sheet.getLastRow()
      ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0]
      : ['timestamp'];
    Object.keys(e.parameter).forEach(k => { if (headers.indexOf(k) < 0) headers.push(k); });
    sheet.getRange(1, 1, 1, headers.length).setValues([headers.map(safe)]);
    sheet.appendRow(headers.map(h => h === 'timestamp' ? new Date() : safe(e.parameter[h] || '')));
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
