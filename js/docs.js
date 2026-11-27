'use strict';
/* Ombre — nettoyeur de documents (Word, Excel, PowerPoint, LibreOffice, PDF). Lit ce que le fichier révèle
   (auteur, entreprise, chemins de ton ordinateur, auteurs des commentaires et des modifications, photos
   géolocalisées) et produit une copie propre. Tout se fait sur l’appareil. */

const xmlDecode = s => decodeEntities(String(s || '')).trim();
const xmlEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* Chaque élément <tag …>…</tag> (ou <tag …/>) trouvé en une seule passe, quelle que soit la longueur de son contenu :
   fn(début de la balise, début du contenu, fin du contenu, vide). fn renvoie true pour s’arrêter. */
function xmlEach(x, tag, fn) {
  const open = '<' + tag, close = '</' + tag + '>';
  let p = 0;
  for (;;) {
    const a = x.indexOf(open, p);
    if (a < 0) return;
    const c = x.charCodeAt(a + open.length);
    if (!(c === 32 || c === 9 || c === 10 || c === 13 || c === 62 || c === 47)) { p = a + open.length; continue; }
    const gt = x.indexOf('>', a);
    if (gt < 0) return;
    if (x.charCodeAt(gt - 1) === 47) { if (fn(a, gt + 1, gt + 1, true)) return; p = gt + 1; continue; }
    const e = x.indexOf(close, gt);
    if (e < 0) return;
    if (fn(a, gt + 1, e, false)) return;
    p = e + close.length;
  }
}
/* Remplace chaque élément : fn(balise ouvrante, contenu, vide) renvoie le texte qui le remplace en entier. */
function xmlMap(x, tag, fn) {
  let out = '', p = 0;
  xmlEach(x, tag, (a, cs, ce, empty) => {
    out += x.slice(p, a) + fn(x.slice(a, cs), empty ? '' : x.slice(cs, ce), empty);
    p = empty ? cs : ce + tag.length + 3;
  });
  return p ? out + x.slice(p) : x;
}
const xmlEmpty = (x, t) => xmlMap(x, t, (o, c, empty) => (empty ? o : o + '</' + t + '>'));
const xmlSet = (x, t, v) => xmlMap(x, t, (o, c, empty) => (empty ? o : o + v + '</' + t + '>'));
const xmlDrop = (x, t) => xmlMap(x, t, () => '');
const tagVal = (xml, tag) => {
  const x = String(xml || '');
  let v = '';
  xmlEach(x, tag, (a, cs, ce, empty) => { if (empty) return false; v = x.slice(cs, Math.min(ce, cs + 4000)); return true; });
  return v ? xmlDecode(v.replace(/<[^>]{0,500}>/g, ' ')) : '';
};
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PATH_RE = /(file:\/\/\/[^"'<>\s]+|[A-Za-z]:\\\\?(?:Users|Documents and Settings|Utilisateurs)\\\\?[^"'<>\r\n]+|\/(?:Users|home)\/[^/"'<>\s]+\/[^"'<>\s]*)/g;

const OOXML_CORE = [['dc:creator', 'Auteur', 'bad'], ['cp:lastModifiedBy', 'Dernière modification par', 'bad'], ['dc:title', 'Titre', 'info'],
  ['dc:subject', 'Sujet', 'info'], ['cp:keywords', 'Mots-clés', 'info'], ['dc:description', 'Commentaires', 'warn'], ['cp:category', 'Catégorie', 'info'],
  ['cp:contentStatus', 'Statut', 'info'], ['cp:revision', 'Nombre de versions', 'info'], ['dcterms:created', 'Créé le', 'info'], ['dcterms:modified', 'Modifié le', 'info'], ['cp:lastPrinted', 'Imprimé le', 'warn']];
const OOXML_APP = [['Company', 'Entreprise', 'bad'], ['Manager', 'Responsable', 'bad'], ['Template', 'Modèle', 'info'], ['TotalTime', 'Temps d’édition (minutes)', 'warn'], ['Application', 'Logiciel', 'info'], ['HyperlinkBase', 'Base des liens', 'warn']];
const ODF_META = [['meta:initial-creator', 'Auteur', 'bad'], ['dc:creator', 'Dernière modification par', 'bad'], ['meta:printed-by', 'Imprimé par', 'bad'], ['dc:title', 'Titre', 'info'],
  ['dc:subject', 'Sujet', 'info'], ['dc:description', 'Commentaires', 'warn'], ['meta:keyword', 'Mot-clé', 'info'], ['meta:creation-date', 'Créé le', 'info'], ['dc:date', 'Modifié le', 'info'],
  ['meta:print-date', 'Imprimé le', 'warn'], ['meta:editing-duration', 'Temps d’édition', 'warn'], ['meta:editing-cycles', 'Nombre de versions', 'info'], ['meta:generator', 'Logiciel', 'info']];
const PDF_KEYS = [['Author', 'Auteur', 'bad'], ['Creator', 'Logiciel de création', 'info'], ['Producer', 'Producteur', 'info'], ['Title', 'Titre', 'info'], ['Subject', 'Sujet', 'info'], ['Keywords', 'Mots-clés', 'info'], ['CreationDate', 'Créé le', 'info'], ['ModDate', 'Modifié le', 'info']];
const PDF_CLEAN = ['Author', 'Creator', 'Producer', 'Title', 'Subject', 'Keywords'];
const IMG_EXT = /\.(jpe?g|png|webp)$/i;

/* Métadonnées d’une image retirées sans la recompresser (JPEG : blocs EXIF/XMP/IPTC/commentaire ; PNG : textes). */
function stripImageMeta(b) {
  if (b[0] === 0xFF && b[1] === 0xD8) {
    const out = [b.subarray(0, 2)];
    let o = 2;
    while (o + 4 <= b.length && b[o] === 0xFF) {
      const mk = b[o + 1];
      if (mk === 0xDA || mk === 0xD9) break;
      if (mk >= 0xD0 && mk <= 0xD7 || mk === 0x01) { out.push(b.subarray(o, o + 2)); o += 2; continue; }
      const len = (b[o + 2] << 8) | b[o + 3];
      const seg = b.subarray(o, o + 2 + len);
      if (!(mk === 0xE1 || mk === 0xED || mk === 0xFE)) out.push(seg);
      o += 2 + len;
    }
    out.push(b.subarray(o));
    return concatBytes(out);
  }
  if (b[0] === 0x89 && b[1] === 0x50) {
    const out = [b.subarray(0, 8)];
    let o = 8;
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    while (o + 12 <= b.length) {
      const len = dv.getUint32(o), type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
      const end = o + 12 + len;
      if (end > b.length) { out.push(b.subarray(o)); break; }
      if (!['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME'].includes(type)) out.push(b.subarray(o, end));
      o = end;
      if (type === 'IEND') break;
    }
    return concatBytes(out);
  }
  return b;
}
function concatBytes(parts) { const n = parts.reduce((t, p) => t + p.length, 0), out = new Uint8Array(n); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; } return out; }

/* ---------- Lecture ---------- */

async function readZipDoc(file) {
  const zip = await zipOpen(file);
  const names = zip.entries.map(e => e.name);
  const get = async n => { const e = zip.entries.find(x => x.name === n); return e ? zipText(zip, e, 32 * 1024 * 1024) : ''; };
  const r = { fields: [], findings: [], media: [], zip };
  const authors = new Set();
  const add = (level, text) => r.findings.push({ level, text });
  const mimetype = names.includes('mimetype') ? (await get('mimetype')).trim() : '';
  if (mimetype.startsWith('application/vnd.oasis.opendocument')) {
    r.kind = mimetype.includes('text') ? 'odt' : mimetype.includes('spreadsheet') ? 'ods' : mimetype.includes('presentation') ? 'odp' : 'odf';
    const meta = await get('meta.xml');
    for (const [t, l, lv] of ODF_META) { const v = tagVal(meta, t); if (v) r.fields.push({ label: l, value: v, level: lv }); }
    xmlEach(meta, 'meta:user-defined', (a, cs, ce, empty) => {
      const n = /meta:name="([^"]*)"/.exec(meta.slice(a, cs));
      if (n && !empty) r.fields.push({ label: `Propriété « ${xmlDecode(n[1])} »`, value: xmlDecode(meta.slice(cs, Math.min(ce, cs + 4000))), level: 'warn' });
      return r.fields.length > 300;
    });
    for (const n of ['content.xml', 'styles.xml']) {
      const x = await get(n);
      xmlEach(x, 'dc:creator', (a, cs, ce, empty) => { if (!empty) authors.add(xmlDecode(x.slice(cs, Math.min(ce, cs + 300)))); return authors.size > 200; });
      const ann = (x.match(/<office:annotation\b/g) || []).length, chg = (x.match(/<text:changed-region\b/g) || []).length;
      if (ann) add('warn', `${plural(ann, 'commentaire')} dans le document.`);
      if (chg) add('warn', `${plural(chg, 'modification suivie', 'modifications suivies')} : le texte supprimé reste lisible.`);
      for (const p of (x.match(PATH_RE) || []).slice(0, 20)) add('bad', `Chemin de ton ordinateur : ${xmlDecode(p).slice(0, 120)}`);
    }
  } else if (names.includes('[Content_Types].xml')) {
    r.kind = names.some(n => n.startsWith('word/')) ? 'docx' : names.some(n => n.startsWith('xl/')) ? 'xlsx' : names.some(n => n.startsWith('ppt/')) ? 'pptx' : 'ooxml';
    const core = await get('docProps/core.xml'), app = await get('docProps/app.xml'), custom = await get('docProps/custom.xml');
    for (const [t, l, lv] of OOXML_CORE) { const v = tagVal(core, t); if (v) r.fields.push({ label: l, value: v, level: lv }); }
    for (const [t, l, lv] of OOXML_APP) { const v = tagVal(app, t); if (v && !(t === 'TotalTime' && v === '0')) r.fields.push({ label: l, value: v, level: lv }); }
    xmlEach(custom, 'property', (a, cs, ce, empty) => {
      const n = /\bname="([^"]*)"/.exec(custom.slice(a, cs));
      if (n && !empty) r.fields.push({ label: `Propriété « ${xmlDecode(n[1])} »`, value: xmlDecode(custom.slice(cs, Math.min(ce, cs + 4000)).replace(/<[^>]{0,500}>/g, '')), level: 'warn' });
      return r.fields.length > 300;
    });
    let ins = 0, del = 0, comments = 0, hidden = 0;
    for (const n of names.filter(n => /\.(xml|rels)$/.test(n) && !n.startsWith('docProps/'))) {
      const e = zip.entries.find(x => x.name === n);
      if (e.size > 32 * 1024 * 1024) continue;
      const x = await zipText(zip, e, 32 * 1024 * 1024);
      x.replace(/\bw:author="([^"]*)"/g, (m, v) => { if (authors.size < 200) authors.add(xmlDecode(v.slice(0, 300))); return m; });
      xmlEach(x, 'author', (a, cs, ce, empty) => { if (!empty) authors.add(xmlDecode(x.slice(cs, Math.min(ce, cs + 300)))); return authors.size > 200; });
      if (/persons\/person\.xml$|commentAuthors\.xml$|people\.xml$/.test(n)) x.replace(/\b(?:displayName|name|w15:author)="([^"]*)"/g, (m, v) => { authors.add(xmlDecode(v)); return m; });
      ins += (x.match(/<w:ins\b/g) || []).length; del += (x.match(/<w:del\b/g) || []).length;
      comments += (x.match(/<w:comment\b|<comment\b|<p:cm\b|<threadedComment\b/g) || []).length;
      hidden += (x.match(/<w:vanish\/>/g) || []).length;
      if (n === 'xl/workbook.xml') { let hs = 0; xmlEach(x, 'sheet', (a, cs) => { if (/\bstate="(hidden|veryHidden)"/.test(x.slice(a, cs))) hs++; }); if (hs) add('warn', `${plural(hs, 'feuille masquée', 'feuilles masquées')} : ${hs > 1 ? 'elles seront partagées' : 'elle sera partagée'} avec le fichier.`); }
      for (const p of (x.match(PATH_RE) || []).slice(0, 20)) add('bad', `Chemin de ton ordinateur : ${xmlDecode(p).slice(0, 120)}`);
      let abs = null;
      xmlEach(x, 'x15ac:absPath', (a, cs) => { abs = /\burl="([^"]*)"/.exec(x.slice(a, Math.min(cs, a + 8000))); return true; });
      if (abs) add('bad', `Emplacement du fichier sur ton ordinateur : ${xmlDecode(abs[1]).slice(0, 120)}`);
    }
    if (ins || del) add('warn', `Modifications suivies (${ins} ajout${ins > 1 ? 's' : ''}, ${del} suppression${del > 1 ? 's' : ''}) : le texte supprimé reste lisible par le destinataire.`);
    if (comments) add('warn', `${plural(comments, 'commentaire')} dans le document.`);
    if (hidden) add('warn', `${plural(hidden, 'passage de texte masqué', 'passages de texte masqué')}.`);
  } else throw new Error('Format non reconnu dans cette archive.');
  authors.delete('');
  if (authors.size) add('bad', `Noms des auteurs des commentaires ou modifications : ${[...authors].slice(0, 8).join(', ')}.`);
  for (const e of zip.entries.filter(x => IMG_EXT.test(x.name) && x.size < 25 * 1024 * 1024)) {
    const m = readPhotoMeta(await zipRead(zip, e));
    if (m.gps || m.fields.length) r.media.push({ name: e.name.split('/').pop(), meta: m });
  }
  for (const m of r.media) add(m.meta.gps ? 'bad' : 'warn', `Image « ${m.name} » : ${m.meta.gps ? `position GPS (${m.meta.gps.lat.toFixed(4)}, ${m.meta.gps.lon.toFixed(4)})` : 'informations sur l’appareil photo'}.`);
  r.authors = [...authors];
  // Doublons de chemins
  const seen = new Set(); r.findings = r.findings.filter(f => !seen.has(f.text) && seen.add(f.text));
  return r;
}

/* PDF : chaînes littérales ( … ) avec échappements et parenthèses imbriquées, ou hexadécimales < … >. */
const PDF_STR_MAX = 1 << 20; // au-delà d’un million de caractères, la chaîne est considérée comme mal formée
function pdfStringAt(s, i) {
  while (i < s.length && /[\s]/.test(s[i])) i++;
  if (s[i] === '(') {
    let depth = 0, j = i;
    const stop = Math.min(s.length, i + PDF_STR_MAX);
    for (; j < stop; j++) {
      const c = s[j];
      if (c === '\\') { j++; continue; }
      if (c === '(') depth++;
      else if (c === ')') { depth--; if (depth === 0) break; }
    }
    return j < stop ? { start: i + 1, end: j, hex: false } : null;
  }
  if (s[i] === '<' && s[i + 1] !== '<') { const j = s.indexOf('>', i); return j > 0 && j - i < PDF_STR_MAX ? { start: i + 1, end: j, hex: true } : null; }
  return null;
}
function pdfDecode(raw, hex) {
  let bytes;
  if (hex) { const h = raw.replace(/[^0-9a-f]/gi, ''); bytes = Uint8Array.from((h.length % 2 ? h + '0' : h).match(/../g) || [], x => parseInt(x, 16)); }
  else {
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i];
      if (c !== '\\') { out.push(c.charCodeAt(0) & 255); continue; }
      const n = raw[++i];
      if (/[0-7]/.test(n)) { let o = n; while (o.length < 3 && /[0-7]/.test(raw[i + 1])) o += raw[++i]; out.push(parseInt(o, 8) & 255); }
      else out.push(({ n: 10, r: 13, t: 9, b: 8, f: 12 }[n] || (n || '').charCodeAt(0)) & 255);
    }
    bytes = Uint8Array.from(out);
  }
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) return decodeBytes(bytes.subarray(2), 'utf-16be').replace(/\u0000+/g, '').trim();
  return String.fromCharCode.apply(null, bytes).replace(/\u0000+/g, '').trim();
}
function readPdf(bytes) {
  const s = String.fromCharCode.apply(null, bytes.subarray(0, 1)) === '%' ? latin1Text(bytes) : '';
  const r = { kind: 'pdf', fields: [], findings: [], media: [], authors: [] };
  const add = (level, text) => r.findings.push({ level, text });
  if (/\/Encrypt\b/.test(s)) add('warn', 'PDF protégé (chiffré) : Ombre ne peut pas le modifier.');
  for (const [k, l, lv] of PDF_KEYS) {
    const re = new RegExp('/' + k + '\\s*(?=[(<])', 'g');
    let m, n = 0, bad = 0;
    const vals = new Set();
    while ((m = re.exec(s)) && ++n < 5000 && vals.size < 50) {
      const st = pdfStringAt(s, m.index + m[0].length);
      if (!st) { if (++bad > 20) break; continue; }
      re.lastIndex = Math.max(re.lastIndex, st.end);
      const v = pdfDecode(s.slice(st.start, Math.min(st.end, st.start + 4000)), st.hex);
      if (v) vals.add(v);
    }
    for (const v of vals) r.fields.push({ label: l, value: v.slice(0, 160), level: lv });
  }
  const xmps = []; pdfXmp(s, x => xmps.push(x));
  for (const x of xmps) {
    let creator = '';
    xmlEach(x, 'dc:creator', (a, cs, ce) => { creator = xmlDecode((/<rdf:li[^>]{0,500}>([^<]{0,300})</.exec(x.slice(cs, Math.min(ce, cs + 8000))) || [])[1] || ''); return !!creator; });
    if (creator && !r.fields.some(f => f.label === 'Auteur' && f.value === creator)) r.fields.push({ label: 'Auteur (XMP)', value: creator, level: 'bad' });
    const tool = xmlDecode(tagVal(x, 'xmp:CreatorTool') || (/xmp:CreatorTool="([^"]*)"/.exec(x) || [])[1] || '');
    if (tool && !r.fields.some(f => f.value === tool)) r.fields.push({ label: 'Logiciel (XMP)', value: tool, level: 'info' });
  }
  const annAuthors = new Set();
  pdfChunks(s, obj => {
    if (annAuthors.size > 200 || obj.indexOf('/Annot') < 0) return;
    const m = /\/T\s*(?=[(<])/.exec(obj);
    if (m) { const st = pdfStringAt(obj, m.index + m[0].length); if (st) { const v = pdfDecode(obj.slice(st.start, st.end), st.hex); if (v) annAuthors.add(v); } }
  });
  if (annAuthors.size) { r.authors = [...annAuthors]; add('bad', `Auteurs des annotations : ${r.authors.slice(0, 8).join(', ')}.`); }
  for (const p of (s.match(PATH_RE) || []).slice(0, 20)) add('bad', `Chemin de ton ordinateur : ${p.slice(0, 120)}`);
  const versions = (s.match(/%%EOF/g) || []).length;
  if (versions > 1) add('warn', `Le PDF contient ${versions} versions successives : les anciennes restent dans le fichier.`);
  if (/\/ObjStm\b/.test(s)) add('info', 'Une partie du PDF est compressée : certaines informations ne peuvent pas être lues ni retirées ici.');
  add('info', 'Les images contenues dans un PDF ne sont pas analysées.');
  r.encrypted = /\/Encrypt\b/.test(s);
  return r;
}
/* Objets PDF (texte entre deux « endobj ») et paquets XMP, trouvés en une seule passe. */
function pdfChunks(s, fn) {
  let prev = 0, n = 0;
  for (;;) {
    const e = s.indexOf('endobj', prev);
    if (e < 0 || ++n > 500000) break;
    fn(s.slice(prev, e), prev);
    prev = e + 6;
  }
}
function pdfXmp(s, fn) {
  let p = 0;
  for (let n = 0; n < 50; n++) {
    const a = s.indexOf('<x:xmpmeta', p);
    if (a < 0) break;
    const b = s.indexOf('</x:xmpmeta>', a);
    if (b < 0) break;
    fn(s.slice(a, b + 12), a);
    p = b + 12;
  }
}
function latin1Text(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return s; }

async function readDocMeta(file) {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) return readPdf(new Uint8Array(await file.arrayBuffer()));
  if (head[0] === 0x50 && head[1] === 0x4B) {
    if (!zipSupported()) throw new Error('Ce navigateur ne sait pas ouvrir les documents Office : mets-le à jour (Firefox 113, Safari 16.4, Chrome 80 ou plus récents).');
    return readZipDoc(file);
  }
  if (head[0] === 0xD0 && head[1] === 0xCF) throw new Error('Ancien format Office (.doc, .xls, .ppt) : ouvre-le et enregistre-le en .docx, .xlsx ou .pptx, puis recommence.');
  throw new Error('Format non pris en charge : Word, Excel, PowerPoint (.docx, .xlsx, .pptx), LibreOffice (.odt, .ods, .odp) ou PDF.');
}

/* ---------- Nettoyage ---------- */

function cleanOoxmlPart(name, x) {
  if (name === 'docProps/core.xml') {
    for (const t of ['dc:creator', 'cp:lastModifiedBy', 'dc:title', 'dc:subject', 'cp:keywords', 'dc:description', 'cp:category', 'cp:contentStatus']) x = xmlEmpty(x, t);
    x = xmlSet(xmlDrop(x, 'cp:lastPrinted'), 'cp:revision', '1');
  } else if (name === 'docProps/app.xml') {
    for (const t of ['Company', 'Manager', 'HyperlinkBase']) x = xmlEmpty(x, t);
    x = xmlSet(x, 'TotalTime', '0');
  } else if (name === 'docProps/custom.xml') {
    x = xmlDrop(x, 'property');
  }
  x = xmlSet(x.replace(/\bw:author="[^"]*"/g, 'w:author="Auteur"').replace(/\bw:initials="[^"]*"/g, 'w:initials="A"'), 'author', 'Auteur');
  if (/persons\/person\.xml$/.test(name)) x = x.replace(/\bdisplayName="[^"]*"/g, 'displayName="Auteur"').replace(/\buserId="[^"]*"/g, 'userId=""').replace(/\bproviderId="[^"]*"/g, 'providerId="None"');
  if (/people\.xml$/.test(name)) x = x.replace(/\bw15:author="[^"]*"/g, 'w15:author="Auteur"').replace(/\bw15:userId="[^"]*"/g, 'w15:userId=""').replace(/\bw15:providerId="[^"]*"/g, 'w15:providerId="None"');
  if (/commentAuthors\.xml$/.test(name)) x = x.replace(/\bname="[^"]*"/g, 'name="Auteur"').replace(/\binitials="[^"]*"/g, 'initials="A"');
  if (x.indexOf('x15ac:absPath') >= 0) {
    x = xmlMap(x, 'mc:AlternateContent', (o, c, empty) => (!empty && /^\s*<mc:Choice\b[^>]{0,1000}>\s*<x15ac:absPath\b[^>]{0,8000}\/>\s*<\/mc:Choice>\s*$/.test(c) ? '' : o + c + (empty ? '' : '</mc:AlternateContent>')));
    x = xmlDrop(x, 'x15ac:absPath');
  }
  if (/\.rels$/.test(name)) x = x.replace(/Target="(file:\/\/\/[^"]*|[A-Za-z]:\\[^"]*)"/g, (m, t) => `Target="${t.split(/[\\/]/).pop()}"`);
  return x;
}
function cleanOdfPart(name, x) {
  if (name === 'meta.xml') {
    for (const t of ['meta:initial-creator', 'dc:creator', 'meta:printed-by', 'meta:print-date', 'meta:keyword', 'meta:user-defined']) x = xmlDrop(x, t);
    for (const t of ['dc:title', 'dc:subject', 'dc:description']) x = xmlEmpty(x, t);
    x = xmlSet(xmlSet(x, 'meta:editing-duration', 'PT0S'), 'meta:editing-cycles', '1');
  } else x = xmlSet(x, 'dc:creator', 'Auteur');
  return x.replace(/xlink:href="file:\/\/\/[^"]*"/g, m => `xlink:href="${m.slice(12, -1).split('/').pop()}"`);
}
async function cleanZipDoc(r) {
  const zip = r.zip, odf = /^od/.test(r.kind), enc = new TextEncoder(), files = [];
  if (zip.entries.length > 20000) throw new Error('Document anormal : trop de fichiers à l’intérieur.');
  let total = 0;
  for (const e of zip.entries) {
    let data = await zipRead(zip, e, 256 * 1024 * 1024);
    total += data.length;
    if (total > 512 * 1024 * 1024) throw new Error('Document trop volumineux une fois décompressé.');
    if (/\.(xml|rels)$/.test(e.name) && data.length < 64 * 1024 * 1024) {
      const x = new TextDecoder('utf-8').decode(data);
      const y = odf ? cleanOdfPart(e.name, x) : cleanOoxmlPart(e.name, x);
      if (y !== x) data = enc.encode(y);
    } else if (IMG_EXT.test(e.name)) data = stripImageMeta(data);
    files.push({ name: e.name, data, store: odf && e.name === 'mimetype' });
  }
  if (odf) files.sort((a, b) => (a.name === 'mimetype' ? -1 : b.name === 'mimetype' ? 1 : 0));
  return zipWrite(files);
}
/* PDF : les valeurs sont remplacées par des espaces de même longueur, pour garder la structure du fichier intacte. */
function cleanPdfBytes(bytes) {
  const s = latin1Text(bytes), out = bytes.slice();
  const blank = (start, end, hex) => { for (let i = start; i < end; i++) out[i] = hex ? (/[0-9a-f]/i.test(s[i]) ? ((i - start) % 2 ? 0x30 : 0x32) : out[i]) : 0x20; };
  for (const k of PDF_CLEAN) {
    const re = new RegExp('/' + k + '\\s*(?=[(<])', 'g');
    let m, n = 0, bad = 0;
    while ((m = re.exec(s)) && ++n < 1000000) {
      const st = pdfStringAt(s, m.index + m[0].length);
      if (!st) { if (++bad > 20) break; continue; }
      blank(st.start, st.end, st.hex);
      re.lastIndex = Math.max(re.lastIndex, st.end);
    }
  }
  pdfChunks(s, (obj, off) => {
    if (obj.indexOf('/Annot') < 0) return;
    const m = /\/T\s*(?=[(<])/.exec(obj);
    if (m) { const st = pdfStringAt(obj, m.index + m[0].length); if (st) blank(off + st.start, off + st.end, st.hex); }
  });
  pdfXmp(s, (x, off) => {
    for (const t of ['dc:creator', 'dc:title', 'dc:description', 'dc:rights']) {
      xmlEach(x, t, (a, cs, ce, empty) => {
        if (empty) return;
        x.slice(cs, ce).replace(/<rdf:li\b[^>]{0,1000}>([^<]*)<\/rdf:li>/g, (li, v, o3) => { const st = off + cs + o3 + li.indexOf('>') + 1; blank(st, st + v.length, false); return li; });
      });
    }
    x.replace(/<(xmp:CreatorTool|pdf:Producer|pdf:Author|pdf:Keywords|photoshop:AuthorsPosition)>([^<]*)<\/\1>/g, (t, n, v, o2) => { const st = off + o2 + n.length + 2; blank(st, st + v.length, false); return t; });
    x.replace(/\b(xmp:CreatorTool|pdf:Producer|pdf:Author|pdf:Keywords)="([^"]*)"/g, (t, n, v, o2) => { const st = off + o2 + n.length + 2; blank(st, st + v.length, false); return t; });
  });
  return out;
}

async function processDocs(files) {
  Store.ui.docs = Store.ui.docs || [];
  for (const file of [...files].slice(0, 10)) {
    const item = { id: uid(), name: cleanText(file.name || 'document'), size: file.size };
    try {
      item.meta = await readDocMeta(file);
      if (item.meta.kind === 'pdf') {
        if (!item.meta.encrypted) {
          const clean = cleanPdfBytes(new Uint8Array(await file.arrayBuffer()));
          item.cleanBlob = new Blob([clean], { type: 'application/pdf' });
        }
      } else item.cleanBlob = await cleanZipDoc(item.meta);
      if (item.cleanBlob) {
        item.cleanUrl = URL.createObjectURL(item.cleanBlob);
        item.cleanName = item.name.replace(/(\.[^.]+)$/, '-nettoye$1');
        const after = item.meta.kind === 'pdf' ? readPdf(new Uint8Array(await item.cleanBlob.arrayBuffer())) : await readZipDoc(item.cleanBlob);
        item.left = after.fields.filter(f => f.level === 'bad').concat(after.findings.filter(f => f.level === 'bad' && !/^Image|Noms des auteurs/.test(f.text)).map(f => ({ label: 'À vérifier', value: f.text }))).concat(after.authors.filter(a => a !== 'Auteur').map(a => ({ label: 'Auteur', value: a })));
        item.after = after;
      }
      delete item.meta.zip;
    } catch (e) { item.error = e.message || 'Fichier illisible.'; }
    Store.ui.docs.unshift(item);
  }
  if (Store.ui.docs.length > 10) for (const old of Store.ui.docs.splice(10)) if (old.cleanUrl) URL.revokeObjectURL(old.cleanUrl);
  App.renderView(false);
}

const DOC_KIND = { docx: 'Word', xlsx: 'Excel', pptx: 'PowerPoint', odt: 'LibreOffice Writer', ods: 'LibreOffice Calc', odp: 'LibreOffice Impress', pdf: 'PDF', ooxml: 'Office', odf: 'LibreOffice' };
function docCard(d) {
  if (d.error) return `<section class="card photo-card"><h2 class="h3">${esc(d.name)}</h2><p class="notice warn small">${esc(d.error)}</p></section>`;
  const m = d.meta;
  const bad = m.fields.filter(f => f.level === 'bad').length + m.findings.filter(f => f.level === 'bad').length;
  const rows = m.fields.map(f => `<tr><td>${esc(f.label)}</td><td>${esc(f.value)}</td></tr>`).join('');
  const sizeTxt = d.size > 1048576 ? `${(d.size / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(d.size / 1024))} Ko`;
  const verified = d.cleanBlob && !d.left.length;
  return `<section class="card photo-card">
    <div class="card-head"><div><h2 class="h3">${esc(d.name)}</h2><p class="muted small">${esc(DOC_KIND[m.kind] || m.kind)} · ${sizeTxt}</p></div>${bad ? badge(plural(bad, 'information personnelle', 'informations personnelles'), 'bad') : badge('Rien de personnel trouvé', 'ok')}</div>
    ${rows ? `<div class="table-wrap"><table class="table small"><thead><tr><th>Information cachée</th><th>Valeur</th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="small">Aucune propriété trouvée.</p>'}
    ${m.findings.length ? `<ul class="signals">${m.findings.map(f => `<li>${badge(f.level === 'bad' ? 'Personnel' : f.level === 'warn' ? 'Attention' : 'Info', f.level === 'bad' ? 'bad' : f.level === 'warn' ? 'warn' : 'info')} ${esc(f.text)}</li>`).join('')}</ul>` : ''}
    <div class="row-wrap">${d.cleanBlob ? `<a class="btn primary" href="${esc(d.cleanUrl)}" download="${esc(d.cleanName)}">${icon('download')}Télécharger la copie nettoyée</a>` : ''}</div>
    ${d.cleanBlob ? `<p class="small ${verified ? 'ok-t' : 'bad-t'}">${verified ? '✓ Copie vérifiée : plus d’auteur, d’entreprise, de chemin ni de photo géolocalisée.' : 'Il reste : ' + d.left.slice(0, 4).map(x => esc(x.label + ' ' + x.value)).join(' ; ')}</p>` : ''}
    <p class="muted small">${m.kind === 'pdf' ? 'Les dates de création et de modification sont conservées. ' : 'Les dates sont conservées. Les commentaires et les modifications suivies restent dans la copie, avec « Auteur » comme nom : accepte-les ou supprime-les dans ton logiciel avant de partager. '}Vérifie toujours la copie avant de l’envoyer.</p>
  </section>`;
}

Views.documents = {
  title: 'Nettoyer un document',
  render() {
    const list = Store.ui.docs || [];
    return pageHead('Nettoyer un document', 'Vois ce qu’un Word, un Excel, un PowerPoint, un fichier LibreOffice ou un PDF révèle sur toi, et récupère une copie propre avant de l’envoyer.',
      list.length ? btn(icon('trash') + 'Vider la liste', 'docs-clear', '', 'ghost') : '') + `
    <section class="card">
      <div class="dropzone" id="doc-drop">
        <p><strong>Dépose des documents ici</strong> ou</p>
        <button type="button" class="btn primary" id="doc-pick">${icon('upload')}Choisir des documents</button>
        <input type="file" id="doc-input" accept=".docx,.xlsx,.pptx,.docm,.xlsm,.pptm,.odt,.ods,.odp,.pdf,.doc,.xls,.ppt" multiple hidden>
        <p class="muted small">Les documents sont lus sur ton appareil : ils ne sont envoyés nulle part et ne sont pas enregistrés dans Ombre.</p>
      </div>
      ${zipSupported() ? '' : '<p class="notice warn small">Ce navigateur ne sait pas ouvrir les documents Office ni LibreOffice : mets-le à jour. Les PDF restent pris en charge.</p>'}
    </section>
    ${list.map(docCard).join('')}
    <section class="card">
      <h2>Ce qu’un document peut révéler</h2>
      <ul class="bullets small">
        <li>Ton nom et celui de ton entreprise, enregistrés automatiquement par ton logiciel.</li>
        <li>Le chemin du fichier sur ton ordinateur, qui contient souvent ton nom de session.</li>
        <li>Les modifications suivies et les commentaires, avec le nom de leurs auteurs.</li>
        <li>Les photos insérées, avec leur position GPS.</li>
        <li>Les feuilles ou le texte masqués, qui restent dans le fichier.</li>
      </ul>
      <p class="muted small">Pour un document sensible, l’option la plus sûre reste de l’exporter en PDF depuis ton logiciel, puis de nettoyer ce PDF ici.</p>
    </section>`;
  },
  mount(el) {
    const input = $('#doc-input', el), pick = $('#doc-pick', el), drop = $('#doc-drop', el);
    if (!input) return;
    pick.addEventListener('click', () => input.click());
    input.addEventListener('change', () => { if (input.files.length) processDocs(input.files); });
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer && e.dataTransfer.files.length) processDocs(e.dataTransfer.files); });
  },
};
