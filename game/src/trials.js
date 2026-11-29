// trials.js — the 5 collapse trials. Each trial is a goal beyond free play:
// a measurable build, a pass condition the game checks every second, and a
// reward in scrap. A trial passes only while its structure still stands.

export const TRIALS = [
  {
    id: 'tower',
    name: 'Tower 8 m',
    goal: 'Top reaches the red sky-line; hold it 10 s.',
    reward: 120,
    hint: 'Weld beams into triangles. Stone at the base, wood on top.',
    check(game) {
      const top = game.highestPlayerPartY();
      if (top === null) return { progress: 0, done: false };
      const heightM = (game.groundY - top) / 40;
      return { progress: Math.min(heightM / 8, 1), done: heightM >= 8 };
    },
  },
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    goal: 'Span the 4 m pit; roll a wheel to the far ledge.',
    reward: 150,
    hint: 'Girders over the pit, pinned at both ends. Then push a wheel.',
    check(game) {
      const wheels = game.playerBodies.filter((b) => b.label === 'Wheel' && !b.dead);
      const crossed = wheels.some((w) => w.x > game.pitRight + 30 && w.y < game.groundY - 10);
      const span = game.bridgeSpan();
      return { progress: crossed ? 1 : Math.min(span / 160, 0.8), done: crossed };
    },
  },
  {
    id: 'catapult',
    name: 'Catapult 12 m',
    goal: 'Launch an iron ball into the brass ring, 12 m away.',
    reward: 180,
    hint: 'Spring + lever + a keg for kick. Aim high, the ring is small.',
    check(game) {
      const balls = game.playerBodies.filter((b) => b.label === 'Iron Ball' && !b.dead);
      const scored = balls.some((b) => Math.hypot(b.x - game.ringX, b.y - game.ringY) < 34);
      const best = balls.reduce((m, b) => Math.max(m, b.x), game.padX);
      return { progress: scored ? 1 : Math.min((best - game.padX) / 480, 0.9), done: scored };
    },
  },
  {
    id: 'crane',
    name: 'Crane Lift',
    goal: 'Lift the anvil onto the blue platform, 6 m up.',
    reward: 200,
    hint: 'Balloons lift a crate each — the anvil needs 3. Ropes hold, welds snap under load.',
    check(game) {
      const anvils = game.playerBodies.filter((b) => b.label === 'Anvil' && !b.dead);
      const placed = anvils.some((a) => a.x > game.platformX - 40 && a.x < game.platformX + 40 && a.y < game.platformY - 20 && Math.abs(a.vy) < 60);
      const best = anvils.reduce((m, a) => Math.min(m, a.y), game.groundY);
      return { progress: placed ? 1 : Math.min((game.groundY - best) / 240, 0.9), done: placed };
    },
  },
  {
    id: 'quake',
    name: 'Quake Test',
    goal: 'Survive a 15 s quake with 6+ parts standing.',
    reward: 220,
    hint: 'Low, wide, triangulated. Start the quake only when you are ready.',
    check(game) {
      if (!game.quakeActive && game.quakeTimer <= 0) return { progress: 0, done: false };
      const standing = game.playerBodies.filter((b) => !b.isStatic && !b.dead && b.y < game.groundY - 5).length;
      const elapsed = 15 - game.quakeTimer;
      return { progress: Math.min(elapsed / 15, 1), done: game.quakeTimer <= 0 && game.quakeActive && standing >= 6 };
    },
  },
];
