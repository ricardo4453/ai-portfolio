/* Hero: rotating 3D "neural globe" — particles on a sphere, linked to their neighbours, with orbit rings and travelling data pulses. */
(function () {
  var c = document.getElementById('orb');
  if (!c || !window.THREE) return;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var r;
  try { r = new THREE.WebGLRenderer({ canvas: c, alpha: true, antialias: true }); } catch (e) { return; }
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  var scene = new THREE.Scene();
  var cam = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
  cam.position.z = 6.4;
  var g = new THREE.Group();
  scene.add(g);

  // soft round sprite
  var sc = document.createElement('canvas'); sc.width = sc.height = 64;
  var sx = sc.getContext('2d'), gr = sx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(160,230,255,.9)'); gr.addColorStop(1, 'rgba(76,201,240,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 64, 64);
  var tex = new THREE.CanvasTexture(sc);

  // fibonacci sphere
  var N = 760, R = 2, pts = [], pos = new Float32Array(N * 3);
  for (var i = 0; i < N; i++) {
    var y = 1 - 2 * (i + 0.5) / N, rad = Math.sqrt(1 - y * y), th = Math.PI * (3 - Math.sqrt(5)) * i;
    var k = R * (1 + (Math.random() - 0.5) * 0.07);
    var v = new THREE.Vector3(Math.cos(th) * rad * k, y * k, Math.sin(th) * rad * k);
    pts.push(v); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
  }
  var pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.075, map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x8fe3ff })));

  // links between near neighbours
  var lp = [], edges = [];
  for (var a = 0; a < N; a++) {
    var n = 0;
    for (var b = a + 1; b < N && n < 3; b++) {
      if (pts[a].distanceTo(pts[b]) < 0.3) { lp.push(pts[a].x, pts[a].y, pts[a].z, pts[b].x, pts[b].y, pts[b].z); edges.push([a, b]); n++; }
    }
  }
  var lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x3fb6e0, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })));

  // inner wireframe core
  var core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.05, 1), new THREE.MeshBasicMaterial({ color: 0x2ee6b6, wireframe: true, transparent: true, opacity: 0.18 }));
  g.add(core);
  var coreGlow = new THREE.Points(new THREE.IcosahedronGeometry(1.05, 1), new THREE.PointsMaterial({ size: 0.12, map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0x2ee6b6 }));
  core.add(coreGlow);

  // orbit rings
  function ring(rr, tilt, op) {
    var m = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.006, 8, 240), new THREE.MeshBasicMaterial({ color: 0x4cc9f0, transparent: true, opacity: op }));
    m.rotation.x = tilt[0]; m.rotation.y = tilt[1]; scene.add(m); return m;
  }
  var r1 = ring(2.65, [1.2, 0.3], 0.4), r2 = ring(2.95, [1.9, -0.5], 0.22);

  // pulses: bright points travelling along random edges
  var P = 46, pp = new Float32Array(P * 3), pulses = [];
  for (var q = 0; q < P; q++) pulses.push({ e: edges[(Math.random() * edges.length) | 0], t: Math.random(), s: 0.006 + Math.random() * 0.012 });
  var pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  g.add(new THREE.Points(pgeo, new THREE.PointsMaterial({ size: 0.16, map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffffff })));

  // satellites on the rings
  var sats = [];
  [r1, r2].forEach(function (rg, i) {
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: i ? 0x2ee6b6 : 0x4cc9f0, blending: THREE.AdditiveBlending, transparent: true }));
    s.scale.set(0.35, 0.35, 1); rg.add(s); sats.push({ s: s, r: rg.geometry.parameters.radius, a: Math.random() * 6, sp: i ? -0.006 : 0.009 });
  });

  var mx = 0, my = 0, tx = 0, ty = 0;
  addEventListener('pointermove', function (e) { tx = (e.clientX / innerWidth - 0.5) * 0.6; ty = (e.clientY / innerHeight - 0.5) * 0.4; }, { passive: true });

  function size() {
    var w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
  }
  var ro = new ResizeObserver(size); ro.observe(c); size();

  var visible = true, running = false, t0 = 0;
  function start() { if (!running && visible && !reduce) { running = true; t0 = 0; requestAnimationFrame(loop); } }
  var vo = new IntersectionObserver(function (es) { visible = es[0].isIntersecting; start(); });
  vo.observe(c);

  function step() {
    for (var i = 0; i < P; i++) {
      var p = pulses[i]; p.t += p.s;
      if (p.t > 1) { p.t = 0; p.e = edges[(Math.random() * edges.length) | 0]; }
      var A = pts[p.e[0]], B = pts[p.e[1]];
      pp[i * 3] = A.x + (B.x - A.x) * p.t; pp[i * 3 + 1] = A.y + (B.y - A.y) * p.t; pp[i * 3 + 2] = A.z + (B.z - A.z) * p.t;
    }
    pgeo.attributes.position.needsUpdate = true;
    sats.forEach(function (o) { o.a += o.sp; o.s.position.set(Math.cos(o.a) * o.r, Math.sin(o.a) * o.r, 0); });
  }
  function loop(t) {
    if (!visible) { running = false; return; }
    var dt = t0 ? Math.min(50, t - t0) / 16.7 : 1; t0 = t;
    mx += (tx - mx) * 0.04; my += (ty - my) * 0.04;
    g.rotation.y += 0.0022 * dt; g.rotation.x = my * 0.8; g.rotation.z = mx * 0.2;
    core.rotation.y -= 0.006 * dt; core.rotation.x += 0.003 * dt;
    r1.rotation.z += 0.0015 * dt; r2.rotation.z -= 0.001 * dt;
    step();
    r.render(scene, cam);
    requestAnimationFrame(loop);
  }
  if (reduce) { step(); r.render(scene, cam); ro.disconnect(); new ResizeObserver(function () { size(); r.render(scene, cam); }).observe(c); } else start();
})();
