'use strict';
/* Ombre — lecture et écriture de fichiers ZIP, sans dépendance. Sert aux documents Office et LibreOffice
   et aux archives de données (Google, Facebook…). La lecture se fait par morceaux : une archive de plusieurs
   gigaoctets n’est jamais chargée entière en mémoire. Décompression par le navigateur (DecompressionStream). */

const zipSupported = () => typeof DecompressionStream === 'function' && typeof Blob !== 'undefined' && typeof Blob.prototype.stream === 'function';

const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(bytes) { let c = 0xFFFFFFFF; for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

const readBlob = async (blob, start, end) => new Uint8Array(await blob.slice(start, end).arrayBuffer());

/* Ouvre une archive : renvoie la liste des fichiers (nom, tailles, méthode, position). */
async function zipOpen(blob) {
  const size = blob.size;
  const tailStart = Math.max(0, size - 65557 - 20);
  const tail = await readBlob(blob, tailStart, size);
  const tv = new DataView(tail.buffer);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Ce fichier n’est pas une archive ZIP lisible.');
  let count = tv.getUint16(eocd + 10, true), cdSize = tv.getUint32(eocd + 12, true), cdOff = tv.getUint32(eocd + 16, true);
  if (count === 0xFFFF || cdSize === 0xFFFFFFFF || cdOff === 0xFFFFFFFF) { // ZIP64 (archives de plus de 4 Go)
    const loc = eocd - 20;
    if (loc >= 0 && tv.getUint32(loc, true) === 0x07064b50) {
      const z64 = Number(tv.getBigUint64(loc + 8, true));
      const zr = await readBlob(blob, z64, z64 + 56), zv = new DataView(zr.buffer);
      if (zv.getUint32(0, true) === 0x06064b50) { count = Number(zv.getBigUint64(32, true)); cdSize = Number(zv.getBigUint64(40, true)); cdOff = Number(zv.getBigUint64(48, true)); }
    }
  }
  if (cdOff + cdSize > size || count > 2000000) throw new Error('Archive ZIP abîmée ou incomplète.');
  const cd = await readBlob(blob, cdOff, cdOff + cdSize), cv = new DataView(cd.buffer);
  const entries = [];
  let o = 0;
  const utf8 = new TextDecoder('utf-8');
  for (let i = 0; i < count && o + 46 <= cd.length; i++) {
    if (cv.getUint32(o, true) !== 0x02014b50) break;
    const flags = cv.getUint16(o + 8, true), method = cv.getUint16(o + 10, true);
    let comp = cv.getUint32(o + 20, true), unc = cv.getUint32(o + 24, true);
    const nl = cv.getUint16(o + 28, true), xl = cv.getUint16(o + 30, true), kl = cv.getUint16(o + 32, true);
    let off = cv.getUint32(o + 42, true);
    const nameBytes = cd.subarray(o + 46, o + 46 + nl);
    const name = flags & 0x800 ? utf8.decode(nameBytes) : (() => { try { return new TextDecoder('utf-8', { fatal: true }).decode(nameBytes); } catch (e) { return String.fromCharCode.apply(null, nameBytes); } })();
    let x = o + 46 + nl;
    const xEnd = x + xl;
    while (x + 4 <= xEnd) { // champ ZIP64
      const id = cv.getUint16(x, true), len = cv.getUint16(x + 2, true);
      if (id === 0x0001) {
        let p = x + 4;
        if (unc === 0xFFFFFFFF && p + 8 <= x + 4 + len) { unc = Number(cv.getBigUint64(p, true)); p += 8; }
        if (comp === 0xFFFFFFFF && p + 8 <= x + 4 + len) { comp = Number(cv.getBigUint64(p, true)); p += 8; }
        if (off === 0xFFFFFFFF && p + 8 <= x + 4 + len) { off = Number(cv.getBigUint64(p, true)); }
      }
      x += 4 + len;
    }
    if (!name.endsWith('/')) entries.push({ name, method, compSize: comp, size: unc, offset: off, encrypted: !!(flags & 1) });
    o = xEnd + kl;
  }
  return { blob, entries };
}

/* Flux des octets décompressés d’un fichier de l’archive. */
async function zipEntryStream(zip, e) {
  if (e.encrypted) throw new Error('Fichier protégé par mot de passe dans l’archive.');
  const h = await readBlob(zip.blob, e.offset, e.offset + 30), hv = new DataView(h.buffer);
  if (hv.getUint32(0, true) !== 0x04034b50) throw new Error('Archive ZIP abîmée.');
  const start = e.offset + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
  const raw = zip.blob.slice(start, start + e.compSize).stream();
  if (e.method === 0) return raw;
  if (e.method === 8) return raw.pipeThrough(new DecompressionStream('deflate-raw'));
  throw new Error('Méthode de compression non prise en charge.');
}

/* Lit un fichier entier (avec une limite de taille contre les « bombes » de décompression). */
async function zipRead(zip, e, limit = 64 * 1024 * 1024) {
  if (e.size > limit) throw new Error('Fichier trop volumineux pour être lu ici.');
  const reader = (await zipEntryStream(zip, e)).getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) { reader.cancel(); throw new Error('Fichier trop volumineux pour être lu ici.'); }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let p = 0;
  for (const v of parts) { out.set(v, p); p += v.length; }
  return out;
}
const zipText = async (zip, e, limit) => new TextDecoder('utf-8').decode(await zipRead(zip, e, limit));

/* Écrit une archive : [{ name, data: Uint8Array, store: booléen }] → Blob. Compression si le navigateur sait faire. */
async function zipWrite(files) {
  const enc = new TextEncoder();
  const canDeflate = typeof CompressionStream === 'function';
  const chunks = [], central = [];
  let offset = 0;
  const now = new Date(), dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data, crc = crc32(data);
    let method = 0, body = data;
    if (canDeflate && !f.store && data.length > 64) {
      try {
        const z = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
        if (z.length < data.length) { method = 8; body = z; }
      } catch (e) { /* on garde le fichier non compressé */ }
    }
    const lh = new Uint8Array(30 + name.length), lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x800, true); lv.setUint16(8, method, true);
    lv.setUint16(10, dosTime, true); lv.setUint16(12, dosDate, true); lv.setUint32(14, crc, true); lv.setUint32(18, body.length, true); lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true); lh.set(name, 30);
    const ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x800, true); cv.setUint16(10, method, true);
    cv.setUint16(12, dosTime, true); cv.setUint16(14, dosDate, true); cv.setUint32(16, crc, true); cv.setUint32(20, body.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true); ch.set(name, 46);
    chunks.push(lh, body); central.push(ch);
    offset += lh.length + body.length;
  }
  const cdSize = central.reduce((t, c) => t + c.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, end], { type: 'application/zip' });
}
