import { LEVELS, COLS, ROWS, createState, movePlayer, gateOpen, sameTile } from './engine.mjs';

const $ = selector => document.querySelector(selector);
const canvas = $('#game');
const ctx = canvas.getContext('2d');
const TILE = 50;
const VIEW_WIDTH = COLS * TILE;
const VIEW_HEIGHT = ROWS * TILE;
let renderedPixelRatio = 0;

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  renderedPixelRatio = window.devicePixelRatio || 1;
  // Mobile letterboxes the garden with object-fit: contain. Size the backing
  // bitmap for the visible illustration, keeping its exact 5:3 aspect ratio.
  const visibleWidth = Math.min(bounds.width, bounds.height * VIEW_WIDTH / VIEW_HEIGHT);
  const width = Math.max(5, Math.ceil(visibleWidth * renderedPixelRatio / 5) * 5);
  const height = width * 3 / 5;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

new ResizeObserver(resizeCanvas).observe(canvas);
resizeCanvas();

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let state = createState();
let started = false;
let sound = false;
let audio;
let lastTime = 0;
let elapsed = 0;
let completionTimer;
let animations = [];
let particles = [];
const held = [new Map(), new Map()];
const nextMove = [0, 0];
const facing = [1, -1];
const keys = { w: [0, 'up'], a: [0, 'left'], s: [0, 'down'], d: [0, 'right'], ArrowUp: [1, 'up'], ArrowLeft: [1, 'left'], ArrowDown: [1, 'down'], ArrowRight: [1, 'right'] };

function rounded(x, y, w, h, r, fill, stroke) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}
function ellipse(x, y, rx, ry, fill) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
}
function line(points, color, width = 2) {
  ctx.beginPath(); ctx.moveTo(...points[0]); points.slice(1).forEach(p => ctx.lineTo(...p)); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
}
function heart(x, y, size, color) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 20, size / 20); ctx.beginPath();
  ctx.moveTo(0, 8); ctx.bezierCurveTo(-23, -5, -8, -20, 0, -10); ctx.bezierCurveTo(8, -20, 23, -5, 0, 8); ctx.fillStyle = color; ctx.fill(); ctx.restore();
}
function flower(x, y, radius, color, center = '#e5c982') {
  for (let i = 0; i < 5; i++) { const a = i * Math.PI * 2 / 5; ellipse(x + Math.cos(a) * radius * .7, y + Math.sin(a) * radius * .7, radius * .55, radius * .55, color); }
  ellipse(x, y, radius * .36, radius * .36, center);
}
const random = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

function drawGround() {
  ctx.fillStyle = '#edf0df'; ctx.fillRect(0, 0, 1000, 600);
  // A softly worn path connects the garden's little moments.
  ctx.strokeStyle = '#e9e8d2'; ctx.lineWidth = 35; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  const routes = [[[170, 235], [335, 235], [335, 275], [725, 275], [775, 375]], [[130, 225], [525, 225], [525, 375], [875, 375], [875, 450]], [[175, 200], [325, 200], [325, 475], [875, 475]]];
  routes[state.levelIndex].forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
  for (let i = 0; i < 155; i++) {
    const x = 32 + random(i + 5) * 936, y = 27 + random(i + 400) * 535;
    if (i % 5 === 0) flower(x, y, 2.8, i % 2 ? '#fcfbeb' : '#dbc894', '#c7b77e');
    else { line([[x - 2, y], [x, y - 3], [x + 1, y]], '#cbd4b582', 1.3); }
  }
  // Tiny stepping stones and fallen petals keep the illustration hand-made.
  for (let i = 0; i < 16; i++) ellipse(75 + random(i + 90) * 850, 80 + random(i + 250) * 440, 2.3, 1.3, '#bfc8aa66');
}
function drawBush(x, y) {
  const px = x * TILE + 25, py = y * TILE + 26;
  const isEdge = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1;
  ellipse(px, py + 16, 24, 8, '#71875515');
  const seed = x * 17 + y * 31;
  const shades = isEdge ? ['#d8e1c6', '#d1dcbc', '#dbe3cb'] : ['#bbcda5', '#bdcda7', '#c5d3af'];
  ctx.lineWidth = 1;
  rounded(px - 23, py - 19, 46, 39, 15, shades[0]);
  ellipse(px - 12, py - 13, 14, 12, shades[1]); ellipse(px + 9, py - 14, 15, 12, shades[2]); ellipse(px + 1, py - 21, 12, 8, shades[0]);
  for (let i = 0; i < 4; i++) { const lx = px - 16 + random(seed + i) * 32, ly = py - 13 + random(seed + 20 + i) * 24; line([[lx - 2, ly + 1], [lx, ly - 1], [lx + 2, ly + 1]], '#8ca67644', 1.4); }
  if (random(seed) > .66) flower(px + 8, py - 11, 3.2, '#f7f4e2', '#d7c389');
}
function drawPicnic(level, time) {
  const x = (level.exit[0] - 1) * TILE + 5, y = (level.exit[1] - 1) * TILE + 5;
  const ready = state.collected === (1 << level.hearts.length) - 1;
  ctx.save();
  if (ready && !reducedMotion) { ctx.shadowBlur = 18 + Math.sin(time * 3) * 6; ctx.shadowColor = '#dbb18299'; }
  rounded(x, y, 90, 90, 5, '#f8ebd2', '#d7c4a0'); ctx.restore();
  ctx.save(); rounded(x, y, 90, 90, 5); ctx.clip();
  ctx.fillStyle = '#d49d8352';
  for (let i = 0; i < 6; i += 2) { ctx.fillRect(x + i * 15, y, 15, 90); ctx.fillRect(x, y + i * 15, 90, 15); } ctx.restore();
  // A basket and two little cups.
  ctx.lineWidth = 2; ctx.strokeStyle = '#b18e64'; ctx.beginPath(); ctx.arc(x + 45, y + 30, 9, Math.PI, 0); ctx.stroke();
  rounded(x + 31, y + 29, 28, 20, 4, '#c7a577', '#b29469'); line([[x + 32, y + 35], [x + 58, y + 35]], '#e0c49a', 2);
  ellipse(x + 20, y + 65, 9, 4, '#f9f3e7'); ellipse(x + 71, y + 65, 9, 4, '#f9f3e7');
  rounded(x + 15, y + 55, 10, 10, 3, '#fff9ec'); rounded(x + 66, y + 55, 10, 10, 3, '#fff9ec');
  const poleX = x + 100;
  line([[poleX, y + 3], [poleX, y + 48]], '#a49370', 2);
  ctx.fillStyle = ready ? '#bf886b' : '#adba92'; ctx.beginPath(); ctx.moveTo(poleX, y + 3); ctx.lineTo(poleX + 26, y + 7); ctx.lineTo(poleX + 21, y + 23); ctx.lineTo(poleX, y + 20); ctx.fill();
  heart(poleX + 12, y + 14, 5, '#fff9e9');
}
function drawGate(gate, time) {
  const open = gateOpen(state, gate), latched = Boolean(state.collected & 1 << gate.heart);
  const [gx, gy] = gate.at.map(v => v * TILE + 25);
  const [px, py] = gate.plate.map(v => v * TILE + 25);
  const pressed = state.players.some(p => sameTile(p, gate.plate));
  ellipse(px, py + 3, 19, 16, '#6f7c4820'); ellipse(px, py, 18, 15, pressed || latched ? '#dce4c7' : '#f5e9d7');
  ctx.lineWidth = 1.3; ctx.strokeStyle = gate.color; ctx.beginPath(); ctx.ellipse(px, py, 18, 15, 0, 0, Math.PI * 2); ctx.stroke();
  flower(px, py - 1, 9, pressed || latched ? '#a9ba87' : gate.color, '#fff4d9');
  ctx.font = '600 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = gate.color; ctx.fillText(gate.label, px, py + 30);
  const horizontalWall = state.levelIndex === 2 && gate.label === 'A';
  ctx.save(); ctx.translate(gx, gy); if (!horizontalWall) ctx.rotate(Math.PI / 2);
  if (open) {
    rounded(-25, -6, 50, 12, 4, '#dfdec64d');
    line([[-22, -16], [-22, 16]], gate.color, 4); line([[22, -16], [22, 16]], gate.color, 4);
    ctx.globalAlpha = .45; line([[-19, -12], [-19, 10]], gate.color, 3); line([[19, -12], [19, 10]], gate.color, 3);
  } else {
    rounded(-25, -13, 50, 29, 3, '#e2ceb0');
    for (let x = -20; x <= 20; x += 10) { rounded(x - 3, -18, 6, 36, 2, gate.color); }
    line([[-23, -8], [23, -8]], '#f1dfc3', 4); line([[-23, 8], [23, 8]], '#f1dfc3', 4);
  }
  ctx.restore();
  if (!open) { ellipse(gx, gy, 9, 9, '#fff8e8'); ctx.font = '600 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = gate.color; ctx.fillText(gate.label, gx, gy + 3.5); }
  if (latched) { ctx.font = '12px sans-serif'; ctx.fillStyle = '#849865'; ctx.fillText('✓', px + 22, py - 10); }
}
function drawPup(index, time) {
  const player = state.players[index];
  const anim = animations[index];
  const t = anim ? Math.min(1, (elapsed - anim.start) / .135) : 1;
  const ease = t * t * (3 - 2 * t);
  const x = (anim ? anim.from[0] + (player[0] - anim.from[0]) * ease : player[0]) * TILE + 25;
  const y = (anim ? anim.from[1] + (player[1] - anim.from[1]) * ease : player[1]) * TILE + 25;
  const bounce = reducedMotion ? 0 : t < 1 ? Math.sin(t * Math.PI) * -3 : Math.sin(time * 2 + index) * .7;
  const fur = index ? '#c59b76' : '#fffdf7', edge = '#665848';
  ellipse(x, y + 15, 18, 6, '#566c4121');
  ctx.save(); ctx.translate(x, y + bounce); ctx.lineWidth = 1.7;
  // Little round bodies, floppy ears, and a very important wagging tail.
  ctx.save(); ctx.translate(-facing[index] * 13, 6); ctx.rotate(reducedMotion ? 0 : Math.sin(time * 7 + index) * .2); rounded(-9, -3, 12, 7, 5, fur, edge); ctx.restore();
  rounded(-13, -3, 27, 22, 9, fur, edge);
  rounded(-12, 13, 9, 7, 3.5, fur, edge); rounded(5, 13, 9, 7, 3.5, fur, edge);
  ctx.save(); ctx.rotate(-.25); rounded(-24, -20, 13, 26, 7, index ? '#ae805e' : '#f6f1e7', edge); ctx.restore();
  ctx.save(); ctx.rotate(.25); rounded(11, -20, 13, 26, 7, index ? '#ae805e' : '#f6f1e7', edge); ctx.restore();
  rounded(-19, -24, 38, 35, 15, fur, edge);
  if (!index) { line([[-6, -24], [-3, -28], [0, -24], [4, -27], [7, -23]], '#665848', 1.5); }
  const blink = !reducedMotion && Math.sin(time * 1.2 + index * 3) > .996;
  if (blink) { line([[-10, -8], [-6, -8]], edge, 1.7); line([[6, -8], [10, -8]], edge, 1.7); }
  else { ellipse(-8 + facing[index], -8, 1.7, 2.2, '#493e34'); ellipse(8 + facing[index], -8, 1.7, 2.2, '#493e34'); }
  ellipse(-12, -1, 3.8, 2, index ? '#dd9d85' : '#eeb6a4'); ellipse(12, -1, 3.8, 2, index ? '#dd9d85' : '#eeb6a4');
  ctx.beginPath(); ctx.moveTo(-3, -2); ctx.quadraticCurveTo(0, -4, 3, -2); ctx.quadraticCurveTo(1, 2, 0, 2); ctx.quadraticCurveTo(-1, 2, -3, -2); ctx.fillStyle = '#493e34'; ctx.fill();
  line([[0, 2], [0, 5], [-3, 6]], edge, 1.1); line([[0, 5], [3, 6]], edge, 1.1);
  rounded(-7, 10, 14, 4, 1.5, index ? '#9da97d' : '#d89f85');
  ellipse(0, 14, 2.4, 2.4, '#e4c782');
  ctx.restore();
  ctx.textAlign = 'center'; ctx.font = '600 8px sans-serif'; ctx.fillStyle = '#778563'; ctx.fillText(index ? 'P2' : 'P1', x, y - 34);
}
function render(time) {
  ctx.setTransform(canvas.width / VIEW_WIDTH, 0, 0, canvas.height / VIEW_HEIGHT, 0, 0);
  ctx.clearRect(0, 0, 1000, 600); drawGround();
  const level = LEVELS[state.levelIndex];
  drawPicnic(level, time);
  for (const [x, y] of level.walls) drawBush(x, y);
  for (const gate of level.gates) drawGate(gate, time);
  level.hearts.forEach(([tx, ty], index) => {
    if (state.collected & 1 << index) return;
    const x = tx * TILE + 25, y = ty * TILE + 25, float = reducedMotion ? 0 : Math.sin(time * 2.3 + index) * 3;
    ellipse(x, y + 14, 10, 3, '#b491701a');
    const gate = level.gates.find(g => g.heart === index);
    if (gate) { ctx.strokeStyle = gate.color + '80'; ctx.lineWidth = 1.3; ctx.setLineDash([2, 4]); ctx.beginPath(); ctx.arc(x, y - 2 + float, 19, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
    heart(x, y + float, 15, '#d3947e');
    ellipse(x - 5, y - 8 + float, 2, 1.2, '#f6d4b9');
    if (gate) { ctx.fillStyle = gate.color; ctx.font = '600 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(gate.label, x + 21, y - 16 + float); }
  });
  // Draw back-to-front so the puppies can snuggle without blocking each other.
  [0, 1].sort((a, b) => state.players[a][1] - state.players[b][1]).forEach(i => drawPup(i, time));
  for (const p of particles) { ctx.globalAlpha = Math.max(0, 1 - (elapsed - p.start) / .8); heart(p.x + p.vx * (elapsed - p.start), p.y - 45 * (elapsed - p.start), p.size, p.color); }
  ctx.globalAlpha = 1;
}
function tone(notes, duration = .12) {
  if (!sound) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    notes.forEach((frequency, index) => {
      const oscillator = audio.createOscillator(), volume = audio.createGain();
      const start = audio.currentTime + index * .1;
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      volume.gain.setValueAtTime(0, start); volume.gain.linearRampToValueAtTime(.07, start + .015); volume.gain.exponentialRampToValueAtTime(.001, start + duration);
      oscillator.connect(volume); volume.connect(audio.destination); oscillator.start(start); oscillator.stop(start + duration + .02);
    });
  } catch { /* Sound is optional when the browser does not provide Web Audio. */ }
}
function updateStatus(message) {
  const level = LEVELS[state.levelIndex];
  const count = level.hearts.filter((_, i) => state.collected & 1 << i).length;
  $('#heart-count').textContent = count; $('#heart-total').textContent = level.hearts.length;
  $('#game-hint').textContent = message || (count === level.hearts.length ? 'All hearts found! Bring both pups to the picnic blanket.' : level.hint);
}
function clearControls() {
  held.forEach(map => map.clear());
  document.querySelectorAll('.dpad .pressed').forEach(button => button.classList.remove('pressed'));
}
function attemptMove(index, direction) {
  const from = [...state.players[index]];
  const before = LEVELS[state.levelIndex].gates.map(g => gateOpen(state, g));
  const result = movePlayer(state, index, direction);
  if (!result.moved) return;
  animations[index] = { from, start: elapsed };
  if (direction === 'left') facing[index] = -1;
  if (direction === 'right') facing[index] = 1;
  if (result.heart) {
    tone([523.25, 659.25, 783.99], .25);
    if (!reducedMotion) for (let i = 0; i < 7; i++) particles.push({ x: state.players[index][0] * TILE + 25, y: state.players[index][1] * TILE + 15, vx: (i - 3) * 14, size: 4 + i % 3, start: elapsed, color: i % 2 ? '#d8a386' : '#b5c18d' });
    updateStatus();
  } else {
    const newlyOpen = LEVELS[state.levelIndex].gates.some((g, i) => !before[i] && gateOpen(state, g));
    if (newlyOpen) { tone([392, 523], .2); updateStatus('Gate open! Your partner can grab the matching heart.'); }
    else if (LEVELS[state.levelIndex].gates.some((g, i) => before[i] && !gateOpen(state, g))) updateStatus();
  }
  if (state.won) {
    clearControls(); updateStatus('You made it. Everything is better together.');
    tone([523.25, 659.25, 783.99, 1046.5], .45);
    completionTimer = window.setTimeout(() => {
      const final = state.levelIndex === LEVELS.length - 1;
      $('#complete-eyebrow').textContent = final ? 'THREE GARDENS. ONE HAPPY ENDING.' : 'ONE LITTLE ADVENTURE, SHARED';
      $('#complete-title').textContent = final ? 'Our kind of happy ending.' : 'Look at you two!';
      $('#complete-description').textContent = final ? 'All nine hearts, a picnic for two, and your favorite person. Thanks for playing together. ♡' : LEVELS[state.levelIndex].subtitle + ' The next garden is waiting.';
      $('#next-button').innerHTML = final ? 'Play again <span>♡</span>' : 'Next garden <span>→</span>';
      $('#complete-overlay').classList.remove('hidden'); $('#next-button').focus();
    }, 500);
  }
}
function loadLevel(index) {
  clearTimeout(completionTimer); clearControls(); state = createState(index); animations = []; particles = []; nextMove.fill(0);
  $('#level-number').textContent = String(index + 1).padStart(2, '0'); $('#level-title').textContent = LEVELS[index].title;
  $('.level-dots').setAttribute('aria-label', `Level ${index + 1} of ${LEVELS.length}`);
  document.querySelectorAll('.level-dots span').forEach((dot, i) => { dot.classList.toggle('active', i === index); dot.classList.toggle('done', i < index); });
  $('#complete-overlay').classList.add('hidden'); updateStatus();
  if (started) canvas.focus({ preventScroll: true });
}
function frame(timestamp) {
  // Browser zoom and moving between monitors can change pixel density without
  // changing the canvas's CSS dimensions.
  if (renderedPixelRatio !== (window.devicePixelRatio || 1)) resizeCanvas();
  const delta = Math.min((timestamp - (lastTime || timestamp)) / 1000, .05); lastTime = timestamp; elapsed += delta;
  if (started && !state.won && !$('#help-dialog').open && !document.hidden) {
    for (let i = 0; i < 2; i++) {
      const directions = [...held[i].values()];
      if (directions.length && elapsed >= nextMove[i]) { attemptMove(i, directions.at(-1)); nextMove[i] = elapsed + .145; }
    }
  }
  particles = particles.filter(p => elapsed - p.start < .8);
  render(reducedMotion ? 0 : elapsed); window.requestAnimationFrame(frame);
}

window.addEventListener('keydown', event => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const binding = keys[key];
  if (!binding || !started || state.won || $('#help-dialog').open || event.ctrlKey || event.metaKey || event.altKey) return;
  // Keep keyboard navigation intact while a toolbar button is focused.
  if (event.target instanceof HTMLElement && event.target.closest('button, dialog')) return;
  event.preventDefault();
  if (!event.repeat) { held[binding[0]].set(key, binding[1]); attemptMove(...binding); nextMove[binding[0]] = elapsed + .145; }
});
window.addEventListener('keyup', event => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const binding = keys[key]; if (binding) held[binding[0]].delete(key);
});
window.addEventListener('blur', clearControls);
document.addEventListener('visibilitychange', clearControls);
document.querySelectorAll('.dpad button').forEach(button => {
  const index = Number(button.closest('.dpad').dataset.player);
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    if (!started || state.won || $('#help-dialog').open) return;
    button.setPointerCapture(event.pointerId); held[index].set(`pointer-${event.pointerId}`, button.dataset.dir); attemptMove(index, button.dataset.dir); nextMove[index] = elapsed + .145; button.classList.add('pressed');
  });
  const release = event => { held[index].delete(`pointer-${event.pointerId}`); button.classList.remove('pressed'); };
  button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', release);
  button.addEventListener('click', event => { if (event.detail === 0 && started && !state.won && !$('#help-dialog').open) attemptMove(index, button.dataset.dir); });
});
$('#start-button').addEventListener('click', () => { started = true; $('#welcome-overlay').classList.add('hidden'); updateStatus(); canvas.focus({ preventScroll: true }); tone([392, 523, 659], .2); });
$('#restart-button').addEventListener('click', () => loadLevel(state.levelIndex));
$('#next-button').addEventListener('click', () => loadLevel((state.levelIndex + 1) % LEVELS.length));
$('#sound-button').addEventListener('click', () => {
  sound = !sound; $('#sound-button').setAttribute('aria-pressed', String(sound)); $('#sound-button').setAttribute('aria-label', `Turn sound ${sound ? 'off' : 'on'}`);
  $('#sound-waves').setAttribute('d', sound ? 'M15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14' : 'm16 9 5 6m0-6-5 6'); tone([523, 659], .15);
  if (started && !state.won && !$('#help-dialog').open) canvas.focus({ preventScroll: true });
});
$('#help-button').addEventListener('click', () => { clearControls(); $('#help-dialog').showModal(); });
const closeHelp = () => $('#help-dialog').close();
$('#close-help').addEventListener('click', closeHelp); $('#got-it').addEventListener('click', closeHelp);
$('#help-dialog').addEventListener('close', () => { clearControls(); if (started && !state.won) canvas.focus({ preventScroll: true }); });
$('#help-dialog').addEventListener('click', event => { if (event.target === $('#help-dialog')) { const rect = event.target.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeHelp(); } });
window.requestAnimationFrame(frame);
