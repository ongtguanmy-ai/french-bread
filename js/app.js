// French Bread main hash router and 5 lean Paris conversation views.
// Exports pure route helpers so Node unit tests can import safely without a DOM.

import {
  SCENES, LINES, CRIB_GROUPS, getSceneById, getLineById, getReplyById,
} from './scenes.js';
import {
  NEW_PER_DAY, loadState, saveState, loadPrefs, today,
  planTodayQueue, planSceneSpeakQueue, gradeLine,
  planReplyRound, pickReplyChoices, gradeReply,
  togglePin, filterPocketItems, sceneStats, overallStats,
} from './session.js';
import {
  initAudio, unlockAudio, playClip, stopAudio, playSfx, getAudioStatus,
} from './audio.js';
import {
  isMicSupported, startRecording, playLastEcho, hasLastEcho, clearEcho, stopAll,
} from './record.js';
import { renderArt } from './art.js';
import { icon } from './icons.js';

export function computeNextExtraNew(state, day, currentExtra = 0) {
  const startedToday = Object.values(state.lines ?? {}).filter((e) => e.first === day).length;
  return Math.max(currentExtra + NEW_PER_DAY, Math.max(0, startedToday - NEW_PER_DAY) + NEW_PER_DAY);
}

export function parseRoute(hash) {
  const clean = String(hash ?? '').replace(/^#/, '').trim();
  if (!clean || clean === '/') return { view: 'home' };
  if (clean === '/speak/today') return { view: 'speak-today' };
  if (clean === '/replies/mix') return { view: 'replies-mix' };
  if (clean === '/pocket') return { view: 'pocket' };
  if (clean === '/crib') return { view: 'crib' };

  const sceneMatch = clean.match(/^\/scene\/([a-z0-9_]+)\/(speak|replies|pocket)$/);
  if (sceneMatch && getSceneById(sceneMatch[1])) {
    const [, sceneId, sub] = sceneMatch;
    if (sub === 'speak') return { view: 'speak-scene', sceneId };
    if (sub === 'replies') return { view: 'replies-scene', sceneId };
    return { view: 'pocket', sceneId };
  }

  return { view: 'home' };
}

export function pageTitleForRoute(route) {
  if (!route) return 'Paris Conversations | French Bread';
  if (route.view === 'speak-today') return "Today's Speaking Queue | French Bread";
  if (route.view === 'replies-mix') return 'Catch the Reply Mix | French Bread';
  if (route.view === 'crib') return 'Pronunciation Crib | French Bread';
  if (route.view === 'pocket') {
    const s = route.sceneId ? getSceneById(route.sceneId) : null;
    return s ? `${s.titleEn} Pocket | French Bread` : 'Pocket Phrasebook | French Bread';
  }
  if (route.view === 'speak-scene') {
    const s = getSceneById(route.sceneId);
    return `${s ? s.titleEn : 'Scene'} Speak | French Bread`;
  }
  if (route.view === 'replies-scene') {
    const s = getSceneById(route.sceneId);
    return `${s ? s.titleEn : 'Scene'} Replies | French Bread`;
  }
  return 'Paris Conversations | French Bread';
}

const esc = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const BACK_LINK = `<a class="back-link" href="#/">${icon('back')}Back to scenes</a>`;

const plaque = (scene, attrs = '') => `<span class="plaque" lang="fr"${attrs}>${esc(scene.titleFr)}</span>`;

function bootstrap() {
  const root = document.getElementById('app');
  const liveRegion = document.getElementById('live-region');
  if (!root) return;

  let state = loadState();
  let prefs = loadPrefs();
  let extraNew = 0;

  let speakSession = null; // { mode: 'today'|'scene', sceneId, queue, idx, totalInitial, revealed, doneCount, micState }
  let replySession = null; // { mode: 'mix'|'scene', sceneId, queue, idx, choices, showFrench, pickedId, seed }
  let pocketState = { sceneId: 'all', speaker: 'all', pinnedOnly: false, query: '' };
  let cribTab = 'silent';
  let activeMic = null;
  const phone = window.matchMedia('(max-width: 639px)');
  let openSceneId = SCENES[0].id; // phones list all six scenes and open one at a time

  function announce(msg) {
    if (!liveRegion) return;
    liveRegion.textContent = '';
    setTimeout(() => { liveRegion.textContent = msg; }, 25);
  }

  function persistState(next) {
    state = next;
    saveState(state);
  }

  function syncNav(route) {
    document.querySelectorAll('[data-nav]').forEach((el) => {
      const target = el.getAttribute('data-nav');
      const active =
        (target === 'pocket' && route.view === 'pocket') ||
        (target === 'crib' && route.view === 'crib');
      if (active) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });
  }

  function triggerPlay(clipId, text, slow = false) {
    unlockAudio();
    playSfx('tick', prefs.sfx);
    playClip(clipId, { text, slow });
  }

  function renderHome() {
    const dueQueue = planTodayQueue(state, today(), extraNew);
    const totals = overallStats(state);
    const audio = getAudioStatus();
    const offlineBanner = audio.mp3Count > 0
      ? `<p class="offline-note">${audio.mp3Count} studio clips loaded.${audio.staleCount ? ` ${audio.staleCount} flagged stale.` : ''} <a href="check.html">Save for offline Paris use</a></p>`
      : '';

    root.innerHTML = `
      <section class="home-top" aria-labelledby="main-title">
        <div>
          <h1 id="main-title" tabindex="-1">Paris conversations</h1>
          <p class="muted tabular">${dueQueue.length > 0
            ? `${dueQueue.length} lines ready for today. ${totals.sticking} of ${totals.totalLines} sticking.`
            : `Today’s queue is done. ${totals.sticking} of ${totals.totalLines} lines sticking.`}</p>
        </div>
        <div class="home-actions">
          <a class="btn btn-primary" href="#/speak/today">${dueQueue.length > 0 ? `Start today’s ${dueQueue.length} lines` : 'Open today’s queue'}</a>
          <a class="btn btn-secondary" href="#/replies/mix">Catch replies mix</a>
        </div>
        ${offlineBanner}
      </section>

      <section class="page-section" aria-labelledby="scenes-heading">
        <h2 id="scenes-heading">Six Paris scenes</h2>
        <div class="scene-grid">
          ${SCENES.map((s) => {
            const st = sceneStats(state, s.id);
            return `
              <article class="scene-card${s.id === openSceneId ? ' is-open' : ''}">
                ${phone.matches ? `
                  <h3><button type="button" class="scene-toggle" data-scene-toggle="${s.id}" aria-expanded="${s.id === openSceneId}" aria-controls="scene-actions-${s.id}">
                    ${plaque(s)}<span>${esc(s.titleEn)}</span>${icon('open')}
                  </button></h3>
                ` : `
                  <div class="scene-head">
                    <div class="scene-meta">
                      ${plaque(s)}
                      <h3>${esc(s.titleEn)}</h3>
                      <p class="small muted">${esc(s.subtitle)}</p>
                      <p class="small muted tabular">${st.sticking}/${st.totalLines} sticking, ${st.caught}/${st.totalReplies} caught</p>
                    </div>
                    <div class="scene-art">${renderArt(s.artId, { size: 56 })}</div>
                  </div>
                `}
                <div class="scene-actions" id="scene-actions-${s.id}">
                  ${phone.matches ? `<p class="small muted tabular">${st.sticking}/${st.totalLines} sticking, ${st.caught}/${st.totalReplies} caught</p>` : ''}
                  <a class="btn btn-secondary" href="#/scene/${s.id}/speak" aria-label="Speak: ${esc(s.titleEn)}">Speak</a>
                  <a class="btn btn-quiet" href="#/scene/${s.id}/replies" aria-label="Replies: ${esc(s.titleEn)}">Replies</a>
                  <a class="btn btn-quiet" href="#/scene/${s.id}/pocket" aria-label="Pocket: ${esc(s.titleEn)}">Pocket</a>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </section>

      <nav class="page-section quick-links" aria-label="Reference">
        <a class="quick-link" href="#/pocket">
          ${renderArt('empty_pins', { size: 48 })}
          <span>
            <strong>Pocket phrasebook</strong>
            <span class="small muted tabular">${totals.totalLines + totals.totalReplies} lines and replies, ${totals.pinnedCount} pinned.</span>
          </span>
        </a>
        <a class="quick-link" href="#/crib">
          ${renderArt('crib_badge', { size: 48 })}
          <span>
            <strong>Pronunciation crib</strong>
            <span class="small muted">Silent letters, nasals, vowels, and liaisons.</span>
          </span>
        </a>
      </nav>
    `;
  }

  function startSpeak(mode, sceneId = null) {
    clearEcho();
    const queue = mode === 'today'
      ? planTodayQueue(state, today(), extraNew)
      : planSceneSpeakQueue(sceneId);
    speakSession = {
      mode,
      sceneId,
      queue,
      idx: 0,
      doneCount: 0,
      revealed: false,
      micState: 'idle',
      micMsg: '',
    };
    renderSpeak();
  }

  function renderSpeak() {
    if (!speakSession) return;
    const isToday = speakSession.mode === 'today';
    const scene = speakSession.sceneId ? getSceneById(speakSession.sceneId) : null;
    const heading = isToday ? 'Your turn today' : `${scene.titleEn} speaking`;

    if (speakSession.idx >= speakSession.queue.length) {
      const hasUnseen = isToday && LINES.some((l) => !state.lines[l.id]);
      root.innerHTML = `
        <div class="view-top">
          ${BACK_LINK}
        </div>
        <section class="practice-card done-card">
          <h1 id="main-title" tabindex="-1">${isToday ? 'Queue complete' : `${esc(scene.titleEn)} complete`}</h1>
          <p class="muted">${isToday
            ? 'Nice work. Those lines will come back right before you forget them.'
            : 'You rehearsed every line in this scene and saved your progress.'}</p>
          <div class="btn-row">
            ${hasUnseen
              ? '<button type="button" class="btn btn-primary" data-speak="more">Learn 5 more lines</button>'
              : ''}
            <a class="btn ${hasUnseen ? 'btn-secondary' : 'btn-primary'}" href="#/">Back to scenes</a>
            ${!isToday ? `<button type="button" class="btn btn-quiet" data-speak="restart">Rehearse scene again</button>` : ''}
          </div>
        </section>
      `;
      playSfx('complete', prefs.sfx);
      return;
    }

    const lineId = speakSession.queue[speakSession.idx];
    const line = getLineById(lineId);
    const lineScene = getSceneById(line.sceneId);
    const reply = getReplyById(line.replyId);
    const micOk = isMicSupported();
    const canPlayEcho = hasLastEcho();

    root.innerHTML = `
      <div class="view-top">
        ${BACK_LINK}
        <span class="progress-line">${isToday ? `${esc(heading)}, ` : ''}${speakSession.idx + 1} of ${speakSession.queue.length}</span>
      </div>
      <article class="practice-card${speakSession.revealed ? ' is-answered' : ''}">
        <div class="practice-body">
          <div class="scene-label">${plaque(lineScene)}<span class="small muted">${esc(lineScene.titleEn)}</span></div>
          <div class="stack-tight">
            <h1 id="main-title" tabindex="-1" class="prompt-en${speakSession.revealed ? ' is-answered' : ''}">“${esc(line.en)}”</h1>
            <p class="muted small prompt-context">${esc(line.context)}</p>
          </div>
          ${line.etiquette ? `<p class="etiquette-note">${esc(line.etiquette)}</p>` : ''}

          ${speakSession.revealed ? `
            <div class="french-reveal">
              <div class="french-main" lang="fr">${esc(line.fr)}</div>
              <div class="phonetic">${esc(line.phonetic)}</div>
              <div class="btn-row">
                <button type="button" class="btn btn-secondary" data-speak="play">${icon('listen')}Listen</button>
                <button type="button" class="btn btn-quiet" data-speak="slow">Slow</button>
                ${micOk ? `<button type="button" class="btn btn-quiet" data-speak="mic" aria-label="${speakSession.micState === 'recording' ? 'Stop echo' : 'Record echo'}">${speakSession.micState === 'recording' ? `${icon('stop')}Stop echo` : `${icon('mic')}<span${canPlayEcho ? ' class="wide-only"' : ''}>Record echo</span>`}</button>` : ''}
                ${micOk && canPlayEcho ? '<button type="button" class="btn btn-quiet" data-speak="echo-play">Play echo</button>' : ''}
              </div>
              ${speakSession.micMsg ? `<p class="small muted">${esc(speakSession.micMsg)}</p>` : ''}
            </div>
            ${reply ? `
              <div class="reply-strip">
                <div>
                  <p class="small muted">What they might reply</p>
                  <p><strong lang="fr">${esc(reply.fr)}</strong></p>
                  <p class="small muted">${esc(reply.en)}</p>
                </div>
                <button type="button" class="btn btn-quiet" data-speak="reply-play" aria-label="Hear reply">${icon('listen')}<span class="wide-only">Hear reply</span></button>
              </div>
            ` : ''}
            <div class="next-bar grade-row">
              <button type="button" class="btn btn-secondary" data-speak="shaky">Still shaky</button>
              <button type="button" class="btn btn-primary" data-speak="got-it">${icon('check')}Got it</button>
            </div>
          ` : `
            <div class="stack-tight">
              <p>Say it aloud first, then check your French.</p>
              <button type="button" class="btn btn-primary btn-wide" data-speak="reveal">Check French</button>
            </div>
          `}
        </div>
      </article>
    `;
  }

  function markReplyPlayed() {
    const label = root.querySelector('[data-reply="play"] [data-label]');
    if (label) label.textContent = 'Replay';
  }

  function autoPlayCurrentReply() {
    if (!replySession || replySession.idx >= replySession.queue.length) return;
    const reply = getReplyById(replySession.queue[replySession.idx]);
    if (!reply) return;
    const sessionRef = replySession;
    const idxRef = replySession.idx;
    playClip(reply.id, {
      text: reply.ttsText,
      slow: false,
      onStart: () => {
        if (replySession === sessionRef && replySession.idx === idxRef && !replySession.playedOnce) {
          replySession.playedOnce = true;
          markReplyPlayed();
        }
      },
    });
  }

  function startReplies(mode, sceneId = null) {
    const queue = mode === 'mix'
      ? planReplyRound(state, { count: 8 })
      : planReplyRound(state, { sceneId });
    const seed = Math.floor(Date.now() % 100000) + 1;
    replySession = {
      mode,
      sceneId,
      queue,
      idx: 0,
      seed,
      choices: queue.length ? pickReplyChoices(queue[0], seed) : [],
      showFrench: false,
      pickedId: null,
      playedOnce: false,
    };
    renderReplies();
    autoPlayCurrentReply();
  }

  function renderReplies() {
    if (!replySession) return;
    const isMix = replySession.mode === 'mix';
    const scene = replySession.sceneId ? getSceneById(replySession.sceneId) : null;

    if (replySession.idx >= replySession.queue.length) {
      root.innerHTML = `
        <div class="view-top">
          ${BACK_LINK}
        </div>
        <section class="practice-card done-card">
          <h1 id="main-title" tabindex="-1">${isMix ? 'Reply round finished' : `${esc(scene.titleEn)} replies finished`}</h1>
          <p class="muted">Keep listening at full speed until Parisian follow-ups click without translating.</p>
          <div class="btn-row">
            ${isMix
              ? '<button type="button" class="btn btn-primary" data-reply="more">Play 8 more</button>'
              : '<button type="button" class="btn btn-primary" data-reply="restart">Replay scene</button>'}
            <a class="btn btn-secondary" href="#/">Back to scenes</a>
          </div>
        </section>
      `;
      playSfx('complete', prefs.sfx);
      return;
    }

    const replyId = replySession.queue[replySession.idx];
    const reply = getReplyById(replyId);
    const replyScene = getSceneById(reply.sceneId);
    const answered = replySession.pickedId !== null;
    const pickedCorrect = answered && replySession.pickedId === reply.id;
    const showBadge = !isMix || answered;

    root.innerHTML = `
      <div class="view-top">
        ${BACK_LINK}
        <span class="progress-line">${replySession.idx + 1} of ${replySession.queue.length}</span>
      </div>
      <article class="practice-card${answered ? ' is-answered' : ''}">
        <div class="practice-body">
          ${showBadge ? `<div class="scene-label">${plaque(replyScene, ` data-scene-badge="${esc(replyScene.id)}"`)}<span class="small muted">${esc(replyScene.titleEn)}</span></div>` : ''}
          <h1 id="main-title" tabindex="-1" class="prompt-en${answered ? ' is-answered' : ''}">What did they just say?</h1>
          ${(replySession.showFrench || answered) ? `
            <div class="french-reveal">
              <div class="french-main" lang="fr">${esc(reply.fr)}</div>
              <div class="phonetic">${esc(reply.phonetic)}</div>
            </div>
          ` : ''}
          <div class="btn-row">
            <button type="button" class="btn ${answered ? 'btn-secondary' : 'btn-primary'}" data-reply="play">${icon('listen')}<span data-label>${replySession.playedOnce ? 'Replay' : 'Play reply'}</span></button>
            <button type="button" class="btn btn-quiet" data-reply="slow">Slower</button>
            ${!answered ? `<button type="button" class="btn btn-quiet" data-reply="toggle-fr" aria-pressed="${replySession.showFrench ? 'true' : 'false'}">${replySession.showFrench ? 'Hide French' : 'Show French'}</button>` : ''}
          </div>
          <div class="choices-grid" role="group" aria-label="Choose the meaning">
            ${replySession.choices.map((c) => {
              let cls = 'btn choice-btn';
              let mark = '';
              if (answered) {
                if (c.correct) {
                  cls += ' is-correct';
                  mark = `${icon('check')}<span class="visually-hidden">Correct answer: </span>`;
                } else if (c.id === replySession.pickedId) {
                  cls += ' is-wrong';
                  mark = `${icon('cross')}<span class="visually-hidden">Your answer: </span>`;
                }
              }
              return `<button type="button" class="${cls}" data-reply-choice="${esc(c.id)}" ${answered ? 'disabled' : ''}>${mark}<span>${esc(c.en)}</span></button>`;
            }).join('')}
          </div>
          ${answered ? `
            <p class="feedback-msg ${pickedCorrect ? 'is-ok' : 'is-err'}">${pickedCorrect ? 'Spot on.' : `That means: ${esc(reply.en)}`}</p>
            <div class="reply-strip">
              <div>
                <p class="small muted">Good comeback</p>
                <p><strong lang="fr">${esc(reply.comebackFr)}</strong></p>
                <p class="small muted">${esc(reply.comebackEn)}</p>
              </div>
            </div>
            <div class="next-bar"><button type="button" class="btn btn-primary btn-wide" data-reply="next">Next reply</button></div>
          ` : ''}
        </div>
      </article>
    `;
  }

  function renderPocketResults() {
    const container = document.getElementById('pocket-results');
    const countEl = document.getElementById('pocket-count');
    if (!container) return;
    const items = filterPocketItems(state, pocketState);
    if (countEl) countEl.textContent = `${items.length} phrase${items.length === 1 ? '' : 's'}`;
    if (items.length === 0) {
      container.innerHTML = `
        <li class="pocket-row">
          <p class="muted">No phrases match your filter yet.</p>
        </li>
      `;
      return;
    }
    container.innerHTML = items.map((item) => {
      const scene = getSceneById(item.sceneId);
      const isLocal = item.voice === 'local';
      return `
        <li class="pocket-row" data-pocket-item="${esc(item.id)}">
          <div>
            <p class="pocket-fr" lang="fr">${esc(item.fr)}</p>
            <p>${esc(item.en)}</p>
            <p class="phonetic">${esc(item.phonetic)}</p>
          </div>
          <div class="pocket-foot">
            <button type="button" class="btn btn-secondary" data-pocket-play="${esc(item.id)}">${icon('listen')}Listen</button>
            <button type="button" class="btn btn-quiet" data-pocket-slow="${esc(item.id)}">Slow</button>
            <button type="button" class="btn btn-quiet pin-btn" data-pocket-pin="${esc(item.id)}" aria-pressed="${item.pinned ? 'true' : 'false'}">${icon('pin')}${item.pinned ? 'Pinned' : 'Pin'}</button>
            <span class="pocket-speaker small muted">${isLocal ? 'They say' : 'You say'} (${esc(scene.titleEn)})</span>
          </div>
        </li>
      `;
    }).join('');
  }

  function renderPocket(initialScene = 'all') {
    pocketState = {
      ...pocketState,
      sceneId: initialScene || 'all',
      pinnedOnly: false,
    };
    const pills = [
      { key: 'all', label: 'All' },
      { key: 'pinned', label: 'Pinned' },
      ...SCENES.map((s) => ({ key: s.id, label: s.titleEn })),
    ];

    root.innerHTML = `
      <div class="view-top">
        ${BACK_LINK}
      </div>
      <h1 id="main-title" tabindex="-1">Pocket phrasebook</h1>
      <div class="pocket-controls">
        <div>
          <label class="field-label" for="pocket-search">Search English or French (accents optional)</label>
          <input id="pocket-search" type="search" class="text-input" placeholder="Try cafe, addition, ou, or metro" value="${esc(pocketState.query)}" />
        </div>
        <div class="segmented" role="group" aria-label="Filter by speaker">
          <button type="button" data-speaker="all" aria-pressed="${pocketState.speaker === 'all' ? 'true' : 'false'}">All</button>
          <button type="button" data-speaker="traveler" aria-pressed="${pocketState.speaker === 'traveler' ? 'true' : 'false'}">You say</button>
          <button type="button" data-speaker="local" aria-pressed="${pocketState.speaker === 'local' ? 'true' : 'false'}">They say</button>
        </div>
        <div class="chip-strip" role="group" aria-label="Filter by scene">
          ${pills.map((p) => {
            const active = p.key === 'pinned'
              ? pocketState.pinnedOnly
              : !pocketState.pinnedOnly && pocketState.sceneId === p.key;
            return `<button type="button" class="filter-pill" data-scene-filter="${esc(p.key)}" aria-pressed="${active ? 'true' : 'false'}">${esc(p.label)}</button>`;
          }).join('')}
        </div>
        <p id="pocket-count" class="small muted tabular"></p>
      </div>
      <ul id="pocket-results" class="pocket-list"></ul>
    `;

    const input = document.getElementById('pocket-search');
    input.addEventListener('input', (ev) => {
      pocketState.query = ev.target.value;
      renderPocketResults();
    });
    renderPocketResults();
  }

  function renderCrib() {
    const activeGroup = CRIB_GROUPS.find((g) => g.id === cribTab) ?? CRIB_GROUPS[0];
    root.innerHTML = `
      <div class="view-top">
        ${BACK_LINK}
      </div>
      <h1 id="main-title" tabindex="-1">Pronunciation crib</h1>
      <p class="muted">Four quick sound rules so spoken French clicks faster in Paris.</p>
      <div class="segmented crib-tabs" role="tablist" aria-label="Pronunciation rules">
        ${CRIB_GROUPS.map((g) => {
          const selected = g.id === activeGroup.id;
          return `<button type="button" role="tab" id="tab-${esc(g.id)}" aria-controls="panel-${esc(g.id)}" aria-selected="${selected ? 'true' : 'false'}" tabindex="${selected ? '0' : '-1'}" data-crib-tab="${esc(g.id)}">${esc(g.title)}</button>`;
        }).join('')}
      </div>
      <section role="tabpanel" id="panel-${esc(activeGroup.id)}" aria-labelledby="tab-${esc(activeGroup.id)}">
        <h2>${esc(activeGroup.title)}</h2>
        <p class="muted">${esc(activeGroup.summary)}</p>
        <ul class="crib-list">
          ${activeGroup.examples.map((ex) => `
            <li class="crib-row">
              <div>
                <p class="crib-word" lang="fr">${ex.displayHtml}</p>
                <p class="phonetic">${esc(ex.phonetic)}</p>
                <p class="small muted">${esc(ex.gloss)}</p>
              </div>
              <div class="btn-row">
                <button type="button" class="btn btn-secondary" data-crib-play="${esc(ex.id)}">${icon('listen')}Listen</button>
                <button type="button" class="btn btn-quiet" data-crib-slow="${esc(ex.id)}">Slow</button>
              </div>
            </li>
          `).join('')}
        </ul>
      </section>
    `;
  }

  function renderCurrentRoute() {
    stopAudio();
    stopAll();
    activeMic = null;
    speakSession = null;
    replySession = null;
    state = loadState();
    prefs = loadPrefs();
    const route = parseRoute(window.location.hash);
    document.title = pageTitleForRoute(route);
    syncNav(route);
    document.body.classList.toggle('is-practice', /^(speak|replies)-/.test(route.view));
    window.scrollTo(0, 0);

    if (route.view === 'home') renderHome();
    else if (route.view === 'speak-today') startSpeak('today');
    else if (route.view === 'speak-scene') startSpeak('scene', route.sceneId);
    else if (route.view === 'replies-mix') startReplies('mix');
    else if (route.view === 'replies-scene') startReplies('scene', route.sceneId);
    else if (route.view === 'pocket') renderPocket(route.sceneId || 'all');
    else if (route.view === 'crib') renderCrib();
  }

  function findCribExample(exId) {
    for (const g of CRIB_GROUPS) {
      const hit = g.examples.find((ex) => ex.id === exId);
      if (hit) return hit;
    }
    return null;
  }

  root.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('button');
    if (!btn) return;

    if (btn.dataset.sceneToggle) {
      openSceneId = btn.dataset.sceneToggle === openSceneId ? null : btn.dataset.sceneToggle;
      root.querySelectorAll('[data-scene-toggle]').forEach((b) => {
        const open = b.dataset.sceneToggle === openSceneId;
        b.setAttribute('aria-expanded', open ? 'true' : 'false');
        b.closest('.scene-card').classList.toggle('is-open', open);
      });
      return;
    }

    // Speak actions
    const speakAction = btn.dataset.speak;
    if (speakAction && speakSession) {
      const lineId = speakSession.queue[speakSession.idx];
      const line = lineId ? getLineById(lineId) : null;
      const reply = line ? getReplyById(line.replyId) : null;

      if (speakAction === 'reveal') {
        speakSession.revealed = true;
        renderSpeak();
        if (line) triggerPlay(line.id, line.ttsText, false);
      } else if (speakAction === 'play' && line) {
        triggerPlay(line.id, line.ttsText, false);
      } else if (speakAction === 'slow' && line) {
        triggerPlay(line.id, line.ttsText, true);
      } else if (speakAction === 'reply-play' && reply) {
        triggerPlay(reply.id, reply.ttsText, false);
      } else if (speakAction === 'mic') {
        if (speakSession.micState === 'recording' && activeMic) {
          activeMic.stop();
        } else {
          unlockAudio();
          const sessionRef = speakSession;
          const lineRef = line?.id;
          activeMic = await startRecording((s, msg) => {
            if (speakSession !== sessionRef || !speakSession) return;
            if (lineRef && speakSession.queue[speakSession.idx] !== lineRef) return;
            speakSession.micState = s;
            speakSession.micMsg = msg || (s === 'recording' ? 'Listening locally (up to 8 seconds)…' : 'Saved in memory. Tap Play echo to compare.');
            renderSpeak();
          });
        }
      } else if (speakAction === 'echo-play') {
        playLastEcho();
      } else if (speakAction === 'got-it' && line) {
        stopAudio();
        stopAll();
        clearEcho();
        persistState(gradeLine(state, line.id, true, today()));
        playSfx('chime', prefs.sfx);
        speakSession.idx += 1;
        speakSession.revealed = false;
        speakSession.micState = 'idle';
        speakSession.micMsg = '';
        announce('Marked as got it.');
        renderSpeak();
      } else if (speakAction === 'shaky' && line) {
        stopAudio();
        stopAll();
        clearEcho();
        persistState(gradeLine(state, line.id, false, today()));
        playSfx('soft', prefs.sfx);
        speakSession.queue.push(line.id);
        speakSession.idx += 1;
        speakSession.revealed = false;
        speakSession.micState = 'idle';
        speakSession.micMsg = '';
        announce('Queued again later in this session.');
        renderSpeak();
      } else if (speakAction === 'more') {
        extraNew = computeNextExtraNew(state, today(), extraNew);
        startSpeak('today');
      } else if (speakAction === 'restart') {
        startSpeak('scene', speakSession.sceneId);
      }
      return;
    }

    // Catch the Reply actions
    const replyChoice = btn.dataset.replyChoice;
    if (replyChoice && replySession && replySession.pickedId === null) {
      const targetId = replySession.queue[replySession.idx];
      const ok = replyChoice === targetId;
      replySession.pickedId = replyChoice;
      persistState(gradeReply(state, targetId, ok, today()));
      playSfx(ok ? 'chime' : 'soft', prefs.sfx);
      announce(ok ? 'Correct reply.' : `That means ${getReplyById(targetId).en}`);
      renderReplies();
      return;
    }

    const replyAction = btn.dataset.reply;
    if (replyAction && replySession) {
      const targetId = replySession.queue[replySession.idx];
      const reply = targetId ? getReplyById(targetId) : null;
      if (replyAction === 'play' && reply) {
        replySession.playedOnce = true;
        markReplyPlayed();
        triggerPlay(reply.id, reply.ttsText, false);
      } else if (replyAction === 'slow' && reply) {
        replySession.playedOnce = true;
        markReplyPlayed();
        triggerPlay(reply.id, reply.ttsText, true);
      } else if (replyAction === 'toggle-fr') {
        replySession.showFrench = !replySession.showFrench;
        renderReplies();
      } else if (replyAction === 'next') {
        stopAudio();
        replySession.idx += 1;
        replySession.showFrench = false;
        replySession.pickedId = null;
        replySession.playedOnce = false;
        if (replySession.idx < replySession.queue.length) {
          replySession.choices = pickReplyChoices(
            replySession.queue[replySession.idx],
            replySession.seed + replySession.idx,
          );
        }
        renderReplies();
        autoPlayCurrentReply();
      } else if (replyAction === 'more') {
        startReplies('mix');
      } else if (replyAction === 'restart') {
        startReplies('scene', replySession.sceneId);
      }
      return;
    }

    // Pocket actions
    if (btn.dataset.speaker) {
      pocketState.speaker = btn.dataset.speaker;
      root.querySelectorAll('[data-speaker]').forEach((b) => {
        b.setAttribute('aria-pressed', b.dataset.speaker === pocketState.speaker ? 'true' : 'false');
      });
      renderPocketResults();
      return;
    }
    if (btn.dataset.sceneFilter) {
      const key = btn.dataset.sceneFilter;
      if (key === 'pinned') {
        pocketState.pinnedOnly = true;
        pocketState.sceneId = 'all';
      } else {
        pocketState.pinnedOnly = false;
        pocketState.sceneId = key;
      }
      root.querySelectorAll('[data-scene-filter]').forEach((b) => {
        const bk = b.dataset.sceneFilter;
        const active = bk === 'pinned'
          ? pocketState.pinnedOnly
          : !pocketState.pinnedOnly && pocketState.sceneId === bk;
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      renderPocketResults();
      return;
    }
    if (btn.dataset.pocketPin) {
      const id = btn.dataset.pocketPin;
      persistState(togglePin(state, id));
      playSfx('pop', prefs.sfx);
      const isPinned = state.pins.includes(id);
      announce(isPinned ? 'Pinned to favourites.' : 'Removed pin.');
      renderPocketResults();
      return;
    }
    if (btn.dataset.pocketPlay || btn.dataset.pocketSlow) {
      const id = btn.dataset.pocketPlay || btn.dataset.pocketSlow;
      const slow = Boolean(btn.dataset.pocketSlow);
      const item = getLineById(id) || getReplyById(id);
      if (item) triggerPlay(item.id, item.ttsText, slow);
      return;
    }

    // Crib actions
    if (btn.dataset.cribTab) {
      cribTab = btn.dataset.cribTab;
      renderCrib();
      document.getElementById(`tab-${cribTab}`)?.focus();
      return;
    }
    if (btn.dataset.cribPlay || btn.dataset.cribSlow) {
      const exId = btn.dataset.cribPlay || btn.dataset.cribSlow;
      const ex = findCribExample(exId);
      if (ex) triggerPlay(ex.clipId, ex.ttsText, Boolean(btn.dataset.cribSlow));
    }
  });

  // Keyboard navigation for Crib ARIA tablist
  root.addEventListener('keydown', (ev) => {
    const tab = ev.target.closest('[role="tab"][data-crib-tab]');
    if (!tab) return;
    const ids = CRIB_GROUPS.map((g) => g.id);
    const idx = ids.indexOf(tab.dataset.cribTab);
    if (idx === -1) return;
    let nextIdx = idx;
    if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % ids.length;
    else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + ids.length) % ids.length;
    else if (ev.key === 'Home') nextIdx = 0;
    else if (ev.key === 'End') nextIdx = ids.length - 1;
    else return;
    ev.preventDefault();
    cribTab = ids[nextIdx];
    renderCrib();
    document.getElementById(`tab-${cribTab}`)?.focus();
  });

  window.addEventListener('hashchange', renderCurrentRoute);
  phone.addEventListener?.('change', () => {
    if (parseRoute(window.location.hash).view === 'home') renderHome();
  });

  initAudio().then(() => {
    if (parseRoute(window.location.hash).view === 'home') {
      renderHome();
    }
  });

  renderCurrentRoute();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
}
