// SignBridge ambient 3D background: a drifting field of glowing nodes and links.
(function () {
  const canvas = document.getElementById('bg3d');
  if (!window.THREE || !canvas) return;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x07080f, 0.028);
  const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 2.2, 14);

  const N = 260, R = 26;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), phase = [];
  const cA = new THREE.Color(0x7c8cff), cB = new THREE.Color(0x3ee6d8);
  for (let i = 0; i < N; i++) {
    const r = R * Math.cbrt(Math.random());
    const th = Math.random() * Math.PI * 2, ph = Math.acos(2 * Math.random() - 1);
    pos[i*3]   = r * Math.sin(ph) * Math.cos(th);
    pos[i*3+1] = r * Math.cos(ph) * 0.55;
    pos[i*3+2] = r * Math.sin(ph) * Math.sin(th);
    const c = cA.clone().lerp(cB, Math.random());
    col[i*3] = c.r; col[i*3+1] = c.g; col[i*3+2] = c.b;
    phase.push(Math.random() * Math.PI * 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.14, vertexColors: true, transparent: true, opacity: 0.9,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(pts);

  // sparse connective web between near nodes
  const linkPos = [];
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const dx = pos[i*3]-pos[j*3], dy = pos[i*3+1]-pos[j*3+1], dz = pos[i*3+2]-pos[j*3+2];
    if (dx*dx + dy*dy + dz*dz < 14) linkPos.push(pos[i*3],pos[i*3+1],pos[i*3+2],pos[j*3],pos[j*3+1],pos[j*3+2]);
  }
  const lgeo = new THREE.BufferGeometry();
  lgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(linkPos), 3));
  scene.add(new THREE.LineSegments(lgeo, new THREE.LineBasicMaterial({
    color: 0x4a55a8, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false,
  })));

  let mx = 0, my = 0;
  addEventListener('pointermove', e => {
    mx = (e.clientX / innerWidth - 0.5) * 2;
    my = (e.clientY / innerHeight - 0.5) * 2;
  }, { passive: true });

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const clock = new THREE.Clock();
  (function tick() {
    const t = clock.getElapsedTime();
    pts.rotation.y = t * 0.03 + mx * 0.08;
    pts.rotation.x = Math.sin(t * 0.11) * 0.06 + my * 0.05;
    scene.children[1].rotation.copy(pts.rotation);
    const p = geo.attributes.position.array;
    for (let i = 0; i < N; i++) p[i*3+1] += Math.sin(t * 0.8 + phase[i]) * 0.0035;
    geo.attributes.position.needsUpdate = true;
    camera.position.z = 14 + Math.sin(t * 0.07) * 0.8;
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  })();
})();
