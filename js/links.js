'use strict';
/* Ombre — nettoyeur de liens. Retire les paramètres de pistage, déballe les redirections connues,
   signale les liens raccourcis et les liens de suivi d’e-mailing (impossibles à déballer sans les ouvrir).
   Rien n’est ouvert ni envoyé : tout se fait sur le texte du lien. */

// Paramètres de pistage, quel que soit le site.
const TRACK_PARAMS = new Set(['fbclid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid', 'twclid', 'ttclid', 'li_fat_id',
  'igshid', 'igsh', 'mc_cid', 'mc_eid', '_hsenc', '_hsmi', 'hsctatracking', 'mkt_tok', '_ga', '_gl', 'oly_anon_id', 'oly_enc_id', 'rb_clickid',
  's_cid', 'sc_cid', 'srsltid', 'ncid', 'cmpid', 'wt.mc_id', 'wt_mc', 'ef_id', 'epik', 'spm', '_branch_match_id', '_kx', 'ck_subscriber_id',
  'fb_action_ids', 'fb_action_types', 'fb_source', 'fb_ref', 'action_object_map', 'action_type_map', 'action_ref_map', 'mibextid', 'rdid',
  'share_id', 'sender_device', 'share_app_id', 'share_link_id', 'is_from_webapp', 'tt_from', 'u_code', 'xmt', 'trk', 'trkemail', 'trackingid',
  'lipi', 'midtoken', 'midsig', 'refid', 'ref_src', 'ref_url', 'cvid', 'ocid', 'smid', 'smtyp', 'gaa_at', 'gaa_n', 'gaa_ts', 'gaa_sig']);
const TRACK_PREFIX = /^(utm_|pk_|mtm_|piwik_|hsa_|pf_rd_|pd_rd_|__hs|vero_|matomo_)/;
// Paramètres de pistage propres à certains sites (ailleurs, ils peuvent être utiles).
const SITE_PARAMS = [
  [/(^|\.)google\.[a-z.]+$/, ['ved', 'ei', 'sxsrf', 'oq', 'aqs', 'gs_lcp', 'gs_lp', 'gs_l', 'sclient', 'sourceid', 'uact', 'bih', 'biw', 'dpr', 'sca_esv', 'sca_upv', 'iflsig', 'rlz', 'client', 'ie', 'oe']],
  [/(^|\.)(youtube\.com|youtu\.be)$/, ['si', 'feature', 'pp']],
  [/(^|\.)spotify\.com$/, ['si', 'nd', 'context']],
  [/(^|\.)(x\.com|twitter\.com)$/, ['s', 't']],
  [/(^|\.)amazon\.[a-z.]+$/, ['ref', 'ref_', 'qid', 'sr', 'crid', 'sprefix', 'dib', 'dib_tag', 'keywords', 'content-id', 'linkcode', 'tag', 'linkid', 'camp', 'creative', 'creativeasin']],
  [/(^|\.)(facebook\.com|instagram\.com)$/, ['__tn__', '__cft__[0]', 'paipv', 'eav', 'hc_ref', 'hc_location']],
];
// Redirections déballables : hôte, chemin, paramètre qui contient la vraie adresse.
const REDIRECTS = [
  [/(^|\.)google\.[a-z.]+$/, /^\/url$/, ['q', 'url']],
  [/^(l|lm)\.facebook\.com$/, /^\/l\.php$/, ['u']],
  [/^l\.messenger\.com$/, /^\/l\.php$/, ['u']],
  [/^l\.instagram\.com$/, /^\/?$/, ['u']],
  [/(^|\.)youtube\.com$/, /^\/redirect$/, ['q']],
  [/(^|\.)linkedin\.com$/, /^\/safety\/go\/?$/, ['url']],
  [/\.safelinks\.protection\.outlook\.com$/, /^\/?$/, ['url']],
  [/^steamcommunity\.com$/, /^\/linkfilter\/?$/, ['url', 'u']],
  [/^vk\.com$/, /^\/away\.php$/, ['to']],
  [/^out\.reddit\.com$/, /.*/, ['url']],
  [/^duckduckgo\.com$/, /^\/l\/?$/, ['uddg']],
  [/^t\.umblr\.com$/, /^\/redirect$/, ['z']],
  [/^slack-redirect\.slack\.com$/, /.*/, ['url']],
];
const SHORTENERS = /^(bit\.ly|t\.co|tinyurl\.com|goo\.gl|ow\.ly|buff\.ly|lnkd\.in|is\.gd|rebrand\.ly|cutt\.ly|shorturl\.at|s\.id|rb\.gy|t\.ly|tiny\.cc|bl\.ink|shorte\.st|amzn\.to|amzn\.eu|fb\.me)$/;
const CLICK_TRACKERS = /(list-manage\.com|ct\.sendgrid\.net|sendgrid\.net|mandrillapp\.com|mailchi\.mp|hubspotlinks\.com|hs-sites|mjt\.lu|sendibt\d*\.com|sendinblue\.com|brevo\.com|r\.mail|click\.|clicks\.|links\.|link\.|email\.|e\.|mg\.|trk\.|track\.|tracking\.|exct\.net|mkt\d+\.com|klclick\d*\.com|ctrk\.klclick|cmail\d+\.com|createsend\d*\.com|awstrack\.me|customeriomail\.com|intercom-clicks\.com|mailjet\.com|mailgun\.org|sparkpostmail\.com|eloqua\.com|marketo\.com|pardot\.com|salesforce\.com|ablink\.)/;

function findUrls(text) { return String(text || '').match(/https?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)\]}]/gi) || []; }

/* Nettoie un lien : renvoie l’adresse propre, ce qui a été retiré et les remarques. */
function cleanLink(input) {
  const res = { input: String(input || '').trim(), clean: '', removed: [], unwrapped: [], note: '', changed: false, error: '' };
  let url;
  try { url = new URL(res.input); } catch (e) { res.error = 'Ce n’est pas une adresse valide.'; return res; }
  if (!/^https?:$/.test(url.protocol)) { res.error = 'Seuls les liens web (http, https) sont pris en charge.'; return res; }
  for (let round = 0; round < 6; round++) {
    const host = url.hostname.toLowerCase();
    let next = null;
    for (const [h, p, params] of REDIRECTS) {
      if (!h.test(host) || !p.test(url.pathname)) continue;
      for (const k of params) { const v = url.searchParams.get(k); if (v && /^https?:\/\//i.test(v)) { next = v; break; } }
      if (next) break;
    }
    if (!next && /(^|\.)google\.[a-z.]+$/.test(host) && url.pathname.startsWith('/amp/s/')) next = 'https://' + url.pathname.slice(7) + url.search;
    if (!next && /(^|\.)bing\.com$/.test(host) && url.pathname === '/ck/a') {
      const u = url.searchParams.get('u');
      if (u && u.startsWith('a1')) { try { const d = atob(u.slice(2).replace(/-/g, '+').replace(/_/g, '/')); if (/^https?:\/\//.test(d)) next = d; } catch (e) { /* illisible */ } }
    }
    if (!next) break;
    try { const n = new URL(next); if (!/^https?:$/.test(n.protocol)) break; res.unwrapped.push(host); url = n; } catch (e) { break; }
  }
  const host = url.hostname.toLowerCase();
  const site = SITE_PARAMS.filter(([h]) => h.test(host)).flatMap(([, ps]) => ps);
  for (const k of [...url.searchParams.keys()]) {
    const lk = k.toLowerCase();
    if (TRACK_PARAMS.has(lk) || TRACK_PREFIX.test(lk) || site.includes(lk)) { url.searchParams.delete(k); if (!res.removed.includes(k)) res.removed.push(k); }
  }
  if (/(^|\.)amazon\.[a-z.]+$/.test(host) && /\/ref=[^/?]*/.test(url.pathname)) { url.pathname = url.pathname.replace(/\/ref=[^/?]*/, ''); res.removed.push('ref (chemin)'); }
  if (url.hash.includes(':~:')) { url.hash = url.hash.split(':~:')[0].replace(/#$/, ''); res.removed.push('surlignage (#:~:text)'); }
  res.clean = url.toString().replace(/\?$/, '').replace(/\?#/, '#');
  if (SHORTENERS.test(host)) res.note = 'Lien raccourci : sa vraie destination n’est connue qu’en l’ouvrant. Méfie-toi s’il vient d’un inconnu.';
  else if (CLICK_TRACKERS.test(host) && /\/(c|ls|cl|click|track|trk|r|redirect|lnk|l|e|ss|o|wf)\b|click|track|redirect/i.test(url.pathname + url.search)) res.note = 'Lien de suivi d’un service d’e-mailing : il enregistre ton clic avant de rediriger. Sa destination n’est connue qu’en l’ouvrant.';
  res.changed = res.clean !== res.input;
  return res;
}

/* Remplace chaque lien d’un texte par sa version propre. */
function cleanTextLinks(text) {
  return String(text || '').replace(/https?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)\]}]/gi, u => { const r = cleanLink(u); return r.error ? u : r.clean; });
}

Views.liens = {
  title: 'Nettoyer un lien',
  render() {
    const txt = Store.ui.linkText || '';
    const urls = findUrls(txt).slice(0, 50);
    const results = urls.map(cleanLink);
    const nChanged = results.filter(r => r.changed).length;
    const rows = results.map((r, i) => `<li class="link-res">
        <div class="link-clean"><code>${esc(r.error ? r.input : r.clean)}</code>${r.error ? '' : btn(icon('copy') + 'Copier', 'copy', `data-text="${esc(r.clean)}"`, 'ghost sm')}</div>
        ${r.error ? `<p class="small bad-t">${esc(r.error)}</p>` : `<p class="small muted">${r.changed ? `Avant : <span class="link-before">${esc(r.input)}</span>` : 'Aucun pistage trouvé dans ce lien.'}</p>`}
        <div class="chips">${r.unwrapped.map(h => badge('Redirection retirée : ' + h, 'info')).join('')}${r.removed.map(p => badge(p, 'warn')).join('')}</div>
        ${r.note ? `<p class="small notice warn">${esc(r.note)}</p>` : ''}
      </li>`).join('');
    const cleanedText = urls.length ? cleanTextLinks(txt) : '';
    return pageHead('Nettoyer un lien', 'Colle un ou plusieurs liens, ou un texte qui en contient : Ombre retire les traceurs (utm, fbclid, gclid…) et les redirections, sans rien ouvrir.') + `
    <section class="card">
      <label class="field"><span>Liens ou texte à nettoyer</span><textarea id="link-input" rows="5" placeholder="https://exemple.fr/article?utm_source=newsletter&fbclid=…">${esc(txt)}</textarea></label>
      <p class="muted small">Rien n’est ouvert ni envoyé. Le texte collé n’est pas enregistré dans Ombre.</p>
    </section>
    ${urls.length ? `<section class="card">
      <div class="card-head"><h2>${plural(urls.length, 'lien')}</h2><span class="muted small">${nChanged ? plural(nChanged, 'lien nettoyé', 'liens nettoyés') : 'rien à nettoyer'}</span></div>
      <ul class="link-list">${rows}</ul>
      ${urls.length > 1 || cleanedText !== urls[0] ? `<h3 class="h4">Texte avec les liens propres</h3><textarea class="letter" rows="4" readonly>${esc(cleanedText)}</textarea><div class="row-wrap">${btn(icon('copy') + 'Copier le texte propre', 'copy', `data-text="${esc(cleanedText)}"`, 'ghost')}</div>` : ''}
    </section>` : ''}
    <section class="card">
      <h2>Pourquoi nettoyer un lien ?</h2>
      <ul class="bullets small">
        <li>Les paramètres ajoutés aux liens disent d’où tu viens (une newsletter, une publicité, un partage) et relient tes visites entre elles.</li>
        <li>Un lien partagé depuis une application peut contenir un identifiant qui te relie à la personne qui le reçoit.</li>
        <li>Les liens raccourcis et ceux des e-mails commerciaux enregistrent ton clic avant de te rediriger.</li>
      </ul>
    </section>`;
  },
  mount(el) {
    const ta = $('#link-input', el);
    if (!ta) return;
    let t = null;
    ta.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        Store.ui.linkText = ta.value;
        const pos = ta.selectionStart;
        App.renderView(false);
        const n = $('#link-input');
        if (n) { n.focus(); n.setSelectionRange(pos, pos); }
      }, 350);
    });
  },
};
