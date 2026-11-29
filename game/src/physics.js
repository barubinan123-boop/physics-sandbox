// physics.js — a small, original 2D rigid-body engine for Toppleworks.
// Bodies are circles and oriented boxes. Integration is semi-implicit Euler
// with fixed substeps; collisions are solved with sequential impulses and
// Baumgarte positional correction. Joints are distance constraints solved
// iteratively, so a weld is two pins and a rope is a one-sided distance cap.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function lerp(a, b, t) { return a + (b - a) * t; }

let nextBodyId = 1;
let nextJointId = 1;

export class Body {
  constructor(opts) {
    this.id = nextBodyId++;
    this.shape = opts.shape; // 'circle' | 'box'
    this.x = opts.x; this.y = opts.y;
    this.vx = opts.vx || 0; this.vy = opts.vy || 0;
    this.angle = opts.angle || 0;
    this.angVel = opts.angVel || 0;
    this.r = opts.r || 0; // circle radius
    this.w = opts.w || 0; this.h = opts.h || 0; // box half extents stored full
    this.density = opts.density || 1;
    this.friction = opts.friction ?? 0.45;
    this.restitution = opts.restitution ?? 0.08;
    this.isStatic = !!opts.isStatic;
    this.isBalloon = !!opts.isBalloon;
    this.isKeg = !!opts.isKeg;
    this.material = opts.material || 'wood';
    this.label = opts.label || '';
    this.color = opts.color || '#c98f4e';
    this.dead = false;
    this.sleep = 0;
    this.lastImpact = 0; // strongest impact this frame, for stress + sound
    this.broken = false;
    if (this.shape === 'circle') {
      this.mass = Math.PI * this.r * this.r * this.density * 0.001;
      this.inertia = 0.5 * this.mass * this.r * this.r;
    } else {
      this.mass = this.w * this.h * this.density * 0.001;
      this.inertia = (this.mass * (this.w * this.w + this.h * this.h)) / 12;
    }
    if (this.isStatic) { this.mass = 0; this.inertia = 0; }
    this.invMass = this.mass > 0 ? 1 / this.mass : 0;
    this.invInertia = this.inertia > 0 ? 1 / this.inertia : 0;
  }
  // World-space corners of a box body.
  corners() {
    const c = Math.cos(this.angle), s = Math.sin(this.angle);
    const hw = this.w / 2, hh = this.h / 2;
    return [
      { x: this.x - hw * c + hh * s, y: this.y - hw * s - hh * c },
      { x: this.x + hw * c + hh * s, y: this.y + hw * s - hh * c },
      { x: this.x + hw * c - hh * s, y: this.y + hw * s + hh * c },
      { x: this.x - hw * c - hh * s, y: this.y - hw * s + hh * c },
    ];
  }
  // Velocity of a point on the body.
  pointVelocity(px, py) {
    const rx = px - this.x, ry = py - this.y;
    return { x: this.vx - this.angVel * ry, y: this.vy + this.angVel * rx };
  }
  applyImpulse(ix, iy, px, py) {
    if (this.invMass === 0) return;
    this.vx += ix * this.invMass;
    this.vy += iy * this.invMass;
    const rx = px - this.x, ry = py - this.y;
    this.angVel += this.invInertia * (rx * iy - ry * ix);
  }
}

export class Joint {
  constructor(a, b, ax, ay, bx, by, kind, opts = {}) {
    this.id = nextJointId++;
    this.a = a; this.b = b;
    this.ax = ax; this.ay = ay; // local offsets from each body's centre
    this.bx = bx; this.by = by;
    this.kind = kind; // 'pin' | 'weld' | 'rope' | 'spring'
    this.restLength = opts.restLength ?? 0;
    this.stiffness = opts.stiffness ?? 1;
    this.maxForce = opts.maxForce ?? Infinity;
    this.lockAngle = opts.lockAngle ?? 0; // welds remember the relative angle
    this.dead = false;
    this.strain = 0; // 0..1, how close to breaking
  }
  worldA() {
    const c = Math.cos(this.a.angle), s = Math.sin(this.a.angle);
    return { x: this.a.x + this.ax * c - this.ay * s, y: this.a.y + this.ax * s + this.ay * c };
  }
  worldB() {
    const c = Math.cos(this.b.angle), s = Math.sin(this.b.angle);
    return { x: this.b.x + this.bx * c - this.by * s, y: this.b.y + this.bx * s + this.by * c };
  }
}

export class World {
  constructor() {
    this.bodies = [];
    this.joints = [];
    this.gravity = 900; // px / s^2
    this.wind = 0; // px / s^2 lateral push
    this.time = 0;
    this.maxImpact = 0;
    this.totalStress = 0;
    this.collisionsThisStep = 0;
  }
  addBody(b) { this.bodies.push(b); return b; }
  addJoint(j) { this.joints.push(j); return j; }
  removeBody(b) {
    b.dead = true;
    this.joints = this.joints.filter((j) => j.a !== b && j.b !== b);
  }
  removeJoint(j) { j.dead = true; }
  prune() {
    this.bodies = this.bodies.filter((b) => !b.dead);
    this.joints = this.joints.filter((j) => !j.dead);
  }
  step(dt) {
    this.time += dt;
    this.maxImpact = 0;
    this.collisionsThisStep = 0;
    const sub = 2;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) this.substep(h);
    this.prune();
  }
  substep(h) {
    for (const b of this.bodies) {
      if (b.isStatic || b.dead) continue;
      const g = b.isBalloon ? -this.gravity * 2.5 : this.gravity;
      b.vy += g * h;
      b.vx += this.wind * h * (b.isBalloon ? 2.2 : 0.35);
      // Mild air drag keeps chaotic piles from jittering forever; balloons
      // are draggy by nature, so they rise at a stately 300 px/s, not a rocket.
      b.vx *= (1 - 0.12 * h); b.vy *= (1 - 0.02 * h);
      if (b.isBalloon) { b.vy *= (1 - 7 * h); b.vx *= (1 - 1.5 * h); }
      b.angVel *= (1 - 0.35 * h);
      b.x += b.vx * h; b.y += b.vy * h;
      b.angle += b.angVel * h;
    }
    const contacts = this.detectContacts();
    this.collisionsThisStep = contacts.length;
    for (let i = 0; i < 8; i++) this.solveContacts(contacts);
    for (let i = 0; i < 10; i++) this.solveJoints(h);
    this.correctPositions(contacts);
  }
  detectContacts() {
    const out = [];
    const bs = this.bodies;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (a.dead) continue;
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        if (b.dead || (a.invMass === 0 && b.invMass === 0)) continue;
        const c = collide(a, b);
        if (c) out.push(c);
      }
    }
    return out;
  }
  solveContacts(contacts) {
    for (const c of contacts) {
      const { a, b, nx, ny, px, py, pen } = c;
      const va = a.pointVelocity(px, py);
      const vb = b.pointVelocity(px, py);
      const rvx = vb.x - va.x, rvy = vb.y - va.y;
      const vn = rvx * nx + rvy * ny;
      if (vn > 0) continue;
      const rax = px - a.x, ray = py - a.y;
      const rbx = px - b.x, rby = py - b.y;
      const raCn = rax * ny - ray * nx;
      const rbCn = rbx * ny - rby * nx;
      const kn = a.invMass + b.invMass + raCn * raCn * a.invInertia + rbCn * rbCn * b.invInertia;
      if (kn === 0) continue;
      const e = Math.min(a.restitution, b.restitution);
      let jn = -(1 + e) * vn / kn;
      const impact = Math.abs(vn);
      if (impact > this.maxImpact) this.maxImpact = impact;
      if (impact > 60) { a.lastImpact = Math.max(a.lastImpact, impact); b.lastImpact = Math.max(b.lastImpact, impact); }
      a.applyImpulse(-jn * nx, -jn * ny, px, py);
      b.applyImpulse(jn * nx, jn * ny, px, py);
      // Coulomb friction at the same contact point.
      const tx = -ny, ty = nx;
      const vt = (vb.x - va.x) * tx + (vb.y - va.y) * ty;
      const raCt = rax * ty - ray * tx;
      const rbCt = rbx * ty - rby * tx;
      const kt = a.invMass + b.invMass + raCt * raCt * a.invInertia + rbCt * rbCt * b.invInertia;
      if (kt === 0) continue;
      const mu = Math.sqrt(a.friction * b.friction);
      let jt = -vt / kt;
      jt = clamp(jt, -jn * mu, jn * mu);
      a.applyImpulse(-jt * tx, -jt * ty, px, py);
      b.applyImpulse(jt * tx, jt * ty, px, py);
      c.pen = pen;
    }
  }
  correctPositions(contacts) {
    for (const c of contacts) {
      const { a, b, nx, ny, pen } = c;
      const total = a.invMass + b.invMass;
      if (total === 0 || pen <= 0.5) continue;
      const corr = (pen - 0.5) * 0.4 / total;
      a.x -= nx * corr * a.invMass; a.y -= ny * corr * a.invMass;
      b.x += nx * corr * b.invMass; b.y += ny * corr * b.invMass;
    }
  }
  solveJoints(h) {
    for (const j of this.joints) {
      if (j.dead) continue;
      const pa = j.worldA(), pb = j.worldB();
      let dx = pb.x - pa.x, dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      dx /= dist; dy /= dist;
      const err = dist - j.restLength;
      if (j.kind === 'rope' && err < 0) continue; // rope only pulls, never pushes
      j.strain = clamp(Math.abs(err) / 40, 0, 1.5);
      // A weld snaps only under a sustained overload, not a single hard
      // impact: a wrecking ball's bounce must not cut every joint at once.
      if (j.strain > 1 && j.maxForce !== Infinity) {
        j.overload = (j.overload || 0) + 1;
        if (j.overload > 4) { j.dead = true; continue; }
      } else j.overload = 0;
      // Velocity-level solve with a Baumgarte bias: kills the relative
      // velocity along the joint instead of only shoving positions back,
      // so a hanging load stops gaining speed and a weld stops creeping.
      const va = j.a.pointVelocity(pa.x, pa.y);
      const vb = j.b.pointVelocity(pb.x, pb.y);
      const rv = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
      const rax = pa.x - j.a.x, ray = pa.y - j.a.y;
      const rbx = pb.x - j.b.x, rby = pb.y - j.b.y;
      const raCn = rax * dy - ray * dx;
      const rbCn = rbx * dy - rby * dx;
      const kn = j.a.invMass + j.b.invMass + raCn * raCn * j.a.invInertia + rbCn * rbCn * j.b.invInertia;
      if (kn === 0) continue;
      const soft = j.kind === 'spring' ? 0.15 : j.kind === 'rope' ? 0.5 : 1;
      // Baumgarte bias, capped: an uncapped bias turns a stretched rope
      // into a slingshot (a 200 px stretch asks for 4800 px/s) that yanks
      // bodies clean through the ground.
      const beta = j.kind === 'rope' ? 0.05 : 0.2;
      const bias = clamp((beta * err) / Math.max(h, 0.001), -800, 800);
      let lambda = (-(rv + bias) / kn) * soft;
      if (j.kind === 'rope') lambda = Math.min(lambda, 0); // rope never pushes
      j.a.applyImpulse(-lambda * dx, -lambda * dy, pa.x, pa.y);
      j.b.applyImpulse(lambda * dx, lambda * dy, pb.x, pb.y);
      if (j.kind === 'weld') {
        // A weld also locks the relative angle: without it two pins 28 px
        // apart fold like a hinge and the pair walks away. This angular
        // spring-damper is what makes a tower stand instead of slump.
        let rel = (j.b.angle - j.a.angle) - j.lockAngle;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        const relVel = j.b.angVel - j.a.angVel;
        const target = -rel * 6 - relVel * 0.4;
        const kt = j.a.invInertia + j.b.invInertia;
        if (kt > 0) {
          const torque = (target - relVel) / kt * 0.08;
          j.a.angVel -= torque * j.a.invInertia;
          j.b.angVel += torque * j.b.invInertia;
        }
      }
    }
    this.joints = this.joints.filter((j) => !j.dead);
  }
  // Radial blast: push bodies away from (x, y) and shatter kegs caught in it.
  blast(x, y, radius, power) {
    const hits = [];
    for (const b of this.bodies) {
      if (b.isStatic || b.dead) continue;
      const dx = b.x - x, dy = b.y - y;
      const d = Math.hypot(dx, dy) || 1;
      if (d > radius + 60) continue;
      const fall = 1 - Math.min(d / radius, 1);
      const f = power * fall;
      b.vx += (dx / d) * f * b.invMass * 60;
      b.vy += (dy / d) * f * b.invMass * 60 - f * 0.4;
      b.angVel += (Math.random() - 0.5) * 14 * fall;
      b.lastImpact = Math.max(b.lastImpact, 300 * fall);
      hits.push(b);
    }
    return hits;
  }
}

// ---- collision pairs ----

function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return circleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') return circleBox(a, b);
  if (a.shape === 'box' && b.shape === 'circle') {
    const c = circleBox(b, a);
    if (c) { c.a = a; c.b = b; c.nx = -c.nx; c.ny = -c.ny; }
    return c;
  }
  return boxBox(a, b);
}

function circleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const pen = a.r + b.r - d;
  if (pen <= 0) return null;
  const nx = d > 0.001 ? dx / d : 1, ny = d > 0.001 ? dy / d : 0;
  return { a, b, nx, ny, px: a.x + nx * (a.r - pen / 2), py: a.y + ny * (a.r - pen / 2), pen };
}

function circleBox(c, box) {
  const cos = Math.cos(-box.angle), sin = Math.sin(-box.angle);
  const dx = c.x - box.x, dy = c.y - box.y;
  const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
  const hw = box.w / 2, hh = box.h / 2;
  const qx = clamp(lx, -hw, hw), qy = clamp(ly, -hh, hh);
  const ddx = lx - qx, ddy = ly - qy;
  const inside = ddx === 0 && ddy === 0;
  const dist = Math.hypot(ddx, ddy);
  let nx, ny, pen;
  if (inside) {
    // Centre inside the box: the normal points from the circle toward the
    // box, i.e. opposite the exit direction, so the solver pushes the
    // circle out along the smallest exit.
    const ex = hw - Math.abs(lx), ey = hh - Math.abs(ly);
    if (ex < ey) { nx = lx >= 0 ? -1 : 1; ny = 0; pen = ex + c.r; }
    else { nx = 0; ny = ly >= 0 ? -1 : 1; pen = ey + c.r; }
  } else {
    if (dist >= c.r) return null;
    // Normal points from the circle to the box (toward the closest point).
    nx = -ddx / dist; ny = -ddy / dist; pen = c.r - dist;
  }
  // Rotate the normal back to world space.
  const wnx = nx * Math.cos(box.angle) - ny * Math.sin(box.angle);
  const wny = nx * Math.sin(box.angle) + ny * Math.cos(box.angle);
  const px = box.x + (qx * Math.cos(box.angle) - qy * Math.sin(box.angle));
  const py = box.y + (qx * Math.sin(box.angle) + qy * Math.cos(box.angle));
  return { a: c, b: box, nx: wnx, ny: wny, px, py, pen };
}

function boxBox(a, b) {
  // SAT on the four face axes; the shallowest axis is the contact normal.
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  const ca = a.corners(), cb = b.corners();
  let best = null;
  for (const ax of axes) {
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const p of ca) { const d = p.x * ax.x + p.y * ax.y; minA = Math.min(minA, d); maxA = Math.max(maxA, d); }
    for (const p of cb) { const d = p.x * ax.x + p.y * ax.y; minB = Math.min(minB, d); maxB = Math.max(maxB, d); }
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null;
    if (!best || overlap < best.overlap) best = { overlap, ax };
  }
  // Normal must point from A to B.
  let nx = best.ax.x, ny = best.ax.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact points: vertices of each box that lie inside the other, averaged
  // per side (at most one point per side keeps the solver stable). A vertex
  // of the ground's far side must never become the contact point.
  const insideOther = (verts, other) => {
    const c = Math.cos(-other.angle), s = Math.sin(-other.angle);
    const hw = other.w / 2, hh = other.h / 2;
    const pts = [];
    for (const p of verts) {
      const dx = p.x - other.x, dy = p.y - other.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= hw + 0.5 && Math.abs(ly) <= hh + 0.5) pts.push(p);
    }
    return pts;
  };
  const pa = insideOther(ca, b);
  const pb = insideOther(cb, a);
  let px, py;
  if (pa.length && pb.length) {
    const ma = pa.reduce((s, p) => ({ x: s.x + p.x / pa.length, y: s.y + p.y / pa.length }), { x: 0, y: 0 });
    const mb = pb.reduce((s, p) => ({ x: s.x + p.x / pb.length, y: s.y + p.y / pb.length }), { x: 0, y: 0 });
    px = (ma.x + mb.x) / 2; py = (ma.y + mb.y) / 2;
  } else if (pa.length) {
    px = pa.reduce((s, p) => s + p.x, 0) / pa.length;
    py = pa.reduce((s, p) => s + p.y, 0) / pa.length;
  } else if (pb.length) {
    px = pb.reduce((s, p) => s + p.x, 0) / pb.length;
    py = pb.reduce((s, p) => s + p.y, 0) / pb.length;
  } else {
    // Edge-to-edge with no vertex inside (crossed boxes): use the midpoint
    // of the centres, pushed onto the shallower face.
    px = (a.x + b.x) / 2; py = (a.y + b.y) / 2;
  }
  return { a, b, nx, ny, px, py, pen: best.overlap };
}
