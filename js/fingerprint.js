'use strict';
/* Ombre — ce que ton navigateur révèle à n’importe quel site. Tout est calculé localement, rien n’est envoyé. */

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const FP_FONTS = ['Arial', 'Arial Black', 'Avenir', 'Baskerville', 'Calibri', 'Cambria', 'Candara', 'Century Gothic', 'Comic Sans MS', 'Consolas', 'Courier New', 'DejaVu Sans', 'Didot', 'Fira Sans', 'Franklin Gothic Medium', 'Futura', 'Garamond', 'Georgia', 'Gill Sans', 'Helvetica', 'Helvetica Neue', 'Impact', 'Lucida Console', 'Lucida Grande', 'Menlo', 'Monaco', 'Noto Sans', 'Open Sans', 'Optima', 'Palatino', 'Roboto', 'Segoe UI', 'SF Pro Display', 'Source Sans Pro', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Ubuntu', 'Verdana', 'Wingdings'];

function detectFonts() {
  const c = document.createElement('canvas').getContext('2d');
  if (!c) return [];
  const sample = 'mmmmmmmmmmlli1WQ@#&ÉàçÆ';
  const bases = ['monospace', 'sans-serif', 'serif'];
  const w = f => { c.font = `72px ${f}`; return c.measureText(sample).width; };
  const baseW = bases.map(b => w(b));
  return FP_FONTS.filter(font => bases.some((b, i) => w(`"${font}", ${b}`) !== baseW[i]));
}

async function canvasHash() {
  try {
    const cv = document.createElement('canvas');
    cv.width = 280; cv.height = 60;
    const g = cv.getContext('2d');
    g.textBaseline = 'top';
    g.font = '16px Arial';
    g.fillStyle = '#f60'; g.fillRect(100, 1, 62, 20);
    g.fillStyle = '#069'; g.fillText('Ombre, empreinte 🕵️ 1.0', 2, 15);
    g.fillStyle = 'rgba(102,204,0,0.7)'; g.fillText('Ombre, empreinte 🕵️ 1.0', 4, 17);
    g.beginPath(); g.arc(50, 30, 20, 0, Math.PI * 2); g.stroke();
    return (await sha256Hex(cv.toDataURL())).slice(0, 16);
  } catch (e) { return 'bloqué'; }
}

function webglInfo() {
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl') || cv.getContext('experimental-webgl');
    if (!gl) return { vendor: 'indisponible', renderer: 'indisponible' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    };
  } catch (e) { return { vendor: 'bloqué', renderer: 'bloqué' }; }
}

async function collectFingerprint() {
  const n = navigator, s = screen;
  const items = [];
  const add = (cat, label, value, why, level = 'medium') => items.push({ cat, label, value: value == null || value === '' ? '—' : String(value), why, level });

  add('Système', 'User-Agent', n.userAgent, 'Révèle ton navigateur, sa version et ton système. Envoyé à chaque requête.', 'medium');
  if (n.userAgentData) {
    try {
      const h = await n.userAgentData.getHighEntropyValues(['platformVersion', 'model', 'architecture']);
      add('Système', 'Version précise du système', [n.userAgentData.platform, h.platformVersion, h.architecture, h.model].filter(Boolean).join(' · '), 'Disponible pour les sites sur les navigateurs Chromium.', 'medium');
    } catch (e) { /* rien */ }
  }
  add('Système', 'Plateforme', n.platform, '', 'low');
  add('Système', 'Cœurs du processeur', n.hardwareConcurrency, 'Aide à distinguer ta machine.', 'low');
  add('Système', 'Mémoire (Go, arrondie)', n.deviceMemory, '', 'low');
  add('Système', 'Écran tactile', n.maxTouchPoints ? `oui (${n.maxTouchPoints} points)` : 'non', '', 'low');

  add('Langue et lieu', 'Langues', (n.languages || [n.language]).join(', '), 'Les langues configurées trahissent souvent ton pays.', 'medium');
  add('Langue et lieu', 'Fuseau horaire', Intl.DateTimeFormat().resolvedOptions().timeZone, 'Donne ta région même derrière un VPN.', 'high');
  add('Langue et lieu', 'Format des nombres et dates', new Intl.NumberFormat().resolvedOptions().locale, '', 'low');

  add('Écran', 'Résolution', `${s.width} × ${s.height} (zone utile ${s.availWidth} × ${s.availHeight})`, 'Combinée au reste, réduit fortement le nombre de personnes qui te ressemblent.', 'medium');
  add('Écran', 'Densité de pixels', window.devicePixelRatio, '', 'low');
  add('Écran', 'Profondeur de couleur', s.colorDepth + ' bits', '', 'low');
  add('Écran', 'Thème sombre', matchMedia('(prefers-color-scheme: dark)').matches ? 'oui' : 'non', '', 'low');

  const gl = webglInfo();
  add('Matériel graphique', 'Carte graphique (WebGL)', `${gl.vendor} — ${gl.renderer}`, 'Un des marqueurs les plus identifiants.', 'high');
  add('Matériel graphique', 'Empreinte canvas', await canvasHash(), 'Ton navigateur dessine une image de façon légèrement unique. Un site peut la recalculer à chaque visite sans cookie.', 'high');

  const fonts = detectFonts();
  add('Polices', `Polices détectées (${fonts.length}/${FP_FONTS.length})`, fonts.join(', '), 'La liste des polices installées varie beaucoup d’une machine à l’autre.', 'high');

  add('Protection', 'Cookies activés', n.cookieEnabled ? 'oui' : 'non', '', 'low');
  add('Protection', 'Do Not Track', n.doNotTrack === '1' ? 'activé' : 'désactivé', 'Peu respecté par les sites, et l’activer te distingue un peu.', 'low');
  add('Protection', 'Global Privacy Control', n.globalPrivacyControl ? 'activé' : 'désactivé', 'Signal de refus de revente des données, reconnu par certaines lois.', n.globalPrivacyControl ? 'low' : 'medium');
  add('Protection', 'Webdriver (automatisation)', n.webdriver ? 'oui' : 'non', '', 'low');
  add('Protection', 'Plugins exposés', n.plugins ? n.plugins.length : 0, '', 'low');

  try {
    if (n.mediaDevices && n.mediaDevices.enumerateDevices) {
      const devs = await n.mediaDevices.enumerateDevices();
      const count = k => devs.filter(d => d.kind === k).length;
      add('Périphériques', 'Caméras / micros / sorties audio', `${count('videoinput')} / ${count('audioinput')} / ${count('audiooutput')}`, 'Le nombre de périphériques est visible sans autorisation.', 'low');
    }
  } catch (e) { /* rien */ }
  if (n.connection) add('Réseau', 'Type de connexion', [n.connection.effectiveType, n.connection.downlink ? n.connection.downlink + ' Mb/s' : ''].filter(Boolean).join(' · '), '', 'low');
  try {
    if (n.storage && n.storage.estimate) {
      const est = await n.storage.estimate();
      if (est.quota) add('Stockage', 'Quota de stockage', Math.round(est.quota / 1e9) + ' Go', 'Peut révéler la taille de ton disque ou la navigation privée.', 'low');
    }
  } catch (e) { /* rien */ }

  const signature = await sha256Hex(items.map(i => i.label + '=' + i.value).join('|'));
  const highs = items.filter(i => i.level === 'high').length;
  return { items, signature: signature.slice(0, 24), highs };
}
