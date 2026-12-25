// How the two hands hold themselves: every joint of the fretting hand and the picking hand at any moment. Pure code: it needs the numbers of three.js, not a screen.
// Lengths are in metres. x runs from the bridge to the nut, y up across the strings to the low E, z out of the fretboard.
import * as T from "../vendor/three/three.module.min.js?v=20261225s";
import { clamp, ease, upper, pressAt, stringAt, motion } from "./hands.js?v=20261225s";

export const FINGERS = ["index", "middle", "ring", "pinky"];
export const PAD = 0.0052; // the pad that touches the string sits a little past the tip joint
const V = (x, y, z) => new T.Vector3(x, y, z);
const unpack = (b, A) => {
  const s = atob(b),
    u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return new A(u.buffer);
};
/** The way the back of the hand faces at a joint of the model. */
export const back = (b) => V(0, 1, 0).applyQuaternion(b.bq);

/** The joints of a hand in hands.json, by name. `bp` and `bq` are place and turn in the model at rest; position and quaternion are set by the pose. */
export function joints(model, make = () => new T.Object3D()) {
  const ib = unpack(model.ib, Float32Array),
    J = {};
  model.bones.forEach(([name], i) => {
    const b = make();
    b.bp = V(0, 0, 0);
    b.bq = new T.Quaternion();
    new T.Matrix4()
      .fromArray(ib, i * 16)
      .invert()
      .decompose(b.bp, b.bq, V(1, 1, 1));
    b.position.copy(b.bp);
    b.quaternion.copy(b.bq);
    J[name] = b;
  });
  return J;
}

/** Poses two hands (from `joints`) for a fingering. Gives { on, way, fret(t, rate, life), pick(t, rate, life) }; `life` is a clock in seconds for the small motion of a living hand, 0 for none. */
export function createPoser(Lh, Rh, fingers) {
  const frame = (d, s) => {
    const z = s.clone().addScaledVector(d, -s.dot(d)).normalize();
    return new T.Matrix4().makeBasis(d, z, d.clone().cross(z));
  };
  const AX = V(0, 0, 1);
  // turn joint j so its bone direction a>b (bind) points along dir, with hinge axis side
  const aim = (j, a, b, pos, dir, side) => {
    const r = frame(dir, side).multiply(frame(b.bp.clone().sub(a.bp).normalize(), AX).transpose());
    const Q = new T.Quaternion().setFromRotationMatrix(r);
    j.position.copy(pos);
    j.quaternion.copy(Q).multiply(j.bq);
  };
  const palm = (J, Q, at, pv) => {
    const w = (p) => p.clone().sub(pv).applyQuaternion(Q).add(at);
    for (const n in J)
      if (/wrist|metacarpal/.test(n)) {
        J[n].position.copy(w(J[n].bp));
        J[n].quaternion.copy(Q).multiply(J[n].bq);
      }
    return w;
  };
  // A finger bends in one plane: the middle and end joints curl together, the base joint aims.
  const chord = (l, a, c) => {
    const x = l[0] + l[1] * Math.cos(a) + l[2] * Math.cos(a * (1 + c)),
      y = l[1] * Math.sin(a) + l[2] * Math.sin(a * (1 + c));
    return [Math.hypot(x, y), Math.atan2(y, x)];
  };
  const curlFor = (l, n, c) => {
    let lo = 0.06,
      hi = 1.95;
    for (let i = 0; i < 18; i++) {
      const m = (lo + hi) / 2;
      chord(l, m, c)[0] > n ? (lo = m) : (hi = m);
    }
    return (lo + hi) / 2;
  };
  // The three bone directions from root A to goal t. The end joint takes the share of the curl that brings the tip down on the string;
  // the shares are weighed, not picked, so that a finger never jumps from one shape to another.
  const bend = (A, t, l, N, side) => {
    const u = t.clone().sub(A),
      n = u.length();
    u.normalize();
    // The hinges stay as level with the knuckles as the goal allows, so a finger that reaches to the side leans over and does not swing out.
    const s = side.clone().addScaledVector(u, -side.dot(u)).normalize(),
      b = u.clone().cross(s);
    if (b.dot(N) < 0) b.negate();
    const dir = (g) => u.clone().multiplyScalar(Math.cos(g)).addScaledVector(b, Math.sin(g)),
      bones = (c) => {
        const a = curlFor(l, n, c),
          h = chord(l, a, c)[1];
        return [dir(h), dir(h - a), dir(h - a * (1 + c))];
      };
    let sum = 0,
      share = 0;
    for (const c of [0.25, 0.35, 0.45, 0.55, 0.65]) {
      const w = Math.exp(-(Math.abs(-bones(c)[2].z - 0.86) + 0.25 * Math.abs(c - 0.5)) / 0.06);
      sum += w;
      share += w * c;
    }
    return { d: bones(share / sum), s };
  };
  const setFinger = (J, f, A, d, s, l) => {
    const a = J[f + "-proximal"],
      b = J[f + "-intermediate"],
      c = J[f + "-distal"],
      t = J[f + "-tip"];
    aim(a, a, b, A, d[0], s);
    const B = A.clone().addScaledVector(d[0], l[0]);
    aim(b, b, c, B, d[1], s);
    const C2 = B.clone().addScaledVector(d[1], l[1]);
    aim(c, c, t, C2, d[2], s);
    t.position.copy(C2).addScaledVector(d[2], c.bp.distanceTo(t.bp));
    t.quaternion.copy(c.quaternion);
    return C2.clone().addScaledVector(d[2], l[2]);
  };
  const curl = (J, w, Q, f, angs, pal) => {
    const a = J[f + "-proximal"],
      b = J[f + "-intermediate"],
      c = J[f + "-distal"],
      t = J[f + "-tip"];
    let p = w(a.bp),
      ang = 0;
    const side = AX.clone().applyQuaternion(Q);
    [
      [a, b],
      [b, c],
      [c, t],
    ].forEach(([u, v], i) => {
      ang += (angs[i] * Math.PI) / 180;
      const d0 = v.bp.clone().sub(u.bp),
        l = d0.length();
      d0.normalize();
      const d = d0
        .clone()
        .applyAxisAngle(AX, pal * ang)
        .applyQuaternion(Q);
      aim(u, u, v, p, d, side);
      p = p.clone().addScaledVector(d, l);
      if (i === 2) {
        t.position.copy(p);
        t.quaternion.copy(u.quaternion);
      }
    });
    return p;
  };
  // three-joint thumb: bends toward pole, nail side faces nail
  const thumb = (J, w, Q, T0, pole, nail, base) => {
    const m = J["thumb-metacarpal"],
      a = J["thumb-proximal"],
      b = J["thumb-distal"],
      t = J["thumb-tip"],
      C0 = w(m.bp),
      l = [m.bp.distanceTo(a.bp), a.bp.distanceTo(b.bp), b.bp.distanceTo(t.bp) + PAD],
      u = T0.clone().sub(C0),
      n = Math.min(u.length(), 0.99 * (l[0] + l[1] + l[2]));
    u.normalize();
    const pb = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
    let lo = 0.02,
      hi = 1.5;
    for (let i = 0; i < 18; i++) {
      const x = (lo + hi) / 2;
      chord(l, x, 0.6)[0] > n ? (lo = x) : (hi = x);
    }
    const h = chord(l, lo, 0.6)[1],
      dir = (g) => u.clone().multiplyScalar(Math.cos(g)).addScaledVector(pb, Math.sin(g)),
      d = [dir(h), dir(h - lo), dir(h - lo * 1.6)];
    const F = (d1, up) => {
        const z = up.clone().addScaledVector(d1, -up.dot(d1)).normalize();
        return new T.Matrix4().makeBasis(d1, z, d1.clone().cross(z));
      },
      place = (j, x, y2, pos, dr) => {
        const bd = y2.bp.clone().sub(x.bp).normalize();
        j.position.copy(pos);
        j.quaternion.setFromRotationMatrix(F(dr, nail).multiply(F(bd, back(j)).transpose())).multiply(j.bq);
      };
    const A = C0.clone().addScaledVector(d[0], l[0]),
      B = A.clone().addScaledVector(d[1], l[1]);
    m.position.copy(C0);
    m.quaternion.setFromUnitVectors(a.bp.clone().sub(m.bp).normalize().applyQuaternion(Q), d[0]).multiply(Q).multiply(m.bq);
    place(a, a, b, A, d[1]);
    place(b, b, t, B, d[2]);
    t.position.copy(B).addScaledVector(d[2], b.bp.distanceTo(t.bp));
    t.quaternion.copy(b.quaternion);
  };
  const basis = (X, Y, Z) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(X, Y, Z));
  const turn = (x, y, z, a) => new T.Quaternion().setFromAxisAngle(V(x, y, z), a);
  const way = motion(fingers),
    ON = way.on;
  const LB = basis(V(0, 0, -1), V(0, -1, 0), V(-1, 0, 0)),
    LP = V(-0.031, -0.03, 0.014); // the middle of the knuckles
  const LEN = FINGERS.map((f) => {
    const [a, b, c, t] = ["proximal", "intermediate", "distal", "tip"].map((j) => Lh[`${f}-${j}`].bp);
    return [a.distanceTo(b), b.distanceTo(c), c.distanceTo(t) + PAD];
  });
  const REACH = LEN.map((l) => l[0] + l[1] + l[2]);
  const SPREAD = 0.012, // how far to the side of its knuckle a fingertip goes before the hand comes along
    LIFT = [0.009, 0.0105, 0.012, 0.0145], // how high an idle fingertip floats
    HANG = [0.6, 0.6, 0.62, 0.72]; // how far out of its knuckle it hangs, as a part of its length

  // Where the arm wants the hand for each note: [x, y, z, turn, tilt]. The hand sits over its four frets, leans to a stretched finger, and stays
  // lower and further out for the high strings. The fingers do the rest of the way across the neck.
  const wants = fingers.map((g, i) => {
    const near = fingers.slice(Math.max(0, i - 1), i + 2),
      s = near.reduce((a, n) => a + n.s, 0) / near.length,
      high = 1 - s / 5;
    let x = 0;
    for (let k = 0; k < 4; k++) x += (pressAt(g.p + k) - rootOf(k, turned(-0.15, 0.7)).x) / 4;
    if (g.k) {
      const over = pressAt(g.f) - (x + rootOf(g.k - 1, turned(-0.15, 0.7)).x);
      x += (g.f < g.p || g.f > g.p + 3 ? 0.65 : 0.35) * over;
    }
    return [x, -0.041 - 0.018 * high, 0.013 + 0.007 * high, -0.15 + (g.k === 4 ? -0.05 : g.k === 1 ? 0.04 : 0), 0.64 + 0.12 * high];
  });
  function turned(yaw, tilt) {
    return turn(0, 0, 1, yaw).multiply(turn(1, 0, 0, tilt)).multiply(LB);
  }
  function rootOf(k, Q) {
    return Lh[`${FINGERS[k]}-proximal`].bp.clone().sub(LP).applyQuaternion(Q);
  }
  // A list of numbers per note, as one smooth move. Each change starts before its note and ends just after it; changes that come fast run into each other.
  const glide = (list, t, rate) => {
    const i = clamp(upper(ON, t) - 1, 0, ON.length - 1);
    let first = i;
    while (first > 0 && t - ON[first] < 0.2 * rate) first--;
    const out = [...list[first]];
    for (let j = first + 1; j < ON.length && ON[j] - t < 0.6 * rate; j++) {
      const w = clamp(ON[j] - ON[j - 1], 0.36 * rate, 0.7 * rate),
        // A leap can't start while the last note still holds the hand.
        leap = Math.abs(fingers[j].p - fingers[j - 1].p) > 1,
        a = Math.max(ON[j] - 0.78 * w, leap ? Math.min(fingers[j - 1].hold, ON[j] - 0.05 * rate) : 0),
        b = ON[j] + Math.min(0.22 * w, 0.4 * (ON[j] - a)),
        u = ease((t - a) / (b - a));
      for (let n = 0; n < out.length; n++) out[n] += (list[j][n] - list[j - 1][n]) * u;
    }
    return out;
  };

  /** The fretting hand. Sets every joint of Lh and gives the fingertips, the wrist, the knuckles and the middle of the hand's four frets. */
  function fret(t, rate, life = 0) {
    const { p, o } = way.tips(t, rate),
      [x, y, z, yaw, tilt] = glide(wants, t, rate),
      breath = life ? 1 : 0;
    const Q = turned(yaw + 0.014 * breath * Math.sin(life * 1.3), tilt + 0.01 * breath * Math.sin(life * 0.9 + 1)),
      N = V(-1, 0, 0).applyQuaternion(Q),
      side = V(0, 0, 1).applyQuaternion(Q),
      roots = FINGERS.map((_, k) => rootOf(k, Q)),
      at = V(x, y + 0.0009 * breath * Math.sin(life * 1.7), z);
    // A pressed finger holds its place on the string, so the hand follows where the finger can't reach.
    for (let it = 0; it < 12; it++) {
      const pull = V(0, 0, 0);
      o.forEach(([X, Y, , , , pin], k) => {
        const D = V(X, Y, 0.0068).sub(at).sub(roots[k]),
          n = D.length(),
          free = 0.08 * (1 - pin), // a finger that is still on its way, or leaving, pulls only when it is far off
          out = Math.max(0, n - 0.95 * REACH[k] - free) - Math.max(0, 0.42 * REACH[k] - free - n),
          wide = Math.max(0, Math.abs(D.x) - SPREAD - free);
        pull.addScaledVector(D, out / n);
        pull.x += Math.sign(D.x) * wide;
      });
      at.addScaledVector(pull, 0.55);
    }
    const w = palm(Lh, Q, at, LP);
    const tips = o.map(([X, Y, down, sounding, idle], k) => {
      const A = w(Lh[`${FINGERS[k]}-proximal`].bp),
        busy = Math.max(k ? o[k - 1][2] : 0, k < 3 ? o[k + 1][2] : 0),
        up = 1 - down;
      // An idle finger hangs from its own knuckle, half curled, and dips with a busy neighbour.
      const rest = V(0.55 * A.x + 0.45 * pressAt(p + k), A.y + (HANG[k] - 0.05 * busy) * REACH[k], 0),
        goal = V(X + idle * (rest.x - pressAt(p + k)), Y * (1 - idle) + rest.y * idle, 0);
      // `Y` already mixes in the hand's own string for the idle share; take that out again.
      goal.y = Y - idle * way.over(t, rate, k) + idle * rest.y;
      const reach = SPREAD + 0.03 * down;
      goal.x = A.x + clamp(goal.x - A.x, -reach, reach);
      goal.y -= 0.0008;
      goal.z = 0.0068 + up * (LIFT[k] - 0.003 * busy + 0.0012 * breath * Math.sin(life * 1.9 + k * 1.7));
      const r = bend(A, goal, LEN[k], N, side);
      return { at: setFinger(Lh, FINGERS[k], A, r.d, r.s, LEN[k]), goal, down, sounding, bones: r.d, root: A };
    });
    // The pad of the thumb rests on the back of the neck, opposite the first two fingers.
    const thumbAt = V(at.x + 0.014, clamp(at.y + 0.036, -0.0215, -0.008), -0.0305),
      nail = V(0.45, -0.25, -1);
    thumbAt.z += 0.0075 * clamp((-0.012 - thumbAt.y) / 0.0095, 0, 1);
    thumb(Lh, w, Q, thumbAt, nail, nail);
    return { tips, Q, N, side, wrist: w(Lh.wrist.bp), knuckles: at, center: (pressAt(p) + pressAt(p + 3)) / 2 };
  }

  // The picking hand: the forearm rests on the edge of the body, the wrist goes part of the way across the strings, and the hand swings from it for the rest.
  const strings = fingers.map((g) => [stringAt(g.s, 0.15)]);
  const f0 = V(Math.cos(-0.42), Math.sin(-0.42), -0.3).normalize(),
    z0 = V(0, 0, 1).addScaledVector(f0, -f0.z).normalize(),
    RB = turn(f0.x, f0.y, f0.z, 0.8).multiply(basis(z0, f0.clone().negate(), z0.clone().cross(f0.clone().negate())));
  const wristHome = V(0.026, 0.006, 0.076);
  function pick(t, rate, life = 0) {
    const [py, near] = way.pick(t, rate),
      [slow] = glide(strings, t, rate),
      goal = V(0.15, py, 0.0002 + (1 - near) * 0.006),
      flick = clamp((py - slow) / 0.012, -1, 1),
      wrist = wristHome.clone();
    wrist.y += 0.5 * slow + (life ? 0.0008 * Math.sin(life * 1.1) : 0);
    let swing = 0,
      out;
    for (let it = 0; it < 6; it++) {
      const Q = turn(0, 0, 1, swing).multiply(turn(f0.x, f0.y, f0.z, 0.07 * flick)).multiply(RB),
        f = f0.clone().applyQuaternion(turn(0, 0, 1, swing)),
        w = palm(Rh, Q, wrist, Rh.wrist.bp),
        bow = 3 * flick;
      const ti = curl(Rh, w, Q, "index", [34 + bow, 66 - bow, 34], -1);
      curl(Rh, w, Q, "middle", [42 + 0.8 * bow, 54, 34], -1);
      curl(Rh, w, Q, "ring", [46 + 0.6 * bow, 46, 28], -1);
      curl(Rh, w, Q, "pinky", [44 + 0.5 * bow, 38, 24], -1);
      const id = Rh["index-distal"].position.clone().lerp(ti, 0.35),
        tn = V(0, 0, -1).applyQuaternion(Q),
        tt = id.clone().addScaledVector(tn, 0.0132).addScaledVector(f, 0.004);
      thumb(Rh, w, Q, tt, tn, tn);
      const dir = V(0.12, -0.3 + 0.12 * flick, -1).normalize(),
        tip = id.clone().lerp(tt, 0.5).addScaledVector(dir, 0.021),
        miss = goal.clone().sub(tip);
      // The forearm turns less than the hand: the wrist bends.
      out = { tip, dir, Q, wrist: w(Rh.wrist.bp), arm: f0.clone().negate().applyQuaternion(turn(0, 0, 1, 0.3 * swing)), swing };
      if (miss.length() < 0.00005) break;
      // The swing brings the tip across the strings; the rest of the way is the whole arm.
      const dy = clamp(miss.y / (tip.x - wrist.x), -0.35 - swing, 0.35 - swing);
      swing += dy;
      wrist.x += miss.x + (tip.y - wrist.y) * dy;
      wrist.z += miss.z;
    }
    return out;
  }
  return { on: ON, way, fret, pick };
}
