// gameplay.js — the life-sim loop: gather clams, crack pearls, fish,
// run the market stall, upgrade the cottage, help villagers, collect
// river lanterns. Pearl tiers and the gold pity carry over from the
// Douyin mini-game 《牂牁江开蚌》 so the two games share one economy.
'use strict';
CT.game = {};
const G = CT.game;
const $ = id => document.getElementById(id);

G.PEARL_TIERS = [
  { key: 'common', name: '普通珍珠', value: 10, p: 0.55, color: '#e8f2f0', ball: 'radial-gradient(circle at 32% 28%,#ffffff,#dfeeea 45%,#a9c4be)' },
  { key: 'pink', name: '粉珍珠', value: 30, p: 0.25, color: '#ff9ec4', ball: 'radial-gradient(circle at 32% 28%,#fff,#ffd7e8 35%,#ff9ec4 72%,#e56b9c)' },
  { key: 'gold', name: '金珍珠', value: 80, p: 0.15, color: '#ffc93c', ball: 'radial-gradient(circle at 32% 28%,#fffbe8,#ffe98a 35%,#ffc93c 72%,#e09a00)' },
  { key: 'bridge', name: '花江大桥限定珠', value: 300, p: 0.05, color: '#3fd8c2', ball: 'radial-gradient(circle at 32% 28%,#ffffff,#b8fff0 30%,#3fd8c2 62%,#0b7a6e)' },
];
G.PITY_MAX = 6;
G.FISH = [
  { name: '小鲫鱼', value: 12, p: 0.5, emoji: '🐟' },
  { name: '江鲤鱼', value: 26, p: 0.3, emoji: '🐠' },
  { name: '金鳞鲤', value: 65, p: 0.15, emoji: '✨🐠' },
  { name: '牂牁江王鱼', value: 180, p: 0.05, emoji: '👑🐟' },
];
G.COTTAGE_COSTS = [150, 400, 900];
G.COTTAGE_NAMES = ['江畔小屋', '灯笼小院', '双层观江楼', '珍珠小屋'];

G.freshState = function freshState() {
  return {
    coins: 20, clamsOpened: 0, pity: 0, fishCaught: 0, coinsEarned: 0,
    pearls: { common: 0, pink: 0, gold: 0, bridge: 0 },
    fish: {}, cottage: 0, lanterns: [], achievements: [],
    quests: { parcel: 0, herbs: 0, herbsGot: 0, fishing: 0 }, // 0 new,1 active,2 done
    rodUpgraded: false, seenIntro: false,
  };
};
G.state = G.freshState();
G.save = function save() {
  try { localStorage.setItem('canyon-clam-town-v1', JSON.stringify(G.state)); } catch (e) { /* offline file */ }
};
G.load = function load() {
  try {
    const raw = localStorage.getItem('canyon-clam-town-v1');
    if (raw) G.state = Object.assign(G.freshState(), JSON.parse(raw));
  } catch (e) { /* fresh start */ }
};

G.pearlCount = () => Object.values(G.state.pearls).reduce((a, b) => a + b, 0);
G.fishCount = () => Object.values(G.state.fish).reduce((a, b) => a + b, 0);
// ---------- market fluctuation: prices drift, nights favour pearls ----------
G.market = { mult: {}, trend: {}, timer: 40 };
for (const t of G.PEARL_TIERS) { G.market.mult[t.key] = 1; G.market.trend[t.key] = 0; }
for (const f of G.FISH) { G.market.mult[f.name] = 1; G.market.trend[f.name] = 0; }
G.priceOf = function priceOf(key, base) {
  return Math.max(1, Math.round(base * (G.market.mult[key] || 1)));
};
G.updateMarket = function updateMarket(dt, night) {
  const m = G.market;
  m.timer -= dt;
  if (m.timer > 0) return;
  m.timer = 42 + Math.random() * 26;
  const drift = (key, bias) => {
    const before = m.mult[key];
    m.mult[key] = CT.clamp(before + (Math.random() - 0.5) * 0.34 + bias, 0.68, 1.62);
    m.trend[key] = m.mult[key] > before + 0.015 ? 1 : m.mult[key] < before - 0.015 ? -1 : 0;
  };
  for (const t of G.PEARL_TIERS) drift(t.key, night > 0.55 ? 0.045 : -0.012);
  for (const f of G.FISH) drift(f.name, night > 0.55 ? -0.02 : 0.035);
  const hot = G.PEARL_TIERS.concat(G.FISH)
    .map(o => ({ name: o.name, mult: m.mult[o.key || o.name] }))
    .sort((a, b) => b.mult - a.mult)[0];
  if (hot.mult >= 1.28 && !G.panelOpen)
    G.toast('📈 行情：' + hot.name + '收购价涨到 ' + Math.round(hot.mult * 100) + '%，摆摊正当时！', 3400);
  if ($('stallPanel').style.display === 'block') G.openStall();
};
G.trendMark = function trendMark(key) {
  const m = G.market, pct = Math.round((m.mult[key] - 1) * 100);
  if (pct >= 4) return ' <span style="color:#7be495">▲' + pct + '%</span>';
  if (pct <= -4) return ' <span style="color:#ff9d8a">▼' + (-pct) + '%</span>';
  return ' <span style="color:#9fc6bd">— 平</span>';
};
G.inventoryValue = function inventoryValue() {
  let v = 0;
  for (const t of G.PEARL_TIERS) v += G.state.pearls[t.key] * G.priceOf(t.key, t.value);
  for (const f of G.FISH) v += (G.state.fish[f.name] || 0) * G.priceOf(f.name, f.value);
  return v;
};

// ---------- HUD ----------
G.refreshHUD = function refreshHUD() {
  const s = G.state;
  $('coinNum').textContent = s.coins;
  $('clamNum').textContent = s.clamsOpened;
  $('pearlNum').textContent = G.pearlCount();
  $('fishNum').textContent = G.fishCount();
  $('pityNum').textContent = s.pity >= G.PITY_MAX - 1 ? '下一颗保底金珠！' : s.pity + '/' + G.PITY_MAX;
  $('pityFill').style.width = (s.pity / G.PITY_MAX * 100) + '%';
  $('questText').innerHTML = G.currentObjective().text;
};
let toastTimer = null;
G.toast = function toast(msg, ms) {
  const el = $('toast');
  el.textContent = msg; el.style.opacity = 1;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = 0; }, ms || 2600);
};
G.ACHIEVEMENTS = {
  firstPearl: '初开珍珠', goldPearl: '金珠入手', bridgePearl: '花江大桥限定珠！',
  firstSale: '开张大吉', rich500: '小镇首富之路（累计赚500）', cottage3: '珍珠小屋主人',
  allQuests: '小镇热心肠', lanterns12: '点亮十二江灯', fish10: '江畔钓手（10条）',
  nightOwl: '夜游小镇', bridgeCross: '第一次过风雨桥', terraces: '登上梯田',
};
G.unlock = function unlock(id) {
  if (G.state.achievements.includes(id)) return;
  G.state.achievements.push(id);
  $('achieveName').textContent = G.ACHIEVEMENTS[id] || id;
  const el = $('achieve');
  el.style.opacity = 1; el.style.transform = 'translateX(-50%) translateY(0)';
  setTimeout(() => { el.style.opacity = 0; el.style.transform = 'translateX(-50%) translateY(-16px)'; }, 3400);
  if (CT.audio) CT.audio.fanfare();
  G.save();
};

// ---------- objective / quest guidance ----------
G.currentObjective = function currentObjective() {
  const s = G.state, W = CT.world;
  if (s.quests.parcel === 1) return { text: '📦 把阿婆的包裹送过风雨桥，交给对岸的阿叔', target: G.villagerPos('uncle') };
  if (s.quests.herbs === 1 && s.quests.herbsGot < 5)
    return { text: `🌿 在北岸梯田采草药 ${s.quests.herbsGot}/5（发光的绿植）`, target: { x: -44, z: CT.riverCentreZ(-44) - 70 } };
  if (s.quests.herbs === 1) return { text: '🌿 草药采齐了，回去找采药的阿姐', target: G.villagerPos('herbalist') };
  if (s.quests.fishing === 1) return { text: `🎣 帮老渔翁钓 3 条鱼（已钓 ${Math.min(3, s.fishCaught)}/3），回码头找他`, target: G.villagerPos('fisher') };
  if (s.clamsOpened === 0) return { text: '🦪 去江滩捡一只发光的蚌，按 E 打开看看', target: G.nearestClam() };
  if (G.inventoryValue() >= 60) return { text: `🏮 背包里有 ${G.inventoryValue()} 金币的货，去集市珍珠摊摆摊卖掉`, target: W.stallPos };
  if (s.quests.parcel === 0) return { text: '💬 去集市找摆摊的阿婆，她好像有事拜托你（头顶有 !）', target: G.villagerPos('granny') };
  if (s.cottage < 3 && s.coins >= G.COTTAGE_COSTS[s.cottage])
    return { text: `🏡 金币够了！回小屋升级成「${G.COTTAGE_NAMES[s.cottage + 1]}」`, target: W.cottagePos };
  if (s.lanterns.length < 12) return { text: `🏮 探索小镇收集江灯 ${s.lanterns.length}/12 · 钓鱼开蚌赚钱升级小屋`, target: null };
  return { text: '🌅 小镇生活圆满啦，自由逛逛看云海吧', target: null };
};
G.villagerPos = function villagerPos(id) {
  const v = (CT.actors.villagers || []).find(vv => vv.def.id === id);
  return v ? { x: v.pos.x, z: v.pos.z } : null;
};
G.nearestClam = function nearestClam() {
  if (!G.clams || !CT.player) return null;
  let best = null, bd = 1e9;
  for (const c of G.clams) {
    if (!c.ready) continue;
    const d = CT.dist2d(CT.player.pos.x, CT.player.pos.z, c.x, c.z);
    if (d < bd) { bd = d; best = { x: c.x, z: c.z }; }
  }
  return best;
};

// ---------- interactables ----------
G.interactables = [];
G.addInteractable = function addInteractable(it) { G.interactables.push(it); return it; };
G.nearestInteractable = function nearestInteractable(pos) {
  let best = null, bd = 1e9;
  for (const it of G.interactables) {
    if (it.enabled && !it.enabled()) continue;
    const d = CT.dist2d(pos.x, pos.z, it.x, it.z);
    if (d < (it.r || 3) && d < bd) { bd = d; best = it; }
  }
  return best;
};

// ---------- clams on the beaches ----------
G.buildClams = function buildClams(scene) {
  G.clams = [];
  const shellMat = new THREE.MeshLambertMaterial({ color: 0x8a6a9e, emissive: 0x4a2a6e, emissiveIntensity: 0.35 });
  const innerMat = new THREE.MeshLambertMaterial({ color: 0xf3e0f0, emissive: 0xffb7d5, emissiveIntensity: 0.3 });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
  const spots = [];
  for (let x = -120; x <= 150; x += 13) {
    spots.push({ x: x + CT.rand(-3, 3), d: CT.rand(15.5, 20) });
    if (CT.rng() < 0.62) spots.push({ x: x + CT.rand(-4, 4), d: -CT.rand(15.5, 20) });
  }
  spots.push({ x: -14, d: 17 }, { x: -7, d: 18.5 }, { x: 4, d: 17.5 }); // first-minute clams
  for (const s of spots) {
    const z = CT.riverCentreZ(s.x) + s.d;
    const y = Math.max(CT.terrainHeight(s.x, z), 0.12);
    const g = new THREE.Group(); g.position.set(s.x, y, z); g.rotation.y = CT.rng() * 6.28;
    const lower = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8), shellMat);
    lower.scale.set(1, 0.42, 0.82); lower.position.y = 0.14; lower.castShadow = true; g.add(lower);
    const upper = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 8), shellMat);
    upper.scale.set(1, 0.42, 0.82); upper.position.set(0, 0.34, -0.3); upper.rotation.x = -0.62; g.add(upper);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), innerMat);
    inner.scale.set(1, 0.5, 0.8); inner.position.y = 0.3; g.add(inner);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.2, 24), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; g.add(ring);
    scene.add(g);
    const clam = { x: s.x, z, group: g, ring, upper, inner, ready: true, respawnAt: 0, phase: CT.rand(0, 6) };
    G.clams.push(clam);
    G.addInteractable({
      x: s.x, z, r: 3.1, label: '捡起蚌壳开珍珠',
      enabled: () => clam.ready,
      action: () => G.openClam(clam),
    });
  }
};
G.updateClams = function updateClams(t) {
  for (const c of G.clams) {
    if (!c.ready && t > c.respawnAt) { c.ready = true; c.group.visible = true; }
    if (c.ready) {
      const pulse = 1 + Math.sin(t * 3 + c.phase) * 0.16;
      c.ring.scale.setScalar(pulse);
      c.group.position.y = Math.max(CT.terrainHeight(c.x, c.z), 0.12) + Math.abs(Math.sin(t * 2 + c.phase)) * 0.06;
    }
  }
};

G.rollPearl = function rollPearl(nightFactor) {
  const s = G.state;
  if (s.pity >= G.PITY_MAX - 1) {           // gold-or-better pity, as in the mini-game
    s.pity = 0;
    return Math.random() < 0.2 ? G.PEARL_TIERS[3] : G.PEARL_TIERS[2];
  }
  let r = Math.random();
  const bridgeBoost = nightFactor > 0.6 ? 0.05 : 0; // limited pearl doubles at night
  const tiers = G.PEARL_TIERS.map((t, i) => ({ t, p: t.p + (i === 3 ? bridgeBoost : i === 0 ? -bridgeBoost : 0) }));
  for (const { t, p } of tiers) { if (r < p) { if (t.key !== 'gold' && t.key !== 'bridge') s.pity++; else s.pity = 0; return t; } r -= p; }
  s.pity++;
  return G.PEARL_TIERS[0];
};

G.openClam = function openClam(clam) {
  if (G.panelOpen) return;
  clam.ready = false;
  clam.respawnAt = CT.now + 50;
  G.panelOpen = true; // freeze movement during the close-up beat
  // close-up beat in the world: shell cracks open, pearl-light spills out
  const g = clam.group, baseY = g.position.y, t0 = performance.now();
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPos = new Float32Array(42 * 3);
  for (let i = 0; i < 42; i++) {
    const a = Math.random() * 6.28, r = 0.3 + Math.random() * 1.5;
    sparkPos.set([Math.cos(a) * r, Math.random() * 2.2, Math.sin(a) * r], i * 3);
  }
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    color: 0xffd98c, size: 0.16, transparent: true, opacity: 1, depthWrite: false }));
  sparks.position.copy(g.position); sparks.position.y += 0.5;
  g.parent.add(sparks);
  const anim = () => {
    const k = Math.min(1, (performance.now() - t0) / 780);
    const ease = 1 - Math.pow(1 - k, 3);
    clam.upper.rotation.x = -0.62 - ease * 1.15;
    clam.inner.scale.setScalar(1 + ease * 0.85);
    g.position.y = baseY + Math.sin(k * Math.PI) * 0.55;
    g.rotation.y += 0.045;
    sparks.position.y += 0.035;
    sparks.material.opacity = 1 - k;
    if (k < 1) requestAnimationFrame(anim);
    else {
      g.visible = false; g.position.y = baseY;
      clam.upper.rotation.x = -0.62; clam.inner.scale.set(1, 0.5, 0.8);
      sparks.parent.remove(sparks);
      G.showPearlPanel();
    }
  };
  requestAnimationFrame(anim);
};
G.showPearlPanel = function showPearlPanel() {
  G.state.clamsOpened++;
  if (CT.audio) CT.audio.splash();
  const n = 1 + (Math.random() < 0.55 ? 1 : 0) + (Math.random() < 0.22 ? 1 : 0);
  const row = $('pearlRow'); row.innerHTML = '';
  $('pearlTip').textContent = '点开每一颗珍珠盲盒（金珠保底 ' + G.state.pity + '/' + G.PITY_MAX + '）';
  let left = n;
  G.panelOpen = true;
  for (let i = 0; i < n; i++) {
    const card = document.createElement('div');
    card.className = 'pearlCard';
    card.innerHTML = '<div class="pearlBall" style="background:radial-gradient(circle at 32% 28%,#fff,#cfd8dc 45%,#7d8a91);animation-delay:'
      + (i * 0.12) + 's"></div><div class="pearlName">？？？</div>';
    card.onclick = () => {
      if (card.classList.contains('open')) return;
      card.classList.add('open');
      const tier = G.rollPearl(CT.nightFactor || 0);
      if (tier.key === 'gold' || tier.key === 'bridge') {
        card.classList.add('rare');
        const burst = document.createElement('div'); burst.className = 'burst';
        for (let i = 0; i < 12; i++) {
          const ray = document.createElement('i');
          ray.style.transform = 'rotate(' + (i * 30) + 'deg) translateY(-52px)';
          burst.appendChild(ray);
        }
        card.querySelector('.pearlBall').appendChild(burst);
      }
      G.state.pearls[tier.key]++;
      card.querySelector('.pearlBall').style.background = tier.ball;
      card.querySelector('.pearlName').innerHTML =
        '<span style="color:' + tier.color + '">' + tier.name + '</span><br>值 ' + tier.value + ' 金币';
      if (CT.audio) CT.audio.pearl(tier.key);
      G.unlock('firstPearl');
      if (tier.key === 'gold') G.unlock('goldPearl');
      if (tier.key === 'bridge') { G.unlock('bridgePearl'); G.toast('🌉 花江大桥限定珠！现价 ' + G.priceOf('bridge', 300) + ' 金币！', 3600); }
      left--;
      G.refreshHUD(); G.save();
      if (left <= 0) setTimeout(() => { $('pearlPanel').style.display = 'none'; G.panelOpen = false; G.refreshHUD(); }, 950);
    };
    row.appendChild(card);
  }
  $('pearlPanel').style.display = 'block';
  G.refreshHUD(); G.save();
};

// ---------- fishing ----------
G.fishing = { stage: 'idle', timer: 0, needle: 0, dir: 1, zoneStart: 0.4, zoneWidth: 0.24 };
G.startFishing = function startFishing() {
  const f = G.fishing;
  f.stage = 'waiting'; f.timer = 1.4 + Math.random() * 2.6;
  $('fishLabel').textContent = '🎣 已抛竿…盯着浮漂，鱼咬钩的瞬间按 E！';
  $('fishZone').style.width = '0%'; $('fishNeedle').style.left = '0%';
  $('fishMeter').style.display = 'block';
  G.toast('🎣 抛竿了…盯着浮漂，鱼咬钩时按 E！', 2400);
  if (CT.audio) CT.audio.splash();
  if (CT.player) CT.player.fishingPose = true;
};
G.fishingPress = function fishingPress() {
  const f = G.fishing;
  if (f.stage === 'waiting') {
    f.stage = 'idle'; $('fishMeter').style.display = 'none';
    if (CT.player) CT.player.fishingPose = false;
    G.toast('💨 提竿太早，把鱼惊跑了…');
    if (CT.audio) CT.audio.miss();
    return true;
  }
  if (f.stage === 'bite') {
    f.stage = 'reel'; f.needle = 0; f.dir = 1;
    f.zoneWidth = G.state.rodUpgraded ? 0.34 : 0.24;
    f.zoneStart = 0.25 + Math.random() * 0.45;
    $('fishZone').style.left = (f.zoneStart * 100) + '%';
    $('fishZone').style.width = (f.zoneWidth * 100) + '%';
    $('fishZone').innerHTML = '<div style="position:absolute;left:35%;width:30%;top:0;bottom:0;background:rgba(255,215,80,.95)"></div>';
    $('fishLabel').textContent = '🐟 收竿！指针停在绿色区按 E，金色正中是完美一竿';
    $('fishMeter').style.display = 'block';
    return true;
  }
  if (f.stage === 'reel') {
    const inZone = f.needle >= f.zoneStart && f.needle <= f.zoneStart + f.zoneWidth;
    const centre = f.zoneStart + f.zoneWidth / 2;
    const perfect = Math.abs(f.needle - centre) <= f.zoneWidth * 0.15;
    $('fishMeter').style.display = 'none';
    f.stage = 'idle';
    if (CT.player) CT.player.fishingPose = false;
    if (!inZone) { G.toast('💨 鱼脱钩了…再试一次'); if (CT.audio) CT.audio.miss(); return true; }
    // accuracy buys rarity: a perfect strike re-rolls toward the big fish
    let r = Math.random(), fish = G.FISH[0];
    const luck = perfect ? 0.45 : 0;
    const table = G.FISH.map((cand, i) => ({ cand, p: cand.p + (i === 3 ? luck * 0.5 : i === 2 ? luck * 0.5 : i === 0 ? -luck : 0) }));
    for (const { cand, p: pp } of table) { if (r < pp) { fish = cand; break; } r -= pp; }
    G.state.fish[fish.name] = (G.state.fish[fish.name] || 0) + 1;
    G.state.fishCaught++;
    G.toast((perfect ? '🌟 完美一竿！' : '') + fish.emoji + ' 钓到了「' + fish.name
      + '」现价 ' + G.priceOf(fish.name, fish.value) + ' 金币！', 3200);
    if (CT.audio) CT.audio.pearl(fish.value >= 65 ? 'gold' : 'pink');
    if (G.state.fishCaught >= 10) G.unlock('fish10');
    G.refreshHUD(); G.save();
    return true;
  }
  return false;
};
G.updateFishing = function updateFishing(dt) {
  const f = G.fishing;
  if (f.stage === 'waiting') {
    f.timer -= dt;
    if (f.timer <= 0) {
      f.stage = 'bite'; f.timer = G.state.rodUpgraded ? 1.5 : 1.05;
      G.toast('❗ 鱼咬钩了！快按 E！', 1100);
      if (CT.audio) CT.audio.bite();
    }
  } else if (f.stage === 'bite') {
    f.timer -= dt;
    if (f.timer <= 0) {
      f.stage = 'idle';
      $('fishMeter').style.display = 'none';
      if (CT.player) CT.player.fishingPose = false;
      G.toast('💨 鱼跑了…');
    }
  } else if (f.stage === 'reel') {
    f.needle += f.dir * dt * 1.35;
    if (f.needle > 1) { f.needle = 1; f.dir = -1; }
    if (f.needle < 0) { f.needle = 0; f.dir = 1; }
    $('fishNeedle').style.left = (f.needle * 100) + '%';
  }
};

// ---------- market stall ----------
G.openStall = function openStall() {
  const s = G.state;
  let html = '';
  html += '<div style="text-align:center;color:#bfe8dd;font-size:13px;margin-bottom:6px">'
    + '行情每分钟左右波动 · 夜里珍珠价高、清晨鱼价高，囤对时机多赚一半</div>';
  for (const t of G.PEARL_TIERS)
    html += '<div class="line"><span style="color:' + t.color + '">● ' + t.name + ' × ' + s.pearls[t.key]
      + G.trendMark(t.key) + '</span><span>单价 ' + G.priceOf(t.key, t.value)
      + ' · 共 ' + (s.pearls[t.key] * G.priceOf(t.key, t.value)) + ' 金币</span></div>';
  for (const f of G.FISH) {
    const n = s.fish[f.name] || 0;
    if (n) html += '<div class="line"><span>' + f.emoji + ' ' + f.name + ' × ' + n
      + G.trendMark(f.name) + '</span><span>单价 ' + G.priceOf(f.name, f.value)
      + ' · 共 ' + (n * G.priceOf(f.name, f.value)) + ' 金币</span></div>';
  }
  html += '<div class="line total"><span>全部卖出可得</span><span>' + G.inventoryValue() + ' 金币</span></div>';
  if (G.inventoryValue() === 0)
    html += '<div style="text-align:center;color:#bfe8dd;margin-top:8px">背包空空，先去江滩开蚌、码头钓鱼吧</div>';
  $('stallLines').innerHTML = html;
  $('stallPanel').style.display = 'block';
  G.panelOpen = true;
};
G.sellAll = function sellAll() {
  const v = G.inventoryValue();
  if (v <= 0) { G.toast('还没有货可卖'); return; }
  G.state.coins += v; G.state.coinsEarned += v;
  G.state.pearls = { common: 0, pink: 0, gold: 0, bridge: 0 };
  G.state.fish = {};
  G.unlock('firstSale');
  if (G.state.coinsEarned >= 500) G.unlock('rich500');
  G.toast('🪙 卖出 +' + v + ' 金币！现在有 ' + G.state.coins + ' 金币', 3200);
  if (CT.audio) CT.audio.coins();
  $('stallPanel').style.display = 'none'; G.panelOpen = false;
  G.refreshHUD(); G.save();
};

// ---------- cottage upgrades ----------
G.openCottage = function openCottage() {
  const s = G.state;
  let html = '<div class="line"><span>当前</span><span>' + G.COTTAGE_NAMES[s.cottage] + '（' + s.cottage + '/3 级）</span></div>';
  if (s.cottage < 3) {
    const cost = G.COTTAGE_COSTS[s.cottage];
    html += '<div class="line"><span>升级为</span><span>' + G.COTTAGE_NAMES[s.cottage + 1] + '</span></div>'
      + '<div class="line total"><span>花费</span><span>' + cost + ' 金币（现有 ' + s.coins + '）</span></div>';
    $('upgradeBtn').style.display = '';
    $('upgradeBtn').textContent = s.coins >= cost ? '升级小屋（' + cost + '金币）' : '金币不够（还差 ' + (cost - s.coins) + '）';
  } else {
    html += '<div style="text-align:center;color:#ffe9b0;margin-top:10px">✨ 已是最高级「珍珠小屋」，全镇最靓的崽！</div>';
    $('upgradeBtn').style.display = 'none';
  }
  $('cottageLines').innerHTML = html;
  $('cottagePanel').style.display = 'block';
  G.panelOpen = true;
};
G.upgradeCottage = function upgradeCottage() {
  const s = G.state;
  if (s.cottage >= 3) return;
  const cost = G.COTTAGE_COSTS[s.cottage];
  if (s.coins < cost) { G.toast('金币不够，先去开蚌摆摊赚钱'); return; }
  s.coins -= cost; s.cottage++;
  CT.world.setCottageTier(s.cottage);
  G.toast('🏡 小屋升级成「' + G.COTTAGE_NAMES[s.cottage] + '」！', 3600);
  if (CT.audio) CT.audio.fanfare();
  if (s.cottage >= 3) G.unlock('cottage3');
  $('cottagePanel').style.display = 'none'; G.panelOpen = false;
  G.refreshHUD(); G.save();
};

// ---------- dialog + villager quests ----------
G.showDialog = function showDialog(who, what, btnLabel, onClose) {
  $('dialogWho').textContent = who;
  $('dialogWhat').innerHTML = what;
  $('dialogBtn').textContent = btnLabel || '好的';
  $('dialog').style.display = 'block';
  G.panelOpen = true;
  G.dialogCallback = onClose || null;
};
G.closeDialog = function closeDialog() {
  $('dialog').style.display = 'none'; G.panelOpen = false;
  if (G.dialogCallback) { const cb = G.dialogCallback; G.dialogCallback = null; cb(); }
};
G.reward = function reward(coins, msg) {
  G.state.coins += coins; G.state.coinsEarned += coins;
  G.toast('🪙 +' + coins + ' 金币 · ' + msg, 3600);
  if (CT.audio) CT.audio.coins();
  if (G.state.coinsEarned >= 500) G.unlock('rich500');
  const q = G.state.quests;
  if (q.parcel === 2 && q.herbs === 2 && q.fishing === 2) G.unlock('allQuests');
  G.refreshHUD(); G.save();
};
G.talkTo = function talkTo(id) {
  const s = G.state;
  if (id === 'granny') {
    if (s.quests.parcel === 0) {
      G.showDialog('阿婆 · 摆摊的', '娃儿，帮阿婆个忙：把这包刺梨干送过<b>风雨桥</b>，交给对岸的<b>阿叔</b>。桥就在镇子东边，跟着小地图的金点走。送到了阿婆给你 <b>120 金币</b>。',
        '包在我身上', () => { s.quests.parcel = 1; G.refreshHUD(); G.save(); });
    } else if (s.quests.parcel === 1) {
      G.showDialog('阿婆 · 摆摊的', '包裹送到了吗？过桥往北走，阿叔就在对岸村口。');
    } else {
      G.showDialog('阿婆 · 摆摊的', '珍珠收购价随行情涨跌，底价普通10、粉30、金80，限定珠300！夜里珍珠价高、限定珠也更容易出，囤着晚上卖更划算。');
    }
  } else if (id === 'uncle') {
    if (s.quests.parcel === 1) {
      s.quests.parcel = 2;
      G.showDialog('对岸的阿叔', '哎呀，阿婆的刺梨干！替我谢谢她。娃儿腿脚真快，这点心意拿着。',
        '收下 120 金币', () => G.reward(120, '送包裹任务完成'));
    } else {
      G.showDialog('对岸的阿叔', '对岸梯田的米今年长得好。北边山坡上还有采药的阿姐，你去看看她要不要帮忙。');
    }
  } else if (id === 'herbalist') {
    if (s.quests.herbs === 0) {
      G.showDialog('采药的阿姐', '我脚崴了…能帮我在<b>北岸梯田</b>采 <b>5 株发光的草药</b>吗？梯田在桥西边的大山坡上，金黄色的那片。采齐了给你 <b>160 金币</b>。',
        '我去采', () => { s.quests.herbs = 1; s.quests.herbsGot = 0; G.setHerbsVisible(true); G.refreshHUD(); G.save(); });
    } else if (s.quests.herbs === 1 && s.quests.herbsGot >= 5) {
      s.quests.herbs = 2;
      G.showDialog('采药的阿姐', '五株都采到了，还没压坏，手法不错！这些金币拿着，以后常来梯田玩。',
        '收下 160 金币', () => G.reward(160, '采草药任务完成'));
    } else if (s.quests.herbs === 1) {
      G.showDialog('采药的阿姐', '草药在梯田里发着绿光，走近按 E 就能采。还差 ' + (5 - s.quests.herbsGot) + ' 株。');
    } else {
      G.showDialog('采药的阿姐', '梯田日出的时候最美，金黄一片。你集齐 12 盏江灯了吗？云海塔脚下就有一盏。');
    }
  } else if (id === 'fisher') {
    if (s.quests.fishing === 0) {
      G.showDialog('老渔翁', '后生，码头的水深，鱼肥。你钓上 <b>3 条鱼</b>来给我瞧瞧，我把压箱底的<b>好鱼竿</b>送你，咬钩窗口更宽。就在旁边码头按 E 抛竿。',
        '这就去钓', () => { s.quests.fishing = 1; G.refreshHUD(); G.save(); });
    } else if (s.quests.fishing === 1 && s.fishCaught >= 3) {
      s.quests.fishing = 2; s.rodUpgraded = true;
      G.showDialog('老渔翁', '好家伙，手够稳！这根竿子跟了我三十年，今天归你了。再给你 100 金币买酒喝。',
        '收下好鱼竿 + 100 金币', () => G.reward(100, '钓鱼任务完成，鱼竿升级'));
    } else if (s.quests.fishing === 1) {
      G.showDialog('老渔翁', '钓到 ' + Math.min(3, s.fishCaught) + ' 条了。记住：浮漂一沉立刻按 E，收竿时指针停在绿色区。');
    } else {
      G.showDialog('老渔翁', '夜里江面静，限定珠和大鱼都爱夜里出来。累了就回小屋歇着。');
    }
  }
  G.updateQuestMarkers();
};
G.updateQuestMarkers = function updateQuestMarkers() {
  const s = G.state;
  const show = { granny: s.quests.parcel === 0, uncle: s.quests.parcel === 1,
    herbalist: s.quests.herbs === 0 || (s.quests.herbs === 1 && s.quests.herbsGot >= 5),
    fisher: s.quests.fishing === 0 || (s.quests.fishing === 1 && s.fishCaught >= 3) };
  for (const v of CT.actors.villagers || [])
    if (v.marker) v.marker.visible = !!show[v.def.id];
};

// ---------- herbs on the terraces ----------
G.buildHerbs = function buildHerbs(scene) {
  G.herbs = [];
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x5ee08a, emissive: 0x1e9e4a, emissiveIntensity: 0.65 });
  const spots = [[-38, -58], [-52, -72], [-30, -84], [-66, -66], [-46, -96], [-24, -64], [-74, -88]];
  for (const [x, d] of spots) {
    const z = CT.riverCentreZ(x) + d;
    const y = CT.terrainHeight(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z);
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.15, 6), leafMat);
      leaf.position.set(CT.rand(-0.35, 0.35), 0.55, CT.rand(-0.35, 0.35));
      leaf.rotation.set(CT.rand(-0.35, 0.35), 0, CT.rand(-0.35, 0.35));
      g.add(leaf);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.02, 20),
      new THREE.MeshBasicMaterial({ color: 0x5ee08a, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12; g.add(ring);
    g.visible = false;
    scene.add(g);
    const herb = { x, z, group: g, taken: false };
    G.herbs.push(herb);
    G.addInteractable({
      x, z, r: 3, label: '采草药',
      enabled: () => G.state.quests.herbs === 1 && !herb.taken,
      action: () => {
        herb.taken = true; g.visible = false;
        G.state.quests.herbsGot++;
        G.toast('🌿 采到草药 ' + G.state.quests.herbsGot + '/5');
        if (CT.audio) CT.audio.pearl('pink');
        G.refreshHUD(); G.save(); G.updateQuestMarkers();
      },
    });
  }
};
G.setHerbsVisible = function setHerbsVisible(on) {
  for (const h of G.herbs) h.group.visible = on && !h.taken;
};

// ---------- 12 collectible river lanterns at landmarks ----------
G.LANTERN_SPOTS = [
  ['风雨桥头', 60, 30], ['桥心亭', 64, 0], ['云海塔下', 116, 58], ['悬瀑边', -146, -36],
  ['梯田高处', -58, -104], ['对岸村口', 40, -38], ['集市老街', -34, 40], ['钓鱼码头', -2, 24],
  ['东滩大石', 108, 18], ['西滩竹林', -96, 20], ['北岸老树', 88, -34], ['小屋后山', 24, 78],
];
G.buildLanterns = function buildLanterns(scene) {
  G.lanterns = G.LANTERN_SPOTS.map(([name, x, d], i) => {
    const z = CT.riverCentreZ(x) + d;
    const y = CT.groundHeight(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.3, 6),
      new THREE.MeshLambertMaterial({ color: 0x5d3c20 }));
    post.position.y = 1.15; post.castShadow = true; g.add(post);
    const lampMat = new THREE.MeshLambertMaterial({ color: 0xffc93c, emissive: 0xdd8800, emissiveIntensity: 0.85 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lampMat);
    lamp.scale.y = 1.18; lamp.position.y = 2.55; g.add(lamp);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.42, 9, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd98c, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 7; g.add(beam);
    scene.add(g);
    const item = { name, x, z, group: g, lamp, beam, index: i };
    if (G.state.lanterns.includes(i)) { lamp.material = lampMat.clone(); lamp.material.emissiveIntensity = 0.15; beam.visible = false; }
    G.addInteractable({
      x, z, r: 3.2, label: '点亮江灯 · ' + name,
      enabled: () => !G.state.lanterns.includes(i),
      action: () => {
        G.state.lanterns.push(i);
        lamp.material = lampMat.clone(); lamp.material.emissiveIntensity = 1.5;
        beam.visible = false;
        G.toast('🏮 点亮江灯「' + name + '」 ' + G.state.lanterns.length + '/12', 3200);
        if (CT.audio) CT.audio.fanfare();
        if (G.state.lanterns.length >= 12) { G.unlock('lanterns12'); G.reward(300, '十二江灯集齐'); }
        G.refreshHUD(); G.save();
      },
    });
    return item;
  });
};
G.updateLanterns = function updateLanterns(t) {
  for (const l of G.lanterns) {
    l.lamp.position.y = 2.55 + Math.sin(t * 2 + l.index * 1.3) * 0.07;
    // a beam cylinder at the camera smears into a hard vertical band: hide it up close
    if (CT.player && !CT.game.state.lanterns.includes(l.index))
      l.beam.visible = CT.dist2d(CT.player.pos.x, CT.player.pos.z, l.x, l.z) > 17;
  }
};

// Wire the fixed interactables (stall, cottage, dock, villagers).
G.wireWorld = function wireWorld(scene) {
  const W = CT.world;
  G.buildClams(scene);
  G.buildHerbs(scene);
  G.buildLanterns(scene);
  G.addInteractable({ x: W.stallPos.x, z: W.stallPos.z, r: 3.6, label: '摆摊卖珍珠和鱼', action: G.openStall });
  G.addInteractable({ x: W.cottagePos.x, z: W.cottagePos.z, r: 3.8, label: '查看我的小屋', action: G.openCottage });
  G.addInteractable({
    x: W.dockEnd.x, z: W.dockEnd.z, r: 4.2, label: '在码头钓鱼',
    enabled: () => G.fishing.stage === 'idle',
    action: G.startFishing,
  });
  for (const v of CT.actors.villagers) {
    if (!v.def.quest) continue;
    G.addInteractable({
      x: v.pos.x, z: v.pos.z, r: 3.4, label: '和' + v.def.name + '说话',
      action: () => G.talkTo(v.def.id),
    });
  }
  if (G.state.quests.herbs === 1) G.setHerbsVisible(true);
  CT.world.setCottageTier(G.state.cottage);
  G.updateQuestMarkers();
  $('sellBtn').onclick = G.sellAll;
  $('stallClose').onclick = () => { $('stallPanel').style.display = 'none'; G.panelOpen = false; };
  $('upgradeBtn').onclick = G.upgradeCottage;
  $('cottageClose').onclick = () => { $('cottagePanel').style.display = 'none'; G.panelOpen = false; };
  $('dialogBtn').onclick = G.closeDialog;
  $('helpClose').onclick = () => { $('helpPanel').style.display = 'none'; G.panelOpen = false; };
};
