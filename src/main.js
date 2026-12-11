import { createStage } from './engine3d.js';
import { LESSONS, CHAPITRES } from './lessons.js';

const $ = s => document.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), attrs);
  n.append(...kids); return n;
};
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage indisponible */ } } };

let stage = null, lesson, index = 0, tab = 'comprendre', part = null;
let angle = 0, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, speed = 1;
const state = { advance: 0, temp: 40 };
const scores = store.get('sntech-moteur-scores', {});

try { stage = createStage($('#view3d'), key => select(key)); }
catch (e) { $('#nogl').hidden = false; console.warn(e); }

function select(key) {
  part = lesson.parts.some(p => p[0] === key) ? key : null;
  stage?.select(part);
  const p = lesson.parts.find(p => p[0] === part);
  $('#bubble').hidden = !p;
  if (p) $('#bubble').replaceChildren(el('strong', { textContent: p[1] }), ' — ' + p[2]);
  document.querySelectorAll('[data-part]').forEach(b => b.setAttribute('aria-pressed', b.dataset.part === part));
}
function setPlaying(v) { playing = v; $('#play').textContent = v ? 'Pause' : 'Lecture'; }
function setControl(v) {
  state[lesson.control.key] = +v;
  const i = $('#extra input'); if (i) { i.value = v; $('#extra output').textContent = v + lesson.control.unit; }
}

function renderTab() {
  const box = $('#content'); box.replaceChildren();
  document.querySelectorAll('[role=tab]').forEach(t => t.setAttribute('aria-selected', t.dataset.tab === tab));
  if (tab === 'comprendre') {
    box.append(...lesson.intro.map(t => el('p', { textContent: t })));
    if (lesson.note) box.append(el('p', { className: 'note', textContent: lesson.note }));
  } else if (tab === 'pieces') {
    box.append(el('p', { className: 'note', textContent: 'Touchez une pièce ici ou sur le modèle.' }));
    box.append(...lesson.parts.map(([key, name, desc]) => {
      const b = el('button', { className: 'item', type: 'button', onclick: () => select(part === key ? null : key) }, el('strong', { textContent: name }), el('span', { textContent: desc }));
      b.dataset.part = key; b.setAttribute('aria-pressed', key === part); return b;
    }));
  } else if (tab === 'etapes') {
    box.append(...lesson.steps.map(([a, name, desc, value, focus]) => el('button', { className: 'item', type: 'button', onclick: () => {
      if (focus) return select(focus);
      setPlaying(false); angle = a; if (value !== undefined) setControl(value);
    } }, el('strong', { textContent: name }), el('span', { textContent: desc }))));
  } else renderQuiz(box);
}

function renderQuiz(box) {
  let good = 0, done = 0;
  const result = el('p', { className: 'score' }); result.setAttribute('role', 'status');
  if (scores[lesson.id] !== undefined) result.textContent = `Dernier score : ${scores[lesson.id]} sur ${lesson.quiz.length}.`;
  lesson.quiz.forEach(([q, choices, right, why], qi) => {
    const f = el('fieldset', {}, el('legend', { textContent: `${qi + 1}. ${q}` }));
    const fb = el('p', { className: 'fb' }); fb.setAttribute('role', 'status');
    choices.forEach((c, ci) => f.append(el('button', { type: 'button', className: 'choice', textContent: c, onclick: e => {
      f.querySelectorAll('button').forEach((b, i) => { b.disabled = true; if (i === right) b.classList.add('ok'); });
      const ok = ci === right; if (!ok) e.currentTarget.classList.add('ko'); else good++;
      fb.textContent = (ok ? 'Juste. ' : 'Pas tout à fait. ') + why;
      if (++done === lesson.quiz.length) {
        scores[lesson.id] = good; store.set('sntech-moteur-scores', scores); renderMenu();
        result.replaceChildren(`Score : ${good} sur ${lesson.quiz.length}. `, el('button', { type: 'button', className: 'btn', textContent: 'Recommencer', onclick: renderTab }));
      }
    } })));
    f.append(fb); box.append(f);
  });
  box.append(result);
}

function renderMenu() {
  const box = $('#list'); box.replaceChildren();
  CHAPITRES.forEach(ch => {
    const items = LESSONS.map((l, i) => ({ l, i })).filter(({ l }) => l.ch === ch.id);
    if (!items.length) return;
    box.append(el('li', { className: 'ch', textContent: `Chapitre ${ch.n} · ${ch.title}` }));
    items.forEach(({ l, i }, k) => {
      const a = el('a', { href: '#' + l.id, className: 'item' }, el('strong', { textContent: `${k + 1}. ${l.title}` }),
        el('span', { textContent: scores[l.id] !== undefined ? `Quiz : ${scores[l.id]}/${l.quiz.length}` : l.short }));
      if (i === index) a.setAttribute('aria-current', 'page');
      box.append(el('li', {}, a));
    });
  });
}

function open() {
  const i = LESSONS.findIndex(l => '#' + l.id === location.hash);
  index = Math.max(0, i); lesson = LESSONS[index]; angle = 0; tab = 'comprendre';
  stage?.setTags(lesson.parts);
  $('#title').textContent = lesson.title;
  const ch = CHAPITRES.find(c => c.id === lesson.ch) || CHAPITRES[0];
  const mates = LESSONS.filter(l => l.ch === ch.id), pos = mates.findIndex(l => l.id === lesson.id) + 1;
  $('#kicker').textContent = `Chapitre ${ch.n} · ${ch.title} — leçon ${pos} sur ${mates.length}`;
  document.title = `${lesson.title} — SNTECH`;
  const extra = $('#extra'); extra.replaceChildren();
  if (lesson.control) {
    const c = lesson.control;
    state[c.key] = c.value;
    const out = el('output', { textContent: c.value + c.unit });
    const inp = el('input', { type: 'range', min: c.min, max: c.max, value: c.value, oninput: e => setControl(e.target.value) });
    extra.append(el('label', {}, el('span', { textContent: c.label + ' : ' }), out, inp));
  }
  stage?.load(lesson.id);
  $('#prev').disabled = index === 0; $('#next').disabled = index === LESSONS.length - 1;
  $('#menu').open && $('#menu').close();
  renderMenu(); renderTab(); select(null); $('#panel').scrollTop = 0;
}

$('#prev').onclick = () => location.hash = LESSONS[index - 1].id;
$('#next').onclick = () => location.hash = LESSONS[index + 1].id;
$('#toc').onclick = () => $('#menu').showModal();
$('#close').onclick = () => $('#menu').close();
$('#list').onclick = e => e.target.closest('a') && $('#menu').close();
$('#play').onclick = () => setPlaying(!playing);
$('#speed').oninput = e => speed = +e.target.value;
$('#scrub').oninput = e => { setPlaying(false); angle = +e.target.value / 1000 * (stage?.cycle ?? 720); };
if (stage) $('#labels').setAttribute('aria-pressed', stage.tagged);
$('#labels').onclick = e => stage && e.currentTarget.setAttribute('aria-pressed', stage.showTags(!stage.tagged));
$('#view').onclick = () => stage?.home();
$('#project').onclick = e => {
  const on = document.body.classList.toggle('projection');
  e.currentTarget.setAttribute('aria-pressed', on);
};
document.querySelectorAll('[role=tab]').forEach(t => t.onclick = () => { tab = t.dataset.tab; renderTab(); });
addEventListener('hashchange', open);
addEventListener('keydown', e => {
  if (e.key === 'Escape') { document.body.classList.remove('projection'); $('#project').setAttribute('aria-pressed', false); }
});

setPlaying(playing); open();
let last = performance.now();
requestAnimationFrame(function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (stage) {
    if (playing) angle = (angle + dt * 110 * speed) % stage.cycle;
    const label = stage.frame(angle, state);
    if ($('#phase').textContent !== label) $('#phase').textContent = label;
    $('#scrub').value = angle / stage.cycle * 1000;
  }
  requestAnimationFrame(loop);
});
