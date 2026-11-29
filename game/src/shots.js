// shots.js — scripted scenes for the entry's screenshots. Each shot builds a
// real structure from the game's own parts, starts the simulation with a
// fixed seed, and lets it run: the screenshots are renders of the game
// itself, never mockups. ?shot=cover|collapse|bridge|crane

import { partById, makeBody, weldBodies, pinBodies, linkBodies } from './parts.js';

function put(game, partId, x, y, angle = 0) {
  const b = makeBody(partById(partId), x, y, angle);
  game.world.addBody(b);
  game.playerBodies.push(b);
  return b;
}

function weld(game, a, b) { return weldBodies(game.world, a, b); }

function tower(game, baseX, baseY, floors) {
  // A floor is 80 px tall: two vertical plank posts (80 long, feet exactly
  // on the ground or on the floor below) and one horizontal beam across
  // their tops, welded at the meeting points; odd floors get a diagonal.
  let prev = [];
  for (let f = 0; f < floors; f++) {
    const yMid = baseY - f * 80 - 40; // centre of this floor's posts
    const yTop = baseY - (f + 1) * 80; // top of this floor
    const left = put(game, 'plank', baseX - 55, yMid, Math.PI / 2);
    const right = put(game, 'plank', baseX + 55, yMid, Math.PI / 2);
    const top = put(game, f % 2 === 0 ? 'beam' : 'girder', baseX, yTop - 7, 0);
    weld(game, left, top); weld(game, right, top);
    if (prev.length) { weld(game, prev[0], left); weld(game, prev[1], right); }
    if (f % 2 === 1) {
      const diag = put(game, 'plank', baseX, yMid, 0.7);
      weld(game, diag, left); weld(game, diag, right);
    }
    prev = [left, right];
  }
  return prev;
}

function cart(game, x, y) {
  const chassis = put(game, 'beam', x, y, 0);
  const w1 = put(game, 'wheel', x - 38, y + 16, 0);
  const w2 = put(game, 'wheel', x + 38, y + 16, 0);
  const load = put(game, 'crate', x, y - 22, 0.1);
  pinBodies(game.world, chassis, w1, w1.x, w1.y);
  pinBodies(game.world, chassis, w2, w2.x, w2.y);
  weld(game, chassis, load);
  return { chassis, w1, w2, load };
}

export const SHOTS = {
  // Cover: a crane, a tower mid-collapse, a cart mid-flight, kegs going off.
  cover(game) {
    const g = game.groundY;
    tower(game, 450, g, 4);
    tower(game, 950, g, 3);
    const c = cart(game, 620, g - 60);
    c.chassis.vy = -260; c.chassis.vx = 120; c.w1.vy = -240; c.w2.vy = -250;
    // Crane: mast, jib, rope, anvil swinging. (Mast stands on solid ground
    // east of the pit, never over it.)
    const mast = put(game, 'girder', 780, g - 150, Math.PI / 2);
    const jib = put(game, 'girder', 810, g - 290, 0);
    weld(game, mast, jib);
    const anvil = put(game, 'anvil', 870, g - 190, 0.2);
    linkBodies(game.world, 'rope', jib, anvil);
    anvil.vx = 60;
    // A keg mid-boom and a balloon lifting a crate.
    const keg = put(game, 'keg', 520, g - 120, 0);
    keg.vy = -180; keg.lastImpact = 400;
    game.detonate(keg, true);
    const bal = put(game, 'balloon', 1000, g - 260, 0);
    const cr = put(game, 'crate', 1000, g - 190, 0);
    linkBodies(game.world, 'rope', bal, cr);
    // Debris already in the air from the collapsing tower.
    for (let i = 0; i < 2; i++) {
      const d = put(game, i % 2 ? 'plank' : 'crate', 540 + i * 22, g - 300 - i * 30, i);
      d.vx = 40 + i * 18; d.vy = -60 - i * 20; d.angVel = 2 + i;
    }
    game.wind = 60;
    game.score = 2840;
    game.scrap = 340;
    game.message = 'Tower 8 m — HOLDING… barely. The keg did that.';
  },
  // Collapse: a bridge sagging under crates, a wheel rolling off the edge.
  collapse(game) {
    const g = game.groundY;
    const left = put(game, 'girder', game.pitLeft - 40, g - 20, 0);
    const right = put(game, 'girder', game.pitRight + 40, g - 20, 0);
    const span1 = put(game, 'beam', (game.pitLeft + game.pitRight) / 2 - 40, g - 16, 0.08);
    const span2 = put(game, 'beam', (game.pitLeft + game.pitRight) / 2 + 40, g - 14, -0.06);
    weld(game, left, span1); weld(game, span1, span2); weld(game, span2, right);
    for (let i = 0; i < 4; i++) put(game, 'crate', game.pitLeft + 40 + i * 34, g - 60, 0.1 * i);
    // The wheel sits on the sagging span with no push: the bridge gives
    // way under it and it drops into the pit — no trial completes here.
    const w = put(game, 'wheel', game.pitLeft + 60, g - 70, 0);
    w.vx = 0; w.vy = 0;
    const ball = put(game, 'ball', game.pitRight - 60, g - 140, 0);
    ball.vx = -90; ball.vy = 30;
    tower(game, 980, g, 4);
    game.score = 1520;
    game.scrap = 210;
    game.message = 'Bridge the Gap — the middle span is giving up.';
  },
  // Bridge: a cart crossing a finished bridge, balloon crane above.
  bridge(game) {
    const g = game.groundY;
    const left = put(game, 'girder', game.pitLeft - 30, g - 14, 0);
    const right = put(game, 'girder', game.pitRight + 30, g - 14, 0);
    const span = put(game, 'girder', (game.pitLeft + game.pitRight) / 2, g - 12, 0);
    weld(game, left, span); weld(game, span, right);
    const c = cart(game, (game.pitLeft + game.pitRight) / 2 - 10, g - 70);
    c.chassis.vx = 90;
    const bal = put(game, 'balloon', 1020, g - 240, 0);
    const cr = put(game, 'crate', 1020, g - 170, 0.2);
    linkBodies(game.world, 'rope', bal, cr);
    tower(game, 450, g, 4);
    game.score = 2310;
    game.scrap = 480;
    game.message = 'Bridge the Gap — CLEARED! +150 scrap.';
  },
  // Crane: anvil on the platform, tower standing, keg fireworks.
  crane(game) {
    const g = game.groundY;
    tower(game, 450, g, 4);
    const mast = put(game, 'girder', 800, g - 150, Math.PI / 2);
    const jib = put(game, 'girder', 830, g - 290, 0);
    weld(game, mast, jib);
    const anvil = put(game, 'anvil', game.platformX, game.platformY - 24, 0);
    anvil.vy = -30;
    // A crate hangs from the jib on a short rope; the anvil itself sits
    // parked on the platform, no rope — a long rope would drag it off.
    const hangCrate = put(game, 'crate', 830, g - 200, 0);
    linkBodies(game.world, 'rope', jib, hangCrate);
    const keg = put(game, 'keg', 1000, g - 60, 0);
    keg.vy = -220;
    game.detonate(keg, true);
    for (let i = 0; i < 3; i++) {
      const b = put(game, 'balloon', 950 + i * 40, g - 200 - i * 40, 0);
      b.vy = -20;
    }
    game.score = 3120;
    game.scrap = 560;
    game.message = 'Crane Lift — anvil parked on the platform. +200 scrap.';
  },
};
