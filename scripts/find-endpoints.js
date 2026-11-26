const fs = require('fs');
const content = fs.readFileSync('frontend/js/app.js', 'utf8');

const regex = /ApiService\.(get|post|put|delete)\(\s*([`'"][^`'"]+[`'"])/g;
let match;
const endpoints = new Set();
while ((match = regex.exec(content)) !== null) {
  endpoints.add(`${match[1].toUpperCase()} ${match[2]}`);
}

console.log(Array.from(endpoints).sort().join('\n'));
