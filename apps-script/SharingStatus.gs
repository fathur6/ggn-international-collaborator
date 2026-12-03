/** Read-only reporting from the separate PPS sharing project. */
function readSharingStatus_(session, includeUsers) {
  if (!Perm.has(session, 'user.manage')) return null;
  try {
    var sheet = getSpreadsheet_().getSheetByName('SharingAccess');
    if (!sheet || sheet.getLastRow() < 2) return null;
    var rowCount = includeUsers ? sheet.getLastRow() : 2;
    var rows = sheet.getRange(1, 1, rowCount, 4).getDisplayValues();
    if (rows[0].join('|') !== 'Email|Status|Detail|CheckedAt') return null;
    var summary = rows[1];
    return {
      status: summary[1],
      detail: summary[2],
      checkedAt: summary[3],
      users: rows.slice(2).map(function (row) {
        return { email: row[0], status: row[1], detail: row[2] };
      })
    };
  } catch (error) {
    console.warn('Sharing status is unavailable: ' + error.message);
    return null;
  }
}
