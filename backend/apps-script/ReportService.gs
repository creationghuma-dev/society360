/**
 * Society360 - Reporting & CSV Export (Google Apps Script)
 */

function generateCSVOutput(headers, rows) {
  var lines = [];
  lines.push(headers.map(function(h) { return '"' + h.replace(/"/g, '""') + '"'; }).join(","));

  for (var i = 0; i < rows.length; i++) {
    var row = [];
    for (var j = 0; j < headers.length; j++) {
      var val = rows[i][headers[j]];
      var str = (val !== undefined && val !== null) ? String(val) : "";
      row.push('"' + str.replace(/"/g, '""') + '"');
    }
    lines.push(row.join(","));
  }
  return lines.join("\r\n");
}
