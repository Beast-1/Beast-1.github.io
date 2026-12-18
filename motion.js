'use strict';

import { appendPublishedProjects } from './project-cards.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const deckViewport = matchMedia('(min-width: 900px) and (min-height: 670px)');
const hero = document.querySelector('.hero');
const heroScene = document.querySelector('.hero-scene');
const deck = document.querySelector('.work-stack');
const stage = document.querySelector('.work-stage');
appendPublishedProjects(stage);
const cards = [...document.querySelectorAll('.project')];
const projectAnchors = cards.map((card, index) => {
  const marker = document.createElement('span');
  marker.className = 'work-anchor';
  marker.style.setProperty('--anchor-index', index);
  marker.setAttribute('aria-hidden', 'true');
  return { id: card.id, marker };
});
const headings = [...document.querySelectorAll('.scroll-title')];
const tau = Math.PI * 2;
const snap = tau / 6;
const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const wave = (count, fn) => Array.from({ length: count + 1 }, (_, index) => fn(tau * index / count));

function wirePoint(t, v) {
  const bend = 3 * t;
  const tube = .32 + .05 * Math.sin(bend + v * 2);
  const radius = 1.3 + .43 * Math.cos(bend) + tube * Math.cos(v);
  return [radius * Math.cos(2 * t), radius * Math.sin(2 * t), .61 * Math.sin(bend) + tube * Math.sin(v)];
}

const ribs = Array.from({ length: 82 }, (_, index) =>
  wave(26, v => wirePoint(tau * index / 82, v))
);
const strands = Array.from({ length: 13 }, (_, index) =>
  wave(155, t => wirePoint(t, tau * index / 13))
);
const orbit = wave(125, t => [2.14 * Math.cos(t), 2.14 * Math.sin(t), .23 * Math.cos(t)]);
const formBands = 96;
const bandSides = 22;
const form = Array.from({ length: formBands }, (_, i) => {
  const t = i * tau / formBands;
  const twist = t * 2 + .32 * Math.sin(t * 3);
  return Array.from({ length: bandSides }, (_, j) => {
    const v = j * tau / bandSides;
    const breadth = (.43 + .04 * Math.cos(5 * t)) * Math.cos(v);
    const bevel = .12 * Math.sin(v);
    const radial = breadth * Math.cos(twist) - bevel * Math.sin(twist);
    const lift = breadth * Math.sin(twist) + bevel * Math.cos(twist);
    const radius = 1.28 + .24 * Math.cos(t * 3 + .32) + radial;
    return [radius * Math.cos(t), radius * Math.sin(t), .43 * Math.sin(t * 3) + lift];
  });
});
const scenes = [...document.querySelectorAll('.wireform')].map(canvas => ({
  canvas,
  context: canvas.getContext('2d'),
  hero: canvas.dataset.scene === 'hero',
  visible: false,
  width: 0,
  height: 0,
})).filter(scene => scene.context);

let desiredAngle = 0;
let angle = 0;
let tilt = 0;
let pan = 0;
let targetTilt = 0;
let targetPan = 0;
let heroScroll = 0;
let targetHeroScroll = 0;
let pinnedDeck = false;
let deckPosition = 0;
let targetDeckPosition = 0;
const headingMotion = headings.map(heading => [...heading.children].map(element => ({ element, value: 1, target: 1 })));
let scrollReady = false;
let scrollMoving = false;
let layoutDirty = true;
let frameId = 0;
let lastFrame = 0;
let drag = null;
let mode = reduced.matches ? 2 : 0;
let desiredMode = 2;
let introStart = null;
let playIntro = !reduced.matches;

function drawForm(scene, rotation, lean, material) {
  const { context, width, height } = scene;
  if (!width || !height) return;
  context.clearRect(0, 0, width, height);
  const compact = innerWidth <= 760;
  const scale = Math.min(width * .218, height * (compact ? .255 : .245));
  const cx = width * (compact ? .48 : .57);
  const cy = height * (compact ? .52 : .48);
  const yaw = rotation - .34;
  const pitch = .53 + lean;
  const roll = -.41;
  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
  const cosX = Math.cos(pitch), sinX = Math.sin(pitch);
  const cosR = Math.cos(roll), sinR = Math.sin(roll);

  const points = form.map(ring => ring.map(([x, y, z]) => {
    const a = x * cosY + z * sinY;
    const b = z * cosY - x * sinY;
    const c = y * cosX - b * sinX;
    const depth = y * sinX + b * cosX;
    const horizontal = a * cosR - c * sinR;
    const vertical = a * sinR + c * cosR;
    const lens = scale * 6 / (6 - depth);
    return { x: horizontal, y: vertical, z: depth, sx: cx + horizontal * lens, sy: cy + vertical * lens };
  }));

  context.lineWidth = .65;
  context.strokeStyle = '#e1dcff48';
  context.beginPath();
  context.ellipse(cx, cy, scale * 1.94, scale * 1.91, 0, 0, tau);
  context.stroke();
  for (let i = 0; i < 60; i++) {
    const theta = i * tau / 60;
    const reach = i % 5 === 0 ? .087 : .035;
    const x = Math.cos(theta);
    const y = Math.sin(theta);
    context.beginPath();
    context.moveTo(cx + x * scale * 1.94, cy + y * scale * 1.91);
    context.lineTo(cx + x * scale * (1.94 + reach), cy + y * scale * (1.91 + reach));
    context.stroke();
  }

  const surface = clamp(material - 1);
  const grid = clamp(material) * (1 - surface);
  if (surface > .005) {
    const faces = [];
    points.forEach((ring, i) => {
      const neighbor = points[(i + 1) % formBands];
      ring.forEach((a, j) => {
        const next = (j + 1) % bandSides;
        const b = neighbor[j], c = neighbor[next], d = ring[next];
        const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
        const vx = d.x - a.x, vy = d.y - a.y, vz = d.z - a.z;
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const normal = Math.hypot(nx, ny, nz) || 1;
        const lamp = clamp((nx * -.42 + ny * -.61 + nz * .73) / normal);
        const rim = Math.pow(1 - Math.abs(nz / normal), 3);
        const glint = Math.pow(lamp, 16);
        const sheen = .6 + .4 * Math.cos(i * .49 + j * .29);
        const glow = lamp * 145 + glint * 89 + rim * 35;
        const red = Math.min(255, 29 + glow + sheen * 19);
        const green = Math.min(255, 22 + glow * .88);
        const blue = Math.min(255, 39 + glow * .75 + rim * 52);
        faces.push({ a, b, c, d, depth: (a.z + b.z + c.z + d.z) / 4, color: `rgb(${red | 0},${green | 0},${blue | 0})` });
      });
    });
    faces.sort((a, b) => a.depth - b.depth);
    context.globalAlpha = surface;
    context.lineWidth = .7;
    for (const { a, b, c, d, color } of faces) {
      context.beginPath();
      context.moveTo(a.sx, a.sy);
      context.lineTo(b.sx, b.sy);
      context.lineTo(c.sx, c.sy);
      context.lineTo(d.sx, d.sy);
      context.closePath();
      context.fillStyle = color;
      context.strokeStyle = color;
      context.fill();
      context.stroke();
    }
  }

  function strokeLoop(vertices, color, weight) {
    context.beginPath();
    vertices.forEach(({ sx, sy }, i) => {
      if (i === 0) context.moveTo(sx, sy);
      else context.lineTo(sx, sy);
    });
    context.closePath();
    context.strokeStyle = color;
    context.lineWidth = weight;
    context.stroke();
  }

  if (surface < .995) {
    context.globalAlpha = (1 - surface) * (1 - .49 * grid);
    for (const j of [0, 5, 11, 16]) strokeLoop(points.map(ring => ring[j]), '#f4fd9b', 1.25);
  }
  if (grid > .005) {
    context.globalAlpha = grid * .71;
    for (let i = 0; i < formBands; i += 3) strokeLoop(points[i], '#baaaf9', .85);
    for (let j = 2; j < bandSides; j += 3) strokeLoop(points.map(ring => ring[j]), '#baaaf9', .75);
  }
  context.globalAlpha = 1;
}

function drawScene(scene, rotation, lean) {
  const { context, width, height } = scene;
  if (!width || !height) return;
  context.clearRect(0, 0, width, height);
  const yaw = rotation + (scene.hero ? -.35 : 1.12);
  const pitch = lean + (scene.hero ? .66 : .94);
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const cosX = Math.cos(pitch);
  const sinX = Math.sin(pitch);
  const unit = Math.min(width * .21, height * .216);
  const centerX = width * (scene.hero ? .54 : .51);
  const centerY = height * .52;

  function project([x, y, z]) {
    const rotatedX = x * cosY + z * sinY;
    const depth = z * cosY - x * sinY;
    const rotatedY = y * cosX - depth * sinX;
    const rotatedZ = y * sinX + depth * cosX;
    const scale = unit * 5.8 / (5.8 - rotatedZ);
    return [centerX + rotatedX * scale, centerY + rotatedY * scale, rotatedZ];
  }

  function line(points, stroke, weight) {
    context.beginPath();
    points.forEach(([x, y], index) => {
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
    context.strokeStyle = stroke;
    context.lineWidth = weight;
    context.stroke();
  }

  const projectedOrbit = orbit.map(project);
  line(projectedOrbit, 'rgba(166, 180, 255, .23)', .7);
  context.fillStyle = '#d6deff';
  for (const index of [9, 48, 92]) {
    const [x, y] = projectedOrbit[index];
    context.fillRect(x - 1.25, y - 1.25, 2.5, 2.5);
  }

  const spectrum = context.createLinearGradient(centerX - unit * 2, centerY + unit, centerX + unit * 1.5, centerY - unit);
  spectrum.addColorStop(0, '#434bdb');
  spectrum.addColorStop(.45, '#8094ff');
  spectrum.addColorStop(.82, '#b1caff');
  spectrum.addColorStop(1, '#edf1ff');
  const rings = ribs.map(rib => rib.map(project)).sort((a, b) => a[0][2] - b[0][2]);
  for (const ring of rings) {
    const depth = clamp((ring[0][2] + 2) / 4);
    context.globalAlpha = .2 + depth * .7;
    line(ring, spectrum, .55 + depth * .75);
  }
  context.globalAlpha = .38;
  for (const strand of strands) line(strand.map(project), spectrum, .65);
  context.globalAlpha = 1;
}

function updateDeckMode() {
  const enable = deckViewport.matches && !reduced.matches;
  if (enable === pinnedDeck) return;
  pinnedDeck = enable;
  deck.classList.toggle('is-pinned', enable);
  deck.style.setProperty('--deck-steps', cards.length - 1);
  projectAnchors.forEach(({ id, marker }, index) => {
    if (enable) {
      cards[index].removeAttribute('id');
      marker.id = id;
      deck.append(marker);
    } else {
      marker.remove();
      cards[index].id = id;
    }
  });
  if (projectAnchors.some(({ id }) => location.hash === '#' + id)) {
    document.getElementById(location.hash.slice(1)).scrollIntoView({ behavior: 'instant' });
  }
  scrollReady = false;
}

function updateLayout() {
  updateDeckMode();
  const heroRect = hero.getBoundingClientRect();
  const vh = document.documentElement.clientHeight;
  const atBottom = Math.ceil(scrollY + vh) >= document.documentElement.scrollHeight - 2;
  targetHeroScroll = clamp(-heroRect.top / (heroRect.height * .78));
  if (pinnedDeck) {
    const pinTop = parseFloat(getComputedStyle(stage).top);
    const distance = deck.offsetHeight - stage.offsetHeight;
    const progress = clamp((pinTop - deck.getBoundingClientRect().top) / Math.max(1, distance));
    targetDeckPosition = progress * (cards.length - 1);
  }
  headings.forEach((heading, index) => {
    const top = heading.getBoundingClientRect().top;
    headingMotion[index].forEach((part, partIndex) => {
      part.target = atBottom ? 1 : clamp((vh * (.98 - partIndex * .05) - top) / (vh * .24));
    });
  });
  const current = ['work', 'about', 'contact'].findLast(id =>
    document.getElementById(id).getBoundingClientRect().top <= vh * .36
  );
  document.querySelectorAll('.header a[href^="#"]').forEach(link => {
    if (link.hash === '#' + current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

function renderScroll(dt) {
  const damp = reduced.matches || !scrollReady ? 1 : 1 - Math.exp(-dt * 13);
  const settle = (value, target) => Math.abs(target - value) < .001 ? target : value + (target - value) * damp;
  heroScroll = settle(heroScroll, targetHeroScroll);
  const exit = heroScroll * (2 - heroScroll);
  const heroStyle = hero.style;
  heroStyle.setProperty('--frame-inset', `${exit * 2.5}%`);
  heroStyle.setProperty('--frame-radius', `${exit * 12}px`);
  heroStyle.setProperty('--hero-type-y', `${exit * 39}px`);
  heroStyle.setProperty('--hero-scene-x', `${exit * 32}px`);
  heroStyle.setProperty('--hero-scene-y', `${exit * 95}px`);
  heroStyle.setProperty('--hero-scene-scale', 1 - exit * .1);

  let moving = heroScroll !== targetHeroScroll;
  if (pinnedDeck) {
    deckPosition = settle(deckPosition, targetDeckPosition);
    moving ||= deckPosition !== targetDeckPosition;
    const chapter = Math.floor(deckPosition);
    const phase = deckPosition - chapter;
    const glide = value => value * value * (3 - 2 * value);
    const copyPosition = chapter + glide(clamp((phase - .13) / .7));
    const artPosition = chapter + glide(clamp((phase - .18) / .7));
    cards.forEach((card, index) => {
      const offset = index - artPosition;
      card.style.setProperty('--copy-track-y', `${(index - copyPosition) * 108}%`);
      card.style.setProperty('--art-track-y', `${offset * 108}%`);
      card.style.setProperty('--art-y', `${clamp(offset, -1, 1) * -32}px`);
      card.style.setProperty('--art-scale', 1 + clamp(Math.abs(offset)) * .04);
    });
  }

  headingMotion.flat().forEach(part => {
    part.value = settle(part.value, part.target);
    moving ||= part.value !== part.target;
    const covered = 1 - part.value;
    part.element.style.setProperty('--title-y', `${covered * .36}em`);
    part.element.style.setProperty('--title-opacity', 1 - covered * .68);
    part.element.style.setProperty('--title-mask', `${covered * 91 - 25}%`);
  });
  scrollReady = true;
  return moving;
}

function animate(now) {
  frameId = 0;
  const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 1 / 60;
  lastFrame = now;
  const updateScroll = layoutDirty || scrollMoving;
  if (layoutDirty) {
    updateLayout();
    layoutDirty = false;
  }
  if (updateScroll) scrollMoving = renderScroll(dt);
  const damping = reduced.matches ? 1 : 1 - Math.exp(-dt * (drag ? 22 : 8));
  const heroVisible = scenes.some(scene => scene.hero && scene.visible);
  if (playIntro && heroVisible && introStart === null) introStart = now;
  const introProgress = introStart === null ? 0 : clamp((now - introStart) / 1850);
  if (playIntro && introProgress === 1) playIntro = false;
  const materialTarget = playIntro ? (introProgress < .23 ? 0 : introProgress < .52 ? 1 : 2) : desiredMode;
  mode += (materialTarget - mode) * damping;
  angle += (desiredAngle - angle) * damping;
  tilt += ((reduced.matches ? 0 : targetTilt) - tilt) * damping;
  pan += ((reduced.matches ? 0 : targetPan) - pan) * damping;
  for (const scene of scenes) {
    if (!scene.visible) continue;
    if (scene.hero) {
      const arrival = playIntro ? .9 * (1 - introProgress) ** 3 : 0;
      const spin = angle + pan + (reduced.matches ? 0 : heroScroll * 1.08) + arrival;
      drawForm(scene, spin, tilt, Math.abs(mode - materialTarget) < .004 ? materialTarget : mode);
      continue;
    }
    const scrollTilt = reduced.matches ? 0 : clamp((innerHeight - scene.canvas.getBoundingClientRect().top) / innerHeight) * .28;
    drawScene(scene, 0, scrollTilt);
  }
  const moving = Math.abs(desiredAngle - angle) + Math.abs(targetTilt - tilt) + Math.abs(targetPan - pan) + Math.abs(materialTarget - mode);
  if (scrollMoving || (heroVisible && (playIntro || moving > .004))) requestFrame();
}

function requestFrame() {
  if (!frameId) frameId = requestAnimationFrame(animate);
}

function relayout() {
  layoutDirty = true;
  requestFrame();
}

const visibility = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    scenes.find(scene => scene.canvas === entry.target).visible = entry.isIntersecting;
  });
  requestFrame();
});

const sizing = new ResizeObserver(entries => {
  entries.forEach(({ target, contentRect }) => {
    const scene = scenes.find(item => item.canvas === target);
    const resolution = Math.min(devicePixelRatio || 1, 1.65);
    scene.width = contentRect.width;
    scene.height = contentRect.height;
    target.width = Math.round(scene.width * resolution);
    target.height = Math.round(scene.height * resolution);
    scene.context.setTransform(resolution, 0, 0, resolution, 0, 0);
  });
  relayout();
});

for (const { canvas } of scenes) {
  visibility.observe(canvas);
  sizing.observe(canvas);
}
stage.addEventListener('focusin', event => {
  if (!pinnedDeck) return;
  const index = cards.indexOf(event.target.closest('.project'));
  if (index >= 0 && Math.abs(deckPosition - index) > .07) {
    projectAnchors[index].marker.scrollIntoView({ behavior: 'instant' });
    scrollReady = false;
    relayout();
  }
});

hero.addEventListener('pointermove', event => {
  if (drag?.id === event.pointerId) {
    const now = performance.now();
    drag.velocity = clamp((event.clientX - drag.lastX) / Math.max(now - drag.lastTime, 8), -3, 3);
    drag.lastX = event.clientX;
    drag.lastTime = now;
    desiredAngle = drag.angle + (event.clientX - drag.startX) * .009;
  } else if (!reduced.matches && event.pointerType === 'mouse') {
    targetPan = (event.clientX / innerWidth - .5) * .55;
    targetTilt = (event.clientY / innerHeight - .5) * .48;
  }
  requestFrame();
});

hero.addEventListener('pointerleave', () => {
  targetPan = 0;
  targetTilt = 0;
  requestFrame();
});

heroScene.addEventListener('pointerdown', event => {
  if (reduced.matches || !event.isPrimary || event.button !== 0) return;
  playIntro = false;
  heroScene.setPointerCapture(event.pointerId);
  drag = { id: event.pointerId, startX: event.clientX, lastX: event.clientX, angle, velocity: 0, lastTime: performance.now() };
});

function endDrag(event) {
  if (drag?.id !== event.pointerId) return;
  const release = event.type === 'pointerup' && performance.now() - drag.lastTime < 95 ? drag.velocity * .23 : 0;
  desiredAngle = Math.round((desiredAngle + release) / snap) * snap;
  drag = null;
  requestFrame();
}

for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) heroScene.addEventListener(type, endDrag);

document.querySelectorAll('[data-turn]').forEach(button => {
  button.addEventListener('click', () => {
    playIntro = false;
    desiredAngle = (Math.round(desiredAngle / snap) + Number(button.dataset.turn)) * snap;
    requestFrame();
  });
});

const modeButtons = [...document.querySelectorAll('[data-mode]')];
for (const button of modeButtons) {
  button.addEventListener('click', () => {
    playIntro = false;
    desiredMode = Number(button.dataset.mode);
    modeButtons.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    requestFrame();
  });
}

reduced.addEventListener('change', () => {
  playIntro = false;
  targetPan = 0;
  targetTilt = 0;
  drag = null;
  relayout();
});
deckViewport.addEventListener('change', relayout);
window.addEventListener('scroll', relayout, { passive: true });
window.addEventListener('resize', relayout);
relayout();
