'use strict';
/* Ombre — journal de preuves chiffré, pour qui subit une surveillance, un contrôle ou un harcèlement.
   Rien n’apparaît dans le journal d’activité, le tableau de bord ni le rapport. Chaque pièce jointe garde l’empreinte
   SHA-256 du fichier d’origine, qui permet de montrer plus tard que l’original n’a pas été modifié. */

CATALOG.evidenceKinds = [['message', 'Messages ou appels'], ['suivi', 'Surveillance ou géolocalisation'], ['intrusion', 'Accès à mes comptes ou appareils'],
  ['menace', 'Menaces ou insultes'], ['diffusion', 'Diffusion de photos ou d’informations'], ['financier', 'Contrôle de l’argent'], ['violence', 'Violences'], ['autre', 'Autre']];
const EVIDENCE_IMG_MAX = 1600;
const STORAGE_BUDGET = 5000000; // limite habituelle du stockage local d’un navigateur (en caractères)

async function sha256File(file) {
  const buf = await file.arrayBuffer();
  const h = await crypto.subtle.digest('SHA-256', buf);
  return { hash: [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''), bytes: new Uint8Array(buf) };
}
async function shrinkImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('illisible')); i.src = url; });
    const k = Math.min(1, EVIDENCE_IMG_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } finally { URL.revokeObjectURL(url); }
}
async function evidenceAttachment(file) {
  const { hash, bytes } = await sha256File(file);
  const att = { id: uid(), name: cleanText(file.name || 'fichier'), type: (file.type || '').slice(0, 80), size: file.size, sha256: hash, meta: '', data: '' };
  if (/^image\//.test(file.type) || /\.(jpe?g|png|webp|heic)$/i.test(file.name)) {
    const m = readPhotoMeta(bytes);
    att.meta = [m.fields.find(f => /prise de vue/.test(f.label)) ? 'prise le ' + m.fields.find(f => /prise de vue/.test(f.label)).value : '', m.gps ? `position ${m.gps.lat.toFixed(5)}, ${m.gps.lon.toFixed(5)}` : '', m.fields.find(f => /Modèle/.test(f.label)) ? 'appareil ' + m.fields.find(f => /Modèle/.test(f.label)).value : ''].filter(Boolean).join(' · ');
    try { att.data = await shrinkImage(file); } catch (e) { att.data = ''; }
  }
  return att;
}

/* Nettoyage au chargement : les pièces jointes doivent être des images JPEG ou PNG encodées. */
function cleanEvidence(x) {
  if (!isObj(x)) return null;
  const s = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const item = cleanFlat(x, true);
  item.id = typeof x.id === 'string' && /^[\w-]{1,64}$/.test(x.id) ? x.id : newId();
  item.files = (Array.isArray(x.files) ? x.files : []).filter(isObj).slice(0, 30).map(f => ({
    id: typeof f.id === 'string' && /^[\w-]{1,64}$/.test(f.id) ? f.id : newId(), name: s(f.name, 160), type: s(f.type, 80), size: Number(f.size) || 0,
    sha256: /^[0-9a-f]{64}$/.test(f.sha256) ? f.sha256 : '', meta: s(f.meta, 200),
    data: typeof f.data === 'string' && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(f.data) && f.data.length < 4000000 ? f.data : '',
  }));
  return item;
}

function storageUse() {
  const raw = JSON.stringify(Store.state || {}).length;
  return { used: Math.round(raw * (Store.encrypted ? 1.37 : 1)), budget: STORAGE_BUDGET };
}

function evidenceEditor(id) {
  const s = Store.state;
  const ex = id ? Store.get('evidence', id) : null;
  const item = ex ? JSON.parse(JSON.stringify(ex)) : { date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16), kind: 'message', title: '', description: '', persons: [], place: '', witnesses: '', files: [] };
  const fileList = () => item.files.map(f => `<li class="ev-file">${f.data ? `<img src="${esc(f.data)}" alt="">` : `<span class="ev-noimg">${icon('report')}</span>`}<span><strong>${esc(f.name)}</strong><span class="muted small">SHA-256 ${esc(f.sha256.slice(0, 16))}…${f.meta ? ' · ' + esc(f.meta) : ''}</span></span><button type="button" class="icon-btn" data-rm="${esc(f.id)}" aria-label="Retirer ${esc(f.name)}">✕</button></li>`).join('');
  openModal({
    title: ex ? 'Modifier l’incident' : 'Noter un incident',
    wide: true,
    body: `<form class="form" id="ev-form">
      <div class="grid2">
        <label class="field"><span>Date et heure de l’incident</span><input type="datetime-local" name="date" value="${esc(item.date)}" required></label>
        <label class="field"><span>Type</span>${selectHtml(CATALOG.evidenceKinds, item.kind, 'name="kind"')}</label>
      </div>
      <label class="field"><span>En quelques mots</span><input type="text" name="title" value="${esc(item.title)}" required maxlength="160" placeholder="Ex. Messages répétés après ma demande d’arrêter"></label>
      <label class="field"><span>Ce qui s’est passé (faits, mots exacts, durée)</span><textarea name="description" rows="5">${esc(item.description)}</textarea></label>
      ${s.persons.length ? `<fieldset class="field full"><legend>Personnes concernées</legend><div class="chip-picks">${s.persons.map(p => `<label class="pick"><input type="checkbox" name="persons" value="${esc(p.id)}"${item.persons.includes(p.id) ? ' checked' : ''}><span>${esc(p.name)}</span></label>`).join('')}</div></fieldset>` : ''}
      <div class="grid2">
        <label class="field"><span>Lieu</span><input type="text" name="place" value="${esc(item.place)}" maxlength="160"></label>
        <label class="field"><span>Témoins</span><input type="text" name="witnesses" value="${esc(item.witnesses)}" maxlength="200"></label>
      </div>
      <fieldset class="field full"><legend>Captures d’écran, photos ou fichiers</legend>
        <ul class="ev-files" id="ev-files">${fileList()}</ul>
        <button type="button" class="btn ghost sm" id="ev-add">${icon('upload')}Ajouter des fichiers</button><input type="file" id="ev-input" multiple hidden>
        <p class="muted small">Les images sont gardées (allégées) dans ton coffre. Pour une vidéo ou un enregistrement, seule l’empreinte est gardée : conserve l’original en lieu sûr.</p>
      </fieldset>
    </form>`,
    footer: `${ex ? `<button type="button" class="btn danger ghost" data-m="del">${icon('trash')}Supprimer</button>` : ''}<span class="grow"></span><button type="button" class="btn ghost" data-close>Annuler</button><button type="button" class="btn primary" data-m="save">Enregistrer</button>`,
    onMount(m, close) {
      const form = m.querySelector('#ev-form'), list = m.querySelector('#ev-files'), input = m.querySelector('#ev-input');
      const refresh = () => { list.innerHTML = fileList(); };
      list.addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { item.files = item.files.filter(f => f.id !== b.dataset.rm); refresh(); } });
      m.querySelector('#ev-add').onclick = () => input.click();
      input.addEventListener('change', async () => {
        for (const f of [...input.files].slice(0, 10)) { try { item.files.push(await evidenceAttachment(f)); } catch (e) { toast(`« ${f.name} » n’a pas pu être ajouté.`, 'err'); } }
        input.value = ''; refresh();
      });
      const save = () => {
        if (!form.title.value.trim()) return toast('Décris l’incident en quelques mots.', 'err');
        Object.assign(item, { date: form.date.value, kind: form.kind.value, title: form.title.value.trim(), description: form.description.value, place: form.place.value.trim(), witnesses: form.witnesses.value.trim(),
          persons: [...form.querySelectorAll('input[name=persons]:checked')].map(x => x.value) });
        Store.upsert('evidence', item); // sans libellé : rien dans le journal d’activité
        const u = storageUse();
        close(); App.refresh();
        toast(u.used > u.budget * 0.85 ? 'Enregistré. Le stockage est presque plein : exporte le dossier.' : 'Enregistré', u.used > u.budget * 0.85 ? 'err' : 'ok');
      };
      form.addEventListener('submit', e => { e.preventDefault(); save(); });
      m.querySelector('[data-m=save]').onclick = save;
      const del = m.querySelector('[data-m=del]');
      if (del) del.onclick = () => { close(); deleteWithUndo('evidence', ex.id, 'incident', true); };
    },
  });
}

/* Dossier exportable : une page HTML autonome, sans script, à imprimer ou transmettre. */
function evidenceDossier(withName) {
  const s = Store.state, p = s.profile;
  const name = withName ? [p.firstName, p.lastName].filter(Boolean).join(' ') : '';
  const items = s.evidence.slice().sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const when = d => { const x = new Date(d); return isNaN(x) ? esc(d || '') : x.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }); };
  const pers = ids => (ids || []).map(id => Store.get('persons', id)).filter(Boolean).map(x => esc(x.name)).join(', ');
  const body = items.map((e, i) => `<section class="inc"><h2>${i + 1}. ${esc(e.title)}</h2>
    <p class="m"><strong>${when(e.date)}</strong> · ${esc(optLabel(CATALOG.evidenceKinds, e.kind))}${e.place ? ' · ' + esc(e.place) : ''}</p>
    ${e.description ? `<p class="d">${esc(e.description)}</p>` : ''}
    ${pers(e.persons) ? `<p><strong>Personnes concernées :</strong> ${pers(e.persons)}</p>` : ''}
    ${e.witnesses ? `<p><strong>Témoins :</strong> ${esc(e.witnesses)}</p>` : ''}
    ${e.files.length ? `<ol class="f">${e.files.map(f => `<li>${f.data ? `<img src="${f.data}" alt="${esc(f.name)}">` : ''}<p><strong>${esc(f.name)}</strong>${f.meta ? ' · ' + esc(f.meta) : ''}<br><span class="h">Empreinte SHA-256 du fichier d’origine : ${esc(f.sha256)}</span></p></li>`).join('')}</ol>` : ''}
    <p class="n">Noté dans Ombre le ${when(e.createdAt)}${e.updatedAt ? `, modifié le ${when(e.updatedAt)}` : ''}.</p></section>`).join('');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<title>Dossier d’incidents${name ? ' — ' + esc(name) : ''}</title>
<style>body{font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111;max-width:820px;margin:24px auto;padding:0 16px}h1{font-size:1.5rem}h2{font-size:1.1rem;margin:0 0 4px}.inc{border-top:1px solid #ccc;padding:14px 0;break-inside:avoid}.m{color:#444;margin:0 0 8px}.d{white-space:pre-wrap}.f{padding-left:18px}.f img{max-width:100%;max-height:420px;border:1px solid #ccc;display:block;margin:6px 0}.h{font-family:ui-monospace,Menlo,monospace;font-size:.78rem;word-break:break-all;color:#444}.n{color:#666;font-size:.82rem}table{border-collapse:collapse;width:100%;font-size:.9rem}td,th{border:1px solid #ccc;padding:4px 6px;text-align:left}.w{background:#f6f6f6;padding:10px 12px;border-radius:6px;font-size:.88rem}</style></head><body>
<h1>Dossier d’incidents${name ? ' — ' + esc(name) : ''}</h1>
<p>Établi le ${when(new Date().toISOString())} à partir du journal tenu dans Ombre. ${plural(items.length, 'incident')}.</p>
<table><thead><tr><th>Date</th><th>Type</th><th>Incident</th></tr></thead><tbody>${items.map(e => `<tr><td>${when(e.date)}</td><td>${esc(optLabel(CATALOG.evidenceKinds, e.kind))}</td><td>${esc(e.title)}</td></tr>`).join('')}</tbody></table>
${body}
<p class="w">Les images de ce dossier sont des copies allégées. L’empreinte SHA-256 indiquée correspond au fichier d’origine : un fichier modifié, même d’un seul pixel, aurait une autre empreinte. Garde les originaux (téléphone, messages, enregistrements). Ce dossier ne remplace pas un constat de commissaire de justice ni l’avis d’un avocat. ${esc(PAYS.aide)}</p>
</body></html>`;
}

Views.preuves = {
  title: 'Journal de preuves',
  render(s) {
    const items = s.evidence.slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const u = storageUse(), pct = Math.min(100, Math.round(u.used / u.budget * 100));
    const when = d => { const x = new Date(d); return isNaN(x) ? esc(d || '') : x.toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }); };
    return pageHead('Journal de preuves', 'Note chaque incident avec sa date et tes captures. Le journal reste chiffré dans ton coffre et n’apparaît nulle part ailleurs dans Ombre.',
      (items.length ? btn(icon('download') + 'Exporter le dossier', 'ev-export', '', 'ghost') : '') + btn(icon('plus') + 'Noter un incident', 'ev-add', '', 'primary')) + `
    <div class="notice warn"><strong>Ta sécurité d’abord.</strong> Si la personne a accès à cet ordinateur ou à ton téléphone, tiens ce journal sur un appareil sûr. Utilise la sortie rapide (${icon('exit')} ou <kbd>Échap</kbd> trois fois) si quelqu’un approche. ${esc(PAYS.aide)}</div>
    ${!Store.encrypted && !Store.demo ? `<div class="notice bad notice-action"><span><strong>Ce journal n’est pas protégé.</strong> Définis un mot de passe maître pour le chiffrer.</span>${btn(icon('lock') + 'Définir un mot de passe', 'set-pw', '', 'primary')}</div>` : ''}
    ${items.length ? items.map(e => `<article class="card ev-card">
      <div class="card-head"><div><h2 class="h3">${esc(e.title)}</h2><p class="muted small">${when(e.date)} · ${esc(optLabel(CATALOG.evidenceKinds, e.kind))}${e.place ? ' · ' + esc(e.place) : ''}</p></div>${btn(icon('edit') + 'Modifier', 'ev-edit', `data-id="${esc(e.id)}"`, 'ghost sm')}</div>
      ${e.description ? `<p class="ev-desc">${esc(e.description)}</p>` : ''}
      ${(e.persons || []).length ? `<p class="small"><strong>Personnes :</strong> ${e.persons.map(id => Store.get('persons', id)).filter(Boolean).map(p => esc(p.name)).join(', ')}</p>` : ''}
      ${e.witnesses ? `<p class="small"><strong>Témoins :</strong> ${esc(e.witnesses)}</p>` : ''}
      ${e.files.length ? `<ul class="ev-files">${e.files.map(f => `<li class="ev-file">${f.data ? `<img src="${esc(f.data)}" alt="${esc(f.name)}">` : `<span class="ev-noimg">${icon('report')}</span>`}<span><strong>${esc(f.name)}</strong><span class="muted small">SHA-256 ${esc(f.sha256.slice(0, 16))}…${f.meta ? ' · ' + esc(f.meta) : ''}</span></span></li>`).join('')}</ul>` : ''}
      <p class="muted small">Noté le ${when(e.createdAt)}${e.updatedAt ? `, modifié le ${when(e.updatedAt)}` : ''}.</p>
    </article>`).join('') : `<section class="card">${emptyState('Aucun incident noté. Note les faits le plus tôt possible : date, heure, mots exacts, captures d’écran.', btn(icon('plus') + 'Noter un incident', 'ev-add', '', 'primary'))}</section>`}
    <section class="card">
      <h2>Bonnes pratiques</h2>
      <ul class="bullets small">
        <li>Note les faits tels quels, sans les interpréter : date, heure, lieu, mots exacts, témoins.</li>
        <li>Fais des captures d’écran qui montrent l’expéditeur, la date et l’heure. Garde aussi les originaux.</li>
        <li>L’empreinte SHA-256 permet de montrer plus tard qu’un fichier n’a pas été modifié depuis que tu l’as noté.</li>
        <li>Garde une copie chiffrée hors de cet appareil (Réglages › Sauvegardes) ou confie-la à une personne de confiance.</li>
      </ul>
      <p class="small">Espace utilisé : ${(u.used / 1e6).toFixed(1)} Mo sur environ ${(u.budget / 1e6).toFixed(0)} Mo${pct >= 70 ? ' — exporte le dossier et retire les pièces les plus lourdes' : ''}.</p>
      ${progress(u.used, u.budget, pct >= 85 ? 'bad' : pct >= 70 ? 'warn' : 'ok')}
    </section>`;
  },
};
