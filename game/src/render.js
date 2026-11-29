// render.js — draws the yard: sky, hills, ground, every part with material
// texture, joints as hardware, and the debris, dust and impact stars that
// make force visible. All art is drawn in code; the game ships no images.

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.floaters = []; // floating "+12" / "SNAP!" labels
    this.shake = 0;
    this.flash = 0;
  }
  resize(w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
  }
  burst(x, y, n, color, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
        life: 0.5 + Math.random() * 0.7, age: 0, size: 2 + Math.random() * 4,
        color, gravity: 500,
      });
    }
  }
  dust(x, y, n = 6) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 24, y: y + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 40, vy: -20 - Math.random() * 40,
        life: 0.6 + Math.random() * 0.5, age: 0, size: 3 + Math.random() * 5,
        color: '#b8a88f', gravity: -30,
      });
    }
  }
  floatText(x, y, text, color = '#fff') {
    this.floaters.push({ x, y, text, color, age: 0, life: 1.4 });
  }
  draw(game, dt) {
    const ctx = this.ctx, W = this.w, H = this.h;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    ctx.save();
    ctx.translate(sx, sy);
    this.drawSky(ctx, W, H, game);
    this.drawGround(ctx, W, H, game);
    this.drawTrialMarkers(ctx, game);
    for (const j of game.world.joints) this.drawJoint(ctx, j);
    for (const b of game.world.bodies) this.drawBody(ctx, b, game);
    this.drawGhost(ctx, game);
    this.drawParticles(ctx, dt);
    this.drawFloaters(ctx, dt);
    ctx.restore();
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255,220,120,${this.flash * 0.35})`;
      ctx.fillRect(0, 0, W, H);
      this.flash = Math.max(0, this.flash - dt * 2.2);
    }
  }
  drawSky(ctx, W, H, game) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#7ec3e8');
    g.addColorStop(0.55, '#a8d8ef');
    g.addColorStop(1, '#f6e3b8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Sun with a face — the yard's mascot, unimpressed by your tower.
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(W - 90, 64, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e8a91c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(W - 90, 64, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#7a5b12';
    ctx.beginPath(); ctx.arc(W - 100, 58, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(W - 80, 58, 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#7a5b12'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(W - 90, 68, 9, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const c of game.clouds) {
      const cx = ((c.x + game.time * c.speed) % (W + 240)) - 120;
      ctx.beginPath();
      ctx.ellipse(cx, c.y, 46, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 30, c.y + 4, 34, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 32, c.y + 5, 28, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Distant hills and the yard fence.
    ctx.fillStyle = '#8fb573';
    ctx.beginPath();
    ctx.moveTo(0, game.groundY - 40);
    ctx.quadraticCurveTo(W * 0.25, game.groundY - 110, W * 0.5, game.groundY - 46);
    ctx.quadraticCurveTo(W * 0.78, game.groundY - 96, W, game.groundY - 52);
    ctx.lineTo(W, game.groundY); ctx.lineTo(0, game.groundY); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6d8f57';
    ctx.fillRect(0, game.groundY - 62, W, 4);
    for (let x = 20; x < W; x += 90) ctx.fillRect(x, game.groundY - 62, 8, 62);
  }
  drawGround(ctx, W, H, game) {
    const gy = game.groundY;
    ctx.fillStyle = '#7a5c38';
    ctx.fillRect(0, gy, W, H - gy);
    ctx.fillStyle = '#5d9b4a';
    ctx.fillRect(0, gy, W, 10);
    ctx.fillStyle = '#4c7f3c';
    for (let x = 8; x < W; x += 26) {
      ctx.beginPath(); ctx.moveTo(x, gy + 10); ctx.lineTo(x + 4, gy - 4); ctx.lineTo(x + 8, gy + 10); ctx.fill();
    }
    // The pit for the bridge trial.
    ctx.fillStyle = '#2c2118';
    ctx.fillRect(game.pitLeft, gy, game.pitRight - game.pitLeft, H - gy);
    ctx.fillStyle = '#3a2c1e';
    ctx.fillRect(game.pitLeft, gy, 6, H - gy);
    ctx.fillRect(game.pitRight - 6, gy, 6, H - gy);
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('4 m PIT', (game.pitLeft + game.pitRight) / 2, gy + 22);
    // Sky-line marker for the tower trial.
    ctx.strokeStyle = 'rgba(220,60,60,0.85)';
    ctx.setLineDash([8, 6]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, game.skyLineY); ctx.lineTo(W, game.skyLineY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#dc3c3c';
    ctx.textAlign = 'left';
    ctx.fillText('▲ 8 m SKY-LINE', 10, game.skyLineY - 6);
  }
  drawTrialMarkers(ctx, game) {
    // Brass ring for the catapult trial.
    ctx.strokeStyle = '#c9971f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(game.ringX, game.ringY, 30, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#8a6410'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(game.ringX, game.ringY, 24, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#8a6410';
    ctx.font = 'bold 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('RING', game.ringX, game.ringY - 40);
    // Blue platform for the crane trial.
    ctx.fillStyle = '#2f6fd0';
    ctx.fillRect(game.platformX - 44, game.platformY, 88, 12);
    ctx.fillStyle = '#1d4a8f';
    ctx.fillRect(game.platformX - 44, game.platformY + 12, 88, 4);
    ctx.fillStyle = '#2f6fd0';
    ctx.fillText('PLATFORM', game.platformX, game.platformY - 8);
    // Launch pad.
    ctx.fillStyle = '#4a4a52';
    ctx.fillRect(game.padX - 30, game.groundY - 8, 60, 8);
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('PAD', game.padX, game.groundY - 14);
  }
  drawJoint(ctx, j) {
    if (j.dead) return;
    const a = j.worldA(), b = j.worldB();
    ctx.lineCap = 'round';
    if (j.kind === 'weld') {
      ctx.strokeStyle = j.strain > 0.7 ? '#ff5a3c' : '#5b6673';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(a.x, a.y, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill();
    } else if (j.kind === 'pin') {
      ctx.strokeStyle = '#3d3d46'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.fillStyle = '#8d9aa8';
      ctx.beginPath(); ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#232329';
      ctx.beginPath(); ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (j.kind === 'rope') {
      ctx.strokeStyle = '#7a5b2e'; ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.setLineDash([]);
    } else if (j.kind === 'spring') {
      ctx.strokeStyle = '#c9971f'; ctx.lineWidth = 3;
      const segs = 8;
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t + (i % 2 === 0 ? 0 : 7) * (i > 0 && i < segs ? 1 : 0);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  drawBody(ctx, b, game) {
    if (b.dead || b.hidden) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    const stress = b.lastImpact > 220;
    if (b.shape === 'circle') {
      if (b.isBalloon) {
        // Balloon: shiny envelope, knot and string.
        const g = ctx.createRadialGradient(-8, -10, 4, 0, 0, b.r + 4);
        g.addColorStop(0, '#ff8fa3'); g.addColorStop(1, '#d6336c');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(-6, -8, 10, Math.PI * 0.9, Math.PI * 1.6); ctx.stroke();
        ctx.fillStyle = '#8a1f3d';
        ctx.beginPath(); ctx.moveTo(-5, b.r - 2); ctx.lineTo(5, b.r - 2); ctx.lineTo(0, b.r + 7); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#7a5b2e'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(0, b.r + 7); ctx.quadraticCurveTo(6, b.r + 22, 0, b.r + 34); ctx.stroke();
      } else if (b.isKeg) {
        ctx.fillStyle = '#7a3b1e';
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#3d1e0e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, b.r - 5, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-b.r, -6); ctx.lineTo(b.r, -6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-b.r, 6); ctx.lineTo(b.r, 6); ctx.stroke();
        ctx.fillStyle = '#ffd94d';
        ctx.font = 'bold 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('✹', 0, 1);
        ctx.textBaseline = 'alphabetic';
      } else if (b.label === 'Wheel') {
        ctx.fillStyle = '#232329';
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#8d9aa8';
        ctx.beginPath(); ctx.arc(0, 0, b.r - 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5b6673'; ctx.lineWidth = 3;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * (b.r - 8), Math.sin(a) * (b.r - 8)); ctx.stroke();
        }
        ctx.fillStyle = '#ffd94d';
        ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      } else {
        // Iron ball.
        const g = ctx.createRadialGradient(-5, -6, 2, 0, 0, b.r + 2);
        g.addColorStop(0, '#c3ccd6'); g.addColorStop(1, '#5b6673');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(-4, -5, 6, Math.PI, Math.PI * 1.5); ctx.stroke();
      }
    } else {
      const hw = b.w / 2, hh = b.h / 2;
      ctx.fillStyle = b.color;
      ctx.fillRect(-hw, -hh, b.w, b.h);
      ctx.strokeStyle = stress ? '#ff5a3c' : 'rgba(0,0,0,0.35)';
      ctx.lineWidth = stress ? 3 : 2;
      ctx.strokeRect(-hw, -hh, b.w, b.h);
      if (b.material === 'wood') {
        ctx.strokeStyle = 'rgba(90,55,15,0.5)'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-hw + 4, 0); ctx.lineTo(hw - 4, 0);
        ctx.moveTo(-hw + 4, -hh / 2); ctx.lineTo(hw - 4, -hh / 2);
        ctx.moveTo(-hw + 4, hh / 2); ctx.lineTo(hw - 4, hh / 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(90,55,15,0.6)';
        ctx.beginPath(); ctx.arc(-hw + 7, 0, 2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(hw - 7, 0, 2, 0, Math.PI * 2); ctx.fill();
      } else if (b.material === 'steel') {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(-hw, -hh, b.w, 4);
        ctx.fillStyle = '#3d3d46';
        const n = Math.max(2, Math.floor(b.w / 30));
        for (let i = 0; i < n; i++) {
          const x = -hw + ((i + 0.5) / n) * b.w;
          ctx.beginPath(); ctx.arc(x, 0, 2.5, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        // Stone: speckles and a crack when stressed.
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.arc(-hw / 3, -hh / 4, 3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(hw / 4, hh / 3, 2.5, 0, Math.PI * 2); ctx.fill();
        if (stress) {
          ctx.strokeStyle = '#3d3d46'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(0, -hh); ctx.lineTo(-4, 0); ctx.lineTo(3, hh); ctx.stroke();
        }
      }
      if (b.label === 'Crate') {
        ctx.strokeStyle = 'rgba(90,55,15,0.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-hw, -hh); ctx.lineTo(hw, hh); ctx.moveTo(hw, -hh); ctx.lineTo(-hw, hh); ctx.stroke();
      }
      if (b.label === 'Anvil') {
        ctx.fillStyle = '#2c2c33';
        ctx.beginPath(); ctx.moveTo(-hw, -hh + 6); ctx.lineTo(hw, -hh + 6); ctx.lineTo(hw - 8, -hh - 2); ctx.lineTo(-hw + 8, -hh - 2); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd94d';
        ctx.font = 'bold 10px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('140', 0, 4);
      }
    }
    ctx.restore();
    // Impact stars on hard hits.
    if (b.lastImpact > 260) {
      ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 2;
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + game.time;
        const r1 = 8, r2 = 15;
        ctx.beginPath();
        ctx.moveTo(b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1);
        ctx.lineTo(b.x + Math.cos(a) * r2, b.y + Math.sin(a) * r2);
        ctx.stroke();
      }
    }
  }
  drawGhost(ctx, game) {
    const g = game.ghost;
    if (!g || !g.visible) return;
    ctx.save();
    ctx.globalAlpha = g.ok ? 0.55 : 0.3;
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.fillStyle = g.ok ? '#3ddc84' : '#ff5a3c';
    if (g.part.shape === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, g.part.r, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillRect(-g.part.w / 2, -g.part.h / 2, g.part.w, g.part.h);
    }
    ctx.restore();
    ctx.fillStyle = g.ok ? '#1d7a44' : '#c22e1a';
    ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`${g.part.name} — ${g.part.cost} scrap`, g.x, g.y - (g.part.shape === 'circle' ? g.part.r : g.part.h / 2) - 10);
  }
  drawParticles(ctx, dt) {
    this.particles = this.particles.filter((p) => (p.age += dt) < p.life);
    for (const p of this.particles) {
      p.vy += p.gravity * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }
  drawFloaters(ctx, dt) {
    this.floaters = this.floaters.filter((f) => (f.age += dt) < f.life);
    ctx.font = 'bold 14px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (const f of this.floaters) {
      ctx.globalAlpha = 1 - f.age / f.life;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - f.age * 30);
    }
    ctx.globalAlpha = 1;
  }
}
