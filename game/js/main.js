// main.js — renderer, sky and day/night cycle, player controller,
// third-person camera, minimap, compass, procedural audio, main loop.
'use strict';
const $id = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
CT.now = 0;
CT.nightFactor = 0;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.domElement.className = 'webgl';
$id('scene').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe0c8, 260, 800);
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 1400);

// ---------- sky dome, sun, stars ----------
const skyUniforms = {
  uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) },
  uDayTop: { value: new THREE.Color(0x2b7fc4) }, uDayBot: { value: new THREE.Color(0xd8f0e8) },
  uDuskTop: { value: new THREE.Color(0x3a4a8c) }, uDuskBot: { value: new THREE.Color(0xff9a52) },
  uNightTop: { value: new THREE.Color(0x060d26) }, uNightBot: { value: new THREE.Color(0x14263e) },
  uDuskAmt: { value: 0 }, uNightAmt: { value: 0 },
};
const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 14), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
  vertexShader: 'varying vec3 vDir; void main(){ vDir=normalize(position);' +
    ' gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: [
    'varying vec3 vDir; uniform vec3 uSunDir;',
    'uniform vec3 uDayTop,uDayBot,uDuskTop,uDuskBot,uNightTop,uNightBot;',
    'uniform float uDuskAmt,uNightAmt;',
    'void main(){ float h = clamp(vDir.y, -0.08, 1.0);',
    ' vec3 day = mix(uDayBot, uDayTop, pow(max(h,0.0), 0.62));',
    ' vec3 dusk = mix(uDuskBot, uDuskTop, pow(max(h,0.0), 0.5));',
    ' vec3 night = mix(uNightBot, uNightTop, pow(max(h,0.0), 0.6));',
    ' vec3 col = mix(day, dusk, uDuskAmt); col = mix(col, night, uNightAmt);',
    ' float sunAmt = max(dot(vDir, uSunDir), 0.0);',
    ' col += vec3(1.0,0.75,0.42) * pow(sunAmt, 220.0) * 1.6 * (1.0-uNightAmt);',
    ' col += vec3(1.0,0.55,0.25) * pow(sunAmt, 7.0) * 0.34 * uDuskAmt;',
    ' float moonAmt = max(dot(vDir, normalize(vec3(-uSunDir.x, abs(uSunDir.y)+0.35, -uSunDir.z))), 0.0);',
    ' col += vec3(0.9,0.94,1.0) * smoothstep(0.9993,0.9998,moonAmt) * uNightAmt * 1.3;',
    ' gl_FragColor = vec4(col, 1.0); }',
  ].join('\n'),
}));
scene.add(sky);

const sun = new THREE.DirectionalLight(0xfff2d8, 1.35);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -115; sun.shadow.camera.right = 115;
sun.shadow.camera.top = 115; sun.shadow.camera.bottom = -115;
sun.shadow.camera.near = 10; sun.shadow.camera.far = 420;
sun.shadow.bias = -0.0006;
scene.add(sun); scene.add(sun.target);
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a6b35, 0.62);
scene.add(hemi);
const marketGlow = new THREE.PointLight(0xffa050, 0, 90, 1.1);
scene.add(marketGlow);
const cottageGlow = new THREE.PointLight(0xffb060, 0, 64, 1.1);
scene.add(cottageGlow);

{ // stars
  const N = 900, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = CT.rng() * Math.PI * 2, e = Math.asin(CT.rng() * 0.98);
    pos.set([Math.cos(a) * Math.cos(e) * 860, Math.sin(e) * 860 + 20, Math.sin(a) * Math.cos(e) * 860], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  var starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.1, sizeAttenuation: false,
    transparent: true, opacity: 0, fog: false, depthWrite: false });
  scene.add(new THREE.Points(geo, starMat));
}

// ---------- build the world ----------
CT.game.load();
CT.world.buildAll(scene);
CT.actors.buildVillagers(scene);
CT.actors.buildBoats(scene);
CT.actors.buildWildlife(scene);
CT.game.wireWorld(scene);
marketGlow.position.set(-10, CT.terrainHeight(-10, CT.riverCentreZ(-10) + 40) + 5, CT.riverCentreZ(-10) + 40);
cottageGlow.position.set(16, CT.terrainHeight(16, CT.riverCentreZ(16) + 46) + 4.5, CT.riverCentreZ(16) + 42);

// guide beam over the current objective
const guideBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.55, 26, 10, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }));
guideBeam.position.y = 13;
scene.add(guideBeam);

// ---------- player ----------
const playerPerson = CT.actors.makePerson({ jacket: 0x1f8a70, scarf: 0xffc93c, hat: 0xe8cf7e });
scene.add(playerPerson.group);
const SPAWN = { x: -6, z: CT.riverCentreZ(-6) + 33 };
CT.player = {
  person: playerPerson,
  pos: new THREE.Vector3(SPAWN.x, CT.groundHeight(SPAWN.x, SPAWN.z), SPAWN.z),
  velY: 0, heading: Math.PI, speed: 0, grounded: true, fishingPose: false,
  crossedBridge: false, visitedTerraces: false,
};
playerPerson.group.position.copy(CT.player.pos);

// fishing rod + bobber shown while fishing
const rod = new THREE.Group();
const rodPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 3.1, 6),
  new THREE.MeshLambertMaterial({ color: 0x8a5a33 }));
rodPole.position.y = 1.55; rod.add(rodPole);
const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.13, 9, 8),
  new THREE.MeshLambertMaterial({ color: 0xff4444, emissive: 0xaa1111, emissiveIntensity: 0.5 }));
bobber.position.set(0, 0.4, 3.4); rod.add(bobber);
rod.rotation.x = 0.85; rod.visible = false;
playerPerson.group.add(rod);
rod.position.set(0.45, 1.5, 0.25);

// ---------- input & camera ----------
const keys = {};
let camYaw = Math.PI, camPitch = 0.34, camDist = 13.5;
let dragging = false, lastMX = 0, lastMY = 0;
let started = false;
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyE' && started) onInteractKey();
  if (e.code === 'KeyM') toggleWorldMap();
  if (e.code === 'KeyH') {
    const p = $id('helpPanel');
    const open = p.style.display !== 'block';
    p.style.display = open ? 'block' : 'none';
    CT.game.panelOpen = open;
  }
  if (e.code === 'Space') e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lastMX = e.clientX; lastMY = e.clientY; });
window.addEventListener('pointerup', () => { dragging = false; });
window.addEventListener('pointermove', e => {
  if (!dragging || !started) return;
  camYaw -= (e.clientX - lastMX) * 0.0052;
  camPitch = CT.clamp(camPitch + (e.clientY - lastMY) * 0.004, 0.05, 1.15);
  lastMX = e.clientX; lastMY = e.clientY;
});
window.addEventListener('wheel', e => { camDist = CT.clamp(camDist + e.deltaY * 0.02, 6, 30); });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function onInteractKey() {
  if (CT.game.raftPress()) return;
  if (CT.game.fishingPress()) return;
  if (CT.game.panelOpen) return;
  const it = CT.game.nearestInteractable(CT.player.pos);
  if (it) it.action();
}

// ---------- procedural audio: river, birds, crickets, pentatonic plucks ----------
CT.audio = (function makeAudio() {
  let ctx = null, master = null, riverGain = null, muted = false;
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 520;
      riverGain = ctx.createGain(); riverGain.gain.value = 0.05;
      src.connect(filt); filt.connect(riverGain); riverGain.connect(master); src.start();
    } catch (e) { ctx = null; }
  }
  function tone(freq, dur, type, vol, when, slideTo) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type || 'sine'; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol || 0.16, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master); osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  return {
    init,
    toggleMute() { muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    setRiver(v) { if (riverGain) riverGain.gain.value = muted ? 0 : v; },
    pearl(kind) {
      const base = kind === 'bridge' ? 4 : kind === 'gold' ? 3 : kind === 'pink' ? 2 : 1;
      tone(SCALE[base], 0.5, 'sine', 0.2); tone(SCALE[base] * 2, 0.35, 'sine', 0.07, 0.02);
      if (kind === 'bridge' || kind === 'gold') SCALE.forEach((f, i) => tone(f, 0.55, 'triangle', 0.1, i * 0.07));
    },
    coins() { [1318, 1568, 2093].forEach((f, i) => tone(f, 0.3, 'square', 0.05, i * 0.06)); },
    fanfare() { [0, 2, 3, 5].forEach((n, i) => tone(SCALE[n], 0.7, 'triangle', 0.15, i * 0.11)); },
    splash() { tone(300, 0.22, 'sine', 0.1, 0, 90); },
    bite() { tone(1180, 0.16, 'sine', 0.18); tone(1560, 0.2, 'sine', 0.15, 0.09); },
    miss() { tone(320, 0.35, 'sine', 0.1, 0, 170); },
    bird() { const f = 2200 + Math.random() * 1400; tone(f, 0.14, 'sine', 0.035, 0, f * 1.35); tone(f * 1.1, 0.11, 'sine', 0.03, 0.16, f * 0.9); },
    cricket() { for (let i = 0; i < 3; i++) tone(4300, 0.05, 'sine', 0.016, i * 0.09); },
  };
})();
$id('muteBtn').onclick = () => {
  CT.audio.init();
  $id('muteBtn').textContent = CT.audio.toggleMute() ? '🔇 已静音' : '🔊 声音开';
};

// ---------- day / night (4-minute cycle, starts mid-morning) ----------
let dayT = 0.318; // golden morning start; 0 = midnight, 0.5 = noon
const fogDay = new THREE.Color(0xcfe0c8), fogDusk = new THREE.Color(0xf6bd8a), fogNight = new THREE.Color(0x101f33);
function updateSky(dt) {
  dayT = (dayT + dt / 240) % 1;
  const ang = (dayT - 0.25) * Math.PI * 2;           // sunrise at 0.25
  const sunDir = new THREE.Vector3(Math.cos(ang) * 0.85, Math.sin(ang), 0.38).normalize();
  skyUniforms.uSunDir.value.copy(sunDir);
  const elev = sunDir.y;
  const night = CT.smooth(-elev, -0.02, 0.22);
  const dusk = CT.clamp(1 - Math.abs(elev) / 0.34, 0, 1) * (1 - night * 0.55);
  CT.nightFactor = night;
  skyUniforms.uNightAmt.value = night;
  skyUniforms.uDuskAmt.value = dusk * 0.9;
  starMat.opacity = night * 0.95;
  const focus = CT.player.pos;
  sun.position.set(focus.x + sunDir.x * 190, Math.max(sunDir.y, 0.06) * 190 + 30, focus.z + sunDir.z * 190);
  sun.target.position.copy(focus);
  sun.castShadow = night < 0.45; // moonlight casts no shadow: kills the hard shadow-camera edge at night
  sun.intensity = CT.lerp(1.42, 0.2, night) * (0.55 + 0.45 * CT.clamp(elev * 2.4, 0, 1));
  sun.color.setHSL(0.1 - dusk * 0.045, 0.55 * dusk + 0.12, CT.lerp(0.92, 0.62, dusk));
  if (night > 0.6) sun.color.set(0x9db8e8);
  hemi.intensity = CT.lerp(0.62, 0.24, night);
  hemi.color.setHSL(0.58, 0.5, CT.lerp(0.82, 0.3, night));
  scene.fog.color.copy(fogDay).lerp(fogDusk, dusk * 0.8).lerp(fogNight, night);
  scene.fog.near = CT.lerp(260, 85, night);
  scene.fog.far = CT.lerp(800, 340, night);
  CT.world.lanternMat.emissiveIntensity = 0.22 + night * 1.5;
  CT.world.windowMat.emissiveIntensity = 0.1 + night * 1.25;
  marketGlow.intensity = night * 1.5;
  cottageGlow.intensity = night * 1.15;
  CT.world.waterUniforms.uNight.value = night;
  if (CT.world.cloudMats) { CT.world.cloudMats[0].opacity = CT.lerp(0.82, 0.22, night);
    CT.world.cloudMats[1].opacity = CT.lerp(0.5, 0.16, night); }
  const hour = Math.floor(dayT * 24), min = Math.floor((dayT * 24 - hour) * 60);
  const label = hour < 5 ? '🌙 深夜' : hour < 8 ? '🌅 清晨' : hour < 11 ? '☀️ 上午'
    : hour < 14 ? '☀️ 中午' : hour < 17 ? '🌤️ 下午' : hour < 19 ? '🌇 黄昏' : '🌙 夜晚';
  $id('clock').textContent = label + ' ' + hour + ':' + String(min).padStart(2, '0');
  if (night > 0.85 && started) CT.game.unlock('nightOwl');
  return night;
}

// ---------- minimap ----------
const mapCanvas = $id('minimap'), mapCtx = mapCanvas.getContext('2d');
const mapBg = document.createElement('canvas'); mapBg.width = mapBg.height = 336;
(function paintMapBg() {
  const c = mapBg.getContext('2d');
  const S = 336 / 520, cx = 168, cy = 168;
  const X = x => cx + x * S, Y = z => cy + z * S;
  c.fillStyle = '#2e6b3e'; c.fillRect(0, 0, 336, 336);
  for (let i = 0; i < 2600; i++) { // mottled hills
    const x = CT.rand(-260, 260), z = CT.rand(-260, 260), h = CT.terrainHeight(x, z);
    c.fillStyle = h > 34 ? 'rgba(125,122,114,0.5)' : h > 16 ? 'rgba(46,125,70,0.55)' : 'rgba(99,184,78,0.4)';
    c.beginPath(); c.arc(X(x), Y(z), CT.rand(2.5, 6), 0, 6.29); c.fill();
  }
  // terraces
  c.fillStyle = 'rgba(217,184,74,0.75)';
  for (let i = 0; i < 7; i++) c.fillRect(X(-120 + i * 4), Y(CT.riverCentreZ(-80) - 52 - i * 9), 74, 4.6);
  // river
  c.strokeStyle = '#159e8e'; c.lineWidth = 21; c.lineCap = 'round';
  c.beginPath();
  for (let x = -260; x <= 260; x += 8) {
    const px = X(x), py = Y(CT.riverCentreZ(x));
    if (x === -260) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 4; c.stroke();
  // towns
  c.fillStyle = '#f3e3c2';
  for (let x = -92; x <= 46; x += 7) for (const d of [44, 58, 76])
    if (CT.rng() < 0.8) c.fillRect(X(x), Y(CT.riverCentreZ(x) + d), 4.4, 3.6);
  for (let x = 14; x <= 94; x += 7) for (const d of [-44, -58])
    if (CT.rng() < 0.8) c.fillRect(X(x), Y(CT.riverCentreZ(x) + d), 4.4, 3.6);
  // bridge + dock
  c.strokeStyle = '#e8dcc0'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(X(CT.BRIDGE_X), Y(CT.riverCentreZ(CT.BRIDGE_X) - 34));
  c.lineTo(X(CT.BRIDGE_X), Y(CT.riverCentreZ(CT.BRIDGE_X) + 34)); c.stroke();
  c.beginPath(); c.moveTo(X(CT.DOCK_X), Y(CT.riverCentreZ(CT.DOCK_X) + 5));
  c.lineTo(X(CT.DOCK_X), Y(CT.riverCentreZ(CT.DOCK_X) + 26)); c.stroke();
  // landmark labels
  c.font = '700 15px "PingFang SC","Microsoft YaHei",sans-serif';
  c.textAlign = 'center';
  const label = (txt, x, z, color) => {
    c.fillStyle = 'rgba(6,26,32,0.72)';
    const w = c.measureText(txt).width + 10;
    c.beginPath(); c.roundRect(X(x) - w / 2, Y(z) - 11, w, 21, 8); c.fill();
    c.fillStyle = color || '#ffe9b0'; c.fillText(txt, X(x), Y(z) + 4);
  };
  label('江畔小镇', -24, CT.riverCentreZ(-24) + 66);
  label('对岸村', 56, CT.riverCentreZ(56) - 66);
  label('梯田', -66, CT.riverCentreZ(-66) - 96, '#ffe98a');
  label('云海塔', 122, CT.riverCentreZ(122) + 84);
  label('悬瀑', -148, CT.riverCentreZ(-148) - 30, '#bfeef2');
  label('风雨桥', 64, CT.riverCentreZ(64) + 44, '#ffd98c');
  c.fillStyle = '#ffc93c';
  c.beginPath(); c.arc(X(122), Y(CT.riverCentreZ(122) + 64), 5, 0, 6.29); c.fill();
})();
function drawMinimap(t) {
  const c = mapCtx, S = 336 / 520;
  c.clearRect(0, 0, 336, 336);
  c.save();
  c.beginPath(); c.arc(168, 168, 166, 0, 6.29); c.clip();
  c.drawImage(mapBg, 0, 0);
  const X = x => 168 + x * S, Y = z => 168 + z * S;
  // unlit lanterns
  c.fillStyle = '#ffd98c';
  CT.game.LANTERN_SPOTS.forEach(([name, x, d], i) => {
    if (CT.game.state.lanterns.includes(i)) return;
    c.beginPath(); c.arc(X(x), Y(CT.riverCentreZ(x) + d), 3.4, 0, 6.29); c.fill();
  });
  // objective marker
  const obj = CT.game.currentObjective();
  if (obj.target) {
    const pulse = 7 + Math.sin(t * 4) * 2.4;
    c.strokeStyle = '#ffc93c'; c.lineWidth = 3;
    c.beginPath(); c.arc(X(obj.target.x), Y(obj.target.z), pulse, 0, 6.29); c.stroke();
    c.fillStyle = '#ffc93c';
    c.beginPath(); c.arc(X(obj.target.x), Y(obj.target.z), 4, 0, 6.29); c.fill();
    guideBeam.visible = started && CT.dist2d(CT.player.pos.x, CT.player.pos.z, obj.target.x, obj.target.z) > 26;
    guideBeam.position.x = obj.target.x; guideBeam.position.z = obj.target.z;
    guideBeam.position.y = CT.groundHeight(obj.target.x, obj.target.z) + 13;
    // screen-space arrow + distance so the first-minute chain never gets lost
    const dx = obj.target.x - CT.player.pos.x, dz = obj.target.z - CT.player.pos.z;
    const dist = Math.hypot(dx, dz);
    const ga = $id('guideArrow');
    if (started && dist > 7) {
      ga.style.display = 'block';
      const worldAng = Math.atan2(dx, -dz);            // 0 = north
      const camAng = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw));
      $id('guideArr').style.transform = 'rotate(' + (worldAng - camAng) + 'rad)';
      $id('guideDist').textContent = Math.round(dist) + ' 米';
    } else ga.style.display = 'none';
  } else { guideBeam.visible = false; $id('guideArrow').style.display = 'none'; }
  // player arrow
  const px = X(CT.player.pos.x), py = Y(CT.player.pos.z);
  c.save(); c.translate(px, py); c.rotate(Math.atan2(Math.sin(CT.player.heading), -Math.cos(CT.player.heading)) + Math.PI);
  c.fillStyle = '#ffffff'; c.strokeStyle = '#b25a1e'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -10); c.lineTo(6.5, 7); c.lineTo(0, 3.4); c.lineTo(-6.5, 7); c.closePath();
  c.fill(); c.stroke(); c.restore();
  c.restore();
  c.fillStyle = '#ffe9b0'; c.font = '900 17px sans-serif'; c.textAlign = 'center';
  c.fillText('北', 168, 24);
}

// ---------- full-screen world map (M) ----------
function drawWorldMap() {
  const cv = $id('worldMap'), c = cv.getContext('2d');
  const S = 840 / 520;
  const X = x => 420 + x * S, Y = z => 420 + z * S;
  c.clearRect(0, 0, 840, 840);
  c.drawImage(mapBg, 0, 0, 840, 840); // same painted base as the minimap
  // raft route: dashed line along the river lane through the four stops
  c.strokeStyle = '#ffd98c'; c.lineWidth = 5; c.setLineDash([16, 12]); c.lineCap = 'round';
  c.beginPath();
  const stops = CT.game.RAFT_STOPS;
  for (let x = stops[0].x; x <= stops[stops.length - 1].x; x += 6) {
    const px = X(x), py = Y(CT.game.raftLaneZ(x));
    if (x === stops[0].x) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.stroke(); c.setLineDash([]);
  c.font = '700 25px "PingFang SC","Microsoft YaHei",sans-serif';
  c.textAlign = 'center';
  const tag = (txt, x, z, color) => {
    const w = c.measureText(txt).width + 18;
    c.fillStyle = 'rgba(6,26,32,0.78)';
    c.beginPath(); c.roundRect(X(x) - w / 2, Y(z) - 19, w, 36, 12); c.fill();
    c.fillStyle = color || '#ffe9b0'; c.fillText(txt, X(x), Y(z) + 8);
  };
  stops.forEach((stop, i) => {
    c.fillStyle = '#ffc93c'; c.strokeStyle = '#7a4a00'; c.lineWidth = 3;
    c.beginPath(); c.arc(X(stop.x), Y(CT.game.raftLaneZ(stop.x)), 11, 0, 6.29); c.fill(); c.stroke();
    tag('🛶' + stop.name, stop.x + (i === 1 ? -26 : 0), CT.riverCentreZ(stop.x) + (i % 2 ? 60 : 32));
  });
  // landmark check-ins: gold star once visited, hollow before
  c.font = '30px sans-serif';
  for (const lm of CT.game.LANDMARKS) {
    const z = CT.riverCentreZ(lm.x) + lm.d;
    const done = (CT.game.state.landmarks || []).includes(lm.id);
    c.fillStyle = done ? '#ffd93c' : 'rgba(255,255,255,0.55)';
    c.fillText(done ? '★' : '☆', X(lm.x), Y(z) + 10);
  }
  // unlit river lanterns
  c.fillStyle = '#ffb84d';
  CT.game.LANTERN_SPOTS.forEach(([name, x, d], i) => {
    if (CT.game.state.lanterns.includes(i)) return;
    c.beginPath(); c.arc(X(x), Y(CT.riverCentreZ(x) + d), 6, 0, 6.29); c.fill();
  });
  // objective ring
  const obj = CT.game.currentObjective();
  if (obj.target) {
    c.strokeStyle = '#ffc93c'; c.lineWidth = 5;
    c.beginPath(); c.arc(X(obj.target.x), Y(obj.target.z), 20, 0, 6.29); c.stroke();
    c.fillStyle = '#ffc93c';
    c.beginPath(); c.arc(X(obj.target.x), Y(obj.target.z), 7, 0, 6.29); c.fill();
  }
  // raft marker
  if (CT.game.raft) {
    c.font = '34px sans-serif';
    c.fillText('🛶', X(CT.game.raft.x), Y(CT.game.raftLaneZ(CT.game.raft.x)) - 16);
  }
  // player arrow
  const px = X(CT.player.pos.x), py = Y(CT.player.pos.z);
  c.save(); c.translate(px, py);
  c.rotate(Math.atan2(Math.sin(CT.player.heading), -Math.cos(CT.player.heading)) + Math.PI);
  c.fillStyle = '#ffffff'; c.strokeStyle = '#b25a1e'; c.lineWidth = 3.5;
  c.beginPath(); c.moveTo(0, -20); c.lineTo(13, 14); c.lineTo(0, 7); c.lineTo(-13, 14); c.closePath();
  c.fill(); c.stroke(); c.restore();
  c.fillStyle = '#ffe9b0'; c.font = '900 30px sans-serif';
  c.fillText('北', 420, 42);
  tag('地标 ' + (CT.game.state.landmarks || []).length + '/6 · 江灯 '
    + CT.game.state.lanterns.length + '/12', 0, 238, '#bfe8dd');
}
function toggleWorldMap(force) {
  const p = $id('worldMapPanel');
  const open = force !== undefined ? force : p.style.display !== 'block';
  if (open) drawWorldMap();
  p.style.display = open ? 'block' : 'none';
  CT.game.panelOpen = open;
  return open;
}
$id('worldMapClose').onclick = () => toggleWorldMap(false);

// compass strip
(function buildCompass() {
  const strip = $id('compassStrip');
  const pts = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
  let html = '';
  for (let rep = 0; rep < 3; rep++)
    for (const p of pts) html += '<span style="display:inline-block;width:85px;text-align:center">' + p + '</span>';
  strip.innerHTML = html;
})();
function updateCompass() {
  // camYaw = PI looks north (-z); map heading angle to strip offset
  const heading = Math.atan2(-Math.sin(camYaw), -Math.cos(camYaw)); // 0 = north, clockwise
  const frac = ((heading / (Math.PI * 2)) % 1 + 1) % 1;
  $id('compassStrip').style.transform = 'translateX(' + (170 - 42 - frac * 680 - 680) + 'px)';
}

// ---------- player movement ----------
function updatePlayer(dt, t) {
  const p = CT.player;
  if (CT.game.raft && CT.game.raft.riding) { // the raft carries the player
    p.person.group.position.copy(p.pos);
    let dh = p.heading - p.person.group.rotation.y;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    p.person.group.rotation.y += dh * Math.min(1, dt * 6);
    CT.actors.animateWalk(p.person, 0, dt, t);
    const prompt = $id('prompt');
    $id('promptText').textContent = CT.game.raft.mode === 'sailing'
      ? '下筏上岸（竹筏航行中）' : '下筏上岸';
    prompt.style.opacity = started ? 1 : 0;
    return;
  }
  let mx = 0, mz = 0;
  if (started && !CT.game.panelOpen && CT.game.fishing.stage === 'idle') {
    if (keys.KeyW || keys.ArrowUp) mz += 1;
    if (keys.KeyS || keys.ArrowDown) mz -= 1;
    if (keys.KeyA || keys.ArrowLeft) mx -= 1;
    if (keys.KeyD || keys.ArrowRight) mx += 1;
  }
  const running = keys.ShiftLeft || keys.ShiftRight;
  const maxSpeed = running ? 10.5 : 5.6;
  let moving = false;
  if (mx !== 0 || mz !== 0) {
    moving = true;
    const sin = Math.sin(camYaw), cos = Math.cos(camYaw);
    // camera forward on the ground plane
    const fx = -sin, fz = cos;
    const rx = -fz, rz = fx;
    let vx = fx * mz + rx * mx, vz = fz * mz + rz * mx;
    const len = Math.hypot(vx, vz); vx /= len; vz /= len;
    p.heading = Math.atan2(vx, vz);
    p.speed = CT.lerp(p.speed, maxSpeed, Math.min(1, dt * 7));
    let nx = p.pos.x + vx * p.speed * dt;
    let nz = p.pos.z + vz * p.speed * dt;
    nx = CT.clamp(nx, -238, 238); nz = CT.clamp(nz, -238, 238);
    // deep water blocks (wade at the beach, swim nowhere)
    const tryMove = (tx, tz) => {
      if (CT.groundHeight(tx, tz) < -0.85) return false;
      for (const col of CT.world.colliders)
        if (CT.dist2d(tx, tz, col.x, col.z) < col.r) return false;
      return true;
    };
    if (tryMove(nx, nz)) { p.pos.x = nx; p.pos.z = nz; }
    else if (tryMove(nx, p.pos.z)) p.pos.x = nx;
    else if (tryMove(p.pos.x, nz)) p.pos.z = nz;
    else p.speed = 0;
  } else {
    p.speed = CT.lerp(p.speed, 0, Math.min(1, dt * 9));
  }
  // jump + gravity over the heightfield
  const groundY = CT.groundHeight(p.pos.x, p.pos.z);
  if (started && keys.Space && p.grounded && !CT.game.panelOpen) {
    p.velY = 6.4; p.grounded = false;
  }
  if (!p.grounded) {
    p.velY -= 17 * dt;
    p.pos.y += p.velY * dt;
    if (p.pos.y <= groundY) { p.pos.y = groundY; p.velY = 0; p.grounded = true; }
  } else {
    p.pos.y = CT.lerp(p.pos.y, groundY, Math.min(1, dt * 14));
    if (Math.abs(p.pos.y - groundY) < 0.02) p.pos.y = groundY;
  }
  p.person.group.position.copy(p.pos);
  let dh = p.heading - p.person.group.rotation.y;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  p.person.group.rotation.y += dh * Math.min(1, dt * 11);
  if (p.fishingPose) {
    p.person.armR.rotation.x = -1.15 + Math.sin(t * 2) * 0.05;
    p.person.armL.rotation.x = -0.7;
    rod.visible = true;
    bobber.position.y = 0.4 + Math.sin(t * 3.2) * 0.09
      - (CT.game.fishing.stage === 'bite' ? 0.34 : 0);
  } else {
    rod.visible = false;
    CT.actors.animateWalk(p.person, moving ? p.speed : 0, dt, t);
  }
  // exploration achievements
  const d = CT.riverDist(p.pos.x, p.pos.z);
  if (!p.crossedBridge && d < -26 && Math.abs(p.pos.x - CT.BRIDGE_X) < 26) {
    p.crossedBridge = true; CT.game.unlock('bridgeCross');
    CT.game.toast('🌉 你走过了风雨桥，对岸村和梯田在等你！', 3400);
  }
  if (!p.visitedTerraces && d < -52 && p.pos.x < -16) {
    p.visitedTerraces = true; CT.game.unlock('terraces');
  }
  // interact prompt
  const prompt = $id('prompt');
  if (started && !CT.game.panelOpen && CT.game.fishing.stage === 'idle') {
    const it = CT.game.nearestInteractable(p.pos);
    if (it) { $id('promptText').textContent = it.label; prompt.style.opacity = 1; }
    else prompt.style.opacity = 0;
  } else prompt.style.opacity = 0;
}

// ---------- camera ----------
let titleOrbit = 0;
function updateCamera(dt, t) {
  const p = CT.player;
  if (!started) { // slow scenic orbit behind the title
    titleOrbit += dt * 0.045;
    const cx = SPAWN.x + Math.sin(titleOrbit) * 26;
    const cz = SPAWN.z + 20 + Math.cos(titleOrbit) * 8;
    camera.position.set(cx, CT.groundHeight(cx, cz) + 9.5, cz);
    camera.lookAt(-4, 6, CT.riverCentreZ(-4) - 26);
    return;
  }
  const target = new THREE.Vector3(p.pos.x, p.pos.y + 2.6, p.pos.z);
  const cx = target.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist;
  const cz = target.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist;
  let cy = target.y + Math.sin(camPitch) * camDist;
  cy = Math.max(cy, CT.groundHeight(cx, cz) + 1.6);
  camera.position.lerp(new THREE.Vector3(cx, cy, cz), Math.min(1, dt * 7));
  camera.lookAt(target);
}

// ---------- start / screenshot staging ----------
function startGame() {
  if (started) return;
  started = true;
  $id('title').style.display = 'none';
  CT.audio.init();
  camYaw = -2.28; camPitch = 0.3; camDist = 14.5; // first frame: river, town, bridge, pagoda
  CT.player.heading = 0.82;
  camera.position.set(SPAWN.x - 10, CT.player.pos.y + 6.5, SPAWN.z + 11);
  CT.game.refreshHUD();
  if (!CT.game.state.seenIntro) {
    CT.game.state.seenIntro = true; CT.game.save();
    setTimeout(() => CT.game.toast('🦪 江滩上有发光的蚌，走过去按 E 打开！', 4200), 500);
  }
}
$id('startBtn').onclick = startGame;

function stageShot(name) {
  // Real renders staged for the entry screenshots: same code, set poses.
  const p = CT.player;
  const place = (x, d, heading, yaw, pitch, dist) => {
    const z = CT.riverCentreZ(x) + d;
    p.pos.set(x, CT.groundHeight(x, z), z);
    p.heading = heading;
    p.person.group.position.copy(p.pos);
    p.person.group.rotation.y = heading;
    camYaw = yaw; camPitch = pitch; camDist = dist;
    camera.position.set(x + Math.sin(yaw) * Math.cos(pitch) * dist,
      p.pos.y + 2.6 + Math.sin(pitch) * dist,
      z - Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(x, p.pos.y + 2.6, z);
  };
  if (name === 'cover') {
    dayT = 0.305; // golden morning: river leads east to bridge + pagoda
    started = true; $id('title').style.display = 'none';
    place(-20, 15, 1.35, -Math.PI / 2 + 0.16, 0.2, 19);
    CT.game.state.pearls = { common: 3, pink: 2, gold: 1, bridge: 0 };
    CT.game.state.coins = 186; CT.game.state.clamsOpened = 7; CT.game.state.pity = 4;
    CT.game.state.landmarks = ['market'];
  } else if (name === 'raft') {
    dayT = 0.37; // mid-morning sail toward the wind-and-rain bridge
    started = true; $id('title').style.display = 'none';
    const r = CT.game.raft;
    r.x = 34; r.dir = 1; r.mode = 'sailing'; r.targetIndex = 2; r.riding = true;
    r.group.position.set(r.x, 0.05, CT.game.raftLaneZ(r.x));
    CT.game.updateRaft(0.01, 1);
    p.heading = Math.PI / 2;
    camYaw = -2.35; camPitch = 0.3; camDist = 18;
    camera.position.set(p.pos.x + Math.sin(camYaw) * Math.cos(camPitch) * camDist,
      p.pos.y + 2.6 + Math.sin(camPitch) * camDist,
      p.pos.z - Math.cos(camYaw) * Math.cos(camPitch) * camDist);
    camera.lookAt(p.pos.x + 6, p.pos.y + 2.2, p.pos.z - 4);
    CT.game.state.coins = 264; CT.game.state.clamsOpened = 12;
    CT.game.state.pearls = { common: 2, pink: 1, gold: 1, bridge: 0 };
    CT.game.state.landmarks = ['market', 'bridge'];
    CT.game.toast('🛶 竹筏航线：钓鱼码头 → 风雨桥渡口 → 云海塔渡口', 60000);
  } else if (name === 'map') {
    dayT = 0.44;
    started = true; $id('title').style.display = 'none';
    place(-14, 36, Math.PI, Math.PI - 0.4, 0.3, 14);
    CT.game.state.coins = 388; CT.game.state.clamsOpened = 17;
    CT.game.state.quests.parcel = 1;
    CT.game.state.landmarks = ['market', 'bridge', 'terraces'];
    CT.game.state.lanterns = [0, 2, 5, 7];
    toggleWorldMap(true);
  } else if (name === 'night') {
    dayT = 0.83; // lantern-lit night
    started = true; $id('title').style.display = 'none';
    place(-21, 40, Math.PI / 2, -Math.PI / 2 + 0.18, 0.2, 16);
    CT.game.state.coins = 512; CT.game.state.clamsOpened = 23;
    CT.game.state.cottage = 2; CT.world.setCottageTier(2);
  }
  CT.game.refreshHUD();
}
if (SHOT) stageShot(SHOT);

// ---------- main loop ----------
let lastMs = performance.now(), ambientTimer = 2;
function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (nowMs - lastMs) / 1000);
  lastMs = nowMs;
  CT.now += dt;
  const t = CT.now;
  const night = updateSky(SHOT ? 0 : dt);
  for (const fn of CT.world.animated) fn(t, dt);
  CT.actors.updateVillagers(dt, t, CT.player.pos);
  CT.actors.updateBoats(dt, t);
  CT.actors.updateWildlife(dt, t, night);
  CT.game.updateClams(t);
  CT.game.updateLanterns(t);
  CT.game.updateRaft(SHOT ? dt * 0.35 : dt, t);
  if (started && !SHOT) CT.game.updateLandmarks();
  CT.game.updateFishing(dt);
  CT.game.updateMarket(SHOT ? 0 : dt, night);
  updatePlayer(dt, t);
  updateCamera(dt, t);
  drawMinimap(t);
  updateCompass();
  // ambient sound follows place and time
  ambientTimer -= dt;
  if (ambientTimer <= 0 && started) {
    ambientTimer = 1.6 + Math.random() * 3.4;
    if (night > 0.55) CT.audio.cricket();
    else if (Math.random() < 0.75) CT.audio.bird();
  }
  const riverProx = CT.clamp(1 - Math.abs(CT.riverDist(CT.player.pos.x, CT.player.pos.z)) / 90, 0, 1);
  CT.audio.setRiver(0.015 + riverProx * 0.075);
  renderer.render(scene, camera);
}
CT.game.refreshHUD();
requestAnimationFrame(frame);

// exposed for smoke tests
window.CANYON = { CT, scene, camera, startGame, stageShot, toggleWorldMap };
