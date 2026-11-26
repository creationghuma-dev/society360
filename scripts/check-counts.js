const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '.sheets_db');
const files = fs.readdirSync(root).filter(f => f.endsWith('.json'));

const counts = {};
files.forEach(f => {
  const data = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
  const name = f.replace('.json', '');
  counts[name] = Array.isArray(data.rows) ? data.rows.length : (Array.isArray(data) ? data.length : 0);
});

console.log(JSON.stringify(counts, null, 2));
