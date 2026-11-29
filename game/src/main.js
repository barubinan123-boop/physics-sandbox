// main.js — Toppleworks: the game itself. Owns the world, the yard's fixed
// geometry, tools and input, the trial clock, the quake, kegs that go boom,
// and the ?shot= scenes the entry's screenshots are taken from.

import { World, Body, Joint, mulberry32 } from './physics.js';
import { PARTS, partById, makeBody, weldBodies, pinBodies, linkBodies } from './parts.js';
import { TRIALS } from './trials.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { Hud, TOOLS } from './ui.js';
import { SHOTS } from './shots.js';

const PX_PER_M = 40; // 40 px = 1 m, so the 8 m sky-line sits 320 px up.

export class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.renderer = new Renderer(this.canvas);
    this.sounds = new SoundBank();
    this.world = new World();
    this.hud = new Hud(document.getElementById('hud'), this);
    this.time = 0;
    this.score = 0;
    this.scrap = 500;
    this.paused = false;
    this.tool = 'build';
    this.partId = 'beam';
    this.ghostAngle = 0;
    this.playerBodies = [];
    this.trialsDone = new Set();
    this.trialHold = {}; // trial id -> seconds the pass condition has held
    this.gravityFactor = 1;
    this.wind = 0;
    this.windTarget = 0;
    this.quakeActive = false;
    this.quakeTimer = 0;
    this.quakeClock = 0;
    this.stress = 0;
    this.blastCooldown = 0;
    this.ghost = null;
    this.mouse = { x: 640, y: 200, down: false };
    this.grabbed = null;
    this.weldFirst = null;
    this.linkFirst = null;
    this.message = 'Build something. Then break it on purpose.';
    this.clouds = [
      { x: 120, y: 60, speed: 6 }, { x: 480, y: 96, speed: 9 },
      { x: 820, y: 48, speed: 5 }, { x: 1120, y: 110, speed: 8 },
    ];
    this.resize();
    this.buildYard();
    this.bindInput();
    this.hud.selectTool('build');
    this.hud.selectPart('beam');
    this.hud.banner(this.message);
    const params = new URLSearchParams(location.search);
    this.shot = params.get('shot');
    if (this.shot && SHOTS[this.shot]) {
      SHOTS[this.shot](this);
      // Run the scene forward so the screenshot catches it mid-action.
      for (let i = 0; i < 150; i++) this.stepWorld(1 / 60);
      this.time = 150 / 60;
      // Park the build ghost on the ground in the clear centre, not mid-air.
      this.mouse = { x: 740, y: 385, down: false };
      this.hud.update(this);
      this.hud.banner(this.message);
      window.__shotReady = true;
    }
    this.last = performance.now();
    this.acc = 0;
    requestAnimationFrame((t) => this.loop(t));
    setInterval(() => this.checkTrials(), 500);
  }

  // ---- yard geometry (1280 x 480 logical; 40 px = 1 m) ----
  get W() { return this.renderer.w; }
  get groundY() { return 400; }
  get pitLeft() { return 560; }
  get pitRight() { return 720; }
  get skyLineY() { return this.groundY - 8 * PX_PER_M; }
  get ringX() { return 1150; }
  get ringY() { return this.groundY - 180; }
  get padX() { return 140; }
  get platformX() { return 980; }
  get platformY() { return this.groundY - 240; }

  resize() {
    this.renderer.resize(window.innerWidth, window.innerHeight);
  }

  buildYard() {
    const g = this.groundY;
    const ground = (cx, w) => {
      const b = new Body({ shape: 'box', x: cx, y: g + 40, w, h: 80, isStatic: true, material: 'stone', label: 'Ground', color: '#7a5c38', friction: 0.8 });
      this.world.addBody(b);
      return b;
    };
    ground(this.pitLeft / 2, this.pitLeft);
    ground((this.pitRight + this.W) / 2, this.W - this.pitRight);
    // Pit floor, far below, so dropped parts are visibly lost.
    this.world.addBody(new Body({ shape: 'box', x: (this.pitLeft + this.pitRight) / 2, y: g + 140, w: this.pitRight - this.pitLeft, h: 20, isStatic: true, material: 'stone', label: 'Pit', color: '#2c2118' }));
    // Blue platform for the crane trial.
    this.world.addBody(new Body({ shape: 'box', x: this.platformX, y: this.platformY + 6, w: 88, h: 12, isStatic: true, material: 'steel', label: 'Platform', color: '#2f6fd0' }));
    // Side walls keep parts in the yard, and a ceiling keeps balloons from
    // drifting off the top of the world.
    for (const x of [-20, this.W + 20]) {
      this.world.addBody(new Body({ shape: 'box', x, y: 200, w: 40, h: 600, isStatic: true, material: 'stone', label: 'Wall', color: '#7a5c38' }));
    }
    this.world.addBody(new Body({ shape: 'box', x: this.W / 2, y: -30, w: this.W + 80, h: 40, isStatic: true, material: 'stone', label: 'Ceiling', color: '#7a5c38' }));
    // A starter anvil waits by the pad, and one crate stack to play with.
    const anvil = makeBody(partById('anvil'), 220, g - 16, 0);
    this.world.addBody(anvil); this.playerBodies.push(anvil);
    for (let i = 0; i < 3; i++) {
      const c = makeBody(partById('crate'), 90 + i * 4, g - 18 - i * 37, 0.05 * i);
      this.world.addBody(c); this.playerBodies.push(c);
    }
  }

  // ---- tools ----
  setTool(id) {
    this.tool = id;
    this.weldFirst = null; this.linkFirst = null; this.grabbed = null;
    this.hud.selectTool(id);
  }
  setPart(id) {
    this.partId = id;
    this.tool = 'build';
    this.hud.selectTool('build');
    this.hud.selectPart(id);
  }
  togglePause() {
    this.paused = !this.paused;
    document.getElementById('btn-pause').textContent = this.paused ? '▶️ Resume' : '⏸️ Pause';
    this.hud.toast(this.paused ? 'Paused — the tower can wait.' : 'Back to work.');
  }
  startQuake() {
    if (this.quakeActive) return;
    this.quakeActive = true;
    this.quakeTimer = 15;
    this.quakeClock = 0;
    this.hud.toast('🌋 QUAKE! 15 seconds, intensity 7. Hold on!');
    this.hud.banner('🌋 QUAKE — 15 s — keep 6+ parts standing!');
    this.sounds.quake();
  }
  clearPlayerParts() {
    for (const b of [...this.playerBodies]) this.world.removeBody(b);
    this.playerBodies = [];
    this.world.prune();
    this.hud.toast('Yard cleared. Fresh scrap, fresh mistakes.');
  }

  // ---- derived measures the HUD and trials read ----
  totalMass() {
    return this.playerBodies.reduce((s, b) => s + (b.dead ? 0 : b.mass), 0);
  }
  highestPlayerPartY() {
    let top = null;
    for (const b of this.playerBodies) {
      if (b.dead || b.isBalloon) continue; // balloons at the ceiling are not a tower
      const y = b.y - (b.shape === 'circle' ? b.r : b.h / 2);
      if (top === null || y < top) top = y;
    }
    return top;
  }
  bridgeSpan() {
    // Longest run of player parts over the pit, measured in px.
    let span = 0;
    for (const b of this.playerBodies) {
      if (b.dead || b.x < this.pitLeft - 10 || b.x > this.pitRight + 10) continue;
      if (b.y < this.groundY + 10) span = Math.max(span, b.shape === 'box' ? b.w : b.r * 2);
    }
    const over = this.playerBodies.filter((b) => !b.dead && b.x > this.pitLeft - 20 && b.x < this.pitRight + 20 && b.y < this.groundY + 10);
    if (over.length >= 2) {
      const xs = over.map((b) => b.x);
      span = Math.max(span, Math.max(...xs) - Math.min(...xs));
    }
    return span;
  }

  // ---- explosions ----
  detonate(keg, silent = false) {
    if (!keg || keg.dead) return;
    const x = keg.x, y = keg.y;
    this.world.removeBody(keg);
    this.playerBodies = this.playerBodies.filter((b) => b !== keg);
    this.world.blast(x, y, 170, 14);
    this.renderer.burst(x, y, 26, '#ff9a3c', 260);
    this.renderer.burst(x, y, 14, '#5b6673', 180);
    this.renderer.burst(x, y, 10, '#ffd94d', 320);
    this.renderer.shake = 14;
    this.renderer.flash = 1;
    if (!silent) {
      this.sounds.boom();
      this.renderer.floatText(x, y - 30, 'BOOM!', '#ff5a3c');
      this.score += 5;
    }
  }

  // ---- trials ----
  checkTrials() {
    if (this.paused) return;
    for (const t of TRIALS) {
      if (this.trialsDone.has(t.id)) continue;
      const r = t.check(this);
      if (t.id === 'tower') {
        // The tower must HOLD 10 s above the line, not just touch it.
        if (r.done) {
          this.trialHold[t.id] = (this.trialHold[t.id] || 0) + 0.5;
          if (this.trialHold[t.id] >= 10) this.completeTrial(t);
        } else this.trialHold[t.id] = 0;
        continue;
      }
      if (t.id === 'quake') {
        if (this.quakeActive && this.quakeTimer <= 0) {
          const standing = this.playerBodies.filter((b) => !b.dead && b.y < this.groundY - 5).length;
          if (standing >= 6) this.completeTrial(t);
          else {
            this.hud.toast(`Quake over — only ${standing} parts still standing. Need 6.`);
            this.quakeActive = false;
            this.hud.banner(this.message);
          }
        }
        continue;
      }
      if (r.done) this.completeTrial(t);
    }
  }
  completeTrial(t) {
    this.trialsDone.add(t.id);
    this.scrap += t.reward;
    this.score += t.reward * 2;
    this.sounds.win();
    this.hud.toast(`✔ ${t.name} — +${t.reward} scrap!`);
    this.hud.banner(`✔ ${t.name} cleared! +${t.reward} scrap. Next trial?`);
    this.renderer.floatText(640, 180, `+${t.reward} SCRAP`, '#3ddc84');
    if (this.trialsDone.size === TRIALS.length) {
      this.score += 500;
      this.hud.banner('🏆 ALL 5 TRIALS CLEARED — Master of the Yard! +500 score.');
      this.hud.toast('🏆 ALL 5 TRIALS CLEARED! You are the Master of the Yard.');
    }
  }

  // ---- input ----
  bindInput() {
    const cv = this.canvas;
    const pos = (e) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    cv.addEventListener('pointerdown', (e) => {
      this.sounds.unlock();
      const p = pos(e);
      this.mouse = { ...p, down: true };
      this.onPointerDown(p, e);
    });
    cv.addEventListener('pointermove', (e) => { this.mouse = { ...pos(e), down: this.mouse.down }; });
    window.addEventListener('pointerup', () => { this.mouse.down = false; this.grabbed = null; });
    cv.addEventListener('contextmenu', (e) => { e.preventDefault(); this.ghostAngle -= Math.PI / 12; });
    cv.addEventListener('wheel', (e) => { e.preventDefault(); this.ghostAngle += (e.deltaY > 0 ? 1 : -1) * Math.PI / 12; }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      const tool = TOOLS.find((t) => t.key === k);
      if (tool) this.setTool(tool.id);
      else if (k === 'r') this.ghostAngle += Math.PI / 12;
      else if (k === ' ') { e.preventDefault(); this.togglePause(); }
      else if (k === 'w') { this.windTarget = this.windTarget === 0 ? 160 : 0; this.hud.toast(this.windTarget ? '🌬️ Wind gust incoming!' : 'Wind died down.'); }
      else if (k === 'g') { this.gravityFactor = this.gravityFactor === 1 ? 0.5 : this.gravityFactor === 0.5 ? 1.6 : 1; this.hud.toast(`Gravity ${this.gravityFactor.toFixed(1)}×`); }
      else if (k === 'q') this.startQuake();
      else if (k === 'c') this.clearPlayerParts();
      else if (k === 'm') { this.sounds.muted = !this.sounds.muted; }
    });
    window.addEventListener('resize', () => this.resize());
  }
  bodyAt(x, y) {
    let best = null, bestD = 60;
    for (const b of this.world.bodies) {
      if (b.dead || b.isStatic || b.label === 'Ground' || b.label === 'Wall' || b.label === 'Pit') continue;
      const dx = b.x - x, dy = b.y - y;
      const d = Math.hypot(dx, dy);
      const reach = b.shape === 'circle' ? b.r + 12 : Math.max(b.w, b.h) / 2 + 10;
      if (d < reach && d < bestD) { best = b; bestD = d; }
    }
    return best;
  }
  onPointerDown(p, e) {
    if (this.tool === 'build') {
      const part = partById(this.partId);
      if (part.shape === 'joint') {
        // Links join two bodies: first click picks one, second click the other.
        const b = this.bodyAt(p.x, p.y);
        if (!b) return;
        if (!this.linkFirst) {
          this.linkFirst = b;
          this.hud.toast(`${part.name}: ${b.label} picked — now click the second part.`);
          return;
        }
        if (b === this.linkFirst) { this.linkFirst = null; return; }
        if (this.scrap < part.cost) { this.hud.toast(`Not enough scrap — ${part.name} costs ${part.cost}.`); this.linkFirst = null; return; }
        if (part.id === 'pin') pinBodies(this.world, this.linkFirst, b, (this.linkFirst.x + b.x) / 2, (this.linkFirst.y + b.y) / 2);
        else linkBodies(this.world, part.id, this.linkFirst, b);
        this.scrap -= part.cost;
        this.score += 5;
        this.sounds.snap();
        this.renderer.floatText((this.linkFirst.x + b.x) / 2, (this.linkFirst.y + b.y) / 2 - 20, part.name.toUpperCase(), '#ffd94d');
        this.linkFirst = null;
        return;
      }
      if (this.scrap < part.cost) { this.hud.toast(`Not enough scrap — ${part.name} costs ${part.cost}.`); return; }
      if (this.playerBodies.length >= 40) { this.hud.toast('40-part limit — erase something first.'); return; }
      const b = makeBody(part, Math.round(p.x / 10) * 10, Math.round(p.y / 10) * 10, this.ghostAngle);
      b.cost = part.cost;
      this.world.addBody(b);
      this.playerBodies.push(b);
      this.scrap -= part.cost;
      this.score += 2;
      this.sounds.place();
      this.renderer.dust(b.x, b.y + (b.shape === 'circle' ? b.r : b.h / 2), 4);
      return;
    }
    if (this.tool === 'erase') {
      const b = this.bodyAt(p.x, p.y);
      if (!b) return;
      this.world.removeBody(b);
      this.playerBodies = this.playerBodies.filter((x) => x !== b);
      this.scrap += Math.floor((b.cost || 10) / 2);
      this.sounds.pop();
      this.renderer.burst(b.x, b.y, 8, '#8d9aa8', 120);
      return;
    }
    if (this.tool === 'grab') {
      this.grabbed = this.bodyAt(p.x, p.y);
      return;
    }
    if (this.tool === 'blast') {
      if (this.blastCooldown > 0) return;
      this.blastCooldown = 1;
      this.world.blast(p.x, p.y, 150, 12);
      this.renderer.burst(p.x, p.y, 22, '#ff9a3c', 240);
      this.renderer.shake = 10;
      this.renderer.flash = 0.7;
      this.sounds.boom();
      return;
    }
    if (this.tool === 'anchor') {
      const b = this.bodyAt(p.x, p.y);
      if (!b) return;
      if (this.scrap < 5) { this.hud.toast('Anchor costs 5 scrap.'); return; }
      const anchor = new Body({ shape: 'circle', x: p.x, y: p.y, r: 2, isStatic: true, material: 'steel', label: 'Anchor', color: '#2f6fd0' });
      anchor.hidden = true;
      this.world.addBody(anchor);
      const j = new Joint(anchor, b, 0, 0, 0, 0, 'pin', { restLength: 0, stiffness: 1, maxForce: 2000 });
      // Local offset of the click point inside b.
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const rx = p.x - b.x, ry = p.y - b.y;
      j.bx = rx * c - ry * s; j.by = rx * s + ry * c;
      this.world.addJoint(j);
      this.scrap -= 5;
      this.sounds.place();
      this.renderer.floatText(p.x, p.y - 20, 'PINNED', '#2f6fd0');
      return;
    }
    if (this.tool === 'weld') {
      const b = this.bodyAt(p.x, p.y);
      if (!b) return;
      if (!this.weldFirst) { this.weldFirst = b; this.hud.toast(`Weld: ${b.label} picked — now click the second part.`); return; }
      if (b === this.weldFirst) { this.weldFirst = null; return; }
      weldBodies(this.world, this.weldFirst, b);
      this.scrap = Math.max(0, this.scrap - 2);
      this.score += 5;
      this.sounds.snap();
      this.renderer.floatText((this.weldFirst.x + b.x) / 2, (this.weldFirst.y + b.y) / 2 - 20, 'WELDED', '#ffd94d');
      this.weldFirst = null;
      return;
    }
  }
  onPointerDrag(dt) {
    // Grabbed body follows the mouse on a soft spring.
    if (this.grabbed && !this.grabbed.dead && this.mouse.down) {
      const b = this.grabbed;
      b.vx += (this.mouse.x - b.x) * 12 * dt;
      b.vy += (this.mouse.y - b.y) * 12 * dt;
      b.vx *= 0.86; b.vy *= 0.86;
      b.angVel *= 0.8;
    }
  }

  // ---- simulation ----
  stepWorld(dt) {
    this.world.gravity = 900 * this.gravityFactor;
    this.wind += (this.windTarget - this.wind) * dt * 0.5;
    this.world.wind = this.wind;
    if (this.quakeActive) {
      this.quakeTimer -= dt;
      this.quakeClock += dt;
      // The ground shakes sideways; every standing body feels it.
      const shake = Math.sin(this.quakeClock * 22) * 260;
      for (const b of this.world.bodies) {
        if (!b.isStatic && !b.dead) b.vx += shake * dt * 0.6;
      }
      this.renderer.shake = Math.max(this.renderer.shake, 5);
      if (this.quakeTimer <= 0) { this.quakeActive = false; this.quakeTimer = 0; this.checkTrials(); this.hud.banner(this.message); }
    }
    this.world.step(dt);
    // Kegs that land hard go boom; stress is the worst joint strain or hit.
    let stress = 0;
    for (const b of this.world.bodies) {
      if (b.dead) continue;
      if (b.isKeg && b.lastImpact > 300) { this.detonate(b); continue; }
      if (b.lastImpact > 220) {
        this.sounds.thud(Math.min(b.lastImpact / 500, 1));
        this.renderer.dust(b.x, b.y + 10, 3);
        if (b.lastImpact > 420) this.renderer.burst(b.x, b.y, 6, '#ffd94d', 120);
      }
      b.lastImpact *= 0.85;
    }
    for (const j of this.world.joints) {
      if (!j.dead) stress = Math.max(stress, Math.min(j.strain, 1));
    }
    this.stress = Math.max(stress, Math.min(this.world.maxImpact / 600, 1));
    this.blastCooldown = Math.max(0, this.blastCooldown - dt);
    // Parts that fall into the pit or off the yard are lost.
    for (const b of [...this.playerBodies]) {
      if (b.dead) continue;
      if (b.y > this.groundY + 160 || b.x < -60 || b.x > this.W + 60) {
        this.world.removeBody(b);
        this.playerBodies = this.playerBodies.filter((x) => x !== b);
        this.renderer.floatText(Math.min(Math.max(b.x, 60), this.W - 60), this.groundY - 30, 'LOST!', '#ff5a3c');
      }
    }
    this.world.prune();
  }
  loop(t) {
    const dt = Math.min((t - this.last) / 1000, 0.1);
    this.last = t;
    if (!this.paused) {
      this.acc += dt;
      const h = 1 / 60;
      let n = 0;
      while (this.acc >= h && n < 5) { this.stepWorld(h); this.time += h; this.acc -= h; n++; }
      this.onPointerDrag(dt);
      // Ghost preview for the build tool.
      const part = partById(this.partId);
      if (this.tool === 'build' && part && part.shape !== 'joint') {
        this.ghost = {
          visible: true, part,
          x: Math.round(this.mouse.x / 10) * 10, y: Math.round(this.mouse.y / 10) * 10,
          angle: this.ghostAngle,
          ok: this.scrap >= part.cost && this.playerBodies.length < 40,
        };
      } else this.ghost = null;
    }
    this.renderer.draw(this, dt);
    this.hud.update(this);
    requestAnimationFrame((tt) => this.loop(tt));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__game = new Game();
});
