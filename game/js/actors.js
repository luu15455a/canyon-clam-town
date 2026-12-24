// actors.js — the player, villagers with daily routes, river boats,
// birds and night fireflies. Characters are built from primitives.
'use strict';
CT.actors = {};
const A = CT.actors;
const matOf = (color, opts) => new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {}));

function part(geo, mat, x, y, z, parent) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true;
  parent.add(m); return m;
}

// A little townsfolk: straw hat, jacket, swinging arms and legs, back basket.
A.makePerson = function makePerson(opts) {
  const o = Object.assign({ jacket: 0x2e7d9e, pants: 0x3c4a5a, skin: 0xf2c49b, hat: 0xe3c878, scarf: 0xc23b2e, basket: true }, opts || {});
  const g = new THREE.Group();
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.16, 0.92, 0); legR.position.set(0.16, 0.92, 0);
  part(new THREE.BoxGeometry(0.24, 0.92, 0.28), matOf(o.pants), 0, -0.46, 0, legL);
  part(new THREE.BoxGeometry(0.24, 0.92, 0.28), matOf(o.pants), 0, -0.46, 0, legR);
  part(new THREE.BoxGeometry(0.26, 0.14, 0.42), matOf(0x5d3c20), 0, -0.9, 0.06, legL);
  part(new THREE.BoxGeometry(0.26, 0.14, 0.42), matOf(0x5d3c20), 0, -0.9, 0.06, legR);
  g.add(legL); g.add(legR);
  const body = new THREE.Group(); body.position.y = 0.92; g.add(body);
  part(new THREE.CylinderGeometry(0.34, 0.46, 0.95, 10), matOf(o.jacket), 0, 0.48, 0, body);
  part(new THREE.TorusGeometry(0.37, 0.09, 8, 16), matOf(o.scarf), 0, 0.98, 0, body)
    .rotation.x = Math.PI / 2;
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.44, 0.88, 0); armR.position.set(0.44, 0.88, 0);
  part(new THREE.CylinderGeometry(0.11, 0.1, 0.78, 8), matOf(o.jacket), 0, -0.36, 0, armL);
  part(new THREE.CylinderGeometry(0.11, 0.1, 0.78, 8), matOf(o.jacket), 0, -0.36, 0, armR);
  part(new THREE.SphereGeometry(0.11, 8, 7), matOf(o.skin), 0, -0.78, 0, armL);
  part(new THREE.SphereGeometry(0.11, 8, 7), matOf(o.skin), 0, -0.78, 0, armR);
  body.add(armL); body.add(armR);
  if (o.basket) {
    part(new THREE.CylinderGeometry(0.34, 0.26, 0.52, 10, 1, true), matOf(0xb08a4f), 0, 0.55, -0.5, body);
    part(new THREE.SphereGeometry(0.3, 9, 7), matOf(0xe8dcc0), 0, 0.84, -0.5, body).scale.y = 0.55;
  }
  const head = new THREE.Group(); head.position.y = 1.18; body.add(head);
  part(new THREE.SphereGeometry(0.34, 14, 12), matOf(o.skin), 0, 0.22, 0, head);
  for (const sx of [-0.12, 0.12])
    part(new THREE.SphereGeometry(0.045, 6, 6), matOf(0x26221e), sx, 0.26, 0.31, head).castShadow = false;
  const cheekMat = matOf(0xffa08a);
  for (const sx of [-0.21, 0.21])
    part(new THREE.SphereGeometry(0.07, 6, 6), cheekMat, sx, 0.13, 0.27, head).castShadow = false;
  const hat = part(new THREE.ConeGeometry(0.58, 0.3, 14), matOf(o.hat), 0, 0.52, 0, head);
  hat.rotation.x = 0.07;
  part(new THREE.CylinderGeometry(0.35, 0.37, 0.16, 12), matOf(o.hat), 0, 0.42, 0, head);
  return { group: g, legL, legR, armL, armR, body, head, walkPhase: Math.random() * 6 };
};

A.animateWalk = function animateWalk(p, speed, dt, t) {
  p.walkPhase += dt * (2.2 + speed * 1.55);
  const swing = Math.min(1, speed / 4) * 0.72;
  const s = Math.sin(p.walkPhase);
  p.legL.rotation.x = s * swing; p.legR.rotation.x = -s * swing;
  p.armL.rotation.x = -s * swing * 0.85; p.armR.rotation.x = s * swing * 0.85;
  p.body.position.y = 0.92 + Math.abs(Math.cos(p.walkPhase)) * 0.07 * Math.min(1, speed / 3);
  p.body.rotation.z = s * 0.045 * Math.min(1, speed / 4);
  if (speed < 0.15) { // idle breathing
    p.armL.rotation.x = Math.sin(t * 1.6) * 0.06;
    p.armR.rotation.x = -Math.sin(t * 1.6) * 0.06;
    p.legL.rotation.x = p.legR.rotation.x = 0;
    p.body.position.y = 0.92 + Math.sin(t * 1.6) * 0.018;
  }
};

// Villagers: named quest-givers stay put, others stroll the street.
A.VILLAGERS = [
  { id: 'granny', name: '阿婆 · 摆摊的', jacket: 0x8e44ad, scarf: 0xffc93c, x: -18, d: 41.5, face: Math.PI, quest: true },
  { id: 'fisher', name: '老渔翁', jacket: 0x2e6f6a, scarf: 0xe3c878, x: 3.5, d: 12, face: Math.PI, quest: true },
  { id: 'herbalist', name: '采药的阿姐', jacket: 0xc25e7e, scarf: 0x9be15d, x: 52, d: -40, face: 0.4, quest: true },
  { id: 'uncle', name: '对岸的阿叔', jacket: 0xb5502e, scarf: 0x6ec6e8, x: 64, d: -42, face: 0, quest: true },
  { id: 'kid1', name: '小石头', jacket: 0xe08a2e, scarf: 0xc23b2e, scale: 0.68, route: [[-30, 40], [6, 40], [6, 34], [-24, 34]] },
  { id: 'auntie', name: '卖布的婶婶', jacket: 0x7d3c98, scarf: 0xffb7d5, route: [[-40, 41], [-6, 41], [-6, 47], [-36, 47]] },
  { id: 'farmer', name: '梯田老伯', jacket: 0x4f7d3a, scarf: 0xe3c878, route: [[-52, -58], [-30, -66], [-30, -84], [-58, -80]] },
  { id: 'singer', name: '唱山歌的妹子', jacket: 0xd94f70, scarf: 0xffffff, route: [[30, -42], [78, -42], [78, -50], [34, -50]] },
  { id: 'porter', name: '挑担的汉子', jacket: 0x5a6e8c, scarf: 0xc23b2e, route: [[44, 40], [60, 36], [64, 20], [64, -20], [58, -38], [44, 40]] },
];

A.buildVillagers = function buildVillagers(scene) {
  A.villagers = A.VILLAGERS.map(def => {
    const p = A.makePerson(def);
    if (def.scale) p.group.scale.setScalar(def.scale);
    const route = def.route ? def.route.map(([x, d]) => ({ x, z: CT.riverCentreZ(x) + d })) : null;
    const start = route ? route[0] : { x: def.x, z: CT.riverCentreZ(def.x) + def.d };
    p.group.position.set(start.x, CT.groundHeight(start.x, start.z), start.z);
    if (def.face !== undefined) p.group.rotation.y = def.face;
    scene.add(p.group);
    const nameTag = CT.textSprite(def.name, { size: 44, scale: 0.52, bg: 'rgba(10,38,44,0.72)' });
    nameTag.position.y = 2.85; p.group.add(nameTag);
    let marker = null;
    if (def.quest) {
      marker = CT.markerSprite('!', 'rgba(214,130,10,0.96)');
      marker.position.y = 3.7; p.group.add(marker);
    }
    return { def, person: p, route, wp: 1, wait: CT.rand(0, 3), marker, pos: p.group.position };
  });
  return A.villagers;
};

A.updateVillagers = function updateVillagers(dt, t, playerPos) {
  for (const v of A.villagers) {
    const p = v.person;
    if (v.marker) v.marker.position.y = 3.7 + Math.sin(t * 2.6) * 0.14;
    if (!v.route) { // quest givers face the player when close
      const d = CT.dist2d(p.group.position.x, p.group.position.z, playerPos.x, playerPos.z);
      if (d < 7) {
        const want = Math.atan2(playerPos.x - p.group.position.x, playerPos.z - p.group.position.z);
        let diff = want - p.group.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        p.group.rotation.y += diff * Math.min(1, dt * 5);
      }
      A.animateWalk(p, 0, dt, t);
      continue;
    }
    if (v.wait > 0) { v.wait -= dt; A.animateWalk(p, 0, dt, t); continue; }
    const target = v.route[v.wp % v.route.length];
    const dx = target.x - p.group.position.x, dz = target.z - p.group.position.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.8) { v.wp++; v.wait = CT.rand(1.5, 5); continue; }
    const speed = 1.7;
    p.group.position.x += dx / dist * speed * dt;
    p.group.position.z += dz / dist * speed * dt;
    p.group.position.y = CT.groundHeight(p.group.position.x, p.group.position.z);
    p.group.rotation.y = Math.atan2(dx, dz);
    A.animateWalk(p, speed, dt, t);
  }
};

// Wooden river boats drifting the bend with lanterns lit.
A.buildBoats = function buildBoats(scene) {
  A.boats = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.Group();
    const hullMat = matOf(0x7a4a26);
    part(new THREE.BoxGeometry(7.6, 0.9, 2.3), hullMat, 0, 0.45, 0, g);
    const bow = part(new THREE.ConeGeometry(1.16, 2.6, 4), hullMat, 5.0, 0.45, 0, g);
    bow.rotation.z = -Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.scale.z = 0.55;
    const stern = part(new THREE.ConeGeometry(1.16, 2.0, 4), hullMat, -4.7, 0.45, 0, g);
    stern.rotation.z = Math.PI / 2; stern.rotation.y = Math.PI / 4; stern.scale.z = 0.55;
    part(new THREE.BoxGeometry(7.9, 0.16, 2.55), matOf(0x9c6a38), 0, 0.95, 0, g);
    // arched canopy
    const canopy = part(new THREE.CylinderGeometry(1.5, 1.5, 3.6, 10, 1, true, 0, Math.PI),
      matOf(0xc9a86a, { side: THREE.DoubleSide }), -0.4, 1.05, 0, g);
    canopy.rotation.z = Math.PI / 2; canopy.rotation.y = Math.PI / 2;
    const boatman = A.makePerson({ jacket: 0x3c6e8c, basket: false });
    boatman.group.position.set(2.9, 0.95, 0); boatman.group.rotation.y = Math.PI / 2;
    boatman.armR.rotation.x = -0.9; g.add(boatman.group);
    const pole = part(new THREE.CylinderGeometry(0.045, 0.045, 4.4, 6), matOf(0x8a5a33), 3.4, 1.2, 0.9, g);
    pole.rotation.x = 0.5;
    for (const lx of [3.9, -3.9]) {
      part(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6), matOf(0x5d3c20), lx, 1.7, 0, g);
      const lan = part(new THREE.SphereGeometry(0.24, 10, 8), CT.world.lanternMat, lx, 2.7, 0, g);
      lan.scale.y = 1.25;
    }
    for (let c = 0; c < 3; c++)
      part(new THREE.CylinderGeometry(0.42, 0.42, 0.62, 9), matOf(0xb08a4f), -2.6 + c * 0.95, 1.32, 0.55, g);
    scene.add(g);
    A.boats.push({ group: g, x: CT.rand(-210, 210), lane: CT.pick([-6, 0, 6]),
      dir: i % 2 ? 1 : -1, speed: CT.rand(1.6, 2.6), phase: CT.rand(0, 6) });
  }
};

A.updateBoats = function updateBoats(dt, t) {
  for (const b of A.boats) {
    b.x += b.dir * b.speed * dt;
    if (b.x > 255) b.dir = -1;
    if (b.x < -255) b.dir = 1;
    const zc = CT.riverCentreZ(b.x) + b.lane;
    const slope = (CT.riverCentreZ(b.x + 3) - CT.riverCentreZ(b.x - 3)) / 6;
    b.group.position.set(b.x, Math.sin(t * 1.3 + b.phase) * 0.09 - 0.12, zc);
    b.group.rotation.y = Math.atan2(1, slope * b.dir) + (b.dir > 0 ? -Math.PI / 2 : Math.PI / 2)
      + (b.dir > 0 ? 0 : 0);
    b.group.rotation.y = -Math.atan(slope) + (b.dir > 0 ? 0 : Math.PI);
    b.group.rotation.z = Math.sin(t * 1.1 + b.phase) * 0.022;
  }
};

// Egrets circling the canyon + fireflies after dark.
A.buildWildlife = function buildWildlife(scene) {
  A.birds = [];
  const birdMat = matOf(0xffffff, { side: THREE.DoubleSide });
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    const wingGeo = new THREE.PlaneGeometry(1.5, 0.42);
    wingGeo.translate(0.75, 0, 0);
    const wl = new THREE.Mesh(wingGeo, birdMat);
    const wr = new THREE.Mesh(wingGeo, birdMat); wr.rotation.y = Math.PI;
    const bodyM = part(new THREE.ConeGeometry(0.16, 1.0, 6), birdMat, 0, 0, 0, g);
    bodyM.rotation.x = Math.PI / 2;
    g.add(wl); g.add(wr); scene.add(g);
    A.birds.push({ group: g, wl, wr, cx: CT.rand(-160, 170), cz: CT.rand(-70, 60),
      r: CT.rand(26, 74), h: CT.rand(34, 58), speed: CT.rand(0.05, 0.11) * (i % 2 ? 1 : -1),
      phase: CT.rand(0, 6.28) });
  }
  const N = 260;
  const pos = new Float32Array(N * 3);
  A.fireflyBase = [];
  for (let i = 0; i < N; i++) {
    const x = CT.rand(-120, 130);
    const d = CT.pick([CT.rand(20, 70), CT.rand(-70, -22)]);
    const z = CT.riverCentreZ(x) + d;
    const y = CT.terrainHeight(x, z) + CT.rand(0.6, 3.4);
    pos.set([x, y, z], i * 3);
    A.fireflyBase.push({ x, y, z, phase: CT.rand(0, 6.28) });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  A.fireflyMat = new THREE.PointsMaterial({ color: 0xffe98a, size: 0.42, transparent: true,
    opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  A.fireflies = new THREE.Points(geo, A.fireflyMat);
  scene.add(A.fireflies);
};

A.updateWildlife = function updateWildlife(dt, t, nightFactor) {
  for (const b of A.birds) {
    const a = b.phase + t * b.speed;
    b.group.position.set(b.cx + Math.cos(a) * b.r, b.h + Math.sin(t * 0.5 + b.phase) * 2.4,
      b.cz + Math.sin(a) * b.r);
    b.group.rotation.y = -a + (b.speed > 0 ? 0 : Math.PI);
    const flap = Math.sin(t * 7 + b.phase * 3) * 0.65;
    b.wl.rotation.z = flap; b.wr.rotation.z = -flap;
    b.group.visible = nightFactor < 0.75;
  }
  A.fireflyMat.opacity = nightFactor * (0.55 + Math.sin(t * 2.2) * 0.3);
  if (nightFactor > 0.03) {
    const pos = A.fireflies.geometry.attributes.position;
    A.fireflyBase.forEach((f, i) => {
      pos.setXYZ(i, f.x + Math.sin(t * 0.6 + f.phase) * 1.6,
        f.y + Math.sin(t * 1.1 + f.phase * 2) * 0.5,
        f.z + Math.cos(t * 0.5 + f.phase) * 1.6);
    });
    pos.needsUpdate = true;
  }
};
