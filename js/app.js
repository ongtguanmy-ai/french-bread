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
      ? `<p class="offline-note">
          <span>${audio.mp3Count} studio clips loaded.${audio.staleCount ? ` ${audio.staleCount} flagged stale.` : ''}</span>
          <a href="check.html">Save for offline Paris use</a>
        </p>`
      : '';

    root.innerHTML = `
      <div class="home-top">
        <section class="queue-panel" aria-labelledby="main-title">
          <div class="queue-stripe" aria-hidden="true"></div>
          <div class="queue-body">
            <div class="queue-head">
              ${renderArt('queue_card', { size: 56 })}
              <div>
                <h1 id="main-title" tabindex="-1">Paris conversations</h1>
                <p class="muted small tabular">${dueQueue.length > 0
                  ? `${dueQueue.length} lines ready for today. ${totals.sticking} of ${totals.totalLines} sticking.`
                  : `Today’s queue is done. ${totals.sticking} of ${totals.totalLines} lines sticking.`}</p>
              </div>
            </div>
            <div class="queue-actions">
              <a class="btn btn-primary" href="#/speak/today">${dueQueue.length > 0 ? `Start today’s ${dueQueue.length} lines` : 'Open today’s queue'}</a>
              <a class="btn btn-gold" href="#/replies/mix">Catch replies mix</a>
            </div>
            ${offlineBanner}
          </div>
        </section>

        <div class="quick-links">
          <a class="quick-card" href="#/pocket">
            ${renderArt('empty_pins', { size: 48 })}
            <div>
              <h2>Pocket phrasebook</h2>
              <p class="small muted tabular">${totals.totalLines + totals.totalReplies} lines and replies, ${totals.pinnedCount} pinned.</p>
            </div>
          </a>
          <a class="quick-card" href="#/crib">
            ${renderArt('crib_badge', { size: 48 })}
            <div>
              <h2>Pronunciation crib</h2>
              <p class="small muted">Silent letters, nasals, vowels, and liaisons.</p>
            </div>
          </a>
        </div>
      </div>

      <section aria-labelledby="scenes-heading">
        <h2 id="scenes-heading" class="section-heading">Six Paris scenes</h2>
        <div class="scene-grid">
          ${SCENES.map((s) => {
            const st = sceneStats(state, s.id);
            return `
              <article class="scene-card" style="--scene-color:${esc(s.color)};--scene-ink:${esc(s.plaqueColor || s.color)}">
                <div class="scene-head">
                  <div class="scene-art">${renderArt(s.artId, { size: 56 })}</div>
                  <div class="scene-meta">
                    <span class="scene-plaque" lang="fr">${esc(s.titleFr)}</span>
                    <h3>${esc(s.titleEn)}</h3>
                    <p class="small muted">${esc(s.subtitle)}</p>
                    <p class="scene-progress">${st.sticking}/${st.totalLines} sticking, ${st.caught}/${st.totalReplies} caught</p>
                  </div>
                </div>
                <div class="scene-actions">
                  <a class="btn btn-primary" href="#/scene/${s.id}/speak">Speak</a>
                  <a class="btn btn-secondary" href="#/scene/${s.id}/replies">Replies</a>
                  <a class="btn btn-quiet" href="#/scene/${s.id}/pocket">Pocket</a>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </section>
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
          <a class="back-link" href="#/">Back to scenes</a>
        </div>
        <section class="practice-card done-card">
          <div class="queue-stripe" aria-hidden="true" style="margin:-1.5rem -1.25rem 0;"></div>
          <h1 id="main-title" tabindex="-1">${isToday ? 'Queue complete' : `${esc(scene.titleEn)} complete`}</h1>
          <p class="muted">${isToday
            ? 'Nice work. Those lines will come back right before you forget them.'
            : 'You rehearsed every line in this scene and saved your progress.'}</p>
          <div class="queue-actions">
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
        <a class="back-link" href="#/">Back to scenes</a>
        <span class="progress-line">${speakSession.idx + 1} of ${speakSession.queue.length}</span>
      </div>
      <article class="practice-card" style="--scene-color:${esc(lineScene.color)};--scene-ink:${esc(lineScene.plaqueColor || lineScene.color)}">
        <div class="queue-stripe" aria-hidden="true"></div>
        <div class="practice-body">
          <div class="small muted">${esc(lineScene.titleEn)}</div>
          <h1 id="main-title" tabindex="-1" class="prompt-en">“${esc(line.en)}”</h1>
          <p class="muted small">${esc(line.context)}</p>
          ${line.etiquette ? `<p class="etiquette-note">${esc(line.etiquette)}</p>` : ''}

          ${speakSession.revealed ? `
            <div class="french-reveal">
              <div class="french-main" lang="fr">${esc(line.fr)}</div>
              <div class="phonetic">${esc(line.phonetic)}</div>
            </div>
            <div class="audio-controls">
              <button type="button" class="btn btn-primary" data-speak="play">Listen</button>
              <button type="button" class="btn btn-gold" data-speak="slow">Slow</button>
              ${micOk ? `<button type="button" class="btn btn-cerise" data-speak="mic">${speakSession.micState === 'recording' ? 'Stop echo' : 'Record echo'}</button>` : ''}
              ${micOk && canPlayEcho ? '<button type="button" class="btn btn-quiet" data-speak="echo-play">Play echo</button>' : ''}
            </div>
            ${speakSession.micMsg ? `<p class="small muted">${esc(speakSession.micMsg)}</p>` : ''}
            ${reply ? `
              <div class="reply-strip">
                <span class="small muted">What they might reply</span>
                <strong lang="fr">${esc(reply.fr)}</strong>
                <span class="small muted">${esc(reply.en)}</span>
                <div class="audio-controls" style="margin-top:0.25rem;">
                  <button type="button" class="btn btn-secondary" data-speak="reply-play">Hear reply</button>
                </div>
              </div>
            ` : ''}
            <div class="grade-row">
              <button type="button" class="btn btn-cerise" data-speak="shaky">Still shaky</button>
              <button type="button" class="btn btn-emerald" data-speak="got-it">Got it</button>
            </div>
          ` : `
            <p class="small muted">Say it aloud first, then check your French.</p>
            <div>
              <button type="button" class="btn btn-primary" data-speak="reveal">Check French</button>
            </div>
          `}
        </div>
      </article>
      <p class="small muted" style="margin-top:0.85rem;">${esc(heading)}</p>
    `;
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
          const playBtn = root.querySelector('[data-reply="play"]');
          if (playBtn) playBtn.textContent = 'Replay';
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
          <a class="back-link" href="#/">Back to scenes</a>
        </div>
        <section class="practice-card done-card">
          <div class="queue-stripe" aria-hidden="true" style="margin:-1.5rem -1.25rem 0;"></div>
          <h1 id="main-title" tabindex="-1">${isMix ? 'Reply round finished' : `${esc(scene.titleEn)} replies finished`}</h1>
          <p class="muted">Keep listening at full speed until Parisian follow-ups click without translating.</p>
          <div class="queue-actions">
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
        <a class="back-link" href="#/">Back to scenes</a>
        <span class="progress-line">${replySession.idx + 1} of ${replySession.queue.length}</span>
      </div>
      <article class="practice-card">
        <div class="queue-stripe" aria-hidden="true"></div>
        <div class="practice-body">
          ${showBadge ? `<div class="small muted" data-scene-badge="${esc(replyScene.id)}">${esc(replyScene.titleEn)}</div>` : ''}
          <h1 id="main-title" tabindex="-1" class="prompt-en">What did they just say?</h1>
          <div class="audio-controls">
            <button type="button" class="btn btn-primary" data-reply="play">${replySession.playedOnce ? 'Replay' : 'Play reply'}</button>
            <button type="button" class="btn btn-gold" data-reply="slow">Slower</button>
            ${!answered ? `<button type="button" class="btn btn-quiet" data-reply="toggle-fr" aria-pressed="${replySession.showFrench ? 'true' : 'false'}">${replySession.showFrench ? 'Hide French' : 'Show French'}</button>` : ''}
          </div>
          ${(replySession.showFrench || answered) ? `
            <div class="french-reveal">
              <div class="french-main" lang="fr">${esc(reply.fr)}</div>
              <div class="phonetic">${esc(reply.phonetic)}</div>
            </div>
          ` : ''}
          <div class="choices-grid" role="group" aria-label="Choose the meaning">
            ${replySession.choices.map((c) => {
              let cls = 'btn choice-btn';
              if (answered) {
                if (c.correct) cls += ' is-correct';
                else if (c.id === replySession.pickedId) cls += ' is-wrong';
              }
              return `<button type="button" class="${cls}" data-reply-choice="${esc(c.id)}" ${answered ? 'disabled' : ''}>${esc(c.en)}</button>`;
            }).join('')}
          </div>
          ${answered ? `
            <div class="reply-strip">
              <p class="feedback-msg ${pickedCorrect ? 'is-ok' : 'is-err'}">${pickedCorrect ? 'Spot on.' : `That means: ${esc(reply.en)}`}</p>
              <span class="small muted">Good comeback</span>
              <strong lang="fr">${esc(reply.comebackFr)}</strong>
              <span class="small muted">${esc(reply.comebackEn)}</span>
              <div style="margin-top:0.4rem;">
                <button type="button" class="btn btn-primary" data-reply="next">Next reply</button>
              </div>
            </div>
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
          <div class="pocket-row-head">
            <span class="pocket-speaker ${isLocal ? 'is-local' : ''}">${isLocal ? 'They say' : 'You say'} (${esc(scene.titleEn)})</span>
            <button type="button" class="btn btn-quiet pin-btn" data-pocket-pin="${esc(item.id)}" aria-pressed="${item.pinned ? 'true' : 'false'}">${item.pinned ? 'Pinned' : 'Pin'}</button>
          </div>
          <div class="pocket-fr" lang="fr">${esc(item.fr)}</div>
          <div class="small muted">${esc(item.phonetic)}</div>
          <div>${esc(item.en)}</div>
          <div class="audio-controls">
            <button type="button" class="btn btn-secondary" data-pocket-play="${esc(item.id)}">Listen</button>
            <button type="button" class="btn btn-quiet" data-pocket-slow="${esc(item.id)}">Slow</button>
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
        <h1 id="main-title" tabindex="-1">Pocket phrasebook</h1>
        <a class="back-link" href="#/">Back to scenes</a>
      </div>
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
        <h1 id="main-title" tabindex="-1">Pronunciation crib</h1>
        <a class="back-link" href="#/">Back to scenes</a>
      </div>
      <p class="muted" style="margin-bottom:1rem;">Four quick sound rules so spoken French clicks faster in Paris.</p>
      <div class="segmented" role="tablist" aria-label="Pronunciation rules">
        ${CRIB_GROUPS.map((g) => {
          const selected = g.id === activeGroup.id;
          return `<button type="button" role="tab" id="tab-${esc(g.id)}" aria-controls="panel-${esc(g.id)}" aria-selected="${selected ? 'true' : 'false'}" tabindex="${selected ? '0' : '-1'}" data-crib-tab="${esc(g.id)}">${esc(g.title)}</button>`;
        }).join('')}
      </div>
      <section role="tabpanel" id="panel-${esc(activeGroup.id)}" aria-labelledby="tab-${esc(activeGroup.id)}" style="margin-top:1rem;">
        <h2>${esc(activeGroup.title)}</h2>
        <p class="muted" style="margin-top:0.35rem;">${esc(activeGroup.summary)}</p>
        <ul class="crib-list">
          ${activeGroup.examples.map((ex) => `
            <li class="crib-row">
              <div class="crib-word" lang="fr">${ex.displayHtml}</div>
              <div class="phonetic">${esc(ex.phonetic)}</div>
              <p class="small muted">${esc(ex.gloss)}</p>
              <div class="audio-controls">
                <button type="button" class="btn btn-secondary" data-crib-play="${esc(ex.id)}">Listen</button>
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
        btn.textContent = 'Replay';
        triggerPlay(reply.id, reply.ttsText, false);
      } else if (replyAction === 'slow' && reply) {
        replySession.playedOnce = true;
        const playBtn = root.querySelector('[data-reply="play"]');
        if (playBtn) playBtn.textContent = 'Replay';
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
