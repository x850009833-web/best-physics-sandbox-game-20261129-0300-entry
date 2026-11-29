// Topple Lab's world: a small impulse-based rigid-body engine (circles and
// boxes, SAT for box-box, closest-point for circle-box), the sandbox tools,
// preset structures, particles and the score. No library, no network: every
// body, rule and number in this file is the game's own.

import { FIELD, GRAVITY, GRAVITY_MODES, MAX_BODIES, PART, SCORE, STEP, TOPPLE_DROP } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_IMPACT = 1 << 0;
export const EVENT_BOING = 1 << 1;
export const EVENT_TOPPLE = 1 << 2;
export const EVENT_TOWER_DOWN = 1 << 3;
export const EVENT_PLACE = 1 << 4;
export const EVENT_BOOM = 1 << 5;

const SUBSTEPS = 2;
const MAX_SPEED = 2400;
const DUST_COLORS = ['#d9c9a8', '#c9b48a', '#b59a6e'];

let nextId = 1;

function bodyMass(shape, w, h, r, density) {
  const area = shape === 'circle' ? Math.PI * r * r : w * h;
  return (area / 2500) * density;
}

function makeBody(kind, shape, x, y, spec, angle, preset) {
  const mass = bodyMass(shape, spec.w, spec.h, spec.r, spec.density);
  const inertia = shape === 'circle'
    ? 0.5 * mass * spec.r * spec.r
    : (mass * (spec.w * spec.w + spec.h * spec.h)) / 12;
  return {
    id: nextId,
    kind,
    shape,
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    va: 0,
    w: spec.w ?? 0,
    h: spec.h ?? 0,
    r: spec.r ?? 0,
    mass,
    invMass: 1 / mass,
    inertia,
    invInertia: 1 / inertia,
    restitution: spec.restitution,
    friction: spec.friction,
    color: spec.color,
    edge: spec.edge,
    placedY: y,
    toppled: false,
    preset: preset ?? null,
    // Sleeping: a body that stays slow for a while freezes, so stacks stop
    // creeping. It wakes on a hard hit, on losing its support, or when the
    // player grabs, erases near, or blasts it.
    sleep: 0,
    asleep: false,
  };
}

function staticBox(x, y, w, h) {
  return {
    id: 0,
    kind: 'static',
    shape: 'box',
    x,
    y,
    vx: 0,
    vy: 0,
    angle: 0,
    va: 0,
    w,
    h,
    r: 0,
    mass: 0,
    invMass: 0,
    inertia: 0,
    invInertia: 0,
    restitution: 0.1,
    friction: 0.8,
    color: '#000000',
    edge: '#000000',
    placedY: y,
    toppled: false,
    preset: null,
  };
}

function boxCorners(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const hw = b.w / 2;
  const hh = b.h / 2;
  return [
    { x: b.x + (-hw * c - -hh * s), y: b.y + (-hw * s + -hh * c) },
    { x: b.x + (hw * c - -hh * s), y: b.y + (hw * s + -hh * c) },
    { x: b.x + (hw * c - hh * s), y: b.y + (hw * s + hh * c) },
    { x: b.x + (-hw * c - hh * s), y: b.y + (-hw * s + hh * c) },
  ];
}

function project(corners, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function cross2(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

/** Narrowphase: returns the contact manifold (0, 1 or 2 contacts). A box
 * resting on a flat surface needs two contacts, one per corner, or the
 * single off-centre contact spins it up — so box-box builds a clipped
 * face manifold; circles touch at one point, which is exact for them. */
function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distSq = dx * dx + dy * dy;
    const minDist = a.r + b.r;
    if (distSq >= minDist * minDist) return [];
    const dist = Math.sqrt(distSq) || 0.001;
    const nx = dx / dist;
    const ny = dy / dist;
    return [{
      a,
      b,
      nx,
      ny,
      pen: minDist - dist,
      px: a.x + nx * a.r,
      py: a.y + ny * a.r,
    }];
  }
  if (a.shape === 'circle' || b.shape === 'circle') {
    const circle = a.shape === 'circle' ? a : b;
    const box = a.shape === 'circle' ? b : a;
    const flip = a.shape === 'circle';
    const cos = Math.cos(box.angle);
    const sin = Math.sin(box.angle);
    const dx = circle.x - box.x;
    const dy = circle.y - box.y;
    const lx = dx * cos + dy * sin;
    const ly = -dx * sin + dy * cos;
    const hw = box.w / 2;
    const hh = box.h / 2;
    const cx = Math.max(-hw, Math.min(hw, lx));
    const cy = Math.max(-hh, Math.min(hh, ly));
    const qx = cx * cos - cy * sin + box.x;
    const qy = cx * sin + cy * cos + box.y;
    let ddx = circle.x - qx;
    let ddy = circle.y - qy;
    let distSq = ddx * ddx + ddy * ddy;
    let nx;
    let ny;
    let pen;
    if (distSq > 0.000001) {
      const dist = Math.sqrt(distSq);
      if (dist >= circle.r) return [];
      nx = ddx / dist;
      ny = ddy / dist;
      pen = circle.r - dist;
    } else {
      // Centre inside the box: push out along the least-penetrating axis.
      const px = hw - Math.abs(lx);
      const py = hh - Math.abs(ly);
      if (px < py) {
        const s = lx >= 0 ? 1 : -1;
        nx = s * cos;
        ny = s * sin;
        pen = px + circle.r;
      } else {
        const s = ly >= 0 ? 1 : -1;
        nx = -s * sin;
        ny = s * cos;
        pen = py + circle.r;
      }
    }
    if (flip) {
      nx = -nx;
      ny = -ny;
    }
    return [{ a, b, nx, ny, pen, px: qx, py: qy }];
  }
  // Box vs box: a clipped face manifold (see boxBoxContacts).
  return boxBoxContacts(a, b);
}

/**
 * Box-box manifold: find the least-penetrating axis, take the reference
 * face it belongs to, and clip the other box's facing edge against that
 * face's sides. Surviving points are the contacts, each with its own
 * penetration — a flat rest gives two, a corner rest gives one.
 */
function boxBoxContacts(a, b) {
  const axes = [];
  for (const [box, owner] of [[a, 'a'], [b, 'b']]) {
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    axes.push({ x: c, y: s, owner, local: 'x' });
    axes.push({ x: -s, y: c, owner, local: 'y' });
  }
  const cornersA = boxCorners(a);
  const cornersB = boxCorners(b);
  let minOverlap = Infinity;
  let best = null;
  for (const axis of axes) {
    const pa = project(cornersA, axis.x, axis.y);
    const pb = project(cornersB, axis.x, axis.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return [];
    if (overlap < minOverlap) {
      minOverlap = overlap;
      best = axis;
    }
  }
  // Normal from A to B.
  let nx = best.x;
  let ny = best.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Reference face: the face the min axis belongs to, facing the other box.
  const refBox = best.owner === 'a' ? a : b;
  const incBox = best.owner === 'a' ? b : a;
  let fnx = nx;
  let fny = ny;
  if (refBox === b) {
    fnx = -nx;
    fny = -ny;
  }
  const tx = -fny;
  const ty = fnx;
  const refHalfN = best.local === 'x' ? refBox.w / 2 : refBox.h / 2;
  const refHalfT = best.local === 'x' ? refBox.h / 2 : refBox.w / 2;
  const fcX = refBox.x + fnx * refHalfN;
  const fcY = refBox.y + fny * refHalfN;
  // Incident face: the two vertices of the other box facing the reference.
  const scored = boxCorners(incBox)
    .map((p) => ({ p, d: p.x * fnx + p.y * fny }))
    .sort((u, v) => u.d - v.d);
  let seg = [scored[0].p, scored[1].p];
  // Clip the incident edge against the reference face's side planes.
  const clipSegment = (p0, p1, ax, ay, offset) => {
    const d0 = p0.x * ax + p0.y * ay - offset;
    const d1 = p1.x * ax + p1.y * ay - offset;
    const out = [];
    if (d0 <= 0) out.push(p0);
    if (d1 <= 0) out.push(p1);
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1);
      out.push({ x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t });
    }
    return out;
  };
  const cT = fcX * tx + fcY * ty;
  seg = clipSegment(seg[0], seg[1], tx, ty, cT + refHalfT);
  if (seg.length < 2) return [];
  seg = clipSegment(seg[0], seg[1], -tx, -ty, -(cT - refHalfT));
  const contacts = [];
  for (const p of seg) {
    const sep = (p.x - fcX) * fnx + (p.y - fcY) * fny;
    if (sep < 0) contacts.push({ a, b, nx, ny, pen: -sep, px: p.x, py: p.y });
  }
  return contacts;
}

function resolveContact(contact, events) {
  const { a, b, nx, ny, pen } = contact;
  // Wake a sleeping body on a hard hit; gentle rests leave it asleep.
  const rvx0 = (b.vx + -b.va * (contact.py - b.y)) - (a.vx + -a.va * (contact.py - a.y));
  const rvy0 = (b.vy + b.va * (contact.px - b.x)) - (a.vy + a.va * (contact.px - a.x));
  if ((a.asleep || b.asleep) && rvx0 * nx + rvy0 * ny < -60) {
    a.asleep = false;
    a.sleep = 0;
    b.asleep = false;
    b.sleep = 0;
  }
  // A sleeping body counts as infinitely heavy: it does not move and takes
  // no impulse, so the awake partner feels the full contact (and the full
  // friction) instead of pushing against a body that never budges.
  const aInvM = a.asleep ? 0 : a.invMass;
  const aInvI = a.asleep ? 0 : a.invInertia;
  const bInvM = b.asleep ? 0 : b.invMass;
  const bInvI = b.asleep ? 0 : b.invInertia;
  const invMassSum = aInvM + bInvM;
  if (invMassSum === 0) return;
  // Positional correction, split by inverse mass. Gentle (beta 0.2): the
  // solver iterates with fresh penetration each pass, so the total converges
  // instead of overshooting and injecting energy into the stack.
  const correction = (Math.max(pen - 0.5, 0) * 0.2) / invMassSum;
  a.x -= nx * correction * aInvM;
  a.y -= ny * correction * aInvM;
  b.x += nx * correction * bInvM;
  b.y += ny * correction * bInvM;

  const rax = contact.px - a.x;
  const ray = contact.py - a.y;
  const rbx = contact.px - b.x;
  const rby = contact.py - b.y;
  const rvx = (b.vx + -b.va * rby) - (a.vx + -a.va * ray);
  const rvy = (b.vy + b.va * rbx) - (a.vy + a.va * rax);
  const vn = rvx * nx + rvy * ny;
  const rnA = cross2(rax, ray, nx, ny);
  const rnB = cross2(rbx, rby, nx, ny);
  const denom = invMassSum + aInvI * rnA * rnA + bInvI * rnB * rnB;
  if (vn < 0) {
    const restitution = Math.abs(vn) > 30 ? Math.min(a.restitution, b.restitution) : 0;
    const j = (-(1 + restitution) * vn) / denom;
    const jx = j * nx;
    const jy = j * ny;
    a.vx -= jx * aInvM;
    a.vy -= jy * aInvM;
    a.va -= aInvI * cross2(rax, ray, jx, jy);
    b.vx += jx * bInvM;
    b.vy += jy * bInvM;
    b.va += bInvI * cross2(rbx, rby, jx, jy);
    const impact = -vn;
    if (impact > 260) {
      events.strength = Math.max(events.strength, impact);
      events.flags |= EVENT_IMPACT;
      if ((a.kind === 'ball' || b.kind === 'ball') && impact > 320) events.flags |= EVENT_BOING;
    }
    // Friction: tangent impulse, capped by the normal impulse.
    const tx = -ny;
    const ty = nx;
    const vt = rvx * tx + rvy * ty;
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / denom;
    const maxFriction = mu * Math.abs(j);
    jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
    const ftx = jt * tx;
    const fty = jt * ty;
    a.vx -= ftx * aInvM;
    a.vy -= fty * aInvM;
    a.va -= aInvI * cross2(rax, ray, ftx, fty);
    b.vx += ftx * bInvM;
    b.vy += fty * bInvM;
    b.va += bInvI * cross2(rbx, rby, ftx, fty);
  }
}

export function createWorld(random) {
  const ground = staticBox(FIELD.width / 2, FIELD.groundY + 50, FIELD.width + 400, 100);
  const wallLeft = staticBox(-50, FIELD.height / 2, 100, FIELD.height * 2);
  const wallRight = staticBox(FIELD.width + 50, FIELD.height / 2, 100, FIELD.height * 2);
  const statics = [ground, wallLeft, wallRight];

  const state = {
    time: 0,
    bodies: [],
    particles: [],
    score: 0,
    toppledCount: 0,
    placedCount: 0,
    gravityMode: 0,
    paused: false,
    challenge: { total: 0, down: 0, done: false },
    banner: null,
    shake: 0,
    grabbed: null,
    grabOffsetX: 0,
    grabOffsetY: 0,
  };

  function addParticles(x, y, count, colors, speed, size, life) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= 240) return;
      const angle = random.next() * Math.PI * 2;
      const v = random.range(speed * 0.3, speed);
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - speed * 0.35,
        life: random.range(life * 0.6, life),
        maxLife: life,
        size: random.range(size * 0.6, size * 1.4),
        color: colors[Math.floor(random.next() * colors.length)],
      });
    }
  }

  function checkTopple(body, events) {
    if (body.toppled || body.shape === undefined) return;
    if (body.y - body.placedY > TOPPLE_DROP && Math.abs(body.vy) < 400) {
      body.toppled = true;
      state.toppledCount += 1;
      state.score += SCORE.topple;
      events.flags |= EVENT_TOPPLE;
      if (body.preset) {
        state.challenge.down += 1;
        if (!state.challenge.done && state.challenge.down >= state.challenge.total && state.challenge.total > 0) {
          state.challenge.done = true;
          state.score += 100;
          state.banner = { text: 'TOWER DOWN!', sub: `Score ${state.score} — every preset block hit the floor`, until: state.time + 4 };
          events.flags |= EVENT_TOWER_DOWN;
          addParticles(FIELD.width / 2, FIELD.groundY - 120, 40, ['#f2c94c', '#e5534b', '#4b7fb8', '#7fb069'], 320, 5, 1.4);
        }
      }
    }
  }

  function spawn(kind, x, y, preset) {
    if (state.bodies.length >= MAX_BODIES) return null;
    const spec = PART[kind];
    const angle = random.range(-0.02, 0.02);
    const body = makeBody(kind, spec.shape, x, y, spec, angle, preset ?? null);
    state.bodies.push(body);
    state.placedCount += 1;
    return body;
  }

  function buildPreset(id) {
    const g = FIELD.groundY;
    const created = [];
    const put = (kind, x, y) => {
      const b = spawn(kind, x, y, id);
      if (b) created.push(b);
      return b;
    };
    if (id === 'tower') {
      const cx = FIELD.width / 2;
      put('crate', cx - 28, g - 28);
      put('crate', cx + 28, g - 28);
      put('plank', cx, g - 56 - 9);
      put('crate', cx - 28, g - 56 - 18 - 28);
      put('crate', cx + 28, g - 56 - 18 - 28);
      put('plank', cx, g - 56 - 18 - 56 - 9);
      put('crate', cx, g - 56 - 18 - 56 - 18 - 28);
      // No ball on the very top: a round part on a narrow cap rolls off and
      // takes the tower with it. The cap crate keeps the tower standing.
    } else if (id === 'bridge') {
      for (const px of [400, 880]) {
        put('crate', px, g - 28);
        put('crate', px, g - 84);
        put('crate', px, g - 140);
      }
      const deckY = g - 168 - 9;
      for (const px of [460, 580, 700, 820]) put('plank', px, deckY);
      put('ball', 640, deckY - 9 - 26);
    } else if (id === 'pyramid') {
      const cx = FIELD.width / 2;
      const rows = [4, 3, 2, 1];
      rows.forEach((count, row) => {
        const y = g - 28 - row * 56;
        for (let i = 0; i < count; i += 1) {
          put('crate', cx + (i - (count - 1) / 2) * 57, y);
        }
      });
      put('ball', cx, g - 28 - 4 * 56 - 26);
    }
    if (created.length > 0) {
      state.challenge = { total: created.length, down: 0, done: false };
      state.banner = null;
    }
    return created.length;
  }

  function detonate(x, y, events) {
    const radius = 340;
    for (const body of state.bodies) {
      const dx = body.x - x;
      const dy = body.y - y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > radius) continue;
      body.asleep = false;
      body.sleep = 0;
      const falloff = 1 - dist / radius;
      const nx = dist > 1 ? dx / dist : 0;
      const ny = dist > 1 ? dy / dist : -1;
      const push = 1350 * falloff;
      body.vx += nx * push;
      body.vy += ny * push - 320 * falloff;
      body.va += random.range(-3, 3) * falloff;
    }
    addParticles(x, y, 26, ['#f2c94c', '#e5534b', '#ff8c42', '#d9c9a8'], 420, 6, 0.9);
    state.shake = 10;
    events.flags |= EVENT_BOOM;
  }

  function eraseAt(x, y) {
    for (let i = state.bodies.length - 1; i >= 0; i -= 1) {
      const b = state.bodies[i];
      if (b.shape === 'circle') {
        const dx = x - b.x;
        const dy = y - b.y;
        if (dx * dx + dy * dy <= (b.r + 6) * (b.r + 6)) {
          state.bodies.splice(i, 1);
          for (const other of state.bodies) {
            const odx = other.x - x;
            const ody = other.y - y;
            if (odx * odx + ody * ody <= 250 * 250) {
              other.asleep = false;
              other.sleep = 0;
            }
          }
          return true;
        }
      } else {
        const cos = Math.cos(-b.angle);
        const sin = Math.sin(-b.angle);
        const dx = x - b.x;
        const dy = y - b.y;
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) {
          state.bodies.splice(i, 1);
          // Wake neighbours: what rested on the erased part must fall.
          for (const other of state.bodies) {
            const odx = other.x - x;
            const ody = other.y - y;
            if (odx * odx + ody * ody <= 250 * 250) {
              other.asleep = false;
              other.sleep = 0;
            }
          }
          return true;
        }
      }
    }
    return false;
  }

  function bodyAt(x, y) {
    for (let i = state.bodies.length - 1; i >= 0; i -= 1) {
      const b = state.bodies[i];
      if (b.shape === 'circle') {
        const dx = x - b.x;
        const dy = y - b.y;
        if (dx * dx + dy * dy <= b.r * b.r) return b;
      } else {
        const cos = Math.cos(-b.angle);
        const sin = Math.sin(-b.angle);
        const dx = x - b.x;
        const dy = y - b.y;
        const lx = dx * cos - dy * sin;
        const ly = dx * sin + dy * cos;
        if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return b;
      }
    }
    return null;
  }

  function physicsStep(dt, events) {
    const gravity = GRAVITY * GRAVITY_MODES[state.gravityMode].scale;
    const sub = dt / SUBSTEPS;
    const support = new Set();
    for (let s = 0; s < SUBSTEPS; s += 1) {
      for (const b of state.bodies) {
        if (b.asleep) continue;
        b.vy += gravity * sub;
        b.vx *= 0.999;
        b.vy *= 0.999;
        b.va *= 0.995;
        b.x += b.vx * sub;
        b.y += b.vy * sub;
        b.angle += b.va * sub;
        const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (speed > MAX_SPEED) {
          b.vx = (b.vx / speed) * MAX_SPEED;
          b.vy = (b.vy / speed) * MAX_SPEED;
        }
      }
      // Mouse grab: a stiff spring pulls the held body toward the pointer.
      if (state.grabbed) {
        const b = state.grabbed;
        const tx = state.grabX - state.grabOffsetX;
        const ty = state.grabY - state.grabOffsetY;
        b.vx += ((tx - b.x) * 55 - b.vx * 9) * sub;
        b.vy += ((ty - b.y) * 55 - b.vy * 9) * sub;
      }
      const all = state.bodies;
      // Solve contacts in several passes with freshly collected manifolds
      // each pass: resting stacks converge instead of jittering apart.
      // Only the first pass raises sound/score events.
      const silent = { flags: EVENT_NONE, strength: 0 };
      for (let iter = 0; iter < 8; iter += 1) {
        const contacts = [];
        for (let i = 0; i < all.length; i += 1) {
          for (const sbody of statics) contacts.push(...collide(all[i], sbody));
          for (let j = i + 1; j < all.length; j += 1) contacts.push(...collide(all[i], all[j]));
        }
        for (const c of contacts) {
          // Support: the contact normal points from a body toward the body
          // underneath it. Recorded for the wake-if-unsupported check below.
          if (c.ny > 0.5) support.add(c.a);
          if (c.ny < -0.5) support.add(c.b);
          if (c.a.asleep && c.b.asleep) continue;
          resolveContact(c, iter === 0 ? events : silent);
        }
      }
    }
    // A sleeping body that lost whatever held it up wakes and falls instead
    // of floating (e.g. its support was dragged away).
    for (const b of state.bodies) {
      if (b.asleep && !support.has(b)) {
        b.asleep = false;
        b.sleep = 0;
      }
    }
    // Sleep bookkeeping, judged on post-solve velocities: a body that stays
    // slow and still for half a second freezes, so stacks stop creeping.
    for (const b of state.bodies) {
      if (b.asleep) continue;
      const speed = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (speed < 8 && Math.abs(b.va) < 0.08) {
        b.sleep += dt;
        if (b.sleep > 0.5) {
          b.asleep = true;
          b.vx = 0;
          b.vy = 0;
          b.va = 0;
        }
      } else {
        b.sleep = 0;
      }
    }
    for (const b of state.bodies) checkTopple(b, events);
    // Drop anything that escaped the world somehow.
    state.bodies = state.bodies.filter((b) => b.y < 2400 && b.x > -600 && b.x < FIELD.width + 600);
    // Particles.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0 || p.y > FIELD.groundY + 4) state.particles.splice(i, 1);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.banner && state.time > state.banner.until) state.banner = null;
  }

  return {
    state,
    statics,
    reset() {
      state.time = 0;
      state.bodies = [];
      state.particles = [];
      state.score = 0;
      state.toppledCount = 0;
      state.placedCount = 0;
      state.gravityMode = 0;
      state.paused = false;
      state.challenge = { total: 0, down: 0, done: false };
      state.banner = null;
      state.shake = 0;
      state.grabbed = null;
    },
    clear() {
      state.bodies = [];
      state.particles = [];
      state.challenge = { total: 0, down: 0, done: false };
      state.banner = null;
      state.grabbed = null;
    },
    spawn,
    buildPreset,
    detonate,
    eraseAt,
    bodyAt,
    addParticles,
    /**
     * Advance the world by `dt` seconds. `pointer` is null when no pointer
     * input applies (shot staging); otherwise {x, y, down, pressed,
     * released} in logical coordinates plus the active `tool`. Returns the
     * event flags raised this step.
     */
    step(dt, pointer, tool) {
      const events = { flags: EVENT_NONE, strength: 0 };
      if (state.paused) return events;
      state.time += dt;
      if (pointer) {
        if (pointer.pressed) {
          if (tool === 'bomb') {
            detonate(pointer.x, pointer.y, events);
          } else if (tool === 'eraser') {
            eraseAt(pointer.x, pointer.y);
          } else if (tool === 'hand') {
            const b = bodyAt(pointer.x, pointer.y);
            if (b) {
              b.asleep = false;
              b.sleep = 0;
              state.grabbed = b;
              state.grabOffsetX = pointer.x - b.x;
              state.grabOffsetY = pointer.y - b.y;
            }
          } else if (PART[tool]) {
            const b = spawn(tool, pointer.x, pointer.y);
            if (b) {
              events.flags |= EVENT_PLACE;
              if (tool === 'wrecker') {
                b.vy = 120;
                addParticles(pointer.x, pointer.y, 4, DUST_COLORS, 90, 3, 0.5);
              }
            }
          }
        }
        if (pointer.released) state.grabbed = null;
        if (pointer.down && state.grabbed) {
          state.grabX = pointer.x;
          state.grabY = pointer.y;
        } else if (!pointer.down) {
          state.grabbed = null;
        }
      }
      physicsStep(dt, events);
      return events;
    },
  };
}
