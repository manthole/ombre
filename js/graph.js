'use strict';
/* Ombre — carte des accès : graphe à forces en SVG, sans bibliothèque. Glisser, zoomer, cliquer. */

const NODE_TYPES = {
  me: { label: 'Moi', cls: 'n-me' },
  identifier: { label: 'Identifiant', cls: 'n-identifier' },
  account: { label: 'Compte', cls: 'n-account' },
  device: { label: 'Appareil', cls: 'n-device' },
  person: { label: 'Personne', cls: 'n-person' },
  broker: { label: 'Courtier', cls: 'n-broker' },
  finding: { label: 'Trouvaille', cls: 'n-finding' },
  breach: { label: 'Fuite', cls: 'n-breach' },
};

class ForceGraph {
  constructor(svg, data, opts = {}) {
    this.svg = svg;
    this.opts = opts;
    const rect = svg.getBoundingClientRect();
    this.W = Math.max(rect.width, 320);
    this.H = Math.max(rect.height, 360);
    svg.setAttribute('viewBox', `0 0 ${this.W} ${this.H}`);
    this.nodes = data.nodes.map(n => Object.assign({}, n));
    const byId = new Map(this.nodes.map(n => [n.id, n]));
    this.links = data.links.map(l => Object.assign({}, l, { s: byId.get(l.source), t: byId.get(l.target) })).filter(l => l.s && l.t);
    this.neighbors = new Map(this.nodes.map(n => [n.id, new Set([n.id])]));
    for (const l of this.links) { this.neighbors.get(l.s.id).add(l.t.id); this.neighbors.get(l.t.id).add(l.s.id); }
    const cx = this.W / 2, cy = this.H / 2;
    this.nodes.forEach((n, i) => {
      if (n.type === 'me') { n.x = cx; n.y = cy; n.fixed = true; }
      else { const a = i * 2.399963; const r = 50 + 22 * Math.sqrt(i); n.x = cx + Math.cos(a) * r; n.y = cy + Math.sin(a) * r; }
      n.vx = 0; n.vy = 0;
    });
    this.view = { z: 1, x: 0, y: 0 };
    this.autoFit = true;
    this.alpha = 1;
    this.selected = null;
    this.build();
    this.loop = this.loop.bind(this);
    this.still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (this.still) this.settle(); else this.raf = requestAnimationFrame(this.loop);
  }

  /* Calcule la disposition finale sans l’animer (réglage « réduire les animations » du système). */
  settle() {
    for (let i = 0; i < 500 && this.alpha > 0.015; i++) this.tick();
    this.alpha = 0; this.render();
    if (this.autoFit) this.fitView();
  }

  el(tag, attrs = {}) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }

  build() {
    const svg = this.svg;
    svg.innerHTML = '';
    this.root = this.el('g');
    this.linkG = this.el('g', { class: 'edges' });
    this.nodeG = this.el('g', { class: 'nodes' });
    this.root.append(this.linkG, this.nodeG);
    svg.append(this.root);

    for (const l of this.links) {
      l.elx = this.el('line', { class: `edge ${l.kind || ''}` });
      if (l.label) { const t = this.el('title'); t.textContent = l.label; l.elx.append(t); }
      this.linkG.append(l.elx);
    }
    for (const n of this.nodes) {
      const g = this.el('g', { class: `node ${NODE_TYPES[n.type].cls} ${n.risk ? 'risk-' + n.risk : ''}`, tabindex: '0', role: 'button', 'aria-label': `${NODE_TYPES[n.type].label} : ${n.label}` });
      const c = this.el('circle', { r: n.r });
      const label = n.label.length > 24 ? n.label.slice(0, 23) + '…' : n.label;
      const t = this.el('text', { dy: n.r + 13, 'text-anchor': 'middle' });
      t.textContent = label;
      g.append(c, t);
      n.g = g;
      this.nodeG.append(g);
      this.bindNode(n);
    }
    this.bindCanvas();
    this.render();
  }

  toGraph(clientX, clientY) {
    const pt = this.svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    return pt.matrixTransform(this.root.getScreenCTM().inverse());
  }
  toSvg(clientX, clientY) {
    const pt = this.svg.createSVGPoint();
    pt.x = clientX; pt.y = clientY;
    return pt.matrixTransform(this.svg.getScreenCTM().inverse());
  }

  bindNode(n) {
    let drag = null;
    n.g.addEventListener('pointerdown', e => {
      e.stopPropagation();
      try { n.g.setPointerCapture(e.pointerId); } catch (err) { /* pointeur déjà relâché */ }
      drag = { moved: false, x0: e.clientX, y0: e.clientY, wasFixed: n.fixed };
      n.fixed = true;
    });
    n.g.addEventListener('pointermove', e => {
      if (!drag) return;
      if (Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 3) drag.moved = true;
      if (!drag.moved) return;
      const p = this.toGraph(e.clientX, e.clientY);
      n.x = p.x; n.y = p.y; n.vx = 0; n.vy = 0;
      this.autoFit = false;
      this.reheat(0.3);
    });
    const end = () => {
      if (!drag) return;
      if (!drag.moved) { n.fixed = drag.wasFixed; this.select(n); }
      else if (n.type !== 'me') n.fixed = true; // un nœud déplacé reste épinglé
      drag = null;
    };
    n.g.addEventListener('pointerup', end);
    n.g.addEventListener('pointercancel', end);
    n.g.addEventListener('dblclick', () => { if (n.type !== 'me') { n.fixed = false; this.reheat(0.5); } });
    n.g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.select(n); } });
  }

  bindCanvas() {
    // Un doigt (ou la souris) : déplacer la vue. Deux doigts : pincer pour zoomer, glisser pour déplacer.
    let pan = null, pinch = null;
    const pts = new Map();
    const startPan = (x, y) => { pan = { x, y, vx: this.view.x, vy: this.view.y, moved: false }; };
    const pair = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, m: this.toSvg((a.x + b.x) / 2, (a.y + b.y) / 2) }; };
    this.svg.addEventListener('pointerdown', e => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.autoFit = false;
      try { this.svg.setPointerCapture(e.pointerId); } catch (err) { /* pointeur déjà relâché */ }
      if (pts.size === 2) {
        const p = pair();
        pinch = { d0: p.d, m0: p.m, z0: this.view.z, x0: this.view.x, y0: this.view.y };
        pan = null;
      } else if (pts.size === 1) {
        startPan(e.clientX, e.clientY);
        this.svg.classList.add('panning');
      }
    });
    this.svg.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size >= 2) {
        const p = pair();
        const nz = Math.min(3, Math.max(0.3, pinch.z0 * p.d / pinch.d0));
        this.view.x = p.m.x - (pinch.m0.x - pinch.x0) * (nz / pinch.z0);
        this.view.y = p.m.y - (pinch.m0.y - pinch.y0) * (nz / pinch.z0);
        this.view.z = nz;
        this.applyView();
        return;
      }
      if (!pan) return;
      if (Math.abs(e.clientX - pan.x) + Math.abs(e.clientY - pan.y) >= 3) pan.moved = true;
      const a = this.toSvg(pan.x, pan.y), b = this.toSvg(e.clientX, e.clientY);
      this.view.x = pan.vx + (b.x - a.x); this.view.y = pan.vy + (b.y - a.y);
      this.applyView();
    });
    const release = (e, cancelled) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pinch) {
        if (pts.size < 2) pinch = null;
        if (pts.size === 1) { const [r] = [...pts.values()]; startPan(r.x, r.y); pan.moved = true; } // pas de saut ni de « clic » après un pincement
        return;
      }
      if (!cancelled && pan && !pan.moved) this.select(null);
      pan = null; this.svg.classList.remove('panning');
    };
    this.svg.addEventListener('pointerup', e => release(e, false));
    this.svg.addEventListener('pointercancel', e => release(e, true));
    this.svg.addEventListener('wheel', e => {
      e.preventDefault();
      this.autoFit = false;
      const p = this.toSvg(e.clientX, e.clientY);
      const z = this.view.z, nz = Math.min(3, Math.max(0.3, z * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
      this.view.x = p.x - (p.x - this.view.x) * (nz / z);
      this.view.y = p.y - (p.y - this.view.y) * (nz / z);
      this.view.z = nz;
      this.applyView();
    }, { passive: false });
  }

  zoom(f) {
    this.autoFit = false;
    const cx = this.W / 2, cy = this.H / 2, z = this.view.z, nz = Math.min(3, Math.max(0.3, z * f));
    this.view.x = cx - (cx - this.view.x) * (nz / z);
    this.view.y = cy - (cy - this.view.y) * (nz / z);
    this.view.z = nz;
    this.applyView();
  }
  resetView() {
    this.autoFit = true;
    for (const n of this.nodes) if (n.type !== 'me') n.fixed = false;
    this.reheat(0.8);
  }
  fitView() {
    if (!this.nodes.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of this.nodes) {
      x0 = Math.min(x0, n.x - n.r - 50); x1 = Math.max(x1, n.x + n.r + 50);
      y0 = Math.min(y0, n.y - n.r - 8); y1 = Math.max(y1, n.y + n.r + 22);
    }
    const z = Math.min(1.4, (this.W - 24) / (x1 - x0), (this.H - 24) / (y1 - y0));
    this.view.z = z;
    this.view.x = this.W / 2 - ((x0 + x1) / 2) * z;
    this.view.y = this.H / 2 - ((y0 + y1) / 2) * z;
    this.applyView();
  }
  applyView() { this.root.setAttribute('transform', `translate(${this.view.x},${this.view.y}) scale(${this.view.z})`); }

  select(n) {
    this.selected = n;
    const nb = n ? this.neighbors.get(n.id) : null;
    for (const m of this.nodes) m.g.classList.toggle('dim', !!nb && !nb.has(m.id));
    for (const m of this.nodes) m.g.classList.toggle('sel', m === n);
    for (const l of this.links) l.elx.classList.toggle('dim', !!n && l.s !== n && l.t !== n);
    if (this.opts.onSelect) this.opts.onSelect(n, n ? [...nb].filter(id => id !== n.id).map(id => this.nodes.find(x => x.id === id)) : []);
  }

  reheat(a) { this.alpha = Math.max(this.alpha, a); if (this.still) { this.settle(); return; } if (!this.raf) this.raf = requestAnimationFrame(this.loop); }

  tick() {
    const ns = this.nodes, a = this.alpha, cx = this.W / 2, cy = this.H / 2;
    for (let i = 0; i < ns.length; i++) {
      const p = ns[i];
      for (let j = i + 1; j < ns.length; j++) {
        const q = ns[j];
        let dx = q.x - p.x, dy = q.y - p.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
        if (d2 > 160000) continue;
        const f = (1100 * a) / d2;
        p.vx -= dx * f; p.vy -= dy * f; q.vx += dx * f; q.vy += dy * f;
      }
    }
    for (const l of this.links) {
      const dx = l.t.x - l.s.x, dy = l.t.y - l.s.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const k = ((d - (l.len || 100)) / d) * 0.06 * a;
      l.s.vx += dx * k; l.s.vy += dy * k; l.t.vx -= dx * k; l.t.vy -= dy * k;
    }
    for (const n of ns) {
      if (n.fixed) { n.vx = 0; n.vy = 0; continue; }
      n.vx += (cx - n.x) * 0.012 * a; n.vy += (cy - n.y) * 0.012 * a;
      n.vx *= 0.6; n.vy *= 0.6;
      const sp = Math.hypot(n.vx, n.vy);
      if (sp > 25) { n.vx *= 25 / sp; n.vy *= 25 / sp; }
      n.x += n.vx; n.y += n.vy;
    }
    this.alpha *= 0.985;
  }

  render() {
    for (const l of this.links) {
      l.elx.setAttribute('x1', l.s.x.toFixed(1)); l.elx.setAttribute('y1', l.s.y.toFixed(1));
      l.elx.setAttribute('x2', l.t.x.toFixed(1)); l.elx.setAttribute('y2', l.t.y.toFixed(1));
    }
    for (const n of this.nodes) n.g.setAttribute('transform', `translate(${n.x.toFixed(1)},${n.y.toFixed(1)})`);
  }

  loop() {
    this.tick();
    this.render();
    if (this.autoFit) this.fitView();
    if (this.alpha > 0.015 && !this.destroyed) this.raf = requestAnimationFrame(this.loop);
    else this.raf = null;
  }

  destroy() { this.destroyed = true; if (this.raf) cancelAnimationFrame(this.raf); this.raf = null; }
}
