// parts.js — the 14 buildable parts of Toppleworks, their materials and costs.
// Costs are in scrap, the yard's currency. Density drives mass; a heavy part
// on a weak joint is how towers learn humility.

import { Body, Joint } from './physics.js';

export const MATERIALS = {
  wood: { color: '#c98f4e', dark: '#8a5f2c', density: 1.0, friction: 0.55, label: 'Wood' },
  steel: { color: '#8d9aa8', dark: '#5b6673', density: 2.6, friction: 0.35, label: 'Steel' },
  stone: { color: '#9a938a', dark: '#6e6862', density: 3.4, friction: 0.7, label: 'Stone' },
  rubber: { color: '#3d3d46', dark: '#232329', density: 1.2, friction: 0.9, label: 'Rubber' },
};

// id, name, kind, size, material, cost, blurb
export const PARTS = [
  { id: 'beam', name: 'Wood Beam', shape: 'box', w: 120, h: 14, material: 'wood', cost: 12, blurb: 'Long span, light load' },
  { id: 'plank', name: 'Wood Plank', shape: 'box', w: 80, h: 10, material: 'wood', cost: 8, blurb: 'Cheap filler, snaps easy' },
  { id: 'girder', name: 'Steel Girder', shape: 'box', w: 140, h: 12, material: 'steel', cost: 30, blurb: 'Holds 3x the weight' },
  { id: 'block', name: 'Steel Block', shape: 'box', w: 42, h: 42, material: 'steel', cost: 22, blurb: 'Dense anchor weight' },
  { id: 'stone', name: 'Stone Block', shape: 'box', w: 52, h: 52, material: 'stone', cost: 18, blurb: 'Heaviest brick in the yard' },
  { id: 'wheel', name: 'Wheel', shape: 'circle', r: 22, material: 'rubber', cost: 20, blurb: 'Rolls away from trouble' },
  { id: 'balloon', name: 'Balloon', shape: 'circle', r: 26, material: 'rubber', cost: 16, blurb: 'Lifts a crate — an anvil needs 3' },
  { id: 'spring', name: 'Spring', shape: 'joint', material: 'steel', cost: 14, blurb: 'Bouncy link, 2 clicks' },
  { id: 'rope', name: 'Rope', shape: 'joint', material: 'wood', cost: 6, blurb: 'Pulls, never pushes' },
  { id: 'pin', name: 'Hinge Pin', shape: 'joint', material: 'steel', cost: 10, blurb: 'Swivels two parts' },
  { id: 'crate', name: 'Crate', shape: 'box', w: 36, h: 36, material: 'wood', cost: 5, blurb: 'Light, stackable, doomed' },
  { id: 'ball', name: 'Iron Ball', shape: 'circle', r: 16, material: 'steel', cost: 9, blurb: 'Wrecking ball, pocket size' },
  { id: 'anvil', name: 'Anvil', shape: 'box', w: 46, h: 30, material: 'steel', cost: 26, blurb: '140 scrap of bad news' },
  { id: 'keg', name: 'Powder Keg', shape: 'circle', r: 18, material: 'wood', cost: 24, blurb: 'Booms on a hard landing' },
];

export function partById(id) { return PARTS.find((p) => p.id === id); }

export function makeBody(part, x, y, angle) {
  const m = MATERIALS[part.material];
  if (part.shape === 'circle') {
    return new Body({
      shape: 'circle', x, y, angle, r: part.r,
      density: part.id === 'balloon' ? 0.25 : m.density,
      friction: m.friction, restitution: part.id === 'ball' ? 0.35 : 0.08,
      material: part.material, label: part.name, color: m.color,
      isBalloon: part.id === 'balloon', isKeg: part.id === 'keg',
    });
  }
  return new Body({
    shape: 'box', x, y, angle, w: part.w, h: part.h,
    density: m.density, friction: m.friction, restitution: 0.05,
    material: part.material, label: part.name, color: m.color,
    isKeg: part.id === 'keg',
  });
}

// A weld is two pins, one at each end of the shared edge, so the pair can
// barely rotate — rigid enough to build with, weak enough to snap. Each pin
// holds its two anchor points at the distance they had when welded (the
// parts are usually touching, so that distance is near zero), never dragging
// the parts together: a weld locks a pose, it does not merge bodies.
export function weldBodies(world, a, b) {
  const joints = [];
  // Closest surface point of each body toward the other.
  const surfacePoint = (body, other) => {
    const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
    const dx = other.x - body.x, dy = other.y - body.y;
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    let qx, qy;
    if (body.shape === 'circle') {
      const d = Math.hypot(lx, ly) || 1;
      qx = (lx / d) * body.r; qy = (ly / d) * body.r;
    } else {
      qx = clampLocal(lx, -body.w / 2, body.w / 2);
      qy = clampLocal(ly, -body.h / 2, body.h / 2);
    }
    const wc = Math.cos(body.angle), ws = Math.sin(body.angle);
    return { x: body.x + qx * wc - qy * ws, y: body.y + qx * ws + qy * wc };
  };
  const pa = surfacePoint(a, b);
  const pb = surfacePoint(b, a);
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  const px = -dy / d, py = dx / d; // perpendicular: along the shared edge
  // Spread the two pins along the shared edge, near its ends: pins 28 px
  // apart on a 120 px edge fold like a hinge, pins near the ends lock it.
  const extentAlong = (body) => {
    if (body.shape === 'circle') return body.r;
    let m = 0;
    for (const c of body.corners()) {
      m = Math.max(m, Math.abs((c.x - body.x) * px + (c.y - body.y) * py));
    }
    return m;
  };
  const spread = Math.max(3, Math.min(45, extentAlong(a) - 3, extentAlong(b) - 3));
  const toLocal = (body, wx, wy) => {
    const c = Math.cos(-body.angle), sn = Math.sin(-body.angle);
    const rx = wx - body.x, ry = wy - body.y;
    return { x: rx * c - ry * sn, y: rx * sn + ry * c };
  };
  for (const s of [-1, 1]) {
    const off = spread * s;
    const wax = pa.x + px * off, way = pa.y + py * off;
    const wbx = pb.x + px * off, wby = pb.y + py * off;
    const la = toLocal(a, wax, way);
    const lb = toLocal(b, wbx, wby);
    const rest = Math.hypot(wbx - wax, wby - way);
    const j = new Joint(a, b, la.x, la.y, lb.x, lb.y, 'weld', { restLength: rest, stiffness: 1, maxForce: 900, lockAngle: b.angle - a.angle });
    world.addJoint(j);
    joints.push(j);
  }
  return joints;
}

function clampLocal(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function pinBodies(world, a, b, wx, wy) {
  const toLocal = (body) => {
    const c = Math.cos(-body.angle), sn = Math.sin(-body.angle);
    const rx = wx - body.x, ry = wy - body.y;
    return { x: rx * c - ry * sn, y: rx * sn + ry * c };
  };
  const la = toLocal(a), lb = toLocal(b);
  const j = new Joint(a, b, la.x, la.y, lb.x, lb.y, 'pin', { restLength: 0, stiffness: 1, maxForce: 1400 });
  world.addJoint(j);
  return j;
}

export function linkBodies(world, kind, a, b) {
  // A link joins the two bodies at their centres; its rest length is how
  // far apart they stood when linked, so a rope hangs and a spring pulls.
  const rest = Math.hypot(b.x - a.x, b.y - a.y);
  const j = new Joint(a, b, 0, 0, 0, 0, kind, {
    restLength: kind === 'spring' ? rest * 0.8 : rest,
    stiffness: kind === 'spring' ? 0.6 : 1,
    maxForce: kind === 'spring' ? 700 : 500,
  });
  world.addJoint(j);
  return j;
}
