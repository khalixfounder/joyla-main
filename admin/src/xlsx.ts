// JoySpace brendidagi haqiqiy Excel (.xlsx) fayl — qo'shimcha kutubxonasiz.
// Sarlavha, binafsha ustun nomlari, yo'l-yo'l qatorlar, so'm/sana formatlari, rangli holatlar,
// filtrga mos "Jami" qatori, qotirilgan sarlavha, avtofiltr va "Xulosa" varag'i.

export type ColType = 'text' | 'int' | 'money' | 'datetime' | 'date' | 'pct' | 'status' | 'mono';
export type Tone = 'ok' | 'bad' | 'warn' | 'plum' | 'dim';
export interface Col<R> {
  title: string;
  value: (r: R) => string | number | null | undefined;
  type?: ColType;
  width?: number;
  /** pastki "Jami" qatorida yig'indi */
  sum?: boolean;
  /** status ustuni uchun rang */
  tone?: (r: R) => Tone | string | undefined;
}
export interface Sheet<R = any> { name: string; title: string; subtitle?: string; cols: Col<R>[]; rows: R[] }
export interface Summary { title: string; items: [string, string | number, ('money' | 'int' | 'pct' | 'text')?][] }

// ---------- Uslublar (styles.xml dagi cellXfs tartibi) ----------
const S = {
  title: 1, subtitle: 2, header: 3,
  text: [4, 5], int: [6, 7], datetime: [8, 9], date: [10, 11], pct: [12, 13], mono: [24, 25],
  tone: { ok: 14, bad: 15, warn: 16, plum: 17, dim: 18 } as Record<Tone, number>,
  totLabel: 19, totNum: 20, totBlank: 21,
  sumLabel: 22, sumValue: 23, sumMoney: 26, sumPct: 27,
};
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4"><numFmt numFmtId="164" formatCode="#,##0"/><numFmt numFmtId="165" formatCode="dd.mm.yyyy hh:mm"/><numFmt numFmtId="166" formatCode="dd.mm.yyyy"/><numFmt numFmtId="167" formatCode="0&quot;%&quot;"/></numFmts>
<fonts count="9">
<font><sz val="11"/><color rgb="FF16121A"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="18"/><color rgb="FF7C2086"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="10"/><color rgb="FF6B6573"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FF13804B"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FFC2342C"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FFA15C00"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FF7C2086"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="10"/><color rgb="FF6B6573"/><name val="Consolas"/><family val="3"/></font>
</fonts>
<fills count="9">
<fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF7C2086"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF8F7FA"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFE7F4EC"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFBE9E7"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFBF0DE"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF4ECF5"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEFEDF2"/></patternFill></fill>
</fills>
<borders count="3">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFECE9EF"/></left><right style="thin"><color rgb="FFECE9EF"/></right><top style="thin"><color rgb="FFECE9EF"/></top><bottom style="thin"><color rgb="FFECE9EF"/></bottom><diagonal/></border>
<border><left/><right/><top style="medium"><color rgb="FF7C2086"/></top><bottom style="medium"><color rgb="FF7C2086"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="28">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="165" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="167" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="5" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="6" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="7" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="7" fillId="7" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="7" fillId="7" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>
<xf numFmtId="0" fontId="7" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
<xf numFmtId="0" fontId="8" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="8" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="7" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
<xf numFmtId="167" fontId="7" fillId="7" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center" indent="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

// ---------- Yordamchilar ----------
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = (i: number) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
/** Mahalliy vaqt bo'yicha Excel sana raqami */
const serial = (v: string | number | Date) => { const d = new Date(v); return (d.getTime() - d.getTimezoneOffset() * 60000) / 864e5 + 25569; };
const strCell = (ref: string, s: number, v: string) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
const numCell = (ref: string, s: number, v: number) => `<c r="${ref}" s="${s}"><v>${Number.isFinite(v) ? v : 0}</v></c>`;
const nowLabel = () => new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '');
const defaultWidth: Record<ColType, number> = { text: 22, int: 12, money: 16, datetime: 18, date: 13, pct: 11, status: 16, mono: 16 };

function sheetXml<R>(sh: Sheet<R>, index: number): { xml: string; filter?: string } {
  const n = sh.cols.length;
  const last = colName(n - 1);
  const HEAD = 4;
  const rows: string[] = [];
  rows.push(`<row r="1" ht="30" customHeight="1">${strCell('A1', S.title, sh.title)}</row>`);
  rows.push(`<row r="2" ht="18" customHeight="1">${strCell('A2', S.subtitle, `${sh.subtitle ? sh.subtitle + '  ·  ' : ''}${sh.rows.length} ta yozuv  ·  Yuklab olingan: ${nowLabel()}  ·  JoySpace`)}</row>`);
  rows.push(`<row r="${HEAD}" ht="28" customHeight="1">${sh.cols.map((c, i) => strCell(`${colName(i)}${HEAD}`, S.header, c.title)).join('')}</row>`);
  const widths = sh.cols.map((c) => Math.max(c.width ?? defaultWidth[c.type ?? 'text'], Math.min(14, c.title.length + 4)));
  sh.rows.forEach((r, k) => {
    const rn = HEAD + 1 + k;
    const z = k % 2;
    const cells = sh.cols.map((c, i) => {
      const ref = `${colName(i)}${rn}`;
      const v = c.value(r);
      const t = c.type ?? 'text';
      if (v === null || v === undefined || v === '') return `<c r="${ref}" s="${(S[t as 'text'] as number[] | undefined)?.[z] ?? S.text[z]}"/>`;
      if (t === 'status') {
        if (!c.width) widths[i] = Math.max(widths[i], Math.min(28, String(v).length + 4));
        const tn = c.tone?.(r);
        return strCell(ref, S.tone[(tn === 'gold' ? 'warn' : tn) as Tone] ?? S.tone.dim, String(v));
      }
      if (t === 'int' || t === 'money') return numCell(ref, S.int[z], Number(v));
      if (t === 'pct') return numCell(ref, S.pct[z], Number(v));
      if (t === 'datetime' || t === 'date') { const d = new Date(v as string); return isNaN(+d) ? strCell(ref, S.text[z], String(v)) : numCell(ref, S[t][z], serial(d)); }
      const s = String(v);
      if (!c.width) widths[i] = Math.max(widths[i], Math.min(46, s.length + 3));
      return strCell(ref, (t === 'mono' ? S.mono : S.text)[z], s);
    });
    rows.push(`<row r="${rn}" ht="20" customHeight="1">${cells.join('')}</row>`);
  });
  const end = HEAD + sh.rows.length;
  if (sh.cols.some((c) => c.sum) && sh.rows.length) {
    const tr = end + 1;
    rows.push(`<row r="${tr}" ht="24" customHeight="1">${sh.cols.map((c, i) => {
      const ref = `${colName(i)}${tr}`;
      if (i === 0) return strCell(ref, S.totLabel, 'Jami');
      if (c.sum) {
        // tayyor qiymat ham yoziladi — prevyu (QuickLook, Telegram) formulasiz ham ko'rsatadi
        const total = sh.rows.reduce((a, r) => a + (Number(c.value(r)) || 0), 0);
        return `<c r="${ref}" s="${S.totNum}"><f>SUBTOTAL(9,${colName(i)}${HEAD + 1}:${colName(i)}${end})</f><v>${total}</v></c>`;
      }
      return `<c r="${ref}" s="${S.totBlank}"/>`;
    }).join('')}</row>`);
  }
  const filter = sh.rows.length ? `${'A'}${HEAD}:${last}${end}` : undefined;
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><tabColor rgb="FF7C2086"/><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${last}${Math.max(end + 1, HEAD)}"/>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"${index === 0 ? ' tabSelected="1"' : ''}><pane ySplit="${HEAD}" topLeftCell="A${HEAD + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${HEAD + 1}" sqref="A${HEAD + 1}"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="18"/>
<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rows.join('')}</sheetData>
${filter ? `<autoFilter ref="${filter}"/>` : ''}
<mergeCells count="2"><mergeCell ref="A1:${last}1"/><mergeCell ref="A2:${last}2"/></mergeCells>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
  return { xml, filter };
}

function summaryXml(sm: Summary): string {
  const rows = [
    `<row r="1" ht="30" customHeight="1">${strCell('A1', S.title, sm.title)}</row>`,
    `<row r="2" ht="18" customHeight="1">${strCell('A2', S.subtitle, `Yuklab olingan: ${nowLabel()}  ·  JoySpace`)}</row>`,
    ...sm.items.map(([label, value, kind], k) => {
      const r = 4 + k;
      const v = typeof value === 'number' ? numCell(`B${r}`, kind === 'pct' ? S.sumPct : S.sumMoney, value) : strCell(`B${r}`, S.sumValue, String(value));
      return `<row r="${r}" ht="26" customHeight="1">${strCell(`A${r}`, S.sumLabel, label)}${v}</row>`;
    }),
  ];
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetPr><tabColor rgb="FFB8892E"/></sheetPr>
<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>
<cols><col min="1" max="1" width="38" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/></cols>
<sheetData>${rows.join('')}</sheetData>
<mergeCells count="2"><mergeCell ref="A1:B1"/><mergeCell ref="A2:B2"/></mergeCells>
</worksheet>`;
}

// ---------- ZIP (siqmasdan saqlash; Excel to'liq qabul qiladi) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files: [string, string][]): Blob {
  const enc = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const d = new Date();
  const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  for (const [name, text] of files) {
    const nameB = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, time, 2], [12, date, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, nameB.length, 2], [28, 0, 2]].forEach(([o, v, s]) => (s === 4 ? lh.setUint32(o, v, true) : lh.setUint16(o, v, true)));
    parts.push(new Uint8Array(lh.buffer), nameB, data);
    const ch = new DataView(new ArrayBuffer(46));
    [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, time, 2], [14, date, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, nameB.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, offset, 4]].forEach(([o, v, s]) => (s === 4 ? ch.setUint32(o, v, true) : ch.setUint16(o, v, true)));
    central.push(new Uint8Array(ch.buffer), nameB);
    offset += 30 + nameB.length + data.length;
  }
  const size = central.reduce((s, b) => s + b.length, 0);
  const endRec = new DataView(new ArrayBuffer(22));
  [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, offset, 4], [20, 0, 2]].forEach(([o, v, s]) => (s === 4 ? endRec.setUint32(o, v, true) : endRec.setUint16(o, v, true)));
  return new Blob([...parts, ...central, new Uint8Array(endRec.buffer)] as BlobPart[], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** Excel fayl yaratib, yuklab beradi */
export function downloadXlsx(fileName: string, sheets: Sheet[], summary?: Summary) {
  const all: { name: string; xml: string; filter?: string }[] = sheets.map((sh, i) => ({ name: sh.name, ...sheetXml(sh, i) }));
  if (summary) all.push({ name: 'Xulosa', xml: summaryXml(summary) });
  const safe = (n: string) => n.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31);
  const files: [string, string][] = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${all.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(sheets[0]?.title ?? 'JoySpace')}</dc:title><dc:creator>JoySpace</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().slice(0, 19)}Z</dcterms:created></cp:coreProperties>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${all.map((s, i) => `<sheet name="${esc(safe(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><definedNames>${all.map((s, i) => (s.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(safe(s.name))}'!${s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc(safe(s.name))}'!$4:$4</definedName>` : '')).join('')}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${all.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${all.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', STYLES],
    ...all.map((s, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, s.xml]),
  ];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(zip(files));
  a.download = fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Toza CSV (Excel uchun ; ajratgich va UTF-8 BOM) — xuddi shu ustunlar bilan */
export function downloadCsv<R>(fileName: string, cols: Col<R>[], rows: R[]) {
  const fmt = (c: Col<R>, r: R) => {
    const v = c.value(r);
    if (v === null || v === undefined) return '';
    if ((c.type === 'datetime' || c.type === 'date') && !isNaN(+new Date(v as string))) {
      const d = new Date(v as string);
      const p = (n: number) => String(n).padStart(2, '0');
      return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}${c.type === 'datetime' ? ` ${p(d.getHours())}:${p(d.getMinutes())}` : ''}`;
    }
    return String(v);
  };
  const line = (l: string[]) => l.map((v) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(';');
  const csv = [line(cols.map((c) => c.title)), ...rows.map((r) => line(cols.map((c) => fmt(c, r))))].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = fileName.endsWith('.csv') ? fileName : `${fileName}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
