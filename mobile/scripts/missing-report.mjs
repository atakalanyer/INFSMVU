import fs from 'node:fs';

// Lists Turkish UI literals in the app that have no en/ar translation (not in web-dict.json and not in extras.ts).
const file = process.argv[2];
const ex = fs.readFileSync('src/i18n/extras.ts', 'utf8');
const names = fs.existsSync('src/i18n/names.json') ? JSON.parse(fs.readFileSync('src/i18n/names.json', 'utf8')) : {};
const codeish = /[{}=;()[\]`$\n]|^[,:?.]|outside|Promise|^[A-Z_]+$/;
const miss = JSON.parse(fs.readFileSync(file, 'utf8')).filter((t) => !codeish.test(t) && t.length < 140 && !ex.includes("'" + t.replace(/'/g, "\\'") + "'") && !names[t]);
console.log(miss.length);
console.log(JSON.stringify(miss));
