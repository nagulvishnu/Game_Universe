// DOM overlay layer for world-anchored UI: enemy health bars, detection indicators, lock reticles, scan markers, waypoints
import * as THREE from 'three';
import type { Engine } from './engine';

const _v = new THREE.Vector3();

class Pool {
  els: HTMLDivElement[] = []; used = 0;
  constructor(public root: HTMLElement, public cls: string, public inner = '') {}
  get(): HTMLDivElement {
    let el = this.els[this.used];
    if (!el) { el = document.createElement('div'); el.className = this.cls; el.innerHTML = this.inner; this.root.appendChild(el); this.els.push(el); }
    this.used++; el.style.display = 'block'; return el;
  }
  begin() { this.used = 0; }
  end() { for (let i = this.used; i < this.els.length; i++) this.els[i].style.display = 'none'; }
}

export class Overlay {
  root: HTMLDivElement;
  bars: Pool; detect: Pool; locks: Pool; scans: Pool; ways: Pool; hits: Pool;
  w = 1; h = 1;
  constructor(parent: HTMLElement, public e: Engine) {
    this.root = document.createElement('div'); this.root.className = 'world-overlay'; parent.appendChild(this.root);
    this.bars = new Pool(this.root, 'ebar', '<div class="ebar-name"></div><div class="ebar-track"><div class="ebar-fill"></div><div class="ebar-shield"></div></div>');
    this.detect = new Pool(this.root, 'edetect', '<div class="edetect-ring"></div><span></span>');
    this.locks = new Pool(this.root, 'lockret', '<i></i><i></i><i></i><i></i>');
    this.scans = new Pool(this.root, 'scanmark', '<span></span>');
    this.ways = new Pool(this.root, 'waypoint', '<b></b><span></span>');
    this.hits = new Pool(this.root, 'hitmark');
  }
  private proj(p: THREE.Vector3, cam: THREE.Camera, out: { x: number; y: number; z: number }) {
    _v.copy(p).project(cam); out.x = ((_v.x + 1) / 2) * this.w; out.y = ((1 - _v.y) / 2) * this.h; out.z = _v.z; return _v.z < 1 && _v.z > -1;
  }
  resize(w: number, h: number) { this.w = w; this.h = h; }
  update() {
    const e = this.e, cam = e.camera, P = e.player; const o = { x: 0, y: 0, z: 0 };
    this.bars.begin(); this.detect.begin(); this.locks.begin(); this.scans.begin(); this.ways.begin();
    for (const en of e.enemies.list) {
      if (en.dead) continue;
      const d = en.pos.distanceTo(P.pos); if (d > 70) continue;
      const head = _v.set(en.pos.x, en.pos.y + en.height + 0.45 + (en.boss?.float ?? 0), en.pos.z).clone();
      if (!this.proj(head, cam, o)) continue;
      const show = en.boss ? false : (e.time - en.lastHitT < 4 || e.locks.includes(en) || e.lockTarget === en || e.scanT > 0);
      if (show) {
        const el = this.bars.get(); el.style.transform = `translate(${o.x}px,${o.y}px) translate(-50%,-100%)`;
        (el.children[0] as HTMLElement).textContent = en.def.name;
        (el.children[1].children[0] as HTMLElement).style.width = `${Math.max(0, (en.hp / en.maxHp) * 100)}%`;
        (el.children[1].children[1] as HTMLElement).style.width = en.maxShield > 0 ? `${(en.shield / en.maxShield) * 100}%` : '0%';
        el.className = 'ebar' + (en.stun > 0 ? ' stunned' : '');
      }
      if ((en.state === 'patrol' || en.state === 'investigate') && en.awareness > 0.06 && !en.boss) {
        const el = this.detect.get(); el.style.transform = `translate(${o.x}px,${o.y - (show ? 34 : 6)}px) translate(-50%,-100%)`;
        const f = Math.min(1, en.awareness); const alerting = en.state === 'investigate';
        el.className = 'edetect' + (alerting ? ' warn' : '');
        (el.children[0] as HTMLElement).style.background = `conic-gradient(${alerting ? '#ffb020' : '#ffe9a0'} ${f * 360}deg, rgba(0,0,0,.45) 0)`;
        el.children[1].textContent = alerting ? '?' : '';
      } else if (en.state === 'combat' && e.time - en.lastHitT > 99 && en.awareness >= 1 && en.t < 2.2 + 0) { /* fresh alert flash handled below */ }
      if (e.scanT > 0 && d < 75 && !en.boss) {
        const el = this.scans.get(); el.style.transform = `translate(${o.x}px,${o.y + 8}px) translate(-50%,-50%)`; el.children[0].textContent = `${Math.round(d)}m`;
      }
    }
    // lock reticles
    const locked = new Set([...e.locks, ...(e.lockTarget ? [e.lockTarget] : [])]);
    locked.forEach((en) => {
      if (en.dead) return; const c = en.center();
      if (!this.proj(c, cam, o)) return;
      const el = this.locks.get(); const s = 54 + Math.sin(e.time * 8) * 4; el.style.width = el.style.height = `${s}px`;
      el.style.transform = `translate(${o.x}px,${o.y}px) translate(-50%,-50%) rotate(${e.time * 90}deg)`;
      el.className = 'lockret' + (en === e.lockTarget ? ' primary' : '');
    });
    // scan: collectibles
    if (e.scanT > 0) for (const c of e.city.collectibles) {
      if (c.got) continue; const d = c.pos.distanceTo(P.pos); if (d > 110) continue;
      if (!this.proj(c.pos, cam, o)) continue;
      const el = this.scans.get(); el.style.transform = `translate(${o.x}px,${o.y}px) translate(-50%,-50%)`; el.className = 'scanmark item'; el.children[0].textContent = `◆ ${Math.round(d)}m`;
    }
    // mission waypoints
    for (const m of e.missions.markers()) {
      const d = Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z);
      const el = this.ways.get(); el.style.setProperty('--c', m.color);
      (el.children[1] as HTMLElement).textContent = `${m.label} · ${Math.round(d)}m`;
      const p3 = m.pos.clone(); p3.y += 6;
      let vis = this.proj(p3, cam, o); let x = o.x, y = o.y;
      if (!vis) { // behind camera: mirror
        x = this.w - x; y = this.h - y;
      }
      const pad = 60; const cl = x < pad || x > this.w - pad || y < pad || y > this.h - pad || !vis;
      x = Math.max(pad, Math.min(this.w - pad, x)); y = Math.max(pad, Math.min(this.h - pad, y));
      el.className = 'waypoint' + (cl ? ' edge' : '');
      el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`;
    }
    this.bars.end(); this.detect.end(); this.locks.end(); this.scans.end(); this.ways.end();
  }
  dispose() { this.root.remove(); }
}
