'use strict';
/* Ombre — analyseur d’e-mails. Lit le code source d’un message (en-têtes et contenu) sans jamais afficher
   son HTML ni charger ses images : l’analyse ne prévient pas l’expéditeur. Repère les pixels espions,
   les liens pisteurs, le vrai serveur d’envoi et les signes d’hameçonnage. */

const MAIL_ESP = /(sendgrid|mailchimp|list-manage|mandrillapp|mailgun|sparkpost|sendinblue|brevo|sendibt|mailjet|mjt\.lu|hubspot|hs-analytics|klaviyo|klclick|customer\.io|customeriomail|intercom|exacttarget|exct\.net|salesforce|pardot|marketo|eloqua|createsend|cmail\d|awstrack|amazonses|sailthru|iterable|braze|emarsys|selligent|splio|dolist|mailinblue|campaign-archive|constantcontact|mailerlite|getresponse|activecampaign|acems|substack|beehiiv|convertkit|ck\.page)/i;
const PIXEL_HINT = /(\/open|\/o\/|\/wf\/open|\/e\/o\/|pixel|beacon|track|trk|\/t\/|\.gif(\?|$)|\/1x1|spacer|transparent|blank\.gif)/i;
const URGENT = /(urgent|imm[ée]diat|suspendu|bloqu[ée]|d[ée]sactiv|v[ée]rifi(er|ez|cation)|confirm(er|ez)|mot de passe|identifiant|facture impay|colis|livraison en attente|remboursement|carte bancaire|dernier rappel|action requise|sous 24 ?h|s[ée]curit[ée] de votre compte|vous avez gagn[ée])/i;
const RISKY_EXT = /\.(exe|scr|com|bat|cmd|js|jse|vbs|vbe|wsf|hta|msi|lnk|iso|img|html?|svg|docm|xlsm|pptm|jar|ps1|apk)$/i;

const decodeEntities = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
  const l = e.toLowerCase();
  if (l[0] === '#') { const n = l[1] === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[l];
});
function decodeBytes(bytes, charset) {
  try { return new TextDecoder(charset || 'utf-8').decode(bytes); } catch (e) { return new TextDecoder('utf-8').decode(bytes); }
}
const latin1Bytes = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
function b64Bytes(s) { try { return latin1Bytes(atob(String(s).replace(/[^A-Za-z0-9+/=]/g, ''))); } catch (e) { return new Uint8Array(0); } }
function qpBytes(s, header) {
  const str = header ? String(s).replace(/_/g, ' ') : String(s).replace(/=\r?\n/g, '');
  const out = [];
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(str.substr(i + 1, 2))) { out.push(parseInt(str.substr(i + 1, 2), 16)); i += 2; }
    else out.push(str.charCodeAt(i) & 255);
  }
  return Uint8Array.from(out);
}
/* Mots encodés des en-têtes : =?utf-8?B?…?= et =?utf-8?Q?…?= */
const decodeWords = v => String(v || '').replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=(\s+(?==\?))?/g, (m, cs, enc, txt) => decodeBytes(enc.toLowerCase() === 'b' ? b64Bytes(txt) : qpBytes(txt, true), cs));

function parseHeaders(block) {
  const lines = String(block).split(/\r?\n/);
  const out = [];
  for (const l of lines) {
    if (/^[ \t]/.test(l) && out.length) out[out.length - 1][1] += ' ' + l.trim();
    else { const i = l.indexOf(':'); if (i > 0) out.push([l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]); }
  }
  return out;
}
const hget = (h, n) => { const e = h.find(x => x[0] === n); return e ? e[1] : ''; };
const hall = (h, n) => h.filter(x => x[0] === n).map(x => x[1]);
const param = (v, name) => { const m = new RegExp('(?:^|;)\\s*' + name + '\\s*=\\s*("([^"]*)"|[^;\\s]+)', 'i').exec(v || ''); return m ? (m[2] !== undefined ? m[2] : m[1]) : ''; };

function parseAddress(v) {
  const s = decodeWords(v).trim();
  const m = /^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/.exec(s);
  const email = (m ? m[2] : (s.match(/[^\s<>"',;]+@[^\s<>"',;]+/) || [''])[0]).toLowerCase();
  const name = (m ? m[1] : '').replace(/^["'\s]+|["'\s]+$/g, '');
  return { name, email, domain: email.split('@')[1] || '' };
}
const orgDomain = d => { const p = String(d || '').toLowerCase().split('.').filter(Boolean); if (p.length <= 2) return p.join('.'); const l2 = p.slice(-2).join('.'); return ['co.uk', 'com.au', 'gouv.fr', 'co.jp', 'com.br'].includes(l2) ? p.slice(-3).join('.') : l2; };

/* Découpe MIME : renvoie les parties texte et les pièces jointes. */
function parseMime(headers, body, depth, acc) {
  const ct = hget(headers, 'content-type') || 'text/plain';
  const type = ct.split(';')[0].trim().toLowerCase();
  const cte = hget(headers, 'content-transfer-encoding').toLowerCase();
  if (type.startsWith('multipart/') && depth < 6) {
    const b = param(ct, 'boundary');
    if (b) {
      const parts = String(body).split(new RegExp('\\r?\\n?--' + b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:--)?[ \\t]*\\r?\\n?'));
      for (const p of parts.slice(1, 60)) {
        if (!p.trim()) continue;
        const sep = p.search(/\r?\n\r?\n/);
        const ph = parseHeaders(sep >= 0 ? p.slice(0, sep) : p);
        const pb = sep >= 0 ? p.slice(sep).replace(/^\r?\n\r?\n/, '') : '';
        parseMime(ph, pb, depth + 1, acc);
      }
      return acc;
    }
  }
  const disp = hget(headers, 'content-disposition');
  const fname = decodeWords(param(disp, 'filename') || param(ct, 'name'));
  const bytes = cte === 'base64' ? b64Bytes(body) : cte === 'quoted-printable' ? qpBytes(body) : latin1Bytes(body);
  if (fname || /^attachment/i.test(disp) || !type.startsWith('text/')) {
    if (fname || type !== 'text/plain') acc.attachments.push({ name: fname || '(sans nom)', type, size: bytes.length });
    return acc;
  }
  const text = decodeBytes(bytes, param(ct, 'charset') || 'utf-8');
  if (type === 'text/html') acc.html.push(text); else acc.text.push(text);
  return acc;
}

/* Parcourt les balises <tag …> d’un HTML en une seule passe (jamais de recherche qui repart du début). */
function scanTags(html, tag, withInner, max) {
  const low = html.toLowerCase(), open = '<' + tag, close = '</' + tag + '>', out = [];
  let p = 0, noClose = false;
  while (out.length < max) {
    const a = low.indexOf(open, p);
    if (a < 0) break;
    const c = low.charCodeAt(a + open.length);
    if (!(c === 32 || c === 9 || c === 10 || c === 13 || c === 62 || c === 47)) { p = a + open.length; continue; }
    const gt = low.indexOf('>', a);
    if (gt < 0) break;
    let inner = '';
    let next = gt + 1;
    if (withInner && !noClose) {
      const e = low.indexOf(close, gt);
      if (e < 0) noClose = true; else { inner = html.slice(gt + 1, Math.min(e, gt + 4000)); next = e + close.length; }
    }
    out.push({ tag: html.slice(a, Math.min(gt + 1, a + 8000)), inner });
    p = next;
  }
  return out;
}

const attrs = tag => { const o = {}; tag.replace(/([a-zA-Z][\w:-]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g, (m, k, v, a, b, c) => { o[k.toLowerCase()] = decodeEntities(a !== undefined ? a : b !== undefined ? b : c); }); return o; };

/* Analyse complète d’un message brut. */
function analyzeEmail(raw) {
  raw = String(raw || '').replace(/^﻿/, '');
  const sep = raw.search(/\r?\n\r?\n/);
  if (sep < 0 || !/^[\w-]+:/m.test(raw.slice(0, Math.max(sep, 0)))) return { error: 'Ce texte ne ressemble pas au code source d’un e-mail : il faut les en-têtes (From, To, Received…) suivis du contenu.' };
  const headers = parseHeaders(raw.slice(0, sep));
  const body = raw.slice(sep).replace(/^\r?\n\r?\n/, '');
  const mime = parseMime(headers, body, 0, { text: [], html: [], attachments: [] });
  const r = { headers: {}, auth: {}, hops: [], ips: [], pixels: [], remoteImages: 0, links: [], signals: [], attachments: mime.attachments, mailer: [] };
  r.from = parseAddress(hget(headers, 'from'));
  r.replyTo = hget(headers, 'reply-to') ? parseAddress(hget(headers, 'reply-to')) : null;
  r.returnPath = (hget(headers, 'return-path').match(/[^\s<>]+@[^\s<>]+/) || [''])[0].toLowerCase();
  r.to = hall(headers, 'to').concat(hall(headers, 'delivered-to'), hall(headers, 'x-original-to'), hall(headers, 'cc')).join(', ').match(/[^\s<>"',;]+@[^\s<>"',;]+/g) || [];
  r.to = [...new Set(r.to.map(x => x.toLowerCase()))];
  r.subject = decodeWords(hget(headers, 'subject'));
  r.date = hget(headers, 'date');
  const d = new Date(r.date); r.dateISO = isNaN(d) ? '' : d.toISOString().slice(0, 10);
  // Authentification (premier en-tête = ajouté par ton fournisseur)
  const ar = hall(headers, 'authentication-results')[0] || hall(headers, 'arc-authentication-results')[0] || '';
  for (const k of ['spf', 'dkim', 'dmarc']) { const m = new RegExp('\\b' + k + '\\s*=\\s*(\\w+)', 'i').exec(ar); if (m) r.auth[k] = m[1].toLowerCase(); }
  r.dkimDomains = [...new Set(hall(headers, 'dkim-signature').map(v => (/\bd\s*=\s*([^;\s]+)/i.exec(v) || [])[1]).filter(Boolean).map(x => x.toLowerCase()))];
  const mailfrom = (/smtp\.mailfrom\s*=\s*([^;\s]+)/i.exec(ar) || [])[1] || r.returnPath;
  r.spfDomain = (String(mailfrom).split('@').pop() || '').toLowerCase();
  // Parcours : du plus ancien (premier serveur) au plus récent
  const isPrivate = ip => /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|::1$|fe80:|fc|fd)/i.test(ip);
  for (const rec of hall(headers, 'received').reverse().slice(0, 30)) {
    const from = (/\bfrom\s+(\S+)/i.exec(rec) || [])[1] || '';
    const by = (/\bby\s+(\S+)/i.exec(rec) || [])[1] || '';
    const ips = (rec.match(/\[((?:\d{1,3}\.){3}\d{1,3}|[0-9a-f:]{3,})\]/gi) || []).map(x => x.slice(1, -1).replace(/^ipv6:/i, ''));
    r.hops.push({ from, by, ips });
    for (const ip of ips) if (!isPrivate(ip) && !r.ips.includes(ip)) r.ips.push(ip);
  }
  const xo = hget(headers, 'x-originating-ip').replace(/[[\]]/g, '');
  if (xo && !r.ips.includes(xo)) r.ips.unshift(xo);
  r.origin = r.hops.find(h => h.ips.some(ip => !isPrivate(ip))) || r.hops[0] || null;
  // Plateforme d’envoi
  for (const [h, label] of [['x-mailer', 'Logiciel'], ['user-agent', 'Logiciel'], ['list-id', 'Liste'], ['feedback-id', 'Identifiant de campagne'], ['x-campaign', 'Campagne'], ['x-mailgun-sid', 'Mailgun'], ['x-sg-eid', 'SendGrid'], ['x-mc-user', 'Mailchimp'], ['x-mailjet-campaign', 'Mailjet'], ['x-sib-id', 'Brevo']]) {
    const v = hget(headers, h); if (v) r.mailer.push(`${label} : ${decodeWords(v).slice(0, 80)}`);
  }
  r.unsubscribe = hget(headers, 'list-unsubscribe');
  // Contenu HTML : images et liens (lus comme du texte, jamais affichés)
  const html = mime.html.join('\n').slice(0, 3000000);
  for (const { tag } of scanTags(html, 'img', false, 2000)) {
    const a = attrs(tag);
    const src = a.src || '';
    if (!/^https?:/i.test(src)) continue;
    r.remoteImages++;
    const style = (a.style || '').toLowerCase();
    const w = parseInt(a.width || (/width\s*:\s*(\d+)/.exec(style) || [])[1] || '99', 10), h = parseInt(a.height || (/height\s*:\s*(\d+)/.exec(style) || [])[1] || '99', 10);
    const hidden = /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(\D|$)/.test(style);
    let host = ''; try { host = new URL(src).hostname; } catch (e) { /* rien */ }
    if ((w <= 3 && h <= 3) || hidden || PIXEL_HINT.test(src) && (w <= 10 || h <= 10 || MAIL_ESP.test(host))) r.pixels.push({ src, host });
  }
  for (const { tag: aTag, inner } of scanTags(html, 'a', true, 3000)) {
    if (r.links.length >= 300) break;
    const a = attrs(aTag);
    const href = (a.href || '').trim();
    if (!/^https?:/i.test(href)) continue;
    const text = decodeEntities(inner.replace(/<[^>]{0,2000}>/g, ' ')).replace(/\s+/g, ' ').trim();
    const c = cleanLink(href);
    let host = ''; try { host = new URL(c.error ? href : c.clean).hostname.toLowerCase(); } catch (e) { /* rien */ }
    const shown = (text.match(/\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/i) || [])[1];
    const mismatch = !!(shown && /\.[a-z]{2,}$/i.test(shown) && /^(https?:\/\/|www\.)/i.test(text) && orgDomain(shown) !== orgDomain(host) && !c.note);
    r.links.push({ href, text: text.slice(0, 120), host, tracked: c.removed.length > 0 || !!c.note, clean: c.error ? href : c.clean, removed: c.removed, opaque: !!c.note, mismatch, ipLiteral: /^\d{1,3}(\.\d{1,3}){3}$/.test(host), punycode: /(^|\.)xn--/.test(host) });
  }
  for (const u of findUrls(mime.text.join('\n')).slice(0, 100)) if (!r.links.some(l => l.href === u)) { const c = cleanLink(u); let host = ''; try { host = new URL(c.error ? u : c.clean).hostname.toLowerCase(); } catch (e) { /* rien */ } r.links.push({ href: u, text: '', host, tracked: c.removed.length > 0 || !!c.note, clean: c.error ? u : c.clean, removed: c.removed, opaque: !!c.note, mismatch: false, ipLiteral: /^\d{1,3}(\.\d{1,3}){3}$/.test(host), punycode: /(^|\.)xn--/.test(host) }); }
  // Signes d’hameçonnage (des indices, pas un verdict)
  const sig = (level, text) => r.signals.push({ level, text });
  const fromOrg = orgDomain(r.from.domain);
  if (r.auth.dmarc === 'fail') sig('bad', 'Le contrôle DMARC a échoué : le message n’est probablement pas envoyé par le domaine affiché.');
  if (r.auth.spf === 'fail' || r.auth.spf === 'softfail') sig(r.auth.dkim === 'pass' ? 'warn' : 'bad', `Le contrôle SPF a échoué (${r.auth.spf}) : le serveur d’envoi n’est pas autorisé par ${r.spfDomain || 'le domaine'}.`);
  if (r.auth.dkim && r.auth.dkim !== 'pass') sig('warn', `Signature DKIM : ${r.auth.dkim}.`);
  if (!ar) sig('info', 'Pas de résultat d’authentification dans les en-têtes : copie le code source complet depuis ta messagerie pour vérifier SPF, DKIM et DMARC.');
  if (fromOrg && r.dkimDomains.length && !r.dkimDomains.some(dd => orgDomain(dd) === fromOrg)) sig('warn', `Signé par ${r.dkimDomains.join(', ')}, pas par ${r.from.domain} : normal pour un service d’e-mailing, suspect si l’expéditeur prétend être une banque ou une administration.`);
  const nameAddr = (r.from.name.match(/[^\s<>"']+@[^\s<>"']+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i) || [])[0];
  if (nameAddr && orgDomain(nameAddr.split('@').pop()) !== fromOrg) sig('bad', `Nom affiché trompeur : « ${r.from.name} » alors que l’adresse réelle est ${r.from.email}.`);
  if (r.replyTo && r.replyTo.domain && orgDomain(r.replyTo.domain) !== fromOrg) sig('warn', `Les réponses partent vers ${r.replyTo.email}, un autre domaine que l’expéditeur.`);
  if (/(^|\.)xn--/.test(r.from.domain)) sig('bad', `Le domaine de l’expéditeur utilise des caractères qui imitent d’autres lettres (${r.from.domain}).`);
  const bad = r.links.filter(l => l.mismatch);
  if (bad.length) sig('bad', `${plural(bad.length, 'lien affiche', 'liens affichent')} une adresse mais mène${bad.length > 1 ? 'nt' : ''} ailleurs (par exemple « ${bad[0].text.slice(0, 50)} » → ${bad[0].host}).`);
  if (r.links.some(l => l.ipLiteral)) sig('bad', 'Un lien mène à une adresse IP au lieu d’un nom de site.');
  if (r.links.some(l => l.punycode)) sig('warn', 'Un lien utilise un nom de domaine avec des caractères qui peuvent imiter d’autres lettres.');
  if (URGENT.test(r.subject + ' ' + mime.text.join(' ').slice(0, 4000) + ' ' + html.slice(0, 40000).replace(/<[^>]{0,2000}>/g, ' ').slice(0, 8000))) sig('warn', 'Ton pressant ou demande d’informations sensibles : une vraie entreprise ne demande jamais ton mot de passe par e-mail.');
  const risky = r.attachments.filter(a => RISKY_EXT.test(a.name));
  if (risky.length) sig('bad', `Pièce jointe dangereuse : ${risky.map(a => a.name).join(', ')}. Ne l’ouvre pas.`);
  r.level = r.signals.some(s => s.level === 'bad') ? 'bad' : r.signals.some(s => s.level === 'warn') ? 'warn' : 'ok';
  r.trackedLinks = r.links.filter(l => l.tracked).length;
  return r;
}

Views.email = {
  title: 'Analyser un e-mail',
  render(s) {
    const raw = Store.ui.mailRaw || '';
    const r = raw ? analyzeEmail(raw) : null;
    const authBadge = k => r.auth[k] ? badge(`${k.toUpperCase()} : ${r.auth[k]}`, r.auth[k] === 'pass' ? 'ok' : r.auth[k] === 'none' || r.auth[k] === 'neutral' ? 'muted' : 'bad') : badge(`${k.toUpperCase()} : absent`, 'muted');
    const alias = r && !r.error ? s.aliases.find(a => r.to.includes(String(a.value).toLowerCase())) : null;
    const res = !r ? '' : r.error ? `<p class="notice warn">${esc(r.error)}</p>` : `
    <section class="card">
      <div class="card-head"><h2>Résumé</h2>${r.level === 'bad' ? badge('Signes d’hameçonnage', 'bad') : r.level === 'warn' ? badge('À vérifier', 'warn') : badge('Aucun signe d’hameçonnage', 'ok')}</div>
      <dl class="mail-sum">
        <dt>De</dt><dd>${esc(r.from.name ? r.from.name + ' ' : '')}<code>${esc(r.from.email || '—')}</code></dd>
        ${r.replyTo ? `<dt>Répondre à</dt><dd><code>${esc(r.replyTo.email)}</code></dd>` : ''}
        <dt>Objet</dt><dd>${esc(r.subject || '—')}</dd>
        <dt>Date</dt><dd>${esc(r.date || '—')}</dd>
        <dt>Reçu sur</dt><dd>${r.to.length ? r.to.map(x => `<code>${esc(x)}</code>`).join(', ') : '—'}${alias ? ` ${badge('alias donné à ' + alias.givenTo, 'info')}` : ''}</dd>
      </dl>
      <div class="chips">${authBadge('spf')}${authBadge('dkim')}${authBadge('dmarc')}</div>
      <div class="row-wrap">${btn(icon('plus') + 'Ajouter au journal du spam', 'mail-to-spam', '', 'primary')}${btn('Demander d’où vient mon adresse', 'mail-origin', '', 'ghost')}</div>
    </section>
    ${r.signals.length ? `<section class="card"><h2>Signes à regarder</h2><ul class="signals">${r.signals.map(x => `<li class="sig-${x.level}">${badge(x.level === 'bad' ? 'Suspect' : x.level === 'warn' ? 'Attention' : 'Info', x.level === 'bad' ? 'bad' : x.level === 'warn' ? 'warn' : 'info')} ${esc(x.text)}</li>`).join('')}</ul><p class="muted small">Ce sont des indices, pas un verdict. En cas de doute, ne clique sur rien et contacte l’organisme par son site ou son application officiels.</p></section>` : ''}
    <section class="card">
      <h2>Pistage</h2>
      <ul class="bullets small">
        <li><strong>${plural(r.pixels.length, 'pixel espion', 'pixels espions')}</strong>${r.pixels.length ? ` : ${[...new Set(r.pixels.map(p => p.host))].slice(0, 6).map(h => `<code>${esc(h)}</code>`).join(', ')}. Ils préviennent l’expéditeur quand tu ouvres le message, avec ton adresse IP.` : '.'}</li>
        <li><strong>${plural(r.remoteImages, 'image distante', 'images distantes')}</strong> : en les affichant, ta messagerie contacte l’expéditeur. Bloque l’affichage automatique des images.</li>
        <li><strong>${r.trackedLinks} lien${r.trackedLinks > 1 ? 's' : ''} pisteur${r.trackedLinks > 1 ? 's' : ''}</strong> sur ${r.links.length}.</li>
        ${r.mailer.length ? `<li>Envoyé avec : ${r.mailer.slice(0, 4).map(esc).join(' · ')}</li>` : ''}
        ${r.unsubscribe ? '<li>Lien de désinscription présent : ne l’utilise que pour un expéditeur que tu connais, sinon il confirme que ton adresse est active.</li>' : ''}
      </ul>
      ${r.links.length ? `<details class="small"><summary>Voir les liens (${r.links.length})</summary><ul class="link-list">${r.links.slice(0, 80).map(l => `<li class="link-res"><div>${l.mismatch ? badge('Trompeur', 'bad') + ' ' : ''}${l.opaque ? badge('Suivi du clic', 'warn') + ' ' : ''}${l.removed.length ? badge(plural(l.removed.length, 'traceur'), 'warn') + ' ' : ''}<code>${esc(l.clean)}</code></div>${l.text ? `<div class="muted">Texte affiché : ${esc(l.text)}</div>` : ''}</li>`).join('')}</ul></details>` : ''}
    </section>
    <section class="card">
      <h2>Le vrai serveur d’envoi</h2>
      ${r.origin ? `<p class="small">Premier serveur : <code>${esc(r.origin.from || '?')}</code>${r.origin.ips.length ? ` (${r.origin.ips.map(esc).join(', ')})` : ''}, remis à <code>${esc(r.origin.by || '?')}</code>.</p>` : '<p class="small muted">Aucun en-tête « Received » : copie le code source complet.</p>'}
      ${r.dkimDomains.length ? `<p class="small">Message signé par : ${r.dkimDomains.map(x => `<code>${esc(x)}</code>`).join(', ')}.</p>` : ''}
      ${r.returnPath ? `<p class="small">Adresse de retour technique : <code>${esc(r.returnPath)}</code>.</p>` : ''}
      ${r.hops.length > 1 ? `<details class="small"><summary>Parcours complet (${r.hops.length} étapes)</summary><ol class="bullets">${r.hops.map(h => `<li><code>${esc(h.from || '?')}</code> → <code>${esc(h.by || '?')}</code>${h.ips.length ? ` <span class="muted">${h.ips.map(esc).join(', ')}</span>` : ''}</li>`).join('')}</ol></details>` : ''}
    </section>
    ${r.attachments.length ? `<section class="card"><h2>Pièces jointes</h2><ul class="bullets small">${r.attachments.map(a => `<li>${RISKY_EXT.test(a.name) ? badge('Dangereux', 'bad') + ' ' : ''}${esc(a.name)} <span class="muted">${esc(a.type)} · ${Math.max(1, Math.round(a.size / 1024))} Ko</span></li>`).join('')}</ul></section>` : ''}`;
    return pageHead('Analyser un e-mail', 'Colle le code source d’un message pour voir s’il te piste, d’où il vient vraiment et s’il ressemble à de l’hameçonnage. Son contenu n’est jamais affiché ni chargé.') + `
    <section class="card">
      <label class="field"><span>Code source du message</span><textarea id="mail-input" rows="7" placeholder="Received: from …&#10;From: …&#10;Subject: …">${esc(raw)}</textarea></label>
      <div class="row-wrap"><button type="button" class="btn ghost" id="mail-file">${icon('upload')}Ouvrir un fichier .eml</button><input type="file" id="mail-file-input" accept=".eml,message/rfc822,text/plain" hidden>${raw ? btn('Effacer', 'mail-clear', '', 'ghost') : ''}</div>
      <details class="small"><summary>Où trouver le code source ?</summary><ul class="bullets">
        <li><strong>Gmail :</strong> ouvre le message, menu ⋮ › « Afficher l’original », puis copie tout.</li>
        <li><strong>Outlook :</strong> menu … du message › Afficher › « Afficher la source du message ».</li>
        <li><strong>Apple Mail :</strong> Présentation › Message › Source brute.</li>
        <li><strong>Thunderbird :</strong> Ctrl+U (Cmd+U sur Mac).</li>
      </ul></details>
      <p class="muted small">Le message est analysé sur ton appareil et n’est pas enregistré dans Ombre.</p>
    </section>
    ${res}`;
  },
  mount(el) {
    const ta = $('#mail-input', el), pick = $('#mail-file', el), inp = $('#mail-file-input', el);
    if (!ta) return;
    let t = null;
    const set = v => { Store.ui.mailRaw = v.slice(0, 3000000); App.renderView(false); };
    ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => set(ta.value), 400); });
    pick.addEventListener('click', () => inp.click());
    inp.addEventListener('change', async () => { const f = inp.files[0]; if (f) set(await f.text()); });
  },
};
