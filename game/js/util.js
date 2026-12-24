// util.js — seeded RNG, value noise, and the canyon heightfield every system shares.
'use strict';
const CT = window.CT = {}; // Canyon Town namespace

// Deterministic PRNG so the town is the same on every visit.
CT.mulberry32 = function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
CT.rng = CT.mulberry32(20261224);
CT.rand = (lo, hi) => lo + CT.rng() * (hi - lo);
CT.pick = arr => arr[Math.floor(CT.rng() * arr.length)];
CT.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
CT.lerp = (a, b, t) => a + (b - a) * t;
CT.smooth = (v, a, b) => { const t = CT.clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
CT.dist2d = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);

// 2D value noise with fbm, seeded by integer lattice hashing.
function latticeHash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
CT.noise2 = function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = latticeHash(ix, iz), b = latticeHash(ix + 1, iz);
  const c = latticeHash(ix, iz + 1), d = latticeHash(ix + 1, iz + 1);
  return CT.lerp(CT.lerp(a, b, sx), CT.lerp(c, d, sx), sz) * 2 - 1;
};
CT.fbm = function fbm(x, z, octaves) {
  let sum = 0, amp = 0.55, freq = 1, norm = 0;
  for (let i = 0; i < (octaves || 4); i++) {
    sum += CT.noise2(x * freq, z * freq) * amp;
    norm += amp; amp *= 0.5; freq *= 2.03;
  }
  return sum / norm;
};

// The Zangke river bends through the canyon; everything keys off signed
// distance d from its centreline (d > 0 = south bank / town side).
CT.riverCentreZ = x => 16 * Math.sin(x * 0.011) + 6 * Math.sin(x * 0.023 + 1.7);
CT.riverDist = (x, z) => z - CT.riverCentreZ(x);
CT.WATER_Y = 0;
CT.BRIDGE_X = 64;          // stone arch bridge to the north bank
CT.DOCK_X = -2;            // fishing dock by the market

// Terrain height: riverbed, beaches, town plateau, terraced north slope,
// canyon walls and a rim that closes the world.
CT.terrainHeight = function terrainHeight(x, z) {
  const d = CT.riverDist(x, z);
  const ad = Math.abs(d);
  let h = -2.4 * (1 - CT.smooth(ad, 2, 17));                       // riverbed
  h += 0.55 * CT.smooth(ad, 13, 22);                               // beach lip
  h += Math.pow(CT.smooth(ad, 20, 150), 1.6) * 52;                 // canyon walls
  h += CT.fbm(x * 0.013 + 7, z * 0.013 - 3, 4) * 11 * CT.smooth(ad, 26, 90);
  h += CT.fbm(x * 0.05, z * 0.05, 3) * 1.1 * CT.smooth(ad, 18, 40); // detail
  h += CT.smooth(Math.abs(x), 185, 265) * 34;                      // east/west rim
  h += CT.smooth(Math.abs(z), 195, 270) * 30;
  // South-bank town plateau: flat enough for streets of stilt houses.
  const townMask = CT.smooth(d, 23, 34) * (1 - CT.smooth(d, 92, 118))
    * CT.smooth(x, -118, -92) * (1 - CT.smooth(x, 48, 74));
  h = CT.lerp(h, 3.4 + CT.fbm(x * 0.03, z * 0.03, 2) * 0.35, townMask * 0.94);
  // North-bank village plateau across the bridge.
  const northMask = CT.smooth(-d, 28, 40) * (1 - CT.smooth(-d, 86, 112))
    * CT.smooth(x, -6, 18) * (1 - CT.smooth(x, 96, 122));
  h = CT.lerp(h, 5.2 + CT.fbm(x * 0.03 + 4, z * 0.03, 2) * 0.4, northMask * 0.94);
  // Rice terraces stepping up the north-west slope.
  const terrMask = CT.smooth(-d, 34, 52) * (1 - CT.smooth(-d, 120, 155))
    * (1 - CT.smooth(x, -18, 6)) * CT.smooth(x, -175, -140);
  if (terrMask > 0.01) {
    const stepped = Math.floor(h / 3.1) * 3.1 + 1.55;
    h = CT.lerp(h, stepped, terrMask * 0.82);
  }
  // Pagoda hill east of town.
  const pag = Math.exp(-(Math.pow(x - 122, 2) + Math.pow(d - 64, 2)) / 900);
  h += pag * 13;
  return h;
};

// Bridge deck and dock override the terrain for walking.
CT.bridgeDeckY = function bridgeDeckY(x, z) {
  if (Math.abs(x - CT.BRIDGE_X) > 3.4) return null;
  const d = CT.riverDist(x, z);
  if (Math.abs(d) > 34) return null;
  const t = CT.clamp(1 - Math.abs(d) / 34, 0, 1);
  return 3.6 + Math.sin(t * Math.PI * 0.5) * 4.6; // gentle arch, peak ~8.2
};
CT.dockDeckY = function dockDeckY(x, z) {
  if (x < CT.DOCK_X - 2.2 || x > CT.DOCK_X + 2.2) return null;
  const d = CT.riverDist(x, z);
  if (d < 4 || d > 27) return null;
  return 1.25;
};
CT.groundHeight = function groundHeight(x, z) {
  const deck = CT.bridgeDeckY(x, z);
  if (deck !== null) return Math.max(deck, CT.terrainHeight(x, z));
  const dock = CT.dockDeckY(x, z);
  if (dock !== null) return Math.max(dock, CT.terrainHeight(x, z));
  return CT.terrainHeight(x, z);
};

// Shared palette: emerald canyon, teal river, warm lanterns, cream walls.
CT.PAL = {
  grass: 0x1d5c24, grassDry: 0x558c33, forest: 0x0d3d1e, sand: 0xae8750,
  rock: 0x5f5a50, terraceGold: 0xe3a81c, terraceGreen: 0x4c9a3f,
  wallCream: 0xd9a86c, wallWhite: 0xe8d3ae, roofTeal: 0x14524c, roofTile: 0x2b303c,
  roofRed: 0x8f3418, wood: 0x7c4a24, woodDark: 0x4a2c14, pillarRed: 0x9e2a1c,
  lantern: 0xff5a3c, lanternGold: 0xffc93c, river: 0x17a398, riverDeep: 0x0d6e73,
};

// Canvas texture helper for signs and markers (no external images).
CT.textSprite = function textSprite(text, opts) {
  const o = Object.assign({ size: 64, fg: '#fff3d6', bg: 'rgba(120,40,10,0.92)', scale: 1 }, opts || {});
  const pad = 18;
  const cv = document.createElement('canvas');
  const ctx = cv.getContext('2d');
  ctx.font = `900 ${o.size}px "PingFang SC","Microsoft YaHei",sans-serif`;
  cv.width = Math.ceil(ctx.measureText(text).width) + pad * 2;
  cv.height = o.size + pad * 2;
  const c2 = cv.getContext('2d');
  c2.fillStyle = o.bg;
  const r = 16;
  c2.beginPath();
  c2.moveTo(r, 0); c2.lineTo(cv.width - r, 0); c2.quadraticCurveTo(cv.width, 0, cv.width, r);
  c2.lineTo(cv.width, cv.height - r); c2.quadraticCurveTo(cv.width, cv.height, cv.width - r, cv.height);
  c2.lineTo(r, cv.height); c2.quadraticCurveTo(0, cv.height, 0, cv.height - r);
  c2.lineTo(0, r); c2.quadraticCurveTo(0, 0, r, 0); c2.fill();
  c2.strokeStyle = 'rgba(255,201,60,0.9)'; c2.lineWidth = 4; c2.stroke();
  c2.font = `900 ${o.size}px "PingFang SC","Microsoft YaHei",sans-serif`;
  c2.fillStyle = o.fg; c2.textAlign = 'center'; c2.textBaseline = 'middle';
  c2.fillText(text, cv.width / 2, cv.height / 2 + 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.encoding = THREE.sRGBEncoding;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  const h = 1.15 * o.scale;
  sp.scale.set(h * cv.width / cv.height, h, 1);
  return sp;
};
CT.markerSprite = function markerSprite(symbol, color) {
  return CT.textSprite(symbol, { size: 72, fg: '#fff', bg: color || 'rgba(200,120,10,0.95)', scale: 0.85 });
};
