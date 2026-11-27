'use strict';
/* Ombre — nettoyeur de photos. Lit les métadonnées cachées d’une photo (position GPS, date, appareil, auteur…)
   et produit une copie propre en redessinant l’image, ce qui retire toutes les métadonnées.
   Tout se passe sur l’appareil : la photo n’est envoyée nulle part et n’est pas enregistrée dans Ombre. */

const EXIF_TAGS = {
  0x010F: ['Marque de l’appareil', 'info'], 0x0110: ['Modèle de l’appareil', 'info'], 0x0131: ['Logiciel', 'info'],
  0x0132: ['Date de modification', 'warn'], 0x013B: ['Auteur', 'bad'], 0x8298: ['Droits d’auteur', 'warn'],
  0x9003: ['Date de prise de vue', 'warn'], 0xA433: ['Marque de l’objectif', 'info'], 0xA434: ['Objectif', 'info'],
  0xA430: ['Propriétaire de l’appareil', 'bad'], 0xA431: ['Numéro de série de l’appareil', 'bad'], 0xA420: ['Identifiant unique de l’image', 'warn'],
};

const cleanText = v => String(v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 160);

/* Lecture d’un bloc TIFF (EXIF) : bornes vérifiées partout, profondeur et nombre d’entrées limités. */
function readTiff(view, start, len, out) {
  const end = Math.min(start + len, view.byteLength);
  if (start < 0 || start + 8 > end) return;
  const bo = view.getUint16(start);
  const le = bo === 0x4949;
  if (!le && bo !== 0x4D4D) return;
  const u16 = o => view.getUint16(start + o, le), u32 = o => view.getUint32(start + o, le);
  const inside = (o, n) => o >= 0 && n >= 0 && start + o + n <= end;
  if (!inside(2, 6) || u16(2) !== 42) return;
  const SIZES = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
  const dec = new TextDecoder('utf-8');
  const value = o => {
    const type = u16(o + 2), count = u32(o + 4), size = (SIZES[type] || 0) * count;
    if (!size || count > 65536) return null;
    const vo = size <= 4 ? o + 8 : u32(o + 8);
    if (!inside(vo, size)) return null;
    if (type === 2) { const bytes = new Uint8Array(view.buffer, view.byteOffset + start + vo, count); const z = bytes.indexOf(0); return cleanText(dec.decode(z >= 0 ? bytes.subarray(0, z) : bytes)); }
    if (type === 3) return count === 1 ? u16(vo) : Array.from({ length: Math.min(count, 16) }, (_, i) => u16(vo + 2 * i));
    if (type === 4 || type === 9) return count === 1 ? u32(vo) : Array.from({ length: Math.min(count, 16) }, (_, i) => u32(vo + 4 * i));
    if (type === 5 || type === 10) return Array.from({ length: Math.min(count, 16) }, (_, i) => { const d = u32(vo + 8 * i + 4); return d ? u32(vo + 8 * i) / d : 0; });
    return null;
  };
  const seen = new Set();
  const walk = (o, handler) => {
    if (seen.has(o) || seen.size > 8 || !inside(o, 2)) return;
    seen.add(o);
    const n = u16(o);
    if (n > 500 || !inside(o + 2, n * 12)) return;
    for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; handler(u16(e), e); }
  };
  const take = (tag, e) => {
    const def = EXIF_TAGS[tag];
    if (!def) return;
    const v = value(e);
    if (v !== null && v !== '') out.fields.push({ label: def[0], value: tag === 0x9003 || tag === 0x0132 ? String(v).replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3') : String(v), level: def[1] });
  };
  let exifPtr = null, gpsPtr = null;
  walk(u32(4), (tag, e) => { if (tag === 0x8769) exifPtr = value(e); else if (tag === 0x8825) gpsPtr = value(e); else take(tag, e); });
  if (typeof exifPtr === 'number') walk(exifPtr, take);
  if (typeof gpsPtr === 'number') {
    const g = {};
    walk(gpsPtr, (tag, e) => { if ([1, 2, 3, 4, 6].includes(tag)) g[tag] = value(e); });
    const dms = a => (Array.isArray(a) && a.length >= 3 ? a[0] + a[1] / 60 + a[2] / 3600 : null);
    const lat = dms(g[2]), lon = dms(g[4]);
    if (lat !== null && lon !== null && (lat || lon)) {
      out.gps = { lat: (g[1] === 'S' ? -1 : 1) * lat, lon: (g[3] === 'W' ? -1 : 1) * lon };
      if (Array.isArray(g[6]) && g[6][0]) out.gps.alt = Math.round(g[6][0]);
    }
  }
}

/* Métadonnées XMP (texte) : position, auteur, logiciel. */
function readXmp(text, out) {
  out.extras.push('XMP');
  const attr = name => { const m = text.match(new RegExp(name + '="([^"]{1,200})"')) || text.match(new RegExp('<' + name + '>([^<]{1,200})<')); return m ? cleanText(m[1]) : ''; };
  if (!out.gps) {
    const conv = s => { const m = /^(\d+),(\d+(?:\.\d+)?)([NSEW])$/.exec(s); return m ? (+m[1] + +m[2] / 60) * (/[SW]/.test(m[3]) ? -1 : 1) : null; };
    const lat = conv(attr('exif:GPSLatitude')), lon = conv(attr('exif:GPSLongitude'));
    if (lat !== null && lon !== null) out.gps = { lat, lon };
  }
  const ci = text.indexOf('<dc:creator>');
  const creator = attr('dc:creator') || (ci >= 0 ? (/<rdf:li[^>]{0,500}>([^<]{1,200})</.exec(text.slice(ci, ci + 8000)) || [])[1] : '');
  if (creator) out.fields.push({ label: 'Auteur (XMP)', value: cleanText(creator), level: 'bad' });
  const tool = attr('xmp:CreatorTool');
  if (tool) out.fields.push({ label: 'Logiciel (XMP)', value: tool, level: 'info' });
  for (const [k, l] of [['photoshop:City', 'Ville (XMP)'], ['Iptc4xmpCore:Location', 'Lieu (XMP)']]) { const v = attr(k); if (v) out.fields.push({ label: l, value: v, level: 'bad' }); }
}

/* Point d’entrée : octets de la photo → format, champs trouvés, position, autres blocs. */
function readPhotoMeta(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out = { format: 'inconnu', fields: [], gps: null, extras: [] };
  const ascii = (o, n) => (o + n <= b.length ? String.fromCharCode.apply(null, b.subarray(o, o + n)) : '');
  const dec = new TextDecoder('utf-8');
  try {
    if (b[0] === 0xFF && b[1] === 0xD8) {
      out.format = 'JPEG';
      let o = 2;
      while (o + 4 <= b.length) {
        if (b[o] !== 0xFF) break;
        const mk = b[o + 1];
        if (mk === 0xFF) { o++; continue; }
        if (mk === 0xD8 || mk === 0x01 || (mk >= 0xD0 && mk <= 0xD7)) { o += 2; continue; }
        if (mk === 0xDA || mk === 0xD9) break;
        const len = view.getUint16(o + 2);
        if (len < 2) break;
        const ds = o + 4, dl = len - 2;
        if (mk === 0xE1 && ascii(ds, 6) === 'Exif\0\0') readTiff(view, ds + 6, dl - 6, out);
        else if (mk === 0xE1 && ascii(ds, 28) === 'http://ns.adobe.com/xap/1.0/') readXmp(dec.decode(b.subarray(ds, Math.min(ds + dl, b.length))), out);
        else if (mk === 0xED && ascii(ds, 13) === 'Photoshop 3.0') out.extras.push('IPTC');
        else if (mk === 0xFE) { out.extras.push('Commentaire'); out.fields.push({ label: 'Commentaire', value: cleanText(dec.decode(b.subarray(ds, Math.min(ds + dl, b.length)))), level: 'warn' }); }
        o += 2 + len;
      }
    } else if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') {
      out.format = 'PNG';
      let o = 8;
      while (o + 12 <= b.length) {
        const len = view.getUint32(o), type = ascii(o + 4, 4), ds = o + 8;
        if (len > b.length - ds) break;
        if (type === 'eXIf') readTiff(view, ds, len, out);
        else if (type === 'tEXt' || type === 'iTXt' || type === 'zTXt') {
          const kw = dec.decode(b.subarray(ds, Math.min(ds + 80, ds + len))).split('\0')[0];
          if (kw === 'XML:com.adobe.xmp') readXmp(dec.decode(b.subarray(ds, ds + len)), out);
          else { out.extras.push('Texte PNG'); out.fields.push({ label: `Texte « ${cleanText(kw)} »`, value: type === 'tEXt' ? cleanText(dec.decode(b.subarray(ds + kw.length + 1, ds + len))) : '(compressé)', level: 'warn' }); }
        }
        if (type === 'IEND') break;
        o = ds + len + 4;
      }
    } else if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') {
      out.format = 'WebP';
      let o = 12;
      while (o + 8 <= b.length) {
        const type = ascii(o, 4), len = view.getUint32(o + 4, true), ds = o + 8;
        if (len > b.length - ds) break;
        if (type === 'EXIF') { const skip = ascii(ds, 6) === 'Exif\0\0' ? 6 : 0; readTiff(view, ds + skip, len - skip, out); }
        else if (type === 'XMP ') readXmp(dec.decode(b.subarray(ds, ds + len)), out);
        o = ds + len + (len % 2);
      }
    } else if (ascii(4, 4) === 'ftyp') {
      const brand = ascii(8, 4);
      out.format = /^(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(brand) ? 'HEIC' : brand === 'avif' ? 'AVIF' : 'inconnu';
      out.opaque = true; // métadonnées non lues ici : souvent avec la position
    } else if (ascii(0, 4) === 'GIF8') out.format = 'GIF';
  } catch (e) { out.error = true; }
  out.extras = [...new Set(out.extras)];
  return out;
}

/* Copie propre : l’image est redessinée, sans aucune métadonnée. */
async function cleanPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('illisible')); i.src = url; });
    const w0 = img.naturalWidth, h0 = img.naturalHeight, MAX = 16000000;
    const k = w0 * h0 > MAX ? Math.sqrt(MAX / (w0 * h0)) : 1;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const type = /png|webp|gif/i.test(file.type) ? 'image/png' : 'image/jpeg';
    const blob = await new Promise(res => c.toBlob(res, type, 0.92));
    if (!blob) throw new Error('export impossible');
    return { blob, type, w: c.width, h: c.height, scaled: k < 1 };
  } finally { URL.revokeObjectURL(url); }
}

async function processPhotos(files) {
  Store.ui.photos = Store.ui.photos || [];
  for (const file of [...files].slice(0, 20)) {
    const item = { id: uid(), name: cleanText(file.name || 'photo'), size: file.size, type: file.type };
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      item.meta = readPhotoMeta(buf);
      item.preview = URL.createObjectURL(file);
      try {
        const cl = await cleanPhoto(file);
        item.clean = cl;
        item.cleanUrl = URL.createObjectURL(cl.blob);
        item.cleanMeta = readPhotoMeta(new Uint8Array(await cl.blob.arrayBuffer()));
        item.cleanName = item.name.replace(/\.[^.]+$/, '') + (cl.type === 'image/png' ? '-nettoyee.png' : '-nettoyee.jpg');
      } catch (e) { item.cleanError = true; }
    } catch (e) { item.readError = true; }
    Store.ui.photos.unshift(item);
  }
  if (Store.ui.photos.length > 20) for (const old of Store.ui.photos.splice(20)) { if (old.preview) URL.revokeObjectURL(old.preview); if (old.cleanUrl) URL.revokeObjectURL(old.cleanUrl); }
  App.renderView(false);
}

function photoCard(p) {
  const m = p.meta || { fields: [], extras: [] };
  const sizeTxt = p.size > 1048576 ? `${(p.size / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(p.size / 1024))} Ko`;
  const badges = [];
  if (m.gps) badges.push(badge('Position GPS', 'bad'));
  if (m.fields.some(f => /prise de vue/.test(f.label))) badges.push(badge('Date de prise de vue', 'warn'));
  if (m.fields.some(f => /appareil|Objectif/.test(f.label) && f.level === 'info')) badges.push(badge('Appareil photo', 'info'));
  if (m.fields.some(f => f.level === 'bad' && !/Position/.test(f.label))) badges.push(badge('Auteur ou numéro de série', 'bad'));
  if (m.extras.some(x => x === 'XMP' || x === 'IPTC')) badges.push(badge('Autres métadonnées (XMP, IPTC)', 'warn'));
  const nothing = !m.gps && !m.fields.length && !m.extras.length && !m.opaque;
  const gps = m.gps ? `<p class="photo-gps">${icon('pin')}<span><strong>Cette photo révèle où elle a été prise :</strong> ${m.gps.lat.toFixed(5)}, ${m.gps.lon.toFixed(5)}${m.gps.alt ? ` (altitude ${m.gps.alt} m)` : ''}. ${extLink(`https://www.openstreetmap.org/?mlat=${m.gps.lat.toFixed(5)}&mlon=${m.gps.lon.toFixed(5)}#map=17/${m.gps.lat.toFixed(5)}/${m.gps.lon.toFixed(5)}`, 'Voir sur OpenStreetMap')} <span class="muted small">(ouvre un site externe)</span></span></p>` : '';
  const rows = m.fields.map(f => `<tr><td>${esc(f.label)}</td><td>${esc(f.value)}</td></tr>`).join('');
  const verified = p.cleanMeta && !p.cleanMeta.gps && !p.cleanMeta.fields.length && !p.cleanMeta.extras.length;
  return `<section class="card photo-card">
    <div class="photo-head">
      ${p.preview ? `<img class="photo-thumb" src="${esc(p.preview)}" alt="Aperçu de ${esc(p.name)}">` : ''}
      <div><h2 class="h3">${esc(p.name)}</h2><p class="muted small">${esc(m.format)} · ${sizeTxt}</p><div class="chips">${badges.join('')}</div></div>
    </div>
    ${p.readError || m.error ? '<p class="notice warn small">Fichier illisible ou abîmé : les métadonnées n’ont pas pu être toutes lues.</p>' : ''}
    ${m.opaque ? `<p class="notice warn small">Format ${esc(m.format)} : Ombre ne peut pas lire ses métadonnées ici. Les photos d’iPhone dans ce format contiennent souvent la position. ${p.clean ? 'La copie nettoyée ci-dessous n’en contient plus.' : 'Ce navigateur ne sait pas ouvrir ce format : ouvre Ombre dans Safari pour le nettoyer, ou convertis la photo en JPEG.'}</p>` : ''}
    ${nothing ? '<p class="small">Aucune métadonnée trouvée dans ce fichier.</p>' : ''}
    ${gps}
    ${rows ? `<div class="table-wrap"><table class="table small"><thead><tr><th>Information cachée</th><th>Valeur</th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
    ${m.extras.length ? `<p class="muted small">Autres blocs présents : ${m.extras.map(esc).join(', ')}.</p>` : ''}
    <div class="row-wrap">
      ${p.clean ? `<a class="btn primary" href="${esc(p.cleanUrl)}" download="${esc(p.cleanName)}">${icon('download')}Télécharger la copie nettoyée</a>` : ''}
      ${p.cleanError && !m.opaque ? '<span class="small bad-t">Ce navigateur n’a pas pu ouvrir l’image pour la nettoyer.</span>' : ''}
    </div>
    ${p.clean ? `<p class="small ${verified ? 'ok-t' : 'bad-t'}">${verified ? '✓ Copie vérifiée : aucune métadonnée.' : 'La copie contient encore des métadonnées.'} ${p.clean.w} × ${p.clean.h} pixels${p.clean.scaled ? ' (réduite : image très grande)' : ''}.</p>` : ''}
  </section>`;
}

Views.photos = {
  title: 'Nettoyer une photo',
  render() {
    const list = Store.ui.photos || [];
    return pageHead('Nettoyer une photo', 'Vois ce qu’une photo révèle (lieu, date, appareil, auteur) et récupère une copie propre avant de la publier ou de l’envoyer.',
      list.length ? btn(icon('trash') + 'Vider la liste', 'photos-clear', '', 'ghost') : '') + `
    <section class="card">
      <div class="dropzone" id="photo-drop">
        <p><strong>Dépose des photos ici</strong> ou</p>
        <button type="button" class="btn primary" id="photo-pick">${icon('upload')}Choisir des photos</button>
        <input type="file" id="photo-input" accept="image/*,.heic,.heif" multiple hidden>
        <p class="muted small">Les photos sont lues sur ton appareil : elles ne sont envoyées nulle part et ne sont pas enregistrées dans Ombre.</p>
      </div>
    </section>
    ${list.map(photoCard).join('')}
    <section class="card">
      <h2>Éviter le problème à la source</h2>
      <ul class="bullets small">
        <li>Désactive la localisation pour l’appareil photo dans les réglages de ton téléphone.</li>
        <li>Sur iPhone, au moment de partager une photo, touche « Options » et désactive « Position ».</li>
        <li>Les réseaux sociaux retirent souvent ces données à la publication ; un e-mail, un site, un cloud ou un transfert de fichier les gardent.</li>
        <li>Regarde aussi le contenu de l’image : plaque d’immatriculation, numéro de rue, badge, reflets, uniforme d’école.</li>
      </ul>
    </section>`;
  },
  mount(el) {
    const input = $('#photo-input', el), pick = $('#photo-pick', el), drop = $('#photo-drop', el);
    if (!input) return;
    pick.addEventListener('click', () => input.click());
    input.addEventListener('change', () => { if (input.files.length) processPhotos(input.files); });
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer && e.dataTransfer.files.length) processPhotos(e.dataTransfer.files); });
  },
};
