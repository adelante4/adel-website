// The guitar and the two hands in 3D: a carved archtop, built from curves in code, and two hand models that follow the fingering. Needs WebGL.
// Lengths are in metres from the bridge. It draws one picture when asked; soloview.js decides when.
import * as T from "../vendor/three/three.module.min.js?v=20261225e";
import { SCALE, TOP_FRET, clamp, ease, upper, fretAt, pressAt, gapAt, stringAt, motion } from "./hands.js?v=20261225e";

/** `models` is hands.json. Gives { set, size, draw, forget }. */
export function createGuitarView(canvas, models) {
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const R = new T.WebGLRenderer({ canvas, antialias: true });
  R.shadowMap.enabled = true;
  R.shadowMap.type = T.PCFSoftShadowMap;
  R.toneMapping = T.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.05;
  const scene = new T.Scene();
  scene.background = new T.Color("#232321");
  const camera = new T.PerspectiveCamera(32, 1, 0.02, 5);
  const M = (c, r = 0.5, m = 0, x = {}) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
  {
    const s = new T.Scene();
    s.background = new T.Color("#4b4438");
    const lamp = (x, y, z, w, h, c, k) => {
      const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: 2 }));
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
    lamp(-2, 3, 3, 2.5, 2, "#fff2e0", 5);
    lamp(3, 2, 2, 1, 3, "#cfeef0", 3);
    lamp(0, -3, 2, 4, 2, "#c08a5a", 0.8);
    lamp(0.2, 0.5, 4.2, 5, 2.6, "#ffe9c8", 0.5);
    lamp(-0.6, 3.2, 1.2, 3.4, 0.5, "#ffffff", 2.7);
    lamp(1.8, 0.6, 3.4, 0.35, 2.6, "#fff4e6", 3);
    lamp(-3.2, -0.4, 1.6, 0.5, 2.4, "#bfe6ea", 3);
    const g = new T.PMREMGenerator(R);
    scene.environment = g.fromScene(s, 0.03).texture;
  }
  const key = new T.DirectionalLight("#fff0dc", 2.4);
  key.position.set(-0.1, 0.75, 0.8);
  key.target.position.set(0.32, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -0.5, right: 0.5, top: 0.35, bottom: -0.35, near: 0.2, far: 2 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.0012;
  key.shadow.radius = 5;
  const fill = new T.DirectionalLight("#dff3f0", 0.75);
  fill.position.set(0.9, -0.1, 1);
  fill.target.position.set(0.32, 0, 0);
  scene.add(key, key.target, fill, fill.target);
  const add = (g, m, cast = 1) => {
    const o = new T.Mesh(g, m);
    o.castShadow = !!cast;
    o.receiveShadow = true;
    scene.add(o);
    return o;
  };
  // ---------- the guitar: a carved archtop, built from curves (no brand, own headstock)
  const k = SCALE / 1250,
    B = [
      [-255, 0],
      [-228, -140],
      [-115, -222],
      [40, -214],
      [165, -164],
      [268, -152],
      [385, -185],
      [485, -150],
      [520, -60],
      [502, 54],
      [462, 80],
      [430, 122],
      [404, 172],
      [345, 190],
      [255, 160],
      [162, 170],
      [40, 226],
      [-112, 236],
      [-228, 150],
    ];
  const crv = new T.CatmullRomCurve3(
      B.map((p) => V(p[0] * k, -p[1] * k * (p[0] > 480 ? 1.15 : 1.46), 0)),
      true,
      "centripetal",
    ),
    NP = 220,
    rim = crv.getPoints(NP).slice(0, NP);
  const EDGE = -0.034,
    RISE = 0.0165,
    near = (x, y) => {
      let m = 9;
      for (const r of rim) {
        const d = (r.x - x) ** 2 + (r.y - y) ** 2;
        if (d < m) m = d;
      }
      return Math.sqrt(m);
    };
  const arch = (d) => RISE * (1 - Math.pow(1 - Math.min(1, d / 0.112), 2.3)) - 0.0016 * Math.exp(-(((d - 0.012) / 0.008) ** 2)),
    topZ = (x, y) => EDGE + arch(near(x, y));
  const sheet = (w, h, f) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      f(c.getContext("2d"), w, h);
      const t = new T.CanvasTexture(c);
      t.anisotropy = 8;
      return t;
    },
    srgb = (t) => ((t.colorSpace = T.SRGBColorSpace), t);
  // spruce-and-maple grain with the f-holes cut out through the alpha channel; the sheet covers x -.15...35, y -.19...19
  const SX = 0.5,
    SY = 0.38,
    PX = 2048 / SX,
    ux = (x) => (x + 0.15) * PX,
    uy = (y) => (0.19 - y) * PX;
  const grain = srgb(
    sheet(2048, 1556, (x, w, h) => {
      x.fillStyle = "#fff";
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const y = Math.random() * h;
        x.strokeStyle = `rgba(${Math.random() < 0.5 ? "70,30,10" : "255,240,210"},${0.03 + Math.random() * 0.06})`;
        x.lineWidth = 0.6 + Math.random() * 1.8;
        x.beginPath();
        x.moveTo(0, y);
        x.bezierCurveTo(w * 0.3, y + 6 * Math.random() - 3, w * 0.7, y + 6 * Math.random() - 3, w, y);
        x.stroke();
      }
      x.globalCompositeOperation = "destination-out";
      x.lineCap = "round";
      for (const s of [-1, 1]) {
        const P = (a, b) => [ux(a), uy(s * b * 1.42)];
        // stem: swelling stroke along an S
        const c = new T.CubicBezierCurve(
          new T.Vector2(...P(-0.036, 0.071)),
          new T.Vector2(...P(-0.004, 0.083)),
          new T.Vector2(...P(0.026, 0.05)),
          new T.Vector2(...P(0.06, 0.062)),
        );
        for (let i = 0; i <= 160; i++) {
          const t = i / 160,
            p = c.getPoint(t);
          x.beginPath();
          x.arc(p.x, p.y, (0.0016 + 0.0024 * Math.sin(Math.PI * t)) * PX, 0, 7);
          x.fill();
        }
        const hook = (a, b, cx, cy, r) => {
          for (let i = 0; i <= 60; i++) {
            const t = i / 60,
              p = new T.QuadraticBezierCurve(new T.Vector2(...P(...a)), new T.Vector2(...P(...b)), new T.Vector2(...P(cx, cy))).getPoint(t);
            x.beginPath();
            x.arc(p.x, p.y, (0.0016 + 0.0006 * t) * PX, 0, 7);
            x.fill();
          }
          x.beginPath();
          x.arc(...P(cx, cy), r * PX, 0, 7);
          x.fill();
        };
        hook([-0.036, 0.071], [-0.049, 0.066], -0.045, 0.0575, 0.0046);
        hook([0.06, 0.062], [0.073, 0.067], 0.069, 0.0745, 0.0039);
        const n = c.getPoint(0.5);
        x.beginPath();
        x.moveTo(n.x - 0.0012 * PX, n.y - 0.0068 * PX);
        x.lineTo(n.x + 0.0012 * PX, n.y - 0.0068 * PX);
        x.lineTo(n.x + 0.0006 * PX, n.y + 0.0068 * PX);
        x.lineTo(n.x - 0.0006 * PX, n.y + 0.0068 * PX);
        x.fill();
      }
    }),
  );
  const mesh = (dz, flat, RG = 26) => {
    const P = [],
      U = [],
      C = [],
      I = [],
      stops = [
        [0, "#150504"],
        [0.1, "#2a0a05"],
        [0.28, "#6e1d08"],
        [0.5, "#b9500f"],
        [0.74, "#e08a22"],
        [1, "#f3b04a"],
      ].map((s) => [s[0], new T.Color(s[1])]);
    rim.forEach((p) => {
      const cx = clamp(p.x, -0.07, 0.165);
      for (let r = 0; r <= RG; r++) {
        const s = Math.pow(r / RG, 1.25),
          x = p.x + (cx - p.x) * s,
          y = p.y * (1 - s),
          d = near(x, y);
        P.push(x, y, EDGE + (flat ? 0 : arch(d)) + dz);
        U.push((x + 0.15) / SX, (y + 0.19) / SY);
        const t = clamp(d / 0.135, 0, 1);
        let i = 0;
        while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
        const c = stops[i][1].clone().lerp(stops[i + 1][1], ease((t - stops[i][0]) / (stops[i + 1][0] - stops[i][0])));
        C.push(c.r, c.g, c.b);
      }
    });
    const n = RG + 1;
    for (let i = 0; i < NP; i++)
      for (let r = 0; r < RG; r++) {
        const a = i * n + r,
          b = ((i + 1) % NP) * n + r;
        I.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(P, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(U, 2));
    g.setAttribute("color", new T.Float32BufferAttribute(C, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    if (g.attributes.normal.getZ(n * 10 + 1) < 0) {
      for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
      g.setIndex(I);
      g.computeVertexNormals();
    }
    return g;
  };
  // flame figure tilts the wood's shading under a smooth lacquer, so it shimmers when the view turns
  const flame = (m, ax, scale, amt) => {
    m.onBeforeCompile = (h) => {
      h.vertexShader = h.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vW;varying vec3 vT;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvW=position;vT=normalMatrix*vec3(" + ax + ");");
      h.fragmentShader = h.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
varying vec3 vW;varying vec3 vT;float fig(){vec3 w=vW;float a=dot(w,vec3(${ax})),b=abs(w.y)+abs(w.z)*.7;a+=b*.16+.003*sin(a*61.+b*40.)+.0016*sin(a*143.+1.);return sin(a*${scale})*(.55+.45*sin(a*37.+b*21.));}`,
        )
        .replace("#include <color_fragment>", "#include <color_fragment>\nfloat fg=fig();diffuseColor.rgb*=1.+.16*fg;")
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\nnormal=normalize(normal+normalize(vT)*fg*${amt});`);
    };
    return m;
  };
  const lacq = (x) => new T.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07, ...x });
  // the figure of the top is baked into a normal map: it tilts the wood under a smooth lacquer
  const fig = sheet(1024, 778, (x, w, h) => {
    const hs = (a, b) => {
        const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5;
        return v - Math.floor(v);
      },
      nn = (a, b) => {
        const i = Math.floor(a),
          j = Math.floor(b);
        a -= i;
        b -= j;
        a = a * a * (3 - 2 * a);
        b = b * b * (3 - 2 * b);
        const p = hs(i, j),
          q = hs(i + 1, j),
          r = hs(i, j + 1),
          t = hs(i + 1, j + 1);
        return p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b;
      },
      d = x.createImageData(w, h);
    for (let v = 0, o = 0; v < h; v++)
      for (let u = 0; u < w; u++, o += 4) {
        let a = (u / w) * SX - 0.15;
        const b = Math.abs(0.19 - (v / h) * SY);
        a += b * 0.16 + 0.01 * nn(a * 22 + 9, b * 30) + 0.004 * nn(a * 70 + 9, b * 90);
        const f = (Math.sin(a * 520) * 0.7 + 0.3 * Math.sin(a * 884 + 2)) * (0.35 + 0.9 * nn(a * 34 + 9, b * 26 + 7));
        d.data[o] = 128 + f * 100;
        d.data[o + 1] = 128;
        d.data[o + 2] = 255;
        d.data[o + 3] = 255;
      }
    x.putImageData(d, 0, 0);
  });
  add(mesh(0), lacq({ map: grain, vertexColors: true, alphaTest: 0.5, normalMap: fig, normalScale: new T.Vector2(0.26, 0.26) }));
  add(mesh(-0.0022, 0, 9), new T.MeshStandardMaterial({ map: grain, color: "#b98a55", alphaTest: 0.5, roughness: 0.9 }), 0);
  add(mesh(-0.016, 1, 2), new T.MeshBasicMaterial({ color: "#080403" }), 0);
  // ribs and back
  {
    const P = [],
      I = [],
      zs = [0, -0.012, -0.028, -0.044, -0.054, -0.0575],
      ins = [0, 0, 0, 0, 0.0006, 0.004];
    rim.forEach((p, i) => {
      const a = rim[(i + NP - 1) % NP],
        b = rim[(i + 1) % NP],
        n = V(b.y - a.y, a.x - b.x, 0).normalize();
      if (n.dot(V(p.x - clamp(p.x, -0.07, 0.165), p.y, 0)) < 0) n.negate();
      zs.forEach((z, j) => P.push(p.x - n.x * ins[j], p.y - n.y * ins[j], EDGE + z));
    });
    const n = zs.length;
    for (let i = 0; i < NP; i++)
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j,
          b = ((i + 1) % NP) * n + j;
        I.push(a, a + 1, b, b, a + 1, b + 1);
      }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    add(g, flame(lacq({ color: "#6a1f0b", side: 2 }), "1.,0.,0.", "430.", ".16"));
    const bk = add(mesh(-0.0575, 1, 3), lacq({ color: "#4a1408", side: 2 }));
    bk.material.vertexColors = false;
  }
  // binding: cream edge with black and cream lines inside it
  const cream = new T.MeshPhysicalMaterial({ color: "#ecdcb4", roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    line = (ins, dz, r, m) => {
      const pts = rim.map((p, i) => {
        const a = rim[(i + NP - 2) % NP],
          b = rim[(i + 2) % NP],
          n = V(b.y - a.y, a.x - b.x, 0).normalize();
        if (n.dot(V(p.x - clamp(p.x, -0.07, 0.165), p.y, 0)) < 0) n.negate();
        const x = p.x - n.x * ins,
          y = p.y - n.y * ins;
        return V(x, y, (ins > 0 ? topZ(x, y) : EDGE) + dz);
      });
      return add(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 300, r, 6, true), m);
    };
  line(-0.0002, -0.0013, 0.0019, cream);
  line(-0.0002, -0.0555, 0.0017, cream);
  line(0.0026, -0.0001, 0.00042, M("#0b0706", 0.5));
  line(0.0036, -0.0001, 0.00036, cream);
  line(0.0045, -0.0001, 0.00036, M("#0b0706", 0.5));
  const box = (w, h, d, X, Y, Z, m) => {
      const o = add(new T.BoxGeometry(w, h, d), m);
      o.position.set(X, Y, Z);
      return o;
    },
    cyl = (r, h, X, Y, Z, m, r2 = r, n = 28) => {
      const o = add(new T.CylinderGeometry(r, r2, h, n), m);
      o.rotation.x = Math.PI / 2;
      o.position.set(X, Y, Z);
      return o;
    };
  const rrect = (w, h, r) => {
      const s = new T.Shape(),
        a = w / 2,
        b = h / 2;
      s.moveTo(-a + r, -b);
      s.lineTo(a - r, -b);
      s.absarc(a - r, -b + r, r, -Math.PI / 2, 0);
      s.lineTo(a, b - r);
      s.absarc(a - r, b - r, r, 0, Math.PI / 2);
      s.lineTo(-a + r, b);
      s.absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
      s.lineTo(-a, -b + r);
      s.absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
      return s;
    },
    slab = (s, d, bv, m, X, Y, Z) => {
      const o = add(new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: bv > 0, bevelSize: bv, bevelThickness: bv, bevelSegments: 4, curveSegments: 10 }), m);
      o.position.set(X, Y, Z);
      return o;
    };
  const gold = M("#d8ab52", 0.22, 1),
    goldS = M("#c99a45", 0.38, 1),
    nick = M("#e2dfd6", 0.2, 1),
    blk = lacq({ color: "#0d0a09", roughness: 0.35 }),
    ebony = M("#17100d", 0.5),
    steel = M("#8f8a82", 0.35, 1);
  // pickups: gold covers in black rings, with slotted pole screws
  for (const [X, H] of [
    [0.047, 0.0125],
    [0.222, 0.0105],
  ]) {
    const z = -0.0045,
      sl = rrect(0.0445, 0.09, 0.005),
      b = topZ(X, 0) - 0.004;
    slab(sl, z - 0.0062 - b, 0.0008, blk, X, 0, b);
    slab(rrect(0.0345, 0.0685, 0.0028), 0.0045, 0.0012, gold, X, 0, z - 0.0062);
    for (let s = 0; s < 6; s++) {
      const Y = stringAt(s, X) * 0.98;
      cyl(0.0024, 0.0009, X + 0.0085, Y, z + 0.0002, goldS);
      const q = box(0.0036, 0.0006, 0.0004, X + 0.0085, Y, z + 0.0007, M("#3a2a10", 0.7));
      q.rotation.z = s * 1.1 + 0.4;
    }
    for (const a of [-1, 1])
      for (const c of [-1, 1]) {
        cyl(0.0017, 0.001, X + a * 0.0185, c * 0.0405, z - 0.0052, gold);
      }
  }
  // bridge: carved ebony foot, thumbwheels, metal saddles
  {
    const s = new T.Shape();
    s.moveTo(-0.0075, -0.066);
    s.quadraticCurveTo(-0.0095, -0.03, -0.0085, 0);
    s.quadraticCurveTo(-0.0095, 0.03, -0.0075, 0.066);
    s.quadraticCurveTo(0, 0.073, 0.0075, 0.066);
    s.quadraticCurveTo(0.0095, 0.03, 0.0085, 0);
    s.quadraticCurveTo(0.0095, -0.03, 0.0075, -0.066);
    s.quadraticCurveTo(0, -0.073, -0.0075, -0.066);
    slab(s, 0.0062, 0.0012, ebony, 0, 0, topZ(0, 0) - 0.0012);
    for (const Y of [-0.037, 0.037]) {
      cyl(0.0021, 0.013, 0, Y, -0.0085, gold);
      cyl(0.0068, 0.0021, 0, Y, -0.0088, gold, 0.0068, 36);
    }
    slab(rrect(0.0105, 0.086, 0.0045), 0.0042, 0.0009, gold, 0, 0, -0.0068);
    for (let s = 0; s < 6; s++) {
      const Y = stringAt(s, 0),
        o = add(new T.CylinderGeometry(0.0028, 0.0028, 0.0062, 3), nick);
      o.rotation.set(0, 0, Math.PI / 2);
      o.rotation.order = "ZXY";
      o.position.set(((s % 3) - 1) * 0.0008, Y, -0.0012);
      o.scale.set(0.9, 1, 0.9);
      o.rotation.set(Math.PI / 2, Math.PI / 2, 0);
      cyl(0.0011, 0.0008, -0.0048, Y, -0.0017, goldS);
    }
  }
  // trapeze tailpiece
  {
    const Z = -0.0115;
    const bar = new T.Shape();
    bar.moveTo(-0.006, -0.036);
    bar.lineTo(0.006, -0.041);
    bar.quadraticCurveTo(0.009, 0, 0.006, 0.041);
    bar.lineTo(-0.006, 0.036);
    bar.quadraticCurveTo(-0.003, 0, -0.006, -0.036);
    slab(bar, 0.004, 0.0011, gold, -0.082, 0, Z - 0.002);
    const rod2 = (a, b, r, m) => {
      const o = add(new T.CylinderGeometry(r, r, a.distanceTo(b), 14), m);
      o.position.copy(a).add(b).multiplyScalar(0.5);
      o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    };
    for (const s of [-1, 1]) {
      rod2(V(-0.086, s * 0.032, Z), V(-0.1335, s * 0.011, EDGE + 0.002), 0.0016, gold);
      rod2(V(-0.086, s * 0.011, Z), V(-0.1335, s * 0.005, EDGE + 0.002), 0.0016, gold);
    }
    const h = box(0.004, 0.032, 0.026, -0.1345, 0, EDGE - 0.012, gold);
    cyl(0.004, 0.004, -0.139, 0, EDGE - 0.02, gold).rotation.set(0, 0, Math.PI / 2);
    for (let s = 0; s < 6; s++) cyl(0.0021, 0.0012, -0.0815, stringAt(s, 0) * 0.86, Z + 0.0036, goldS);
  }
  // floating pickguard on the treble side
  {
    const s = new T.Shape();
    s.moveTo(0.018, -0.0485);
    s.lineTo(0.198, -0.0485);
    s.quadraticCurveTo(0.209, -0.053, 0.203, -0.066);
    s.bezierCurveTo(0.18, -0.094, 0.135, -0.088, 0.09, -0.094);
    s.bezierCurveTo(0.055, -0.099, 0.02, -0.096, 0.013, -0.078);
    s.quadraticCurveTo(0.01, -0.052, 0.018, -0.0485);
    const z = -0.0162;
    slab(s, 0.0006, 0.0004, cream, 0, 0, z - 0.001);
    const g = slab(s, 0.001, 0.0003, lacq({ color: "#0e0b0a", roughness: 0.3 }), 0, 0, z);
    g.scale.set(0.985, 0.965, 1);
    g.position.set(0.0016, -0.0025, z);
    cyl(0.0022, 0.0012, 0.03, -0.082, z + 0.0016, gold);
    cyl(0.0022, 0.0012, 0.186, -0.0585, z + 0.0016, gold);
  }
  // top-hat knobs with a dial skirt, and the selector switch
  {
    const amber = new T.MeshPhysicalMaterial({ color: "#b5651a", roughness: 0.18, clearcoat: 1, emissive: "#3a1500", emissiveIntensity: 0.5 });
    for (const [x, y] of [
      [-0.028, -0.128],
      [-0.066, -0.119],
      [-0.052, -0.152],
      [-0.09, -0.137],
    ]) {
      const z = topZ(x, y);
      cyl(0.0104, 0.0032, x, y, z + 0.0018, amber, 0.0112, 40);
      cyl(0.0072, 0.0085, x, y, z + 0.0068, amber, 0.0086, 40);
      cyl(0.0062, 0.0004, x, y, z + 0.0112, gold);
      const p = box(0.0055, 0.0008, 0.0003, x + 0.0085 * 0.75, y, z + 0.0036, cream);
      p.rotation.z = 0.4;
    }
    const x = 0.192,
      y = 0.098,
      z = topZ(x, y);
    cyl(0.0062, 0.0016, x, y, z + 0.0008, gold);
    cyl(0.0036, 0.004, x, y, z + 0.003, gold);
    const l = cyl(0.0011, 0.011, x - 0.001, y, z + 0.009, gold);
    l.rotation.y = 0.25;
    const t = add(new T.SphereGeometry(0.0029, 18, 14), cream);
    t.scale.set(1, 1, 1.5);
    t.position.set(x + 0.0015, y, z + 0.016);
  }
  // ---- neck
  const hw = (X) => 2.5 * gapAt(X) + 0.0045,
    F0 = 0.243,
    dbl = (m) => ((m.side = 2), m);
  const loft = (xs, sec, m, uv) => {
    const P = [],
      I = [],
      U = [];
    let n;
    xs.forEach((X) => {
      const s = sec(X);
      n = s.length;
      s.forEach((p, j) => {
        P.push(X, p[0], p[1]);
        U.push(X * uv || 0, j / (n - 1));
      });
    });
    for (let a = 0; a < xs.length - 1; a++)
      for (let b = 0; b < n; b++) {
        const c = (b + 1) % n,
          i = a * n;
        I.push(i + b, i + n + b, i + c, i + c, i + n + b, i + n + c);
      }
    for (const [a, f] of [
      [0, 0],
      [xs.length - 1, 1],
    ]) {
      const s = a * n;
      for (let b = 1; b < n - 1; b++) f ? I.push(s, s + b, s + b + 1) : I.push(s, s + b + 1, s + b);
    }
    let g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(P, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    g = m.smooth ? g : g.toNonIndexed();
    g.computeVertexNormals();
    return add(g, m);
  };
  const xs = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n),
    crown = (y, h) => -0.003 - 0.0011 * (y / h) ** 2; // slight radius across the board
  const wood = srgb(
    sheet(2048, 256, (x, w, h) => {
      x.fillStyle = "#38221a";
      x.fillRect(0, 0, w, h);
      for (let i = 0; i < 1500; i++) {
        const y = Math.random() * h,
          a = Math.random() * w,
          l = 60 + Math.random() * 420,
          c = Math.random();
        x.strokeStyle =
          c < 0.55
            ? `rgba(14,6,4,${0.12 + Math.random() * 0.35})`
            : c < 0.85
              ? `rgba(110,62,38,${0.06 + Math.random() * 0.16})`
              : `rgba(150,88,52,${0.04 + Math.random() * 0.1})`;
        x.lineWidth = 0.5 + Math.random() * 1.3;
        x.beginPath();
        x.moveTo(a, y);
        x.quadraticCurveTo(a + l / 2, y + 3 * Math.random() - 1.5, a + l, y + 4 * Math.random() - 2);
        x.stroke();
      }
    }),
  );
  wood.wrapS = wood.wrapT = T.RepeatWrapping;
  {
    const n = 12,
      g = new T.BufferGeometry(),
      P = [],
      U = [],
      I = [],
      X = xs(F0, SCALE, 30);
    X.forEach((x) => {
      const h = hw(x) - 0.0013;
      for (let j = 0; j <= n; j++) {
        const y = -h + (2 * h * j) / n;
        P.push(x, y, crown(y, h));
        U.push(x * 2.3, j / n);
      }
    });
    for (let a = 0; a < 30; a++)
      for (let b = 0; b < n; b++) {
        const i = a * (n + 1) + b;
        I.push(i, i + n + 1, i + 1, i + 1, i + n + 1, i + n + 2);
      }
    g.setAttribute("position", new T.Float32BufferAttribute(P, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    add(g, new T.MeshPhysicalMaterial({ map: wood, roughness: 0.5, sheen: 0.2, side: 2 }));
  }
  for (const s of [-1, 1])
    loft(
      [F0, SCALE],
      (X) => {
        const h = hw(X);
        return [
          [s * h, -0.0043],
          [s * h, -0.0095],
          [s * (h - 0.0014), -0.0095],
          [s * (h - 0.0014), -0.004],
        ];
      },
      dbl(cream.clone()),
    );
  {
    const e = box(0.0014, 2 * hw(F0) - 0.0004, 0.0056, F0 - 0.0006, 0, -0.0069, cream);
    loft(
      [F0, SCALE],
      (X) => [
        [hw(X) - 0.0014, -0.0045],
        [hw(X) - 0.0014, -0.0095],
        [-hw(X) + 0.0014, -0.0095],
        [-hw(X) + 0.0014, -0.0045],
      ],
      dbl(M("#1b0f0b", 0.7)),
    );
  }
  {
    const mp = flame(lacq({ color: "#a4531f", side: 2 }), "1.,0.,0.", "480.", ".15");
    mp.smooth = 1;
    const n = 22;
    loft(
      [...xs(0.262, 0.6, 14), 0.625, 0.64, SCALE],
      (X) => {
        const s = [],
          v = Math.max(0, (X - 0.61) / 0.04);
        for (let i = 0; i <= n; i++) {
          const a = (Math.PI * i) / n,
            c = Math.cos(a);
          s.push([
            Math.sign(c) * Math.pow(Math.abs(c), 0.86) * (hw(X) - 0.0002),
            -0.0093 - Math.pow(Math.sin(a), 0.92) * (0.0165 - (0.0035 * (X - 0.26)) / 0.39 - 0.001 * v),
          ]);
        }
        return s;
      },
      mp,
    );
    // heel, running into the body
    loft(
      xs(0.236, 0.292, 8),
      (X) => {
        const u = ease((0.292 - X) / 0.05),
          s = [];
        for (let i = 0; i <= n; i++) {
          const a = (Math.PI * i) / n,
            c = Math.cos(a);
          s.push([c * (hw(X) - 0.001) * (1 - 0.1 * u), -0.0093 - Math.sin(a) * (0.016 + 0.046 * u)]);
        }
        return s;
      },
      mp,
    );
  }
  // frets: domed wire
  for (let f = 1; f <= 19; f++) {
    const X = fretAt(f);
    if (X < F0 + 0.002) break;
    const h = hw(X) - 0.0003,
      c = new T.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((q) => V(0, q * h, crown(q * h, h) + 0.0001))),
      o = add(new T.TubeGeometry(c, 8, 0.00118, 8, false), nick);
    o.scale.z = 1.05;
    o.position.set(X, 0, 0);
    for (const q of [-1, 1]) {
      const e = add(new T.SphereGeometry(0.00118, 8, 6), nick, 0);
      e.position.set(X, q * h, crown(h, h) + 0.0001);
    }
  }
  // pearl blocks
  const pearl = srgb(
      sheet(256, 256, (x, w, h) => {
        x.fillStyle = "#a9b3ab";
        x.fillRect(0, 0, w, h);
        const C = ["120,158,160", "214,184,170", "158,146,184", "232,228,206", "104,140,130"];
        for (let i = 0; i < 240; i++) {
          x.fillStyle = `rgba(${C[i % 5]},${0.14 + Math.random() * 0.34})`;
          x.save();
          x.translate(Math.random() * w, Math.random() * h);
          x.rotate(Math.random() * 0.9 - 0.2);
          x.beginPath();
          x.ellipse(0, 0, 14 + Math.random() * 50, 2 + Math.random() * 9, 0, 0, 7);
          x.fill();
          x.restore();
        }
      }),
    ),
    pearlM = new T.MeshPhysicalMaterial({ map: pearl, roughness: 0.22, clearcoat: 0.8, iridescence: 0.45, iridescenceIOR: 1.6, iridescenceThicknessRange: [150, 450] });
  const plate = (w, h, X, seed) => {
    const g = new T.PlaneGeometry(w, h, 1, 8),
      p = g.attributes.position,
      H = hw(X);
    for (let i = 0; i < p.count; i++) p.setZ(i, crown(p.getY(i), H) + 0.00012);
    const u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, ((u.getX(i) * w * 28 + seed * 0.37) % 1.0001) + 0, u.getY(i) * h * 28 * 0.8);
    g.computeVertexNormals();
    const o = add(g, pearlM, 0);
    o.position.x = X;
    return o;
  };
  pearl.wrapS = pearl.wrapT = T.RepeatWrapping;
  for (const f of [3, 5, 7, 9, 12, 15, 17]) {
    const X = (fretAt(f) + fretAt(f - 1)) / 2,
      w = (fretAt(f - 1) - fretAt(f)) * 0.56;
    if (X < F0 + 0.01) continue;
    plate(w, hw(X) * (f === 12 ? 1.5 : 1.36), X, f);
  }
  for (const f of [3, 5, 7, 9, 12, 15]) {
    const X = (fretAt(f) + fretAt(f - 1)) / 2;
    for (const d of f === 12 ? [-0.004, 0.004] : [0]) {
      const o = cyl(0.001, 0.0006, X + d, hw(X), -0.0066, M("#1a120e", 0.6), 0.001, 12);
      o.rotation.set(0, 0, 0);
    }
  }
  // nut
  slab(rrect(0.0046, 2 * hw(SCALE) - 0.0006, 0.0008), 0.0062, 0.0005, M("#efe6cd", 0.35), SCALE + 0.0024, 0, -0.0068);
  // ---- headstock, tilted back 12 degrees
  const HD = new T.Group();
  HD.position.set(SCALE + 0.005, 0, -0.0062);
  HD.rotation.y = 0.21;
  scene.add(HD);
  const hs = (o) => (HD.add(o), o);
  {
    const out = [
        [0, -0.0235],
        [0.01, -0.0265],
        [0.024, -0.0365],
        [0.075, -0.0415],
        [0.128, -0.0385],
        [0.146, -0.03],
        [0.139, -0.0165],
        [0.15, 0],
        [0.139, 0.0165],
        [0.146, 0.03],
        [0.128, 0.0385],
        [0.075, 0.0415],
        [0.024, 0.0365],
        [0.01, 0.0265],
        [0, 0.0235],
      ],
      mk = (q) => {
        const s = new T.Shape(),
          c = out.map((p) => new T.Vector2(0.074 + (p[0] - 0.074) * q, p[1] * q));
        s.moveTo(c[0].x, c[0].y);
        s.splineThru(c.slice(1));
        s.closePath();
        return s;
      };
    const e = (o) => hs(add(o[0], o[1]));
    e([
      new T.ExtrudeGeometry(mk(1), { depth: 0.0135, bevelSize: 0.0004, bevelThickness: 0.0004, bevelSegments: 2, curveSegments: 8 }),
      flame(lacq({ color: "#8a3a14" }), "1.,0.,0.", "480.", ".12"),
    ]).position.z = -0.0145;
    e([new T.ExtrudeGeometry(mk(1.004), { depth: 0.0016, bevelSize: 0.0003, bevelThickness: 0.0003, bevelSegments: 2, curveSegments: 8 }), cream]).position.z = -0.0012;
    e([
      new T.ExtrudeGeometry(mk(0.958), { depth: 0.0008, bevelSize: 0.0002, bevelThickness: 0.0002, bevelSegments: 2, curveSegments: 8 }),
      lacq({ color: "#0c0908", roughness: 0.25 }),
    ]).position.z = 0.0004;
    // inlay: three sails over a wave
    const sail = (x, h, w) => {
      const s = new T.Shape();
      s.moveTo(x, -h * 0.45);
      s.quadraticCurveTo(x + w * 1.3, -h * 0.1, x + w * 0.1, h * 0.6);
      s.quadraticCurveTo(x + w * 0.25, 0, x, -h * 0.45);
      return s;
    };
    const inl = (s) => {
      const g = new T.ShapeGeometry(s, 20),
        p = g.attributes.position,
        u = g.attributes.uv;
      for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) * 30, p.getY(i) * 30);
      const o = hs(new T.Mesh(g, pearlM));
      o.position.z = 0.00145;
      return o;
    };
    for (const [d, h, w] of [
      [0, 0.026, 0.01],
      [0.0125, 0.019, 0.008],
      [-0.0125, 0.015, 0.006],
    ]) {
      const o = inl(sail(0, h, w));
      o.rotation.z = -Math.PI / 2;
      o.position.x = 0.108;
      o.position.y = d;
    }
    const tr = new T.Shape();
    tr.moveTo(0, -0.0085);
    tr.quadraticCurveTo(0.022, -0.008, 0.029, 0);
    tr.quadraticCurveTo(0.022, 0.008, 0, 0.0085);
    tr.closePath();
    const c = hs(add(new T.ExtrudeGeometry(tr, { depth: 0.0008, bevelSize: 0.0004, bevelThickness: 0.0004, bevelSegments: 2 }), cream));
    c.position.set(0.006, 0, 0.0014);
    const c2 = hs(add(new T.ExtrudeGeometry(tr, { depth: 0.0009, bevelSize: 0.0002, bevelThickness: 0.0002 }), blk));
    c2.scale.set(0.9, 0.86, 1);
    c2.position.set(0.0068, 0, 0.0018);
    // tuners: bushing, post, shaft, button
    for (let i = 0; i < 3; i++)
      for (const s of [-1, 1]) {
        const x = 0.036 + i * 0.0365,
          y = s * (0.0205 + i * 0.0012);
        hs(cyl(0.0052, 0.0014, x, y, 0.0019, gold, 0.0052, 6));
        hs(cyl(0.0044, 0.0012, x, y, 0.003, gold));
        hs(cyl(0.0029, 0.0115, x, y, 0.0075, gold));
        hs(cyl(0.0033, 0.0014, x, y, 0.0135, gold));
        const sh = hs(add(new T.CylinderGeometry(0.0017, 0.0017, 0.022, 14), gold));
        sh.position.set(x, s * 0.044, -0.0135);
        const cl = hs(add(new T.CylinderGeometry(0.0036, 0.0028, 0.0045, 18), gold));
        cl.position.set(x, s * 0.0455, -0.0135);
        const b = hs(add(new T.SphereGeometry(0.0078, 20, 14), gold));
        b.scale.set(1.12, 0.92, 0.46);
        b.position.set(x, s * 0.0565, -0.0135);
        hs(box(0.013, 0.016, 0.007, x, s * 0.03, -0.0185, gold));
      }
  }
  HD.updateMatrixWorld(true);
  const post = (s) => {
    const i = s < 3 ? s : 5 - s,
      g = s < 3 ? -1 : 1;
    return HD.localToWorld(V(0.036 + i * 0.0365, g * (0.0205 + i * 0.0012) - g * 0.0029, 0.0085));
  };
  // strings
  const wind = sheet(8, 64, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#000");
    g.addColorStop(0.5, "#fff");
    g.addColorStop(1, "#000");
    x.fillStyle = g;
    x.fillRect(0, 0, 8, 64);
  });
  wind.wrapS = wind.wrapT = T.RepeatWrapping;
  wind.repeat.set(1, 900);
  const strM = [0, 1, 2, 3, 4, 5].map((s) => (s < 2 ? M("#e4e3df", 0.22, 1) : M("#d9c39a", 0.34, 1, { bumpMap: wind, bumpScale: 0.35 }))),
    litM = new T.MeshBasicMaterial({ color: "#ff3b1f" });
  const rod = (m) => {
    const o = new T.Mesh(new T.CylinderGeometry(1, 1, 1, 8), m);
    o.castShadow = true;
    scene.add(o);
    return o;
  };
  const lay = (o, a, b, r) => {
    o.position.copy(a).add(b).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    o.scale.set(r, a.distanceTo(b), r);
  };
  const sr = (s) => 0.00028 + s * 0.00013;
  strM.forEach((m, s) => {
    const o = rod(m);
    lay(o, V(0, stringAt(s, 0), 0.0012), V(SCALE, stringAt(s, SCALE), 0.0006), sr(s));
    const t = rod(m);
    lay(t, V(-0.0815, stringAt(s, 0) * 0.86, -0.0085), V(0, stringAt(s, 0), 0.0012), sr(s));
    const h = rod(m);
    lay(h, V(SCALE, stringAt(s, SCALE), 0.0006), post(s), sr(s));
  });
  const lit = [rod(litM), rod(new T.MeshBasicMaterial({ color: "#ff3b1f", transparent: true, opacity: 0.35 }))];
  lit[1].castShadow = false;
  // labels
  const lab = (t, bg, fg, s) => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const x = c.getContext("2d");
    if (bg) {
      x.fillStyle = bg;
      x.beginPath();
      x.arc(64, 64, 60, 0, 7);
      x.fill();
    }
    x.fillStyle = fg;
    x.font = "700 78px Space Mono,monospace";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText(t, 64, 70);
    const m = new T.CanvasTexture(c);
    m.colorSpace = T.SRGBColorSpace;
    const o = new T.Sprite(new T.SpriteMaterial({ map: m, depthTest: !bg, toneMapped: false }));
    o.scale.set(s, s, s);
    scene.add(o);
    return o;
  };
  for (let f = 1; f <= TOP_FRET; f++) {
    const X = (fretAt(f) + fretAt(f - 1)) / 2,
      mk = [3, 5, 7, 9, 12, 15].includes(f);
    const o = lab("" + f, "", mk ? "#f3f3f1" : "#8a8a86", mk ? 0.0165 : 0.013);
    o.position.set(X, hw(X) + 0.0115, 0.002);
  }
  const num = [1, 2, 3, 4].map((n) => {
    const o = lab("" + n, "#ff3b1f", "#111111", 0.0115);
    o.renderOrder = 9;
    return o;
  });
  // ---- hands: flat skeleton, every joint placed in world space
  const dec = (b, A) => {
    const s = atob(b),
      u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new A(u.buffer);
  };
  const skin = new T.MeshPhysicalMaterial({ color: "#d4957a", roughness: 0.5, sheen: 0.3, sheenColor: new T.Color("#ff8f6e"), sheenRoughness: 0.55 });
  // creases over the joints, pores, and warmer knuckles and tips. cr = distance to middle joint, end joint, tip (mm) and how far the surface faces the back of the hand
  skin.onBeforeCompile = (h) => {
    h.vertexShader = h.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 cr;varying vec4 vCr;varying vec3 vB;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCr=cr;vB=position*1000.;");
    h.fragmentShader = h.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec4 vCr;varying vec3 vB;
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fold(float d,float w,float g){d+=(ns(vB*.9)-.5)*.8;return exp(-d*d/(w*w))*(.5+.5*cos(6.283*d/g));}
float crease(){float b=smoothstep(.1,.75,vCr.w),p=smoothstep(.2,.8,-vCr.w);return b*(fold(vCr.x,3.6,1.9)+.6*fold(vCr.y,2.,1.3))+p*(1.1*exp(-vCr.x*vCr.x/.5)+.9*exp(-vCr.y*vCr.y/.4));}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float kn=exp(-vCr.x*vCr.x/40.)*smoothstep(0.,.8,vCr.w),tp=smoothstep(14.,-9.,vCr.z);
diffuseColor.rgb*=mix(vec3(1.),vec3(1.05,.83,.78),clamp(.55*kn+.6*tp,0.,1.));
diffuseColor.rgb*=1.-.24*crease();diffuseColor.rgb*=.94+.12*ns(vB*.22);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
{float hh=-.15*crease()+.022*ns(vB*2.6)+.022*ns(vB*1.1);vec3 sp=-vViewPosition*1000.,sx=dFdx(sp),sy=dFdy(sp),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*(dFdx(hh)*r1+dFdy(hh)*r2);normal=normalize(abs(dt)*normal-gr);}`,
      );
  };
  const nailM = new T.MeshPhysicalMaterial({ color: "#ffffff", vertexColors: true, roughness: 0.28, clearcoat: 0.5, clearcoatRoughness: 0.25, side: 2 });
  const FN = ["index", "middle", "ring", "pinky"];
  const back = (b) => V(0, 1, 0).applyQuaternion(b.bq);
  function detail(g, names, J) {
    const P = g.attributes.position,
      N = g.attributes.normal,
      I = g.attributes.skinIndex,
      W = g.attributes.skinWeight,
      o = new Float32Array(P.count * 4),
      p = V(0, 0, 0),
      n = V(0, 0, 0);
    for (let i = 0; i < P.count; i++) {
      let b = 0;
      for (let c = 1; c < 4; c++) if (W.getComponent(i, c) > W.getComponent(i, b)) b = c;
      const nm = names[I.getComponent(i, b)],
        f = nm.split("-")[0],
        th = f === "thumb";
      p.fromBufferAttribute(P, i);
      n.fromBufferAttribute(N, i);
      if (!J[f + "-distal"]) {
        o.set([-99, -99, 99, 0], i * 4);
        continue;
      }
      const M = J[f + (th ? "-proximal" : "-intermediate")],
        D = J[f + "-distal"],
        E = J[f + "-tip"],
        B = th ? J["thumb-metacarpal"] : J[f + "-proximal"],
        at = (j, a, b) => p.clone().sub(j.bp).dot(b.bp.clone().sub(a.bp).normalize()) * 1000;
      o.set([th ? -99 : at(M, B, D), at(D, M, E), -at(E, D, E), n.dot(back(D))], i * 4);
    }
    g.setAttribute("cr", new T.BufferAttribute(o, 4));
  }
  // finger nails: a patch of the skin itself, lifted slightly and fixed to the last joint
  function nails(g, J) {
    const P = g.attributes.position,
      X = g.index;
    for (const f of ["thumb", "index", "middle", "ring", "pinky"]) {
      const D = J[f + "-distal"],
        E = J[f + "-tip"],
        d = E.bp.clone().sub(D.bp).normalize(),
        n = back(D);
      n.addScaledVector(d, -n.dot(d)).normalize();
      const l = d.clone().cross(n),
        sz = f === "thumb" ? 1.22 : f === "pinky" ? 0.82 : 1,
        a0 = -0.0012,
        a1 = 0.0098 * Math.min(sz, 1.05),
        w = 0.0052 * sz;
      const T3 = [],
        a = V(0, 0, 0),
        b = V(0, 0, 0),
        c = V(0, 0, 0);
      for (let i = 0; i < X.count; i += 3) {
        a.fromBufferAttribute(P, X.getX(i));
        if (a.distanceTo(E.bp) > 0.024) continue;
        T3.push([a.clone(), b.fromBufferAttribute(P, X.getX(i + 1)).clone(), c.fromBufferAttribute(P, X.getX(i + 2)).clone()]);
      }
      const ray = new T.Ray(),
        hit = V(0, 0, 0),
        nu = 14,
        nv = 12,
        pos = [],
        col = [],
        idx = [];
      ray.direction.copy(n).negate();
      for (let u = 0; u <= nu; u++)
        for (let v = 0; v <= nv; v++) {
          const U = u / nu,
            k = (v / nv) * 2 - 1,
            e = U < 0.5 ? Math.pow(1 - Math.pow(1 - 2 * U, 3.2), 1 / 2.4) : Math.pow(1 - Math.pow(2 * U - 1, 4.5), 1 / 2.6),
            q = E.bp
              .clone()
              .addScaledVector(d, a0 + (a1 - a0) * U)
              .addScaledVector(l, k * w * Math.max(0.04, e));
          ray.origin.copy(q).addScaledVector(n, 0.03);
          let best = null,
            bd = 9;
          for (const t of T3)
            if (ray.intersectTriangle(t[0], t[1], t[2], false, hit)) {
              const z = hit.distanceTo(ray.origin);
              if (z < bd) {
                bd = z;
                best = hit.clone();
              }
            }
          if (!best) best = q.clone();
          const rim = Math.max(Math.abs(k), Math.abs(2 * U - 1));
          best.addScaledVector(n, rim > 0.97 ? -0.0002 : 0.00042);
          pos.push(best.x, best.y, best.z);
          const wh = U > 0.93 ? 0.7 : 0,
            lu = U < 0.24 && Math.abs(k) < 0.7 ? 0.5 : 0,
            C = [0.9 + 0.04 * wh, 0.58 + 0.22 * wh + 0.09 * lu, 0.49 + 0.24 * wh + 0.1 * lu];
          col.push(...C);
        }
      for (let u = 0; u < nu; u++)
        for (let v = 0; v < nv; v++) {
          const i = u * (nv + 1) + v;
          idx.push(i, i + 1, i + nv + 1, i + 1, i + nv + 2, i + nv + 1);
        }
      const G2 = new T.BufferGeometry();
      G2.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      G2.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      G2.setIndex(idx);
      G2.computeVertexNormals();
      const o = new T.Mesh(G2, nailM);
      o.receiveShadow = true;
      o.matrixAutoUpdate = false;
      o.matrix.compose(D.bp, D.bq, V(1, 1, 1)).invert();
      o.frustumCulled = false;
      D.add(o);
    }
  }
  function hand(side) {
    const d = models[side],
      g = new T.BufferGeometry();
    for (const [n, a, z, A] of [
      ["position", "p", 3, Float32Array],
      ["normal", "n", 3, Float32Array],
      ["skinIndex", "j", 4, Uint16Array],
      ["skinWeight", "w", 4, Float32Array],
    ])
      g.setAttribute(n, new T.BufferAttribute(dec(d[a], A), z));
    g.setIndex(new T.BufferAttribute(dec(d.i, Uint16Array), 1));
    const ib = dec(d.ib, Float32Array),
      J = {},
      root = new T.Object3D(),
      bones = d.bones.map(([n, p, r], i) => {
        const b = new T.Bone(),
          m = new T.Matrix4().fromArray(ib, i * 16).invert();
        b.bp = new T.Vector3();
        b.bq = new T.Quaternion();
        m.decompose(b.bp, b.bq, V(1, 1, 1));
        b.position.copy(b.bp);
        b.quaternion.copy(b.bq);
        root.add(b);
        J[n] = b;
        return b;
      });
    const inv = bones.map((b, i) => new T.Matrix4().fromArray(ib, i * 16)),
      m = new T.SkinnedMesh(g, skin);
    detail(
      g,
      d.bones.map((b) => b[0]),
      J,
    );
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = true;
    scene.add(root, m);
    m.bind(new T.Skeleton(bones, inv), new T.Matrix4());
    nails(g, J);
    return J;
  }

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
  // two-bone reach with a bend direction
  const reach = (a, t, l1, l2, pole) => {
    const d = t.clone().sub(a),
      n = clamp(d.length(), Math.abs(l1 - l2) + 0.002, (l1 + l2) * 0.998);
    d.normalize();
    const c = (l1 * l1 + n * n - l2 * l2) / (2 * l1 * n),
      h = l1 * Math.sqrt(Math.max(0, 1 - c * c));
    const pn = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    return [
      a
        .clone()
        .addScaledVector(d, l1 * c)
        .addScaledVector(pn, h),
      a.clone().addScaledVector(d, n),
    ];
  };
  // a finger bends in one plane: middle and end joints curl together, the base joint aims and may spread a little
  const chord = (l, a, c) => {
    const x = l[0] + l[1] * Math.cos(a) + l[2] * Math.cos(a * (1 + c)),
      y = l[1] * Math.sin(a) + l[2] * Math.sin(a * (1 + c));
    return [Math.hypot(x, y), Math.atan2(y, x)];
  };
  const bend = (A, t, l, N, side) => {
    const u = t.clone().sub(A),
      n = u.length();
    u.normalize();
    const b = N.clone().addScaledVector(u, -N.dot(u)).normalize();
    let best = null;
    for (const c of [0.18, 0.3, 0.42, 0.55, 0.68]) {
      let lo = 0.06,
        hi = 1.95;
      for (let i = 0; i < 18; i++) {
        const m = (lo + hi) / 2;
        chord(l, m, c)[0] > n ? (lo = m) : (hi = m);
      }
      const a = (lo + hi) / 2,
        h = chord(l, a, c)[1],
        dir = (g) => u.clone().multiplyScalar(Math.cos(g)).addScaledVector(b, Math.sin(g)),
        d = [dir(h), dir(h - a), dir(h - a * (1 + c))],
        k = Math.abs(-d[2].z - 0.86) + 0.25 * Math.abs(c - 0.5);
      if (!best || k < best.k) best = { k, d };
    }
    const s = b.clone().cross(u);
    if (s.dot(side) < 0) s.negate();
    return { d: best.d, s };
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
  const PAD = 0.0052; // the pad that touches the string sits a little past the tip joint
  const Lh = hand("left"),
    Rh = hand("right");
  const basis = (X, Y, Z) => new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(X, Y, Z));
  const LB = basis(V(0, 0, -1), V(0, -1, 0), V(-1, 0, 0)),
    LP = V(-0.031, -0.03, 0.014);
  const cloth = M("#e9e2d2", 0.9),
    sleeve = () => {
      const o = add(new T.CylinderGeometry(0.034, 0.052, 1, 28, 1, false), cloth),
        c = add(new T.TorusGeometry(0.0335, 0.0045, 12, 32), cloth);
      return (a, b) => {
        const d = b.clone().sub(a),
          l = d.length();
        d.normalize();
        o.position.copy(a).addScaledVector(d, l / 2);
        o.quaternion.setFromUnitVectors(V(0, -1, 0), d);
        o.scale.set(1, l, 1);
        c.position.copy(a);
        c.quaternion.setFromUnitVectors(V(0, 0, 1), d);
      };
    };
  const ls = sleeve(),
    rs = sleeve();
  // picking hand: fixed grip, then moved as one piece
  const pick = add(
    new T.ExtrudeGeometry(
      (() => {
        const s = new T.Shape();
        s.moveTo(0, 0);
        s.quadraticCurveTo(0.011, 0.012, 0.011, 0.02);
        s.quadraticCurveTo(0.0105, 0.026, 0, 0.026);
        s.quadraticCurveTo(-0.0105, 0.026, -0.011, 0.02);
        s.quadraticCurveTo(-0.011, 0.012, 0, 0);
        return s;
      })(),
      { depth: 0.0008, bevelEnabled: false },
    ),
    M("#ff3b1f", 0.35),
  );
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
  let follow = null,
    PALM = null,
    way = null,
    G = [],
    ON = [],
    NOTES = [];
  const LEN = FN.map((f) => {
    const a = Lh[f + "-proximal"].bp,
      b = Lh[f + "-intermediate"].bp,
      c = Lh[f + "-distal"].bp,
      t = Lh[f + "-tip"].bp;
    return [a.distanceTo(b), b.distanceTo(c), c.distanceTo(t) + PAD];
  });
  // fretting hand at time t: palm turn, palm place and a goal for each fingertip
  const pose = (t, path, sway, tm = 0) => {
    const { p, y, o } = way.tips(t, speed),
      cx = (pressAt(p) + pressAt(p + 3)) / 2,
      hy = y * 0.0085;
    const Q = new T.Quaternion()
        .setFromAxisAngle(V(0, 0, 1), -0.09 + 0.012 * Math.sin(tm * 1.7) * sway)
        .multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), 0.36 - y * 0.045))
        .multiply(LB),
      N = V(-1, 0, 0).applyQuaternion(Q),
      side = AX.clone().applyQuaternion(Q);
    // idle fingers float over the strings, each a little differently, and dip with a busy neighbour
    const goal = o.map(([X, Y, dn], k) => {
      const nb = Math.max(k ? o[k - 1][2] : 0, k < 3 ? o[k + 1][2] : 0),
        up = 1 - dn;
      return V(X, Y - 0.0008 - up * 0.003, 0.0068 + up * (0.0125 + [0.001, 0, 0.0015, 0.005][k] - 0.0045 * nb + 0.0008 * Math.sin(tm * 2.1 + k * 1.9) * sway));
    });
    let at;
    if (!path) at = V(cx + 0.001, -0.05 + hy * (y > 0 ? 0.95 : 0.62), 0.0125);
    else {
      const i = clamp(upper(ON, t) - 1, 0, ON.length - 1);
      at = path[i].clone();
      if (i + 1 < ON.length && t > ON[i]) {
        const g = ON[i + 1] - ON[i],
          w = Math.min(0.36 * speed, g * 0.96);
        at.lerp(path[i + 1], ease((t - ON[i + 1] + w + 0.004) / w));
      }
      at.y += 0.0006 * Math.sin(tm * 2.3) * sway;
    }
    // follow fingers that would otherwise overreach, sideways or outward
    const root = (k) => Lh[FN[k] + "-proximal"].bp.clone().sub(LP).applyQuaternion(Q).add(at);
    for (let it = 0; it < (path ? 2 : 4); it++) {
      const lean = V(0, 0, 0);
      FN.forEach((f, k) => {
        const dn = path ? o[k][2] ** 3 : o[k][2];
        if (!dn) return;
        const D = goal[k].clone().sub(root(k)),
          l = LEN[k],
          miss = D.length() - 0.97 * (l[0] + l[1] + l[2]);
        if (miss > 0) lean.addScaledVector(D.clone().normalize(), miss * dn);
        if (path) return;
        const sp = Math.abs(D.x) - 0.0125,
          cl = 0.031 - D.length();
        if (sp > 0) lean.x += Math.sign(D.x) * sp * dn;
        if (cl > 0) lean.y -= cl * dn;
      });
      at.add(lean);
    }
    return { o, Q, N, side, at, goal, cx };
  };
  let speed = 1;
  function draw({ t: q, rate, playing, cam, az, el }) {
    if (!way) return;
    speed = rate;
    if (!PALM) PALM = ON.map((t) => pose(t + 0.003, null, 0).at); // where the palm wants to be for each note
    const tm = playing ? performance.now() / 1000 : 0,
      sway = playing ? 1 : 0,
      { o, Q, N, side, at, goal, cx } = pose(q, PALM, sway, tm);
    const w = palm(Lh, Q, at, LP);
    FN.forEach((f, k) => {
      const A = w(Lh[f + "-proximal"].bp),
        r = bend(A, goal[k], LEN[k], N, side);
      setFinger(Lh, f, A, r.d, r.s, LEN[k]);
      num[k].visible = !!o[k][3];
      num[k].position.set(o[k][0], o[k][1] + 0.0165, 0.014);
    });
    // thumb: pad rests on the back of the neck, opposite the first two fingers
    thumb(Lh, w, Q, V(at.x + 0.006, Math.min(-0.013, at.y + 0.026), -0.0315), V(0.45, -0.25, -1), V(0.45, -0.25, -1), 1);
    const wl = w(Lh.wrist.bp),
      dn = wl.clone().sub(at).normalize();
    ls(wl.clone().addScaledVector(dn, -0.004), V(at.x + 0.1, -0.42, -0.05));
    // picking hand
    const [py, pd] = way.pick(q, speed),
      th = -0.42,
      f = V(Math.cos(th), Math.sin(th), -0.3).normalize(),
      z = V(0, 0, 1).addScaledVector(f, -f.z).normalize(),
      RQ = new T.Quaternion().setFromAxisAngle(f, 0.8).multiply(basis(z, f.clone().negate(), z.clone().cross(f.clone().negate())));
    const RP = V(0.03, -0.03, 0.014),
      tgt = V(0.15, py, 0.0002 + (1 - pd) * 0.006);
    let off = V(0, 0, 0);
    for (let it = 0; it < 2; it++) {
      const at = V(0.075, 0.046, 0.052).add(off);
      const rw = palm(Rh, RQ, at, RP);
      const ti = curl(Rh, rw, RQ, "index", [34, 66, 34], -1);
      curl(Rh, rw, RQ, "middle", [48, 62, 40], -1);
      curl(Rh, rw, RQ, "ring", [56, 60, 40], -1);
      curl(Rh, rw, RQ, "pinky", [60, 55, 38], -1);
      const id = Rh["index-distal"].position.clone().lerp(ti, 0.35),
        tn = V(0, 0, -1).applyQuaternion(RQ),
        tt = id.clone().addScaledVector(tn, 0.0132).addScaledVector(f, 0.004);
      thumb(Rh, rw, RQ, tt, tn, tn);
      const grip = id.clone().lerp(tt, 0.5),
        dir = V(0.12, -0.3, -1).normalize(),
        tip = grip.clone().addScaledVector(dir, 0.021);
      if (!it) {
        off = tgt.clone().sub(tip);
        continue;
      }
      const up = dir.clone().negate(),
        nx = V(0.25, 1, 0)
          .addScaledVector(up, -up.dot(V(0.25, 1, 0)))
          .normalize();
      pick.position.copy(tip);
      pick.quaternion.copy(basis(up.clone().cross(nx), up, nx));
      const wr = rw(Rh.wrist.bp),
        bk = f.clone().negate();
      rs(
        wr.clone().addScaledVector(bk, -0.002),
        wr
          .clone()
          .addScaledVector(bk, 0.12)
          .add(V(-0.2, 0.13, 0.0)),
      );
    }
    // sounding string
    const i = upper(ON, q) - 1,
      g = G[i],
      on = g && q < g.on + Math.max(NOTES[i].len, 0.06) && (playing || q >= g.on);
    lit.forEach((l) => (l.visible = !!on));
    if (on) {
      const X = pressAt(g.f) - 0.004,
        a = V(0, stringAt(g.s, 0), 0.0014),
        b = V(X, stringAt(g.s, X), 0.0009);
      lay(lit[0], a, b, sr(g.s) * 1.5);
      lay(lit[1], a, b, 1);
      const am = 0.0022 * Math.exp((-(q - g.on) * 1.8) / speed) + 0.0004;
      lit[1].scale.x = am;
      lit[1].scale.z = 0.0004;
      lit[1].quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    }
    // camera
    const asp = camera.aspect,
      fit = (W, H) => Math.max(W / asp, H) / 2 / Math.tan((camera.fov * Math.PI) / 360);
    let C,
      A,
      U = V(0, 1, 0);
    if (cam === "both") {
      A = asp < 1.4 ? V(0.3, -0.022, 0) : V(0.31, -0.012, 0);
      C = V(0, 0, fit(asp < 1.4 ? 0.62 : 0.9, 0.345));
    } else if (cam === "hand") {
      follow = follow == null || !playing ? cx : follow + (cx - follow) * 0.08;
      A = V(follow - 0.002, -0.022, 0.005);
      C = V(-0.0, 0.0, fit(0.205, 0.15));
    } else if (cam === "pick") {
      A = V(0.125, 0.004, 0.02);
      C = V(0, 0, fit(0.3, 0.17));
    } else {
      follow = follow == null || !playing ? cx : follow + (cx - follow) * 0.08;
      A = V(follow, -0.034, 0.012);
      C = V(0, 0.8, 0.62).normalize().multiplyScalar(fit(0.26, 0.17));
      U = V(0, -0.62, 0.8);
    }
    const rt = U.clone().cross(C).normalize();
    C.applyAxisAngle(U, az).applyAxisAngle(rt, el);
    camera.up.copy(U);
    camera.position.copy(A).add(C);
    camera.lookAt(A);
    R.render(scene, camera);
  }
  return {
    /** The notes and their fingering. */
    set(notes, fingers) {
      NOTES = notes;
      G = fingers;
      way = fingers.length ? motion(fingers) : null;
      ON = way ? way.on : [];
      PALM = null;
      follow = null;
    },
    size(w, h, sharp) {
      R.setPixelRatio(sharp);
      R.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    /** The camera forgets which place on the neck it followed. */
    forget() {
      follow = null;
    },
    draw,
  };
}
