// world.js — builds the Zangke canyon: terrain, river, stilt-house town,
// market, bridge, terraces, pagoda, waterfall and instanced vegetation.
'use strict';
CT.world = {};
const W = CT.world;
W.colliders = [];        // {x,z,r} circles the player cannot walk through
W.lanternMats = [];      // emissive materials lit at night
W.windowMats = [];
W.animated = [];         // fn(t, dt) hooks run every frame

const M = (color, opts) => new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {}));
W.mat = {
  wood: M(CT.PAL.wood), woodDark: M(CT.PAL.woodDark), pillar: M(CT.PAL.pillarRed),
  wallCream: M(CT.PAL.wallCream), wallWhite: M(CT.PAL.wallWhite),
  wallWood: M(0x9a6535), wallWoodDark: M(0x74451f), bambooWall: M(0xc2a15c),
  roofTeal: M(CT.PAL.roofTeal), roofTile: M(CT.PAL.roofTile), roofRed: M(CT.PAL.roofRed),
  stone: M(0x877f6e), stoneDark: M(0x5b564b),
};
W.lanternMat = new THREE.MeshLambertMaterial({ color: 0xe83c1e, emissive: 0xd92c08, emissiveIntensity: 0.35 });
W.windowMat = new THREE.MeshLambertMaterial({ color: 0xffe2a0, emissive: 0xffb84d, emissiveIntensity: 0.12 });
W.lanternMats.push(W.lanternMat); W.windowMats.push(W.windowMat);

function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  (parent || W.group).add(m); return m;
}
function cyl(rt, rb, h, seg, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  (parent || W.group).add(m); return m;
}
// Hip roof: a 4-sided cone squashed to the footprint, eaves kicked up by a rim.
function roof(w, d, h, mat, x, y, z, parent) {
  const g = new THREE.Group(); g.position.set(x, y, z); (parent || W.group).add(g);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.72, h, 4), mat);
  cone.rotation.y = Math.PI / 4; cone.scale.set(w, 1, d);
  cone.position.y = h / 2; cone.castShadow = true; g.add(cone);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(w * 1.04, 0.16, d * 1.04), mat);
  rim.position.y = 0.05; rim.castShadow = true; g.add(rim);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.34, 0.22, 0.3), mat);
  ridge.position.y = h + 0.02; g.add(ridge);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { // upturned eave tips
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.85, 5), mat);
    tip.position.set(sx * w * 0.52, 0.32, sz * d * 0.52);
    tip.rotation.z = -sx * 0.55; tip.rotation.x = sz * 0.55; tip.castShadow = true; g.add(tip);
  }
  return g;
}

// ---------- terrain with painted vertex colours ----------
W.buildTerrain = function buildTerrain() {
  const SIZE = 560, SEG = 210;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color(CT.PAL.sand), cGrass = new THREE.Color(CT.PAL.grass);
  const cDry = new THREE.Color(CT.PAL.grassDry), cForest = new THREE.Color(CT.PAL.forest);
  const cRock = new THREE.Color(CT.PAL.rock), cGold = new THREE.Color(CT.PAL.terraceGold);
  const cTerr = new THREE.Color(CT.PAL.terraceGreen), cBed = new THREE.Color(0x9c8a5e);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = CT.terrainHeight(x, z);
    pos.setY(i, h);
    const d = CT.riverDist(x, z), ad = Math.abs(d);
    const slope = Math.abs(CT.terrainHeight(x + 2.4, z) - h) + Math.abs(CT.terrainHeight(x, z + 2.4) - h);
    const n = CT.fbm(x * 0.045 + 11, z * 0.045, 3) * 0.5 + 0.5;
    tmp.copy(cGrass).lerp(cDry, n * 0.75).lerp(cForest, CT.smooth(h, 14, 34) * 0.8);
    if (h < 0.25) tmp.lerp(cBed, CT.smooth(0.25 - h, 0, 1.6));
    tmp.lerp(cSand, (1 - CT.smooth(ad, 15, 23)) * CT.smooth(h, -0.4, 0.5));
    // terrace bands cycle gold / mirror-water / green by step, ridges darker
    const terrMask = CT.smooth(-d, 34, 52) * (1 - CT.smooth(-d, 120, 155)) * (1 - CT.smooth(x, -18, 6));
    if (terrMask > 0.05 && slope < 2.2) {
      const step = Math.floor(h / 3.1), band = Math.abs(step) % 3;
      const bandCol = band === 0 ? cGold : band === 1 ? new THREE.Color(0x9fd4d8) : cTerr;
      tmp.lerp(bandCol, terrMask * 0.94);
      const frac = (h / 3.1) - step; // dark bund line at each terrace lip
      if (frac < 0.14) tmp.lerp(new THREE.Color(0x5d4a22), terrMask * 0.55);
    }
    // town ground patchwork: warm earth yards between grass plots
    const townGround = CT.smooth(d, 24, 34) * (1 - CT.smooth(d, 88, 112))
      * CT.smooth(x, -112, -96) * (1 - CT.smooth(x, 46, 68));
    if (townGround > 0.05) {
      const plot = CT.fbm(x * 0.09 + 31, z * 0.09, 2) * 0.5 + 0.5;
      tmp.lerp(new THREE.Color(0x8a6538), townGround * CT.smooth(plot, 0.42, 0.72) * 0.62);
      tmp.lerp(new THREE.Color(0x3f9142), townGround * (1 - CT.smooth(plot, 0.3, 0.55)) * 0.5);
    }
    // pebble band where beach meets grass
    tmp.lerp(new THREE.Color(0x9a8d76), (1 - CT.smooth(Math.abs(ad - 21.5), 1.2, 3.4)) * 0.55);
    // stone-slab streets: market street, dock lane, cottage lane, bridge path
    const street = (1 - CT.smooth(Math.abs(d - 40), 3.4, 6.2)) * CT.smooth(x, -104, -92) * (1 - CT.smooth(x, 52, 66));
    const dockLane = (1 - CT.smooth(Math.abs(x + 8), 3, 5.6)) * CT.smooth(d, 18, 26) * (1 - CT.smooth(d, 44, 52));
    const bridgePath = (1 - CT.smooth(Math.abs(x - CT.BRIDGE_X), 3.4, 6)) * CT.smooth(ad, 26, 40) * (1 - CT.smooth(ad, 62, 84));
    const slab = 0.5 + 0.5 * Math.sin(x * 1.9) * Math.sin(z * 1.9);
    tmp.lerp(new THREE.Color(0x9c7f56).offsetHSL(0, 0, slab * 0.05 - 0.025),
      Math.max(street, dockLane, bridgePath) * 0.92);
    tmp.lerp(cRock, CT.smooth(slope, 1.5, 3.4) * 0.9);
    tmp.offsetHSL(0, 0.02, (CT.fbm(x * 0.3, z * 0.3, 2)) * 0.045);
    colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const ground = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
  ground.receiveShadow = true;
  W.group.add(ground);
};

// ---------- river: animated shader ribbon following the bend ----------
W.buildRiver = function buildRiver() {
  const pts = [];
  for (let x = -285; x <= 285; x += 7) pts.push(x);
  const verts = [], uvs = [], idx = [];
  pts.forEach((x, i) => {
    const zc = CT.riverCentreZ(x);
    const dz = (CT.riverCentreZ(x + 2) - CT.riverCentreZ(x - 2)) / 4;
    const inv = 1 / Math.hypot(1, dz);
    const nx = -dz * inv, nz = inv, half = 17.5;
    verts.push(x - nx * half, 0, zc - nz * half, x + nx * half, 0, zc + nz * half);
    uvs.push(0, i * 0.55, 1, i * 0.55);
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  W.waterUniforms = { uTime: { value: 0 }, uNight: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    transparent: true, uniforms: W.waterUniforms,
    vertexShader: 'varying vec2 vUv; varying vec3 vPos;' +
      'void main(){ vUv=uv; vPos=(modelMatrix*vec4(position,1.0)).xyz;' +
      ' gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: [
      'varying vec2 vUv; varying vec3 vPos; uniform float uTime; uniform float uNight;',
      'float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }',
      'void main(){',
      ' float flow = sin(vUv.y*7.0 - uTime*1.7 + sin(vUv.x*22.0)*1.3)*0.5+0.5;',
      ' float sparkle = step(0.978, hash(floor(vec2(vUv.x*110.0, vUv.y*64.0 - uTime*2.6))));',
      ' vec3 deep = vec3(0.035,0.38,0.40); vec3 shallow = vec3(0.16,0.72,0.66);',
      ' vec3 col = mix(deep, shallow, flow*0.55 + (1.0-abs(vUv.x-0.5)*2.0)*0.25);',
      ' col += sparkle * vec3(0.55,0.6,0.5) * (1.0-uNight*0.75);',
      ' float edge = smoothstep(0.0,0.10,vUv.x)*smoothstep(1.0,0.90,vUv.x);',
      ' col = mix(col, vec3(0.05,0.13,0.24), uNight*0.62);',
      ' gl_FragColor = vec4(col, 0.86*edge + 0.10); }',
    ].join('\n'),
  });
  const river = new THREE.Mesh(geo, mat);
  river.position.y = CT.WATER_Y;
  W.group.add(river);
  W.animated.push(t => { W.waterUniforms.uTime.value = t; });
};

// ---------- one stilt house (diaojiaolou) ----------
W.buildHouse = function buildHouse(x, z, rotY, scale, roofMat, wallMat) {
  const g = new THREE.Group();
  const gy = CT.terrainHeight(x, z);
  g.position.set(x, gy, z); g.rotation.y = rotY; g.scale.setScalar(scale || 1);
  W.group.add(g);
  const w = CT.rand(4.6, 6.4), d = CT.rand(4.2, 5.6), wallH = CT.rand(2.6, 3.4);
  const stilt = CT.rand(1.5, 2.6); // tall diaojiaolou stilts, visible from the river
  for (const sx of [-1, 0, 1]) for (const sz of [-1, 1])
    cyl(0.14, 0.17, stilt + 1.2, 6, W.mat.woodDark, sx * (w / 2 - 0.35), stilt / 2 - 0.35, sz * (d / 2 - 0.35), g);
  for (const sx of [-1, 1]) { // diagonal braces under the deck
    const brace = box(0.13, stilt * 1.25, 0.13, W.mat.woodDark, sx * (w / 2 - 0.4), stilt / 2, d / 2 - 0.35, g);
    brace.rotation.z = sx * 0.6;
  }
  box(w + 0.9, 0.24, d + 1.7, W.mat.wood, 0, stilt, 0.55, g);                    // deck + front balcony
  for (let i = -3; i <= 3; i++) box(0.1, 0.78, 0.1, W.mat.woodDark, i * (w / 6.4), stilt + 0.5, d / 2 + 1.32, g);
  box(w + 0.7, 0.11, 0.11, W.mat.woodDark, 0, stilt + 0.9, d / 2 + 1.32, g);
  const wall = wallMat || CT.pick([W.mat.wallWood, W.mat.wallWoodDark, W.mat.bambooWall, W.mat.wallCream]);
  box(w, wallH, d, wall, 0, stilt + wallH / 2, 0, g);
  for (let i = 1; i <= 3; i++) // horizontal plank seams
    box(w + 0.06, 0.09, d + 0.06, W.mat.woodDark, 0, stilt + wallH * i / 4, 0, g);
  // timber frame corners + door + glowing lattice windows
  for (const sx of [-1, 1]) box(0.24, wallH, 0.24, W.mat.woodDark, sx * w / 2, stilt + wallH / 2, d / 2, g);
  box(0.95, 1.9, 0.1, W.mat.pillar, CT.rand(-1, 1), stilt + 0.95, d / 2 + 0.03, g);
  for (const wx of [-w / 4 - 0.6, w / 4 + 0.6]) {
    const win = box(0.9, 1.0, 0.08, W.windowMat, wx, stilt + wallH * 0.58, d / 2 + 0.03, g);
    win.castShadow = false;
    box(0.07, 1.0, 0.1, W.mat.woodDark, wx, stilt + wallH * 0.58, d / 2 + 0.05, g);
    box(0.9, 0.07, 0.1, W.mat.woodDark, wx, stilt + wallH * 0.58, d / 2 + 0.05, g);
  }
  // firewood stack + water jar under the house
  for (let i = 0; i < 4; i++)
    cyl(0.11, 0.11, 1.1, 6, W.mat.wood, -w / 2 + 0.8, 0.22 + (i > 1 ? 0.24 : 0), d / 2 + 0.5, g)
      .rotation.z = Math.PI / 2;
  cyl(0.34, 0.44, 0.8, 9, M(0x6e4a35), w / 2 - 0.7, 0.4, d / 2 + 0.55, g);
  roof(w + 1.5, d + 1.5, CT.rand(1.7, 2.3), roofMat || CT.pick([W.mat.roofTeal, W.mat.roofTile, W.mat.roofRed]),
    0, stilt + wallH, 0, g);
  // a lantern by the door
  const lan = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), W.lanternMat);
  lan.scale.y = 1.25; lan.position.set(w / 2 - 0.3, stilt + wallH - 0.35, d / 2 + 0.42); g.add(lan);
  W.colliders.push({ x, z, r: Math.max(w, d) * 0.52 * (scale || 1) });
  return g;
};

// Street of houses + market stalls along the south bank.
W.buildTown = function buildTown() {
  // riverfront stilt row overhanging the beach — the postcard skyline
  for (let x = -84; x <= 40; x += 10.5) {
    if (x > -30 && x < 14) continue;                       // market + dock opening
    const z = CT.riverCentreZ(x) + 31 + CT.rand(-1, 1);
    W.buildHouse(x + CT.rand(-1, 1), z, Math.PI + CT.rand(-0.06, 0.06), CT.rand(0.95, 1.2));
  }
  // two rows facing the river street (d = 40), gaps for the market square
  for (let x = -88; x <= 44; x += 8.6) {
    if (x > -26 && x < 10) continue;                       // market square gap
    const z = CT.riverCentreZ(x) + 47 + CT.rand(-1.5, 1.5);
    W.buildHouse(x + CT.rand(-1, 1), z, Math.PI + CT.rand(-0.08, 0.08), CT.rand(0.9, 1.15));
  }
  for (let x = -80; x <= 40; x += 11) {
    if (x > -20 && x < 22) continue;
    const z = CT.riverCentreZ(x) + 62 + CT.rand(-2, 2);
    W.buildHouse(x + CT.rand(-1.5, 1.5), z, Math.PI + CT.rand(-0.15, 0.15), CT.rand(0.95, 1.3));
  }
  for (let x = -70; x <= 30; x += 13) {                    // back row up the slope
    const z = CT.riverCentreZ(x) + 80 + CT.rand(-3, 3);
    W.buildHouse(x, z, Math.PI + CT.rand(-0.3, 0.3), CT.rand(0.9, 1.2));
  }
  // north-bank village
  for (let x = 16; x <= 92; x += 10.5) {
    const z = CT.riverCentreZ(x) - 46 + CT.rand(-2, 2);
    W.buildHouse(x + CT.rand(-1, 1), z, CT.rand(-0.1, 0.1), CT.rand(0.9, 1.2));
  }
  for (let x = 24; x <= 86; x += 12) {
    const z = CT.riverCentreZ(x) - 62 + CT.rand(-2, 2);
    W.buildHouse(x, z, CT.rand(-0.2, 0.2), CT.rand(0.95, 1.25));
  }
  W.buildMarket();
  W.buildDock();
  W.buildBridge();
  W.buildPagoda();
  W.buildWaterfall();
  W.buildCottage();
  W.buildGreatBridge();
};

// Market square: stalls with striped awnings, crates, lantern strings.
W.buildMarket = function buildMarket() {
  const stalls = [
    { x: -18, d: 38, label: '珍珠收购', awn: 0xc23b2e, main: true },
    { x: -10, d: 44, label: '江鲜鱼摊', awn: 0x2e7d9e },
    { x: 2, d: 45, label: '刺梨酒', awn: 0xe08a2e },
    { x: 8, d: 37, label: '苗绣布艺', awn: 0x7d3c98 },
    { x: -24, d: 45, label: '梯田米', awn: 0x4f9e4d },
    { x: -14, d: 36, label: '酸汤鱼', awn: 0xd35400 },
    { x: 12, d: 43, label: '银饰铺', awn: 0x5d6d7e },
    { x: -27, d: 37, label: '蚌壳工艺', awn: 0x8a6a9e },
    { x: 5, d: 35, label: '糍粑摊', awn: 0xb7950b },
  ];
  W.stallPos = null;
  for (const s of stalls) {
    const z = CT.riverCentreZ(s.x) + s.d;
    const gy = CT.terrainHeight(s.x, z);
    const g = new THREE.Group(); g.position.set(s.x, gy, z); g.rotation.y = Math.PI; W.group.add(g);
    box(3.4, 0.9, 1.5, W.mat.wood, 0, 0.75, 0, g);                              // counter
    for (const sx of [-1.55, 1.55]) cyl(0.07, 0.07, 2.7, 6, W.mat.woodDark, sx, 1.35, 0.6, g);
    for (const sx of [-1.55, 1.55]) cyl(0.07, 0.07, 2.3, 6, W.mat.woodDark, sx, 1.15, -0.7, g);
    const awnMat = M(s.awn);
    for (let i = 0; i < 5; i++) {                                               // striped awning
      const strip = box(0.74, 0.07, 2.3, i % 2 ? M(0xf7efe0) : awnMat, -1.48 + i * 0.74, 2.62, -0.05, g);
      strip.rotation.x = 0.24;
    }
    for (let i = 0; i < 4; i++) {                                               // goods on counter
      const good = new THREE.Mesh(new THREE.SphereGeometry(0.21, 8, 7),
        M(CT.pick([0xffc93c, 0xff8fa3, 0x9be15d, 0xff7b54, 0x6ec6e8])));
      good.position.set(-1.2 + i * 0.8, 1.38, CT.rand(-0.3, 0.3)); good.castShadow = true; g.add(good);
    }
    for (let i = 0; i < 3; i++) // crates, sacks and jars piled beside the counter
      box(0.72, 0.72, 0.72, i % 2 ? W.mat.wood : M(0xb59a72),
        2.25 + (i === 2 ? 0 : CT.rand(-0.15, 0.15)), 0.37 + (i === 2 ? 0.72 : 0), CT.rand(-0.5, 0.5), g)
        .rotation.y = CT.rand(-0.3, 0.3);
    cyl(0.42, 0.5, 0.95, 9, M(0x7c4a24), -2.3, 0.48, 0.35, g);              // barrel
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.5, 9, 8), M(0xcbb27f));
    sack.scale.y = 0.82; sack.position.set(-2.25, 0.4, -0.65); sack.castShadow = true; g.add(sack);
    const flagPole = cyl(0.05, 0.05, 4.6, 6, W.mat.woodDark, 2.05, 2.3, 0.9, g);
    flagPole.castShadow = false;
    const flag = box(0.62, 1.7, 0.05, awnMat, 2.38, 3.55, 0.9, g);           // vertical shop banner
    flag.castShadow = false;
    W.animated.push(t => { flag.rotation.y = Math.sin(t * 2.2 + s.x) * 0.28; });
    const sign = CT.textSprite(s.label, { size: 52, scale: 0.62 });
    sign.position.set(0, 3.35, 0.4); g.add(sign);
    for (const sx of [-1.7, 1.7]) {
      const lan = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), W.lanternMat);
      lan.scale.y = 1.25; lan.position.set(sx, 2.25, 0.75); g.add(lan);
    }
    W.colliders.push({ x: s.x, z, r: 2.1 });
    if (s.main) W.stallPos = { x: s.x, z: z - 2.6 };
  }
  // lantern strings along the market street, wires and all
  const lanGeo = new THREE.SphereGeometry(0.15, 8, 7);
  const wirePts = [], lanPts = [];
  for (const dOff of [35.5, 48.5]) {
    for (let sx = -30; sx < 16; sx += 11.5) {
      const zA = CT.riverCentreZ(sx) + dOff, zB = CT.riverCentreZ(sx + 11.5) + dOff;
      const yA = CT.terrainHeight(sx, zA) + 4.9, yB = CT.terrainHeight(sx + 11.5, zB) + 4.9;
      let prev = null;
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const px = sx + 11.5 * t, pz = CT.lerp(zA, zB, t);
        const py = CT.lerp(yA, yB, t) - Math.sin(t * Math.PI) * 0.85;
        if (prev) wirePts.push(prev[0], prev[1], prev[2], px, py, pz);
        prev = [px, py, pz];
        if (i > 0 && i < 8) lanPts.push([px, py - 0.3, pz]);
      }
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePts, 3));
  W.group.add(new THREE.LineSegments(wireGeo,
    new THREE.LineBasicMaterial({ color: 0x3a2c1c, transparent: true, opacity: 0.8 })));
  const inst = new THREE.InstancedMesh(lanGeo, W.lanternMat, lanPts.length);
  const mtx = new THREE.Matrix4();
  lanPts.forEach((p, i) => { mtx.makeScale(1, 1.3, 1); mtx.setPosition(p[0], p[1], p[2]); inst.setMatrixAt(i, mtx); });
  W.group.add(inst);
  // cross strings over the plaza so the market glows as one canopy at night
  const crossPts = [];
  for (const sx of [-26, -14, -2, 10]) {
    const zA = CT.riverCentreZ(sx) + 34, zB = CT.riverCentreZ(sx) + 50;
    const yA = CT.terrainHeight(sx, zA) + 5.4, yB = CT.terrainHeight(sx, zB) + 5.4;
    for (let i = 1; i < 9; i++) {
      const t = i / 9;
      crossPts.push([sx, CT.lerp(yA, yB, t) - Math.sin(t * Math.PI) * 0.95 - 0.3, CT.lerp(zA, zB, t)]);
    }
  }
  const crossInst = new THREE.InstancedMesh(lanGeo, W.lanternMat, crossPts.length);
  crossPts.forEach((p, i) => { mtx.makeScale(1, 1.3, 1); mtx.setPosition(p[0], p[1], p[2]); crossInst.setMatrixAt(i, mtx); });
  W.group.add(crossInst);
  // plaza: stone circle + big banyan tree + stone lanterns
  const plazaZ = CT.riverCentreZ(-8) + 40;
  {
    const bx = -16, bz = CT.riverCentreZ(bx) + 49, by = CT.terrainHeight(bx, bz);
    cyl(0.55, 0.95, 4.6, 8, W.mat.woodDark, bx, by + 2.3, bz);
    for (let i = 0; i < 7; i++) { // aerial roots
      const a = i / 7 * Math.PI * 2;
      cyl(0.07, 0.1, 3.4, 5, W.mat.woodDark, bx + Math.cos(a) * 2.6, by + 1.7, bz + Math.sin(a) * 2.6);
    }
    for (let i = 0; i < 6; i++) {
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(CT.rand(2.6, 3.8), 1),
        M(i % 2 ? 0x1e6636 : 0x2e7d32));
      canopy.position.set(bx + CT.rand(-3.4, 3.4), by + CT.rand(5.4, 7.6), bz + CT.rand(-3.4, 3.4));
      canopy.scale.y = 0.72; canopy.castShadow = true; W.group.add(canopy);
    }
    W.colliders.push({ x: bx, z: bz, r: 1.6 });
  }
  const plaza = cyl(6.6, 6.6, 0.18, 28, M(0xbf9f68), -8, CT.terrainHeight(-8, plazaZ) + 0.05, plazaZ);
  plaza.castShadow = false;
  W.plazaPos = { x: -8, z: plazaZ };
};

// Wooden fishing dock reaching into the river.
W.buildDock = function buildDock() {
  const x = CT.DOCK_X, zc = CT.riverCentreZ(x);
  const g = new THREE.Group(); W.group.add(g);
  for (let d = 5; d <= 26; d += 2.1)
    box(4.4, 0.18, 2.0, d % 4 < 2 ? W.mat.wood : W.mat.woodDark, x, 1.16, zc + d, g);
  for (let d = 6; d <= 26; d += 5) for (const sx of [-1.9, 1.9])
    cyl(0.14, 0.16, 2.6, 6, W.mat.woodDark, x + sx, 0, zc + d, g);
  for (const sx of [-2.05, 2.05]) box(0.12, 0.12, 21, W.mat.woodDark, x + sx, 2.05, zc + 15.5, g);
  const sign = CT.textSprite('🎣 钓鱼码头', { size: 50, scale: 0.7 });
  sign.position.set(x, 3.6, zc + 24); g.add(sign);
  const lan = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), W.lanternMat);
  lan.scale.y = 1.25; lan.position.set(x - 2, 2.7, zc + 6); g.add(lan);
  cyl(0.07, 0.07, 1.7, 6, W.mat.woodDark, x - 2, 1.9, zc + 6, g);
  W.dockEnd = { x, z: zc + 7 };
};

// Stone arch bridge to the north bank, with a covered pavilion mid-span.
W.buildBridge = function buildBridge() {
  const x = CT.BRIDGE_X, zc = CT.riverCentreZ(x);
  const g = new THREE.Group(); W.group.add(g);
  for (let d = -33; d <= 33; d += 3) {
    const y = CT.bridgeDeckY(x, zc + d);
    const seg = box(6.4, 0.55, 3.3, (d / 3) % 2 ? W.mat.wood : W.mat.woodDark, x, y - 0.28, zc + d, g);
    seg.rotation.x = Math.atan2(CT.bridgeDeckY(x, zc + d + 2) - CT.bridgeDeckY(x, zc + d - 2), 4);
    box(6.7, 0.34, 0.5, W.mat.woodDark, x, y - 0.72, zc + d, g); // cross beam under deck
    for (const sx of [-3, 3]) {
      box(0.3, 0.16, 3.3, W.mat.woodDark, x + sx, y + 1.02, zc + d, g);   // handrail
      box(0.62, 0.14, 3.3, W.mat.wood, x + sx * 0.88, y + 0.52, zc + d, g); // corridor bench
      const post = cyl(0.11, 0.13, 2.5, 6, W.mat.pillar, x + sx, y + 1.25, zc + d, g);
      post.castShadow = false;
      if (Math.abs(d % 12) < 1.6) { // lanterns along the corridor
        const lan = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 8), W.lanternMat);
        lan.scale.y = 1.25; lan.position.set(x + sx, y + 2.15, zc + d); g.add(lan);
      }
    }
  }
  // long corridor roof over the whole span — a true wind-and-rain bridge
  for (let d = -30; d <= 30; d += 6) {
    if (Math.abs(d) < 7) continue; // crown pavilion sits here
    const y = CT.bridgeDeckY(x, zc + d);
    roof(7.6, 6.6, 2.05, (d / 6) % 2 ? W.mat.roofTile : W.mat.roofTeal, x, y + 2.55, zc + d, g);
  }
  for (const d of [-16, 0, 16]) {  // piers
    const y = CT.bridgeDeckY(x, zc + d);
    box(4.6, y + 2.5, 2.4, W.mat.stoneDark, x, (y - 2.5) / 2, zc + d, g);
  }
  // pavilion at the crown
  const cy = CT.bridgeDeckY(x, zc);
  for (const sx of [-2.6, 2.6]) for (const sz of [-2.6, 2.6])
    cyl(0.16, 0.16, 3.4, 8, W.mat.pillar, x + sx, cy + 1.7, zc + sz, g);
  roof(8.6, 8.6, 2.6, W.mat.roofTeal, x, cy + 3.4, zc, g);
  roof(5.4, 5.4, 1.9, W.mat.roofTeal, x, cy + 5.6, zc, g);
  const sign = CT.textSprite('牂牁江风雨桥', { size: 54, scale: 0.85 });
  sign.position.set(x, cy + 4.4, zc + 4.6); g.add(sign);
  for (const sx of [-2.6, 2.6]) {
    const lan = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), W.lanternMat);
    lan.scale.y = 1.25; lan.position.set(x + sx, cy + 2.9, zc + 2.6); g.add(lan);
  }
  W.bridgeMid = { x, z: zc, y: cy };
};

// Seven-storey pagoda on the east hill — the town's landmark.
W.buildPagoda = function buildPagoda() {
  const x = 122, z = CT.riverCentreZ(x) + 64;
  const gy = CT.terrainHeight(x, z);
  const g = new THREE.Group(); g.position.set(x, gy, z); W.group.add(g);
  cyl(7, 8.4, 1.6, 8, W.mat.stone, 0, 0.4, 0, g);
  let y = 1.2, w = 6.4;
  for (let i = 0; i < 7; i++) {
    box(w, 2.5, w, i % 2 ? W.mat.wallWhite : W.mat.wallCream, 0, y + 1.25, 0, g);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      cyl(0.15, 0.15, 2.5, 6, W.mat.pillar, sx * w / 2, y + 1.25, sz * w / 2, g);
    const win = box(1.0, 1.5, 0.1, W.windowMat, 0, y + 1.3, w / 2 + 0.03, g);
    win.castShadow = false;
    roof(w + 2.6, w + 2.6, 1.5, W.mat.roofTeal, 0, y + 2.5, 0, g);
    y += 3.55; w *= 0.86;
  }
  cyl(0.09, 0.16, 3.2, 6, M(0xc9a227), 0, y + 1.6, 0, g);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10),
    new THREE.MeshLambertMaterial({ color: 0xffc93c, emissive: 0xcc8800, emissiveIntensity: 0.5 }));
  orb.position.y = y + 3.4; g.add(orb);
  W.lanternMats.push(orb.material);
  const sign = CT.textSprite('云海塔', { size: 56, scale: 0.8 });
  sign.position.set(0, 6, w + 3.4); g.add(sign);
  W.colliders.push({ x, z, r: 5.2 });
  W.pagodaPos = { x, z, y: gy };
};

// Waterfall pouring off the north-west cliff into a plunge pool.
W.buildWaterfall = function buildWaterfall() {
  const x = -148, z = CT.riverCentreZ(x) - 52;
  const topY = CT.terrainHeight(x, z - 14) + 6;
  const g = new THREE.Group(); W.group.add(g);
  const fallMat = new THREE.MeshLambertMaterial({
    color: 0xbfeef2, transparent: true, opacity: 0.62, emissive: 0x3d7d8c, emissiveIntensity: 0.35,
    side: THREE.DoubleSide, depthWrite: false,
  });
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(9, topY, 1, 12), fallMat);
  fall.position.set(x, topY / 2, z); fall.rotation.x = 0.13; g.add(fall);
  const fall2 = new THREE.Mesh(new THREE.PlaneGeometry(5, topY * 0.92), fallMat);
  fall2.position.set(x + 6.5, topY * 0.46, z + 2); fall2.rotation.x = 0.16; g.add(fall2);
  const pool = cyl(11, 12.5, 0.5, 20, M(CT.PAL.riverDeep), x, 0.1, z + 9, g);
  pool.castShadow = false;
  // drifting mist puffs at the base
  const mistMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.34, depthWrite: false });
  const puffs = [];
  for (let i = 0; i < 9; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(CT.rand(2.2, 4.2), 10, 8), mistMat);
    p.position.set(x + CT.rand(-7, 7), CT.rand(0.8, 3.2), z + CT.rand(4, 13));
    p.scale.y = 0.55; g.add(p); puffs.push(p);
  }
  W.animated.push(t => { puffs.forEach((p, i) => { p.position.y += Math.sin(t * 0.7 + i * 1.7) * 0.0035; }); });
  const sign = CT.textSprite('悬瀑', { size: 54, scale: 0.75 });
  sign.position.set(x, 9, z + 16); g.add(sign);
  W.waterfallPos = { x, z: z + 14 };
};

// The player's cottage: three upgrade tiers toggle prebuilt dressing.
W.buildCottage = function buildCottage() {
  const x = 16, z = CT.riverCentreZ(x) + 46;
  const gy = CT.terrainHeight(x, z);
  const g = new THREE.Group(); g.position.set(x, gy, z); g.rotation.y = Math.PI; W.group.add(g);
  W.cottagePos = { x, z: z - 4.6 };
  box(6.4, 3.1, 5.6, W.mat.wallCream, 0, 1.55 + 0.7, 0, g);
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    cyl(0.14, 0.16, 1.4, 6, W.mat.woodDark, sx * 2.8, 0.35, sz * 2.4, g);
  box(7.2, 0.22, 6.4, W.mat.wood, 0, 0.78, 0, g);
  box(1.1, 2.1, 0.12, W.mat.pillar, 0, 1.95, 2.83, g);
  for (const wx of [-1.9, 1.9]) {
    const win = box(1.0, 1.1, 0.09, W.windowMat, wx, 2.6, 2.83, g); win.castShadow = false;
  }
  roof(8.6, 7.8, 2.5, W.mat.roofRed, 0, 3.8, 0, g);
  const sign = CT.textSprite('🏡 我的小屋', { size: 50, scale: 0.72 });
  sign.position.set(0, 5.1, 3.4); g.add(sign);
  W.colliders.push({ x, z, r: 4.4 });
  // tier 1: fence, garden rows, lantern pair
  const t1 = new THREE.Group(); g.add(t1);
  for (let i = -4; i <= 4; i++) {
    if (Math.abs(i) < 1) continue;
    box(0.14, 0.95, 0.14, W.mat.wood, i * 1.05, 0.48, 5.6, t1);
  }
  box(9.4, 0.13, 0.13, W.mat.wood, 0, 0.82, 5.6, t1);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
    const crop = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.75, 6), M(r % 2 ? 0x7fbf4e : 0xff8fa3));
    crop.position.set(-6.4 + i * 0.95, 0.38, 3.4 + r * 1.15); crop.castShadow = true; t1.add(crop);
  }
  for (const sx of [-2.2, 2.2]) {
    cyl(0.07, 0.07, 2.5, 6, W.mat.woodDark, sx, 1.25, 4.6, t1);
    const lan = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), W.lanternMat);
    lan.scale.y = 1.25; lan.position.set(sx, 2.65, 4.6); t1.add(lan);
  }
  // tier 2: second storey + balcony
  const t2 = new THREE.Group(); g.add(t2);
  box(5.2, 2.5, 4.6, W.mat.wallWhite, 0, 5.0, 0, t2);
  for (const wx of [-1.4, 1.4]) {
    const win = box(0.95, 1.05, 0.09, W.windowMat, wx, 5.2, 2.33, t2); win.castShadow = false;
  }
  box(6.4, 0.2, 1.6, W.mat.wood, 0, 3.95, 3.0, t2);
  for (let i = -3; i <= 3; i++) box(0.11, 0.8, 0.11, W.mat.woodDark, i * 0.95, 4.45, 3.7, t2);
  box(6.4, 0.11, 0.11, W.mat.woodDark, 0, 4.85, 3.7, t2);
  roof(7.4, 6.6, 2.3, W.mat.roofTeal, 0, 6.25, 0, t2);
  // tier 3: golden roof trim, big lanterns, pearl sign
  const t3 = new THREE.Group(); g.add(t3);
  const gold = M(0xc9a227);
  box(7.6, 0.34, 0.5, gold, 0, 8.62, 0, t3);
  for (const sx of [-3.4, 3.4]) {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10),
      new THREE.MeshLambertMaterial({ color: 0xffc93c, emissive: 0xcc8800, emissiveIntensity: 0.45 }));
    orb.position.set(sx, 8.75, 0); t3.add(orb); W.lanternMats.push(orb.material);
    cyl(0.08, 0.08, 3.4, 6, W.mat.pillar, sx * 1.25, 1.7, 5.4, t3);
    const big = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), W.lanternMat);
    big.scale.y = 1.2; big.position.set(sx * 1.25, 3.75, 5.4); t3.add(big);
  }
  const pearlSign = CT.textSprite('✨ 珍珠小屋', { size: 56, scale: 0.9 });
  pearlSign.position.set(0, 7.4, 3.6); t3.add(pearlSign);
  W.cottageTiers = [t1, t2, t3];
  W.setCottageTier = function setCottageTier(level) {
    W.cottageTiers.forEach((t, i) => { t.visible = level > i; });
  };
  W.setCottageTier(0);
};

// Distant twin-tower suspension bridge silhouetted in the east haze —
// a nod to the Huajiang canyon bridge the limited pearl is named for.
W.buildGreatBridge = function buildGreatBridge() {
  const x = 238, zc = CT.riverCentreZ(x);
  const g = new THREE.Group(); W.group.add(g);
  const steel = M(0x8fa8b5);
  box(3.2, 1.6, 230, steel, x, 34, zc, g);
  for (const dz of [-52, 52]) {
    for (const sx of [-2.6, 2.6]) box(2.2, 78, 2.2, steel, x + sx, 30, zc + dz, g);
    box(7.4, 2.4, 2.4, steel, x, 62, zc + dz, g);
    box(7.4, 2.4, 2.4, steel, x, 40, zc + dz, g);
  }
  const cableMat = new THREE.LineBasicMaterial({ color: 0xd7e6ec, transparent: true, opacity: 0.85 });
  for (const sx of [-2.6, 2.6]) {
    const pts = [];
    for (let dz = -115; dz <= 115; dz += 5) {
      const sag = 68 - 30 * Math.exp(-Math.pow(Math.abs(dz) / 46, 2)) - CT.smooth(Math.abs(dz), 52, 115) * 26;
      pts.push(new THREE.Vector3(x + sx, Math.max(sag, 36), zc + dz));
    }
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
  }
  W.greatBridgePos = { x, z: zc };
};

// ---------- instanced vegetation & rocks ----------
W.scatterNature = function scatterNature() {
  const dummy = new THREE.Object3D();
  const spots = [];
  let guard = 0;
  while (spots.length < 1500 && guard++ < 40000) {
    const x = CT.rand(-255, 255), z = CT.rand(-255, 255);
    const d = CT.riverDist(x, z), ad = Math.abs(d);
    const h = CT.terrainHeight(x, z);
    if (ad < 21 || h < 0.6 || h > 58) continue;
    if (d > 22 && d < 100 && x > -115 && x < 52 && CT.rng() < 0.93) continue;   // keep town clear
    if (d < -26 && d > -95 && x > 0 && x < 105 && CT.rng() < 0.9) continue;     // north village
    if (Math.abs(x - CT.BRIDGE_X) < 7 && ad < 46) continue;
    // keep the terrace bands readable: only sparse trees on the steps
    if (d < -34 && d > -150 && x < 4 && x > -165 && CT.rng() < 0.86) continue;
    const slope = Math.abs(CT.terrainHeight(x + 2, z) - h);
    if (slope > 2.6) continue;
    spots.push({ x, z, h, s: CT.rand(0.75, 1.7) * (h > 30 ? 0.8 : 1) });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.2, 6);
  const canopyGeo = new THREE.IcosahedronGeometry(1.65, 1);
  const trunks = new THREE.InstancedMesh(trunkGeo, M(0x6b4423), spots.length);
  const canopies = new THREE.InstancedMesh(canopyGeo,
    new THREE.MeshLambertMaterial({ color: 0xffffff }), spots.length);
  const cA = new THREE.Color(0x1e6636), cB = new THREE.Color(0x3d8f3a), cC = new THREE.Color(0xbf621f);
  const cc = new THREE.Color();
  spots.forEach((p, i) => {
    dummy.position.set(p.x, p.h + 1.0 * p.s, p.z);
    dummy.scale.setScalar(p.s); dummy.rotation.set(0, CT.rng() * 6.28, 0);
    dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.y = p.h + (2.2 + 1.25) * p.s;
    dummy.scale.set(p.s, p.s * CT.rand(0.95, 1.45), p.s);
    dummy.updateMatrix(); canopies.setMatrixAt(i, dummy.matrix);
    cc.copy(cA).lerp(cB, CT.rng()); if (CT.rng() < 0.07) cc.lerp(cC, 0.75);
    canopies.setColorAt(i, cc);
  });
  trunks.castShadow = true; canopies.castShadow = true;
  W.group.add(trunks); W.group.add(canopies);
  // second, offset canopy blob per broadleaf so crowns stop reading as lollipops
  const canopies2 = new THREE.InstancedMesh(canopyGeo,
    new THREE.MeshLambertMaterial({ color: 0xffffff }), spots.length);
  spots.forEach((p, i) => {
    dummy.position.set(p.x + 0.9 * p.s, p.h + 3.1 * p.s, p.z + 0.5 * p.s);
    dummy.scale.set(p.s * 0.72, p.s * 0.85, p.s * 0.72);
    dummy.rotation.set(0, CT.rng() * 6.28, 0);
    dummy.updateMatrix(); canopies2.setMatrixAt(i, dummy.matrix);
    cc.copy(cA).lerp(cB, CT.rng()); if (CT.rng() < 0.09) cc.lerp(cC, 0.7);
    canopies2.setColorAt(i, cc);
  });
  canopies2.castShadow = true; W.group.add(canopies2);
  // pines on the high slopes: three stacked cones, instanced per layer
  const pineSpots = spots.filter(p => p.h > 17);
  if (pineSpots.length) {
    const pineMat = M(0x17452c);
    [[1.55, 2.6, 2.6], [1.18, 2.2, 4.1], [0.78, 1.9, 5.5]].forEach(([r, hgt, yOff]) => {
      const layer = new THREE.InstancedMesh(new THREE.ConeGeometry(r, hgt, 8), pineMat, pineSpots.length);
      pineSpots.forEach((p, i) => {
        dummy.position.set(p.x, p.h + yOff * p.s, p.z);
        dummy.scale.setScalar(p.s); dummy.rotation.set(0, CT.rng() * 6.28, 0);
        dummy.updateMatrix(); layer.setMatrixAt(i, dummy.matrix);
      });
      layer.castShadow = true; W.group.add(layer);
    });
  }
  // bamboo clumps along the banks
  const bamboo = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.07, 0.09, 4.0, 5), M(0x357a42), 300);
  let bi = 0; guard = 0;
  while (bi < 300 && guard++ < 9000) {
    const x = CT.rand(-230, 230);
    const d = (CT.rng() < 0.5 ? -1 : 1) * CT.rand(21, 31);
    const z = CT.riverCentreZ(x) + d, h = CT.terrainHeight(x, z);
    if (h < 0.3) continue;
    if (x > -46 && x < 34 && d > 0 && CT.rng() < 0.82) continue; // keep the town beach open
    dummy.position.set(x, h + 1.85, z);
    dummy.scale.set(1, CT.rand(0.7, 1.25), 1);
    dummy.rotation.set(CT.rand(-0.06, 0.06), 0, CT.rand(-0.06, 0.06));
    dummy.updateMatrix(); bamboo.setMatrixAt(bi++, dummy.matrix);
  }
  bamboo.count = bi; W.group.add(bamboo);
  // grass tufts + wildflowers near paths
  const tufts = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.34, 0.8, 5),
    new THREE.MeshLambertMaterial({ color: 0xffffff }), 2400);
  const gA = new THREE.Color(0x3d8f3a), gB = new THREE.Color(0x74b84a), gF = new THREE.Color(0xe87fa8);
  let gi = 0; guard = 0;
  while (gi < 2400 && guard++ < 24000) {
    const x = CT.rand(-210, 210), z = CT.rand(-210, 210);
    const ad = Math.abs(CT.riverDist(x, z)), h = CT.terrainHeight(x, z);
    if (ad < 18 || h < 0.5 || h > 40) continue;
    dummy.position.set(x, h + 0.32, z);
    dummy.scale.setScalar(CT.rand(0.45, 1.05));
    dummy.rotation.set(0, CT.rng() * 6.28, 0);
    dummy.updateMatrix(); tufts.setMatrixAt(gi, dummy.matrix);
    cc.copy(gA).lerp(gB, CT.rng()); if (CT.rng() < 0.1) cc.copy(gF);
    tufts.setColorAt(gi, cc); gi++;
  }
  tufts.count = gi; W.group.add(tufts);
  // rocks on beaches and slopes
  const rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.8, 0), M(0x8d8a80), 380);
  let ri = 0; guard = 0;
  while (ri < 380 && guard++ < 9000) {
    const x = CT.rand(-250, 250), z = CT.rand(-250, 250);
    const ad = Math.abs(CT.riverDist(x, z)), h = CT.terrainHeight(x, z);
    if (h < -0.5) continue;
    if (ad > 26 && CT.rng() < 0.55) continue;
    dummy.position.set(x, h + 0.15, z);
    dummy.scale.set(CT.rand(0.4, 2.1), CT.rand(0.35, 1.2), CT.rand(0.4, 2.1));
    dummy.rotation.set(CT.rng() * 3, CT.rng() * 3, CT.rng() * 3);
    dummy.updateMatrix(); rocks.setMatrixAt(ri++, dummy.matrix);
  }
  rocks.count = ri; rocks.castShadow = true; rocks.receiveShadow = true;
  W.group.add(rocks);
};

// Drifting clouds + a sea of cloud pooled in the far canyon.
W.buildClouds = function buildClouds() {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.82, depthWrite: false });
  const geo = new THREE.SphereGeometry(1, 10, 8);
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    const g = new THREE.Group();
    const n = 3 + Math.floor(CT.rng() * 4);
    for (let j = 0; j < n; j++) {
      const puff = new THREE.Mesh(geo, mat);
      puff.position.set(j * CT.rand(2.4, 4) - n * 1.7, CT.rand(-0.6, 0.9), CT.rand(-2, 2));
      puff.scale.set(CT.rand(3.4, 6.4), CT.rand(1.1, 1.8), CT.rand(2.4, 4));
      g.add(puff);
    }
    g.position.set(CT.rand(-300, 300), CT.rand(72, 108), CT.rand(-280, 280));
    W.group.add(g); clouds.push(g);
  }
  const seaMat = new THREE.MeshLambertMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.5, depthWrite: false });
  const sea = [];
  for (let i = 0; i < 34; i++) {
    const side = i % 2 ? 1 : -1;
    const puff = new THREE.Mesh(geo, seaMat);
    puff.position.set(side * CT.rand(165, 285), CT.rand(16, 34), CT.riverCentreZ(side * 220) + CT.rand(-46, 46));
    puff.scale.set(CT.rand(16, 30), CT.rand(2.6, 4.6), CT.rand(9, 16));
    W.group.add(puff); sea.push(puff);
  }
  W.cloudMats = [mat, seaMat];
  W.animated.push((t, dt) => {
    for (const c of clouds) { c.position.x += dt * 1.1; if (c.position.x > 330) c.position.x = -330; }
    sea.forEach((p, i) => { p.position.y += Math.sin(t * 0.16 + i) * 0.004; });
  });
};

W.buildAll = function buildAll(scene) {
  W.group = new THREE.Group();
  scene.add(W.group);
  W.buildTerrain();
  W.buildRiver();
  W.buildTown();
  W.scatterNature();
  W.buildClouds();
};
