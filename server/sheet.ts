import fs from 'node:fs';
import { strToU8, unzipSync, zipSync } from 'fflate';
import { readSheet } from 'read-excel-file/node';
import type { ReviewedRule, Rule, SheetCheck } from '../shared/types.ts';

/** Sheet columns, in order. Those marked `text` may be corrected by the reviewer. */
const COLUMNS: { head: string; key?: keyof Rule; width: number; text?: boolean }[] = [
  { head: 'Rule ID', key: 'id', width: 11 },
  { head: 'Title', key: 'title', width: 30, text: true },
  { head: 'Plain English', key: 'plain', width: 42, text: true },
  { head: 'Category', key: 'category', width: 13 },
  { head: 'Priority', key: 'priority', width: 9 },
  { head: 'Confidence', key: 'confidence', width: 12 },
  { head: 'Given', key: 'given', width: 34, text: true },
  { head: 'When', key: 'when', width: 34, text: true },
  { head: 'Then', key: 'then', width: 40, text: true },
  { head: 'Source', key: 'source', width: 28 },
  { head: 'Question', key: 'question', width: 36 },
  { head: 'Verified', width: 13 },
  { head: 'Clarification', width: 44 },
];
export const VERDICTS = ['yes', 'no', 'clarification'] as const;
export class SheetError extends Error {}

/** Reads the rule cards the plugin writes ("### RULE-001: name" and "**Label:** value" lines). */
export function parseRules(md: string): Rule[] {
  const cards = [...md.replace(/\r\n/g, '\n').matchAll(/^### (RULE-\d+): *(.*)\n([\s\S]*?)(?=^#{1,3} |(?![\s\S]))/gm)];
  return cards.map(([, id, title, body]) => {
    const label = (name: string) => body.match(new RegExp(`^\\*\\*${name}:\\*\\*[ \\t]*([\\s\\S]*?)(?=^\\*\\*|(?![\\s\\S]))`, 'm'))?.[1].trim() ?? '';
    const spec = label('Specification');
    const part = (word: string, until: string) => spec.match(new RegExp(`^[ \\t]*${word}[ \\t]+([\\s\\S]*?)(?=^[ \\t]*(?:${until})[ \\t]|(?![\\s\\S]))`, 'm'))?.[1].trim() ?? '';
    const [confidence, ...ask] = label('Confidence').split(/\s+[—–-]\s+/);
    const defect = label('Suspected defect');
    return {
      id, title: title.trim(), category: label('Category'), priority: label('Priority'), source: label('Source').replace(/`/g, ''), plain: label('Plain English'),
      given: part('Given', 'When|Then'), when: part('When', 'Then'), then: part('Then', '$^'), confidence,
      question: [ask.join(' - '), defect && `Suspected defect: ${defect}`].filter(Boolean).join('\n'),
    };
  });
}
export const cardCount = (md: string) => (md.match(/^### RULE-/gm) ?? []).length;

const rowsOf = (rules: Rule[]) => [COLUMNS.map((c) => c.head), ...rules.map((r) => COLUMNS.map((c) => (c.key ? r[c.key] : '')))];

/** A leading apostrophe keeps spreadsheet programs from running a cell as a formula. */
const guard = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
const unguard = (s: string) => (/^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s);

export function toCsv(rules: Rule[]): Buffer {
  const cell = (s: string) => `"${guard(s).replace(/"/g, '""')}"`;
  return Buffer.from(`\ufeff${rowsOf(rules).map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`);
}

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const col = (i: number) => String.fromCharCode(65 + i);

/** A one-sheet workbook. Every cell is typed as text, so nothing in it is evaluated. */
export function toXlsx(rules: Rule[]): Buffer {
  const rows = rowsOf(rules), last = rows.length;
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006';
  const v = col(COLUMNS.findIndex((c) => c.head === 'Verified'));
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files = {
    '[Content_Types].xml': `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Rules" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE7EDFB"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf xfId="0" fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${COLUMNS.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map((r, y) => `<row r="${y + 1}">${r.map((s, x) => `<c r="${col(x)}${y + 1}" s="${y ? 1 : 2}" t="inlineStr"><is><t xml:space="preserve">${xml(s)}</t></is></c>`).join('')}</row>`).join('')}</sheetData><autoFilter ref="A1:${col(COLUMNS.length - 1)}${last}"/>${last > 1 ? `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Verified" error="Choose yes, no or clarification." sqref="${v}2:${v}${last}"><formula1>"${VERDICTS.join(',')}"</formula1></dataValidation></dataValidations>` : ''}</worksheet>`,
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, s]) => [k, strToU8(head + s)])), { mtime: new Date('2000-01-01T00:00:00') }));
}

export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\ufeff/, '');
  // Excel saves with ";" where the comma is the decimal sign.
  const first = s.split(/\r?\n/, 1)[0].replace(/"[^"]*"/g, '');
  const sep = [',', ';', '\t'].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { rows.at(-1)!.push(cell); cell = ''; }
    else if (c === '\n') { rows.at(-1)!.push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); }
    else cell += c;
  }
  if (quoted) throw new SheetError('The CSV file ends inside a quoted cell, so it is damaged or cut off.');
  rows.at(-1)!.push(cell.replace(/\r$/, ''));
  return rows;
}

/** Files that only carry the .xlsx name get a message that says what to do. */
function checkWorkbook(data: Buffer) {
  if (data.subarray(0, 4).toString('hex') === 'd0cf11e0') throw new SheetError('This is an old Excel file (.xls) or a password-protected one. Open it, remove any password and save it as an Excel workbook (.xlsx).');
  const names: string[] = [];
  try { unzipSync(data, { filter: (f) => { names.push(f.name); return false; } }); } catch { throw new SheetError('The sheet could not be read: it is not an Excel workbook, or it is damaged. Save it again as .xlsx or .csv.'); }
  if (names.some((n) => /(^|\/)Index(\.zip$|\/)|\.iwa$/.test(n))) throw new SheetError('This is an Apple Numbers document with an .xlsx name. Renaming does not convert it. In Numbers, choose File > Export To > Excel, and upload the exported file.');
  if (!names.includes('[Content_Types].xml')) throw new SheetError('This is not an Excel workbook. Save it as .xlsx or .csv from your spreadsheet program.');
}

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Compares a returned sheet with the extracted rules. Nothing is guessed: what cannot be read is listed as a problem. */
export async function checkSheet(file: string, rules: Rule[]): Promise<SheetCheck> {
  let raw: string[][];
  try {
    const data = fs.readFileSync(file), csv = /\.csv$/i.test(file);
    if (!csv) checkWorkbook(data);
    raw = csv ? parseCsv(data.toString('utf8'))
      : (await readSheet(data)).map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c))));
  } catch (e) { throw e instanceof SheetError ? e : new SheetError(`The sheet could not be read: ${(e as Error).message}`); }
  const norm = (s: string) => squash(s).toLowerCase();
  const top = raw.findIndex((r) => r.some((c) => norm(c) === 'rule id'));
  if (top < 0) throw new SheetError('No "Rule ID" column was found. Use the sheet this workflow produced.');
  const at = new Map(raw[top].map((c, i) => [norm(c), i]));
  for (const need of ['Verified', 'Clarification']) if (!at.has(need.toLowerCase())) throw new SheetError(`The "${need}" column is missing.`);
  const known = new Map(rules.map((r) => [r.id, r]));
  const seen = new Map<string, ReviewedRule>();
  const problems: string[] = [];
  raw.slice(top + 1).forEach((r, i) => {
    const get = (h: string) => unguard((r[at.get(h.toLowerCase())!] ?? '').trim());
    if (!r.some((c) => c.trim())) return;
    const line = top + i + 2, id = get('Rule ID').toUpperCase(), said = get('Verified').toLowerCase();
    const rule = known.get(id);
    if (!rule) { problems.push(`Row ${line}: ${id ? `${id} is not one of the extracted rules` : 'the Rule ID is empty'}.`); return; }
    if (seen.has(id)) { problems.push(`Row ${line}: ${id} appears twice.`); return; }
    const verified = said === 'y' ? 'yes' : said === 'n' ? 'no' : said;
    if (verified && !(VERDICTS as readonly string[]).includes(verified)) problems.push(`Row ${line}: ${id} has "${get('Verified').slice(0, 40)}" under Verified. Use yes, no or clarification.`);
    const changes = COLUMNS.filter((c) => c.text && at.has(c.head.toLowerCase())).flatMap((c) => {
      const now = get(c.head), was = rule[c.key!];
      return squash(now) === squash(was) ? [] : [{ column: c.head, was, now }];
    });
    seen.set(id, { id, title: rule.title, priority: rule.priority, verified: verified as ReviewedRule['verified'], clarification: get('Clarification'), changes });
  });
  const list = rules.map((r) => seen.get(r.id) ?? { id: r.id, title: r.title, priority: r.priority, verified: '' as const, clarification: '', changes: [], absent: true });
  const count = (v: string) => list.filter((r) => r.verified === v).length;
  return { rules: list, problems, counts: { yes: count('yes'), no: count('no'), clarification: count('clarification'), blank: count('') } };
}
