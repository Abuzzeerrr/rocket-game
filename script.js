const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI References
const scoreVal = document.getElementById('scoreVal');
const comboBadge = document.getElementById('comboBadge');
const bestVal = document.getElementById('bestVal');
const hudModeLabel = document.getElementById('hudModeLabel');
const menuBestScore = document.getElementById('menuBestScore');
const totalKillsLabel = document.getElementById('totalKillsLabel');
const hullPips = document.querySelectorAll('.hull-pip');
const soundBtn = document.getElementById('soundBtn');
const pauseBtn = document.getElementById('pauseBtn');
const bossHud = document.getElementById('bossHud');
const bossFill = document.getElementById('bossFill');
const bossHpText = document.getElementById('bossHpText');

const startOverlay = document.getElementById('startOverlay');
const pauseOverlay = document.getElementById('pauseOverlay');
const overOverlay = document.getElementById('overOverlay');
const overModeBadge = document.getElementById('overModeBadge');
const finalScore = document.getElementById('finalScore');
const finalKills = document.getElementById('finalKills');
const finalBest = document.getElementById('finalBest');

const startBtn = document.getElementById('startBtn');
const resumeBtn = document.getElementById('resumeBtn');
const restartBtn = document.getElementById('restartBtn');
const modeButtons = document.querySelectorAll('.mode-btn');
const skinButtons = document.querySelectorAll('.skin-btn');

// Difficulty & Skin Configs
const MODES = {
  easy: { label: 'EASY', short: 'EASY', spawnRate: 56, enemySpeedMult: 0.84, scoreMult: 1.0, key: 'sf_best_easy' },
  medium: { label: 'MEDIUM', short: 'MED', spawnRate: 42, enemySpeedMult: 1.08, scoreMult: 1.5, key: 'sf_best_medium' },
  hard: { label: 'HARD', short: 'HARD', spawnRate: 29, enemySpeedMult: 1.36, scoreMult: 2.5, key: 'sf_best_hard' }
};

const SKINS = {
  interceptor: { hullA: '#94a3b8', hullB: '#f8fafc', hullC: '#64748b', wing: '#1e293b', nose: '#ef4444', flame: '#38bdf8' },
  stealth: { hullA: '#1e293b', hullB: '#475569', hullC: '#0f172a', wing: '#090d16', nose: '#a855f7', flame: '#c084fc' },
  solar: { hullA: '#b45309', hullB: '#fde047', hullC: '#92400e', wing: '#451a03', nose: '#ffffff', flame: '#f59e0b' }
};

const TOTAL_KILLS_KEY = 'sf_total_career_kills';
let currentMode = 'medium';
let currentSkin = 'interceptor';

function getCareerKills() {
  return Number(localStorage.getItem(TOTAL_KILLS_KEY)) || 0;
}

function addCareerKills(amount) {
  localStorage.setItem(TOTAL_KILLS_KEY, String(getCareerKills() + amount));
}

function getBestScore(mode) {
  return Number(localStorage.getItem(MODES[mode].key)) || 0;
}

function saveBestScore(mode, val) {
  localStorage.setItem(MODES[mode].key, String(val));
}

function refreshMenus() {
  const cfg = MODES[currentMode];
  const best = getBestScore(currentMode);
  const careerKills = getCareerKills();

  hudModeLabel.textContent = cfg.short;
  bestVal.textContent = best;
  menuBestScore.textContent = best;
  totalKillsLabel.textContent = careerKills;

  skinButtons.forEach((btn) => {
    const req = Number(btn.dataset.req);
    const unlocked = careerKills >= req;
    btn.classList.toggle('locked', !unlocked);
    const label = btn.querySelector('small');
    label.textContent = unlocked ? 'Unlocked' : `${req} Kills`;
  });
}

modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    modeButtons.forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');
    currentMode = btn.dataset.mode;
    refreshMenus();
    playSound('ui');
  });
});

skinButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    if (btn.classList.contains('locked')) {
      playSound('hit');
      return;
    }
    skinButtons.forEach((b) => b.classList.remove('selected'));
    btn.classList.add('selected');
    currentSkin = btn.dataset.skin;
    playSound('ui');
  });
});

// Web Audio Synthesizer
let audioEnabled = true;
let audioCtx = null;

function playSound(kind) {
  if (!audioEnabled) return;
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.connect(gain);
  gain.connect(audioCtx.destination);

  const presets = {
    laser: { type: 'sawtooth', f1: 760, f2: 190, dur: 0.08, vol: 0.045 },
    alienLaser: { type: 'square', f1: 310, f2: 110, dur: 0.13, vol: 0.035 },
    explosion: { type: 'sawtooth', f1: 145, f2: 34, dur: 0.28, vol: 0.1 },
    bossAlert: { type: 'sawtooth', f1: 220, f2: 440, dur: 0.45, vol: 0.09 },
    powerup: { type: 'sine', f1: 520, f2: 980, dur: 0.2, vol: 0.075 },
    hit: { type: 'triangle', f1: 180, f2: 65, dur: 0.2, vol: 0.11 },
    ui: { type: 'sine', f1: 620, f2: 620, dur: 0.05, vol: 0.04 }
  }[kind];

  if (!presets) return;
  osc.type = presets.type;
  osc.frequency.setValueAtTime(presets.f1, now);
  osc.frequency.exponentialRampToValueAtTime(presets.f2, now + presets.dur);
  gain.gain.setValueAtTime(presets.vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + presets.dur);
  osc.start(now);
  osc.stop(now + presets.dur);
}

soundBtn.addEventListener('click', () => {
  audioEnabled = !audioEnabled;
  soundBtn.textContent = audioEnabled ? '🔊' : '🔇';
});

// Game State
let running = false;
let paused = false;
let frame = 0;
let score = 0;
let kills = 0;
let combo = 1;
let comboTimer = 0;
let nextBossScore = 500;
let shake = 0;

const keys = { left: false, right: false };
let pointerX = null;

const ship = {
  x: canvas.width / 2,
  y: canvas.height - 82,
  speed: 6.5,
  hp: 3,
  maxHp: 3,
  shield: false,
  rapidTimer: 0,
  fireCooldown: 0,
  invulnTimer: 0
};

let stars = [];
let nebulae = [];
let playerLasers = [];
let enemyLasers = [];
let enemies = [];
let boss = null;
let powerups = [];
let particles = [];
let popups = [];

function initSpaceBackdrop() {
  stars = Array.from({ length: 95 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    size: Math.random() * 1.9 + 0.4,
    speed: Math.random() * 2.5 + 0.5,
    alpha: Math.random() * 0.75 + 0.2
  }));

  nebulae = [
    { x: 110, y: 180, r: 170, color: 'rgba(56, 189, 248, 0.06)' },
    { x: 390, y: 460, r: 200, color: 'rgba(168, 85, 247, 0.06)' }
  ];
}

function updateHullUI() {
  hullPips.forEach((pip, idx) => {
    pip.classList.remove('active', 'low');
    if (idx < ship.hp) {
      pip.classList.add(ship.hp === 1 ? 'low' : 'active');
    }
  });
}

function updateComboUI() {
  comboBadge.textContent = `${combo}x`;
  comboBadge.classList.toggle('hot', combo >= 3);
}

function addPopup(x, y, text, color = '#f8fafc') {
  popups.push({ x, y, text, color, life: 1 });
}

function resetSession() {
  frame = 0;
  score = 0;
  kills = 0;
  combo = 1;
  comboTimer = 0;
  nextBossScore = 500;
  shake = 0;
  paused = false;

  playerLasers = [];
  enemyLasers = [];
  enemies = [];
  boss = null;
  powerups = [];
  particles = [];
  popups = [];

  ship.x = canvas.width / 2;
  ship.hp = 3;
  ship.shield = false;
  ship.rapidTimer = 0;
  ship.fireCooldown = 0;
  ship.invulnTimer = 0;
  pointerX = null;

  scoreVal.textContent = '0';
  bossHud.classList.remove('active');
  pauseOverlay.classList.remove('active');
  updateHullUI();
  updateComboUI();
  refreshMenus();
}

function addScore(basePoints, popupX = null, popupY = null, color = '#38bdf8') {
  const gained = Math.round(basePoints * MODES[currentMode].scoreMult * combo);
  score += gained;
  scoreVal.textContent = score;

  if (popupX !== null && popupY !== null) {
    addPopup(popupX, popupY, `+${gained}`, color);
  }

  if (!boss && score >= nextBossScore) {
    spawnBoss();
  }
}

function registerKill(x, y, basePoints, color) {
  kills++;
  comboTimer = 150;
  if (kills % 3 === 0 && combo < 5) {
    combo++;
    updateComboUI();
    addPopup(ship.x, ship.y - 38, `${combo}x COMBO!`, '#f59e0b');
  }
  addScore(basePoints, x, y, color);
}

function createExplosion(x, y, c1, c2, count = 24) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 5.2 + 1.2;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: Math.random() * 3.4 + 1.2,
      color: i % 2 === 0 ? c1 : c2,
      life: 1,
      decay: Math.random() * 0.03 + 0.018
    });
  }
}

function firePlayerWeapons() {
  if (ship.fireCooldown > 0) return;
  const isRapid = ship.rapidTimer > 0;
  ship.fireCooldown = isRapid ? 8 : 14;

  playerLasers.push(
    { x: ship.x - 15, y: ship.y - 10, vy: -11.5, color: isRapid ? '#f59e0b' : '#38bdf8' },
    { x: ship.x + 15, y: ship.y - 10, vy: -11.5, color: isRapid ? '#f59e0b' : '#38bdf8' }
  );

  if (isRapid) {
    playerLasers.push({ x: ship.x, y: ship.y - 26, vy: -13, color: '#fef08a' });
  }

  playSound('laser');
}

function spawnBoss() {
  const tier = Math.floor(nextBossScore / 500);
  const maxHp = 45 + tier * 25;
  boss = {
    x: canvas.width / 2,
    y: -90,
    targetY: 115,
    vx: 1.8 + tier * 0.25,
    radius: 56,
    hp: maxHp,
    maxHp,
    hitFlash: 0,
    attackTimer: 60
  };
  bossHud.classList.add('active');
  updateBossBar();
  playSound('bossAlert');
  addPopup(canvas.width / 2, 240, '⚠️ MOTHERSHIP INBOUND', '#ef4444');
}

function updateBossBar() {
  if (!boss) return;
  const pct = Math.max(0, Math.round((boss.hp / boss.maxHp) * 100));
  bossFill.style.width = `${pct}%`;
  bossHpText.textContent = `${pct}%`;
}

function spawnAlienShip() {
  const cfg = MODES[currentMode];
  const roll = Math.random();
  let type = 'scout';
  if (roll > 0.78) type = 'dreadnought';
  else if (roll > 0.42) type = 'raider';

  const specs = {
    scout: { radius: 19, hp: 1, speed: 3.4 * cfg.enemySpeedMult, vx: (Math.random() - 0.5) * 1.4, points: 25, canShoot: false },
    raider: { radius: 23, hp: 2, speed: 2.3 * cfg.enemySpeedMult, vx: (Math.random() < 0.5 ? -1 : 1) * 1.7, points: 50, canShoot: true },
    dreadnought: { radius: 30, hp: 4, speed: 1.55 * cfg.enemySpeedMult, vx: (Math.random() - 0.5) * 0.8, points: 110, canShoot: true }
  }[type];

  enemies.push({
    type,
    x: Math.random() * (canvas.width - 80) + 40,
    y: -45,
    radius: specs.radius,
    hp: specs.hp,
    maxHp: specs.hp,
    speed: specs.speed,
    vx: specs.vx,
    points: specs.points,
    canShoot: specs.canShoot,
    hitFlash: 0,
    shootTimer: Math.floor(Math.random() * 60) + 40
  });
}

function spawnPowerup(x, y) {
  const types = ['shield', 'rapid', 'repair'];
  const chosen = types[Math.floor(Math.random() * types.length)];
  powerups.push({ x, y, vy: 2.6, radius: 14, type: chosen, pulse: 0 });
}

// Pause Toggle
function togglePause() {
  if (!running) return;
  paused = !paused;
  pauseOverlay.classList.toggle('active', paused);
  pauseBtn.textContent = paused ? '▶' : '⏸';
  playSound('ui');
}

pauseBtn.addEventListener('click', togglePause);
resumeBtn.addEventListener('click', togglePause);

// Input Listeners
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keys.left = true;
  if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keys.right = true;
  if (e.key.toLowerCase() === 'p' || e.key === 'Escape') togglePause();
});

window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') keys.left = false;
  if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') keys.right = false;
});

function syncPointer(clientX) {
  const rect = canvas.getBoundingClientRect();
  pointerX = ((clientX - rect.left) / rect.width) * canvas.width;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!running || paused) return;
  syncPointer(e.clientX);
});

canvas.addEventListener('pointermove', (e) => {
  if (!running || paused) return;
  if (e.pointerType === 'touch' || e.buttons > 0) syncPointer(e.clientX);
});

canvas.addEventListener('pointerup', () => {
  pointerX = null;
});

function damagePlayer() {
  if (ship.invulnTimer > 0) return;

  combo = 1;
  updateComboUI();

  if (ship.shield) {
    ship.shield = false;
    ship.invulnTimer = 45;
    shake = 10;
    createExplosion(ship.x, ship.y, '#38bdf8', '#ffffff', 20);
    addPopup(ship.x, ship.y - 30, 'SHIELD BLOCKED!', '#38bdf8');
    playSound('hit');
    return;
  }

  ship.hp -= 1;
  ship.invulnTimer = 65;
  shake = 14;
  updateHullUI();
  createExplosion(ship.x, ship.y, '#ef4444', '#f59e0b', 22);
  playSound('hit');

  if (ship.hp <= 0) endGame();
}

// Simulation Update
function update() {
  if (paused) return;
  frame++;

  stars.forEach((s) => {
    s.y += s.speed * (running ? 1.25 : 0.5);
    if (s.y > canvas.height) {
      s.y = 0;
      s.x = Math.random() * canvas.width;
    }
  });

  if (!running) return;

  if (ship.fireCooldown > 0) ship.fireCooldown--;
  if (ship.rapidTimer > 0) ship.rapidTimer--;
  if (ship.invulnTimer > 0) ship.invulnTimer--;
  if (shake > 0) shake--;

  if (comboTimer > 0) {
    comboTimer--;
    if (comboTimer === 0 && combo > 1) {
      combo = 1;
      updateComboUI();
    }
  }

  if (keys.left) {
    ship.x -= ship.speed;
    pointerX = null;
  }
  if (keys.right) {
    ship.x += ship.speed;
    pointerX = null;
  }
  if (pointerX !== null) {
    ship.x += (pointerX - ship.x) * 0.24;
  }

  ship.x = Math.max(28, Math.min(canvas.width - 28, ship.x));
  firePlayerWeapons();

  // Spawn standard enemies (reduced rate during boss fights)
  const cfg = MODES[currentMode];
  const baseRate = boss ? cfg.spawnRate * 2.2 : cfg.spawnRate;
  const dynamicRate = Math.max(18, Math.floor(baseRate - Math.floor(kills / 10)));
  if (frame % dynamicRate === 0) spawnAlienShip();

  // Update Player Lasers
  for (let i = playerLasers.length - 1; i >= 0; i--) {
    const l = playerLasers[i];
    l.y += l.vy;
    if (l.y < -20) playerLasers.splice(i, 1);
  }

  // Update Enemy Lasers
  for (let i = enemyLasers.length - 1; i >= 0; i--) {
    const el = enemyLasers[i];
    el.x += el.vx;
    el.y += el.vy;

    if (Math.hypot(el.x - ship.x, el.y - ship.y) < 20) {
      enemyLasers.splice(i, 1);
      damagePlayer();
      continue;
    }

    if (el.y > canvas.height + 20 || el.x < -20 || el.x > canvas.width + 20) {
      enemyLasers.splice(i, 1);
    }
  }

  // Update Boss Mothership
  if (boss) {
    if (boss.y < boss.targetY) {
      boss.y += 1.6;
    } else {
      boss.x += boss.vx;
      if (boss.x < 75 || boss.x > canvas.width - 75) boss.vx *= -1;
    }
    if (boss.hitFlash > 0) boss.hitFlash--;

    boss.attackTimer--;
    if (boss.attackTimer <= 0) {
      boss.attackTimer = currentMode === 'hard' ? 48 : 68;
      [-1.5, 0, 1.5].forEach((vx) => {
        enemyLasers.push({ x: boss.x, y: boss.y + 38, vx, vy: 4.4, color: '#ef4444' });
      });
      playSound('alienLaser');
    }

    for (let j = playerLasers.length - 1; j >= 0; j--) {
      const l = playerLasers[j];
      if (Math.hypot(l.x - boss.x, l.y - boss.y) < boss.radius) {
        playerLasers.splice(j, 1);
        boss.hp -= 1;
        boss.hitFlash = 4;
        updateBossBar();
        createExplosion(l.x, l.y, '#f59e0b', '#ffffff', 5);

        if (boss.hp <= 0) {
          shake = 22;
          createExplosion(boss.x, boss.y, '#ef4444', '#f59e0b', 55);
          playSound('explosion');
          registerKill(boss.x, boss.y, 300, '#f59e0b');
          spawnPowerup(boss.x - 20, boss.y);
          spawnPowerup(boss.x + 20, boss.y);
          boss = null;
          bossHud.classList.remove('active');
          nextBossScore = score + 650;
          break;
        }
      }
    }
  }

  // Update Alien Enemies
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.y += e.speed;
    e.x += e.vx;
    if (e.hitFlash > 0) e.hitFlash--;

    if (e.x < e.radius + 10 || e.x > canvas.width - e.radius - 10) e.vx *= -1;

    if (e.canShoot && e.y > 30 && e.y < canvas.height - 190) {
      e.shootTimer--;
      if (e.shootTimer <= 0) {
        e.shootTimer = currentMode === 'hard' ? 75 : 110;
        if (e.type === 'dreadnought') {
          enemyLasers.push(
            { x: e.x - 14, y: e.y + 18, vx: -0.7, vy: 4.6, color: '#ef4444' },
            { x: e.x + 14, y: e.y + 18, vx: 0.7, vy: 4.6, color: '#ef4444' }
          );
        } else {
          const angle = Math.atan2(ship.y - e.y, ship.x - e.x);
          enemyLasers.push({
            x: e.x,
            y: e.y + 16,
            vx: Math.cos(angle) * 2.2,
            vy: Math.max(3.8, Math.sin(angle) * 4.5),
            color: '#a855f7'
          });
        }
        playSound('alienLaser');
      }
    }

    let destroyed = false;
    for (let j = playerLasers.length - 1; j >= 0; j--) {
      const l = playerLasers[j];
      if (Math.hypot(l.x - e.x, l.y - e.y) < e.radius + 6) {
        playerLasers.splice(j, 1);
        e.hp -= 1;
        e.hitFlash = 5;
        createExplosion(l.x, l.y, '#38bdf8', '#ffffff', 6);

        if (e.hp <= 0) {
          destroyed = true;
          const color = e.type === 'dreadnought' ? '#f87171' : e.type === 'raider' ? '#c084fc' : '#34d399';
          registerKill(e.x, e.y, e.points, color);
          shake = e.type === 'dreadnought' ? 10 : 5;
          createExplosion(e.x, e.y, color, '#f59e0b', e.type === 'dreadnought' ? 32 : 18);
          playSound('explosion');

          if (Math.random() < 0.22) spawnPowerup(e.x, e.y);
        }
        break;
      }
    }

    if (destroyed) {
      enemies.splice(i, 1);
      continue;
    }

    if (Math.hypot(e.x - ship.x, e.y - ship.y) < e.radius + 18) {
      createExplosion(e.x, e.y, '#ef4444', '#f59e0b', 22);
      enemies.splice(i, 1);
      damagePlayer();
      continue;
    }

    if (e.y > canvas.height + 50) enemies.splice(i, 1);
  }

  // Update Powerups
  for (let i = powerups.length - 1; i >= 0; i--) {
    const p = powerups[i];
    p.y += p.vy;
    p.pulse += 0.14;

    if (Math.hypot(p.x - ship.x, p.y - ship.y) < p.radius + 22) {
      if (p.type === 'shield') {
        ship.shield = true;
        addPopup(p.x, p.y, 'ENERGY SHIELD', '#38bdf8');
      } else if (p.type === 'rapid') {
        ship.rapidTimer = 360;
        addPopup(p.x, p.y, 'RAPID BLASTER', '#fbbf24');
      } else if (p.type === 'repair') {
        if (ship.hp < ship.maxHp) {
          ship.hp++;
          updateHullUI();
          addPopup(p.x, p.y, 'HULL REPAIRED', '#34d399');
        } else {
          addScore(50, p.x, p.y, '#34d399');
        }
      }
      addScore(20);
      createExplosion(p.x, p.y, '#38bdf8', '#10b981', 16);
      playSound('powerup');
      powerups.splice(i, 1);
      continue;
    }

    if (p.y > canvas.height + 30) powerups.splice(i, 1);
  }

  // Update Particles & Floating Popups
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.life -= pt.decay;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i];
    pop.y -= 1.1;
    pop.life -= 0.022;
    if (pop.life <= 0) popups.splice(i, 1);
  }
}

// Renderers
function drawPlayerRocket(x, y) {
  if (ship.invulnTimer > 0 && Math.floor(ship.invulnTimer / 4) % 2 === 0) return;

  const skin = SKINS[currentSkin];
  ctx.save();
  ctx.translate(x, y);

  if (ship.shield) {
    const grad = ctx.createRadialGradient(0, 0, 14, 0, 0, 36);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.04)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.35)');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  const flameLen = 16 + Math.random() * 12;
  [-8, 8].forEach((offsetX) => {
    const flameGrad = ctx.createLinearGradient(offsetX, 18, offsetX, 18 + flameLen);
    flameGrad.addColorStop(0, '#ffffff');
    flameGrad.addColorStop(0.35, skin.flame);
    flameGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(offsetX - 4, 18);
    ctx.lineTo(offsetX + 4, 18);
    ctx.lineTo(offsetX, 18 + flameLen);
    ctx.closePath();
    ctx.fill();
  });

  ctx.fillStyle = skin.wing;
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(27, 16);
  ctx.lineTo(24, 22);
  ctx.lineTo(8, 16);
  ctx.lineTo(-8, 16);
  ctx.lineTo(-24, 22);
  ctx.lineTo(-27, 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = ship.rapidTimer > 0 ? '#f59e0b' : '#38bdf8';
  ctx.fillRect(-17, -4, 3.5, 16);
  ctx.fillRect(13.5, -4, 3.5, 16);

  const bodyGrad = ctx.createLinearGradient(-10, 0, 10, 0);
  bodyGrad.addColorStop(0, skin.hullA);
  bodyGrad.addColorStop(0.5, skin.hullB);
  bodyGrad.addColorStop(1, skin.hullC);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.quadraticCurveTo(11, -12, 9, 20);
  ctx.lineTo(-9, 20);
  ctx.quadraticCurveTo(-11, -12, 0, -30);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = skin.nose;
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(4.5, -20);
  ctx.lineTo(-4.5, -20);
  ctx.closePath();
  ctx.fill();

  const canopyGrad = ctx.createLinearGradient(0, -14, 0, 4);
  canopyGrad.addColorStop(0, '#38bdf8');
  canopyGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = canopyGrad;
  ctx.beginPath();
  ctx.ellipse(0, -5, 4.2, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawBossShip(b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  const flash = b.hitFlash > 0;

  ctx.fillStyle = flash ? '#ffffff' : '#450a0a';
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 46);
  ctx.lineTo(28, 34);
  ctx.lineTo(62, 12);
  ctx.lineTo(54, -30);
  ctx.lineTo(22, -42);
  ctx.lineTo(-22, -42);
  ctx.lineTo(-54, -30);
  ctx.lineTo(-62, 12);
  ctx.lineTo(-28, 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(0, 4, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawAlienShip(e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  const flash = e.hitFlash > 0;

  if (e.type === 'scout') {
    ctx.fillStyle = flash ? '#ffffff' : '#065f46';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 20);
    ctx.lineTo(20, -12);
    ctx.lineTo(8, -18);
    ctx.lineTo(0, -10);
    ctx.lineTo(-8, -18);
    ctx.lineTo(-20, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a7f3d0';
    ctx.beginPath();
    ctx.arc(0, 1, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (e.type === 'raider') {
    ctx.fillStyle = flash ? '#ffffff' : '#4c1d95';
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(10, 10);
    ctx.lineTo(24, 16);
    ctx.lineTo(20, -14);
    ctx.lineTo(0, -20);
    ctx.lineTo(-20, -14);
    ctx.lineTo(-24, 16);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f472b6';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = flash ? '#ffffff' : '#7f1d1d';
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 28);
    ctx.lineTo(16, 22);
    ctx.lineTo(32, 8);
    ctx.lineTo(28, -20);
    ctx.lineTo(12, -26);
    ctx.lineTo(-12, -26);
    ctx.lineTo(-28, -20);
    ctx.lineTo(-32, 8);
    ctx.lineTo(-16, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, 2, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (e.maxHp > 1 && e.hp < e.maxHp) {
    const barW = e.radius * 1.6;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(-barW / 2, -e.radius - 12, barW, 4);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-barW / 2, -e.radius - 12, barW * (e.hp / e.maxHp), 4);
  }

  ctx.restore();
}

function draw() {
  ctx.save();

  if (shake > 0) {
    const mag = shake * 0.55;
    ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  nebulae.forEach((n) => {
    const g = ctx.createRadialGradient(n.x, n.y, 10, n.x, n.y, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(3, 6, 13, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  });

  stars.forEach((s) => {
    ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  });

  powerups.forEach((p) => {
    const palette = {
      shield: { bg: '#0284c7', border: '#38bdf8', text: 'S' },
      rapid: { bg: '#d97706', border: '#fbbf24', text: 'W' },
      repair: { bg: '#059669', border: '#34d399', text: '+' }
    }[p.type];

    const r = p.radius + Math.sin(p.pulse) * 2;
    ctx.save();
    ctx.shadowBlur = 14;
    ctx.shadowColor = palette.border;
    ctx.fillStyle = palette.bg;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(palette.text, p.x, p.y + 0.5);
    ctx.restore();
  });

  playerLasers.forEach((l) => {
    ctx.save();
    ctx.shadowBlur = 10;
    ctx.shadowColor = l.color;
    ctx.fillStyle = l.color;
    ctx.fillRect(l.x - 2, l.y - 10, 4, 18);
    ctx.restore();
  });

  enemyLasers.forEach((el) => {
    ctx.save();
    ctx.shadowBlur = 10;
    ctx.shadowColor = el.color;
    ctx.fillStyle = el.color;
    ctx.beginPath();
    ctx.arc(el.x, el.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  enemies.forEach(drawAlienShip);
  if (boss) drawBossShip(boss);
  if (running) drawPlayerRocket(ship.x, ship.y);

  particles.forEach((pt) => {
    ctx.globalAlpha = Math.max(0, pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  popups.forEach((pop) => {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pop.life);
    ctx.fillStyle = pop.color;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(pop.text, pop.x, pop.y);
    ctx.restore();
  });

  ctx.restore();
}

function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}

function startGame() {
  resetSession();
  running = true;
  pauseBtn.textContent = '⏸';
  startOverlay.classList.remove('active');
  overOverlay.classList.remove('active');
  playSound('powerup');
}

function endGame() {
  running = false;
  bossHud.classList.remove('active');
  shake = 18;
  createExplosion(ship.x, ship.y, '#ef4444', '#38bdf8', 42);
  playSound('explosion');

  addCareerKills(kills);
  const prevBest = getBestScore(currentMode);
  const newBest = Math.max(prevBest, score);
  if (newBest > prevBest) saveBestScore(currentMode, newBest);
  refreshMenus();

  overModeBadge.textContent = `${MODES[currentMode].label} MODE`;
  finalScore.textContent = score;
  finalKills.textContent = kills;
  finalBest.textContent = newBest;

  setTimeout(() => {
    overOverlay.classList.add('active');
  }, 420);
}

startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

initSpaceBackdrop();
refreshMenus();
loop();
