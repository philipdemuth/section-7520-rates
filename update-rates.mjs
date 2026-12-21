// Reads the IRS section 7520 rate table and keeps rates.json up to date.
// Run by GitHub once a day (see .github/workflows/update-rates.yml). No packages needed.
import { readFileSync, writeFileSync } from 'node:fs';

const SOURCE = 'https://www.irs.gov/businesses/small-businesses-self-employed/section-7520-interest-rates';
const FILE = new URL('./rates.json', import.meta.url);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Each table row reads: "December 2026 | 5.91 | 6.0 | Rev. Rul. 2026-24".
// A row is accepted only if the rate is the first number rounded to the nearest 0.2, which is how the law defines it.
export function parse(html) {
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');
  const re = new RegExp(`(${MONTHS.join('|')})\\s+(20\\d\\d)\\s+(\\d{1,2}\\.\\d{1,2})\\s*%?\\s+(\\d{1,2}\\.\\d)\\s*%?`, 'g');
  const out = new Map();
  for (const m of text.matchAll(re)) {
    const ym = `${m[2]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}`, raw = +m[3], rate = +m[4];
    if (Math.abs(Math.round(raw * 5) / 5 - rate) < 0.001 || Math.abs(raw - rate) <= 0.1001) out.set(ym, rate);
  }
  return [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const res = await fetch(SOURCE, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; rates-updater)' } });
  if (!res.ok) throw new Error(`IRS page answered ${res.status}`);
  const found = parse(await res.text());
  // Each January the IRS moves the finished year to its "prior years" page, so the table can be as short as one row.
  if (found.length < 1) throw new Error('No rates could be read from the IRS page. Its layout may have changed.');
  const old = JSON.parse(readFileSync(FILE, 'utf8'));
  const merged = new Map(old.rates); for (const [ym, r] of found) merged.set(ym, r);
  const rates = [...merged].sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-24);
  // The saved months must run without a gap; a missing month means a row was not read.
  const next = ym => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };
  for (let i = 1; i < rates.length; i++) if (rates[i][0] !== next(rates[i - 1][0])) throw new Error(`No rate found for ${next(rates[i - 1][0])}. Not saved.`);
  for (let i = 1; i < rates.length; i++) if (Math.abs(rates[i][1] - rates[i - 1][1]) > 1.5) throw new Error(`Rate for ${rates[i][0]} (${rates[i][1]}) jumps too far from the month before. Not saved.`);
  if (JSON.stringify(rates) === JSON.stringify(old.rates)) { console.log('No change. Latest:', rates.at(-1).join(' ')); }
  else { writeFileSync(FILE, JSON.stringify({ source: SOURCE, updated: new Date().toISOString().slice(0, 10), rates }, null, 1) + '\n'); console.log('Updated. Latest:', rates.at(-1).join(' ')); }
}
