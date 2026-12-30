/* =========================================================================
   Созвездие нас — прохождение квеста
   -------------------------------------------------------------------------
   Пять звёзд. Каждая зажигается своим жестом:
     Ты       — удержать звезду
     Смех     — соединить две искры
     Тишина   — провести по звёздной тропе
     Нежность — притянуть звёзды друг к другу
     Завтра   — коснуться пустого места

   После задания открываются кадры звезды (фото / текст / цитата).
   Прогресс хранится в localStorage. Бэкенда нет.
   ========================================================================= */

(function () {
  'use strict';

  const DATA_URL = 'data/quest.json';
  const STORAGE_KEY = 'alina-constellation-quest-v1';
  const HOLD_MS = 1300;
  const SPARKLE_PATH =
    'M12 0c.72 7.05 4.95 11.28 12 12-7.05.72-11.28 4.95-12 12-.72-7.05-4.95-11.28-12-12 7.05-.72 11.28-4.95 12-12z';

  const view = document.getElementById('view');
  const toastEl = document.getElementById('toast');

  const state = {
    data: null,
    view: 'loading',
    progress: { introSeen: false, lit: [], pending: null, finalSeen: false },
    currentStarId: null,
    storyStarId: null,
    storyIndex: 0,
  };

  let taskCleanup = null;
  let storyKeyCleanup = null;
  let toastTimer = 0;

  /* ------------------------------------------------------------------ */
  /* Утилиты                                                             */
  /* ------------------------------------------------------------------ */

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/\n/g, ' ');
  }

  function rich(value) {
    return escapeHtml(value)
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
      .replace(/\n/g, '<br>');
  }

  function starSvg() {
    return (
      '<svg class="star-svg" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="' + SPARKLE_PATH + '" fill="currentColor"/>' +
      '</svg>'
    );
  }

  function starById(id) {
    if (!state.data) return null;
    return state.data.stars.find(function (star) { return star.id === id; }) || null;
  }

  function isLit(id) {
    return state.progress.lit.indexOf(id) !== -1;
  }

  function allLit() {
    return Boolean(state.data) && state.progress.lit.length === state.data.stars.length;
  }

  function nextStar() {
    if (!state.data) return null;
    for (let i = 0; i < state.data.stars.length; i += 1) {
      if (!isLit(state.data.stars[i].id)) return state.data.stars[i];
    }
    return null;
  }

  function showToast(text) {
    if (!text) return;
    toastEl.textContent = text;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, 2600);
  }

  function setView(html, name) {
    state.view = name;
    document.body.dataset.view = name;
    view.innerHTML = html;
    window.scrollTo(0, 0);
  }

  function cleanupTask() {
    if (taskCleanup) {
      const fn = taskCleanup;
      taskCleanup = null;
      try { fn(); } catch (error) { /* не мешаем навигации */ }
    }
  }

  function cleanupStoryKeys() {
    if (storyKeyCleanup) {
      const fn = storyKeyCleanup;
      storyKeyCleanup = null;
      try { fn(); } catch (error) { /* не мешаем навигации */ }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Прогресс                                                            */
  /* ------------------------------------------------------------------ */

  function freshProgress() {
    return { introSeen: false, lit: [], pending: null, finalSeen: false };
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch (error) {
      /* localStorage может быть недоступен — прогресс останется в памяти */
    }
  }

  function loadProgress() {
    state.progress = freshProgress();

    let saved = null;
    try {
      saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || 'null');
    } catch (error) {
      saved = null;
    }

    if (!saved || typeof saved !== 'object') return;

    const ids = state.data.stars.map(function (star) { return star.id; });
    const savedLit = Array.isArray(saved.lit) ? saved.lit : [];

    state.progress.introSeen = Boolean(saved.introSeen);
    state.progress.finalSeen = Boolean(saved.finalSeen);
    state.progress.lit = ids.filter(function (id) { return savedLit.indexOf(id) !== -1; });

    if (typeof saved.pending === 'string' && state.progress.lit.indexOf(saved.pending) !== -1) {
      state.progress.pending = saved.pending;
    }
  }

  function resetQuest() {
    cleanupTask();
    cleanupStoryKeys();
    state.progress = freshProgress();
    state.currentStarId = null;
    state.storyStarId = null;
    state.storyIndex = 0;

    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      /* ignore */
    }

    renderIntro();
  }

  /* ------------------------------------------------------------------ */
  /* Служебные экраны                                                    */
  /* ------------------------------------------------------------------ */

  function renderLoading() {
    setView(
      '<section class="state">' +
        '<div class="state__star state__star--loading">' + starSvg() + '</div>' +
        '<p class="state__text">Зажигаем звёзды…</p>' +
      '</section>',
      'loading'
    );
  }

  function renderError() {
    cleanupTask();
    cleanupStoryKeys();
    setView(
      '<section class="state">' +
        '<div class="state__star">' + starSvg() + '</div>' +
        '<h1 class="state__title">Небо не загрузилось</h1>' +
        '<p class="state__text">Проверь интернет и попробуй ещё раз.</p>' +
        '<button class="btn btn--ghost state__button" id="retryBtn" type="button">Попробовать снова</button>' +
      '</section>',
      'error'
    );

    const retry = view.querySelector('#retryBtn');
    if (retry) retry.addEventListener('click', function () { window.location.reload(); });
  }

  /* ------------------------------------------------------------------ */
  /* Созвездие                                                           */
  /* ------------------------------------------------------------------ */

  function constellationLinesMarkup() {
    const stars = state.data.stars;
    const lines = [];

    // Соседние зажжённые звёзды соединяются по мере прохождения.
    for (let i = 0; i < stars.length - 1; i += 1) {
      if (isLit(stars[i].id) && isLit(stars[i + 1].id)) {
        lines.push({ a: i, b: i + 1, cls: '' });
      }
    }

    if (allLit()) {
      // Замыкаем контур и дорисовываем диагонали — получается пятиконечная звезда.
      lines.push({ a: stars.length - 1, b: 0, cls: '' });
      [
        [0, 2],
        [2, 4],
        [4, 1],
        [1, 3],
        [3, 0],
      ].forEach(function (pair) {
        lines.push({ a: pair[0], b: pair[1], cls: ' constellation__line--star' });
      });
    }

    return lines
      .map(function (line) {
        const a = stars[line.a];
        const b = stars[line.b];
        return (
          '<line class="constellation__line' + line.cls + '" ' +
          'x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '"/>'
        );
      })
      .join('');
  }

  function constellationMarkup(interactive) {
    const stars = state.data.stars;
    const next = nextStar();

    const nodes = stars
      .map(function (star) {
        const lit = isLit(star.id);
        const active = !lit && next && next.id === star.id;
        const pos = 'left:' + star.x + '%;top:' + star.y + '%';

        if (!lit && !active) {
          return '<span class="star-node star-node--locked" style="' + pos + '" aria-hidden="true"></span>';
        }

        const ring = active ? '<span class="star-node__ring" aria-hidden="true"></span>' : '';
        const glyph = '<span class="star-node__glyph">' + starSvg() + '</span>';
        const label = '<span class="star-node__label">' + escapeHtml(star.name) + '</span>';
        const cls = 'star-node ' + (lit ? 'star-node--lit' : 'star-node--active');

        if (!interactive) {
          return '<span class="' + cls + '" style="' + pos + '" aria-hidden="true">' + ring + glyph + label + '</span>';
        }

        const aria = lit
          ? 'Звезда «' + escapeAttr(star.name) + '». Открыть историю'
          : 'Следующая звезда «' + escapeAttr(star.name) + '». Начать задание';

        return (
          '<button class="' + cls + '" type="button" data-star="' + escapeAttr(star.id) + '" ' +
          'style="' + pos + '" aria-label="' + aria + '">' +
          ring + glyph + label +
          '</button>'
        );
      })
      .join('');

    return (
      '<div class="constellation">' +
        '<svg class="constellation__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
          constellationLinesMarkup() +
        '</svg>' +
        nodes +
      '</div>'
    );
  }

  /* ------------------------------------------------------------------ */
  /* Интро                                                               */
  /* ------------------------------------------------------------------ */

  function renderIntro() {
    cleanupTask();
    cleanupStoryKeys();

    const intro = state.data.intro;

    setView(
      '<section class="intro">' +
        '<span class="eyebrow intro__eyebrow">' + escapeHtml(intro.eyebrow) + '</span>' +
        '<div class="intro__star" aria-hidden="true">' + starSvg() + '</div>' +
        '<div class="intro__copy">' +
          '<h1 class="intro__title">' + rich(intro.title) + '</h1>' +
          '<p class="intro__lead">' + escapeHtml(intro.lead) + '</p>' +
          '<p class="intro__text">' + escapeHtml(intro.text) + '</p>' +
        '</div>' +
        '<div class="intro__bottom">' +
          '<button class="btn btn--gold" id="startBtn" type="button">' + escapeHtml(intro.button) + '</button>' +
          '<p class="intro__note">' + escapeHtml(intro.note) + '</p>' +
        '</div>' +
      '</section>',
      'intro'
    );

    const start = view.querySelector('#startBtn');
    if (start) {
      start.addEventListener('click', function () {
        state.progress.introSeen = true;
        saveProgress();
        renderSky();
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Небо                                                                */
  /* ------------------------------------------------------------------ */

  function renderSky() {
    cleanupTask();
    cleanupStoryKeys();

    const sky = state.data.sky;
    const next = nextStar();
    const done = allLit();
    let foot;

    if (done) {
      foot =
        '<p class="sky__prompt">' + escapeHtml(sky.doneTitle) + '</p>' +
        '<p class="sky__hint">' + escapeHtml(sky.doneHint) + '</p>' +
        '<button class="btn btn--gold" id="finaleBtn" type="button">' + escapeHtml(sky.finaleButton) + '</button>';
    } else if (next) {
      foot =
        '<p class="sky__prompt">' + escapeHtml(sky.nextPrefix) + ' <strong>«' + escapeHtml(next.name) + '»</strong></p>' +
        '<p class="sky__hint">' + escapeHtml(sky.nextHint) + '</p>';
    } else {
      foot = '';
    }

    setView(
      '<section class="sky">' +
        '<div class="sky__head"><span class="eyebrow">' + escapeHtml(sky.eyebrow) + '</span></div>' +
        '<div class="sky__map">' + constellationMarkup(true) + '</div>' +
        '<div class="sky__foot">' + foot + '</div>' +
      '</section>',
      'sky'
    );

    view.querySelectorAll('.star-node').forEach(function (node) {
      const starId = node.getAttribute('data-star');
      if (!starId) return;

      node.addEventListener('click', function () {
        const star = starById(starId);
        if (!star) return;
        if (isLit(star.id)) {
          openStory(star.id, 0);
        } else if (nextStar() && nextStar().id === star.id) {
          renderTask(star);
        }
      });
    });

    const finaleBtn = view.querySelector('#finaleBtn');
    if (finaleBtn) finaleBtn.addEventListener('click', renderFinale);
  }

  /* ------------------------------------------------------------------ */
  /* Задания                                                             */
  /* ------------------------------------------------------------------ */

  function renderTask(star) {
    cleanupTask();
    cleanupStoryKeys();

    state.currentStarId = star.id;
    state.storyStarId = null;
    state.storyIndex = 0;

    const task = star.task;

    setView(
      '<section class="task task--' + escapeAttr(task.type) + '">' +
        '<div class="task__top">' +
          '<button class="task__back" id="taskBack" type="button">← К небу</button>' +
          '<span class="task__eyebrow">' + escapeHtml(star.eyebrow) + '</span>' +
        '</div>' +
        '<div class="task__stagewrap"><div class="task__stage" id="taskStage"></div></div>' +
        '<div class="task__foot">' +
          '<h1 class="task__prompt">' + escapeHtml(task.prompt) + '</h1>' +
          '<p class="task__hint">' + escapeHtml(task.hint) + '</p>' +
        '</div>' +
      '</section>',
      'task'
    );

    const back = view.querySelector('#taskBack');
    if (back) {
      back.addEventListener('click', function () {
        cleanupTask();
        renderSky();
      });
    }

    const stage = view.querySelector('#taskStage');
    if (!stage) return;

    let cleanup = null;

    if (task.type === 'hold') cleanup = setupHold(stage, star, finishTask);
    else if (task.type === 'connect') cleanup = setupConnect(stage, star, finishTask);
    else if (task.type === 'trace') cleanup = setupTrace(stage, star, finishTask);
    else if (task.type === 'pull') cleanup = setupPull(stage, star, finishTask);
    else if (task.type === 'place') cleanup = setupPlace(stage, star, finishTask);

    taskCleanup = cleanup || null;
  }

  function finishTask(star) {
    cleanupTask();
    cleanupStoryKeys();

    if (!isLit(star.id)) state.progress.lit.push(star.id);
    state.progress.pending = star.id;
    saveProgress();

    state.currentStarId = null;
    state.storyStarId = star.id;
    state.storyIndex = 0;
    renderStory();
  }

  /* --- 1. Ты — удержать звезду -------------------------------------- */

  function setupHold(stage, star, finish) {
    stage.innerHTML =
      '<div class="hold" id="hold">' +
        '<svg class="hold__ring" viewBox="0 0 200 200" aria-hidden="true">' +
          '<circle class="hold__ring-track" cx="100" cy="100" r="86"></circle>' +
          '<circle class="hold__ring-value" id="holdValue" cx="100" cy="100" r="86"></circle>' +
        '</svg>' +
        '<button class="hold__star" id="holdStar" type="button" aria-label="' +
          escapeAttr(star.task.prompt + '. ' + star.task.hint) + '">' + starSvg() + '</button>' +
        '<span class="hold__spark" aria-hidden="true"></span>' +
        '<span class="hold__spark" aria-hidden="true"></span>' +
        '<span class="hold__spark" aria-hidden="true"></span>' +
        '<span class="hold__spark" aria-hidden="true"></span>' +
      '</div>';

    const hold = stage.querySelector('#hold');
    const btn = stage.querySelector('#holdStar');
    const value = stage.querySelector('#holdValue');
    const circ = value.getTotalLength() || 2 * Math.PI * 86;

    value.style.strokeDashoffset = '0';

    let active = false;
    let completed = false;
    let raf = 0;
    let start = 0;
    let timer = 0;

    function setProgress(p) {
      btn.style.setProperty('--p', p.toFixed(3));
      value.style.strokeDasharray = (circ * p).toFixed(2) + ' ' + circ.toFixed(2);
      value.style.opacity = p > 0.001 ? '1' : '0';
    }

    function tick(now) {
      if (!active) return;
      const p = Math.min(1, (now - start) / HOLD_MS);
      setProgress(p);
      if (p >= 1) {
        success();
        return;
      }
      raf = window.requestAnimationFrame(tick);
    }

    function begin() {
      if (completed || active) return;
      active = true;
      start = performance.now();
      cancelAnimationFrame(raf);
      setProgress(0);
      raf = window.requestAnimationFrame(tick);
    }

    function cancel() {
      if (completed) return;
      active = false;
      cancelAnimationFrame(raf);
      setProgress(0);
    }

    function success() {
      if (completed) return;
      completed = true;
      active = false;
      cancelAnimationFrame(raf);
      setProgress(1);
      hold.classList.add('is-complete');
      btn.setAttribute('aria-disabled', 'true');
      timer = window.setTimeout(function () {
        if (completed) finish(star);
      }, 800);
    }

    btn.addEventListener('pointerdown', function (event) {
      if (completed) return;
      event.preventDefault();
      try { btn.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
      begin();
    });
    btn.addEventListener('pointerup', cancel);
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('lostpointercapture', function () {
      if (!completed) cancel();
    });
    btn.addEventListener('keydown', function (event) {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (!completed && !active) begin();
    });
    btn.addEventListener('keyup', function (event) {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      cancel();
    });
    btn.addEventListener('click', function (event) {
      // Активация с клавиатуры/скринридера без удержания: прогресс идёт сам.
      if (event.detail === 0 && !completed && !active) begin();
    });

    setProgress(0);

    return function () {
      active = false;
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }

  /* --- 2. Смех — соединить две искры -------------------------------- */

  function setupConnect(stage, star, finish) {
    const positions = [
      { x: 22, y: 64 },
      { x: 78, y: 36 },
    ];

    stage.innerHTML =
      '<div class="connect" id="connect">' +
        '<svg class="connect__lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
          '<line class="connect__line connect__line--idle" x1="' + positions[0].x + '" y1="' + positions[0].y +
            '" x2="' + positions[1].x + '" y2="' + positions[1].y + '"></line>' +
          '<line class="connect__line" id="connectPreview" x1="' + positions[0].x + '" y1="' + positions[0].y +
            '" x2="' + positions[1].x + '" y2="' + positions[1].y + '" style="opacity:0"></line>' +
        '</svg>' +
        '<button class="spark spark--a" type="button" data-spark="0" aria-label="Искра первая. Проведи от неё ко второй или коснись по очереди" ' +
          'style="left:' + positions[0].x + '%;top:' + positions[0].y + '%">' + starSvg() + '</button>' +
        '<button class="spark spark--b" type="button" data-spark="1" aria-label="Искра вторая. Соедини её с первой" ' +
          'style="left:' + positions[1].x + '%;top:' + positions[1].y + '%">' + starSvg() + '</button>' +
      '</div>';

    const connect = stage.querySelector('#connect');
    const preview = stage.querySelector('#connectPreview');
    const sparks = [
      stage.querySelector('.spark--a'),
      stage.querySelector('.spark--b'),
    ];

    let selected = null;
    let drag = null;
    let completed = false;
    let suppressClick = false;
    let suppressTimer = 0;
    let finishTimer = 0;

    function coords(event) {
      const rect = connect.getBoundingClientRect();
      return {
        x: clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100),
        y: clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100),
      };
    }

    function setPreview(x1, y1, x2, y2, visible) {
      preview.setAttribute('x1', String(x1));
      preview.setAttribute('y1', String(y1));
      preview.setAttribute('x2', String(x2));
      preview.setAttribute('y2', String(y2));
      preview.style.opacity = visible ? '1' : '0';
    }

    function sync() {
      sparks.forEach(function (el, index) {
        el.classList.toggle('is-selected', selected === index);
        el.setAttribute('aria-pressed', selected === index ? 'true' : 'false');
      });
    }

    function success() {
      if (completed) return;
      completed = true;
      drag = null;
      selected = null;
      sync();
      sparks.forEach(function (el) { el.classList.remove('is-dragging'); });
      connect.classList.add('is-connected');
      setPreview(positions[0].x, positions[0].y, positions[1].x, positions[1].y, true);
      finishTimer = window.setTimeout(function () { finish(star); }, 850);
    }

    sparks.forEach(function (el, index) {
      el.addEventListener('click', function () {
        if (completed) return;
        if (suppressClick) {
          suppressClick = false;
          return;
        }
        if (selected === null) {
          selected = index;
          sync();
          return;
        }
        if (selected === index) {
          selected = null;
          sync();
          return;
        }
        success();
      });

      el.addEventListener('pointerdown', function (event) {
        if (completed) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        drag = { index: index, x: event.clientX, y: event.clientY, moved: false };
        el.classList.add('is-dragging');
        try { el.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
      });
    });

    connect.addEventListener('pointermove', function (event) {
      if (!drag || completed) return;
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6) {
        drag.moved = true;
        if (selected !== null) {
          selected = null;
          sync();
        }
      }
      const p = coords(event);
      const from = positions[drag.index];
      setPreview(from.x, from.y, p.x, p.y, true);
    });

    function endDrag(event, cancelled) {
      if (!drag) return;
      const d = drag;
      drag = null;
      sparks[d.index].classList.remove('is-dragging');
      if (completed) return;

      if (cancelled) {
        setPreview(positions[0].x, positions[0].y, positions[1].x, positions[1].y, false);
        return;
      }

      if (d.moved) {
        suppressClick = true;
        clearTimeout(suppressTimer);
        suppressTimer = window.setTimeout(function () { suppressClick = false; }, 450);

        const p = coords(event);
        const other = positions[1 - d.index];
        if (Math.hypot(p.x - other.x, p.y - other.y) < 17) {
          success();
        } else {
          setPreview(positions[0].x, positions[0].y, positions[1].x, positions[1].y, false);
        }
      } else {
        setPreview(positions[0].x, positions[0].y, positions[1].x, positions[1].y, false);
      }
    }

    connect.addEventListener('pointerup', function (event) { endDrag(event, false); });
    connect.addEventListener('pointercancel', function (event) { endDrag(event, true); });

    return function () {
      completed = true;
      clearTimeout(suppressTimer);
      clearTimeout(finishTimer);
    };
  }

  /* --- 3. Тишина — провести по звёздной тропе ----------------------- */

  function tracePoint(t) {
    return {
      x: 8 + 84 * t,
      y: 72 - 128 * t + 128 * t * t,
    };
  }

  function setupTrace(stage, star, finish) {
    let dust = '';
    for (let i = 1; i <= 7; i += 1) {
      const point = tracePoint(i / 8);
      dust +=
        '<span class="trace__dust" aria-hidden="true" style="left:' + point.x.toFixed(2) +
        '%;top:' + point.y.toFixed(2) + '%"></span>';
    }

    stage.innerHTML =
      '<div class="trace" id="trace">' +
        '<div class="trace__track" id="traceTrack" role="slider" tabindex="0" ' +
          'aria-label="' + escapeAttr(star.task.prompt + '. ' + star.task.hint) + '" ' +
          'aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' +
          '<svg class="trace__path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
            '<path class="trace__path--base" d="M 8 72 Q 50 8 92 72" pathLength="100"></path>' +
            '<path class="trace__path--value" id="traceValue" d="M 8 72 Q 50 8 92 72" pathLength="100"></path>' +
          '</svg>' +
          dust +
          '<span class="trace__star" id="traceStar" aria-hidden="true">' + starSvg() + '</span>' +
        '</div>' +
      '</div>';

    const trace = stage.querySelector('#trace');
    const track = stage.querySelector('#traceTrack');
    const value = stage.querySelector('#traceValue');
    const starEl = stage.querySelector('#traceStar');

    value.style.strokeDashoffset = '0';
    value.style.opacity = '0';

    let progress = 0;
    let completed = false;
    let dragging = false;
    let finishTimer = 0;

    function setProgress(next) {
      progress = clamp(next, 0, 1);
      const point = tracePoint(progress);
      starEl.style.left = point.x.toFixed(2) + '%';
      starEl.style.top = point.y.toFixed(2) + '%';
      value.style.strokeDasharray = (progress * 100).toFixed(2) + ' 100';
      value.style.opacity = progress > 0.001 ? '1' : '0';
      track.setAttribute('aria-valuenow', String(Math.round(progress * 100)));

      if (progress >= 0.985 && !completed) success();
    }

    function tFromEvent(event) {
      const rect = track.getBoundingClientRect();
      const xPercent = ((event.clientX - rect.left) / rect.width) * 100;
      return clamp((xPercent - 8) / 84, 0, 1);
    }

    function success() {
      if (completed) return;
      completed = true;
      dragging = false;
      trace.classList.add('is-complete');
      setProgress(1);
      finishTimer = window.setTimeout(function () { finish(star); }, 800);
    }

    setProgress(0);

    track.addEventListener('pointerdown', function (event) {
      if (completed) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const t = tFromEvent(event);
      // Начинать нужно у текущей звезды или чуть правее неё — нельзя «прыгнуть» в конец.
      if (t > progress + 0.22) return;
      event.preventDefault();
      dragging = true;
      try { track.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
      setProgress(Math.max(progress, t));
    });

    track.addEventListener('pointermove', function (event) {
      if (!dragging || completed) return;
      const t = tFromEvent(event);
      if (t > progress) setProgress(t);
    });

    function endDrag() {
      dragging = false;
    }

    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('lostpointercapture', endDrag);

    track.addEventListener('keydown', function (event) {
      if (completed) return;
      const step = event.shiftKey ? 0.1 : 0.04;

      if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
        event.preventDefault();
        setProgress(progress + step);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
        event.preventDefault();
        setProgress(progress - step);
      } else if (event.key === 'Home') {
        event.preventDefault();
        setProgress(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        setProgress(1);
      }
    });

    return function () {
      completed = true;
      dragging = false;
      clearTimeout(finishTimer);
    };
  }

  /* --- 4. Нежность — притянуть звёзды друг к другу ------------------ */

  function setupPull(stage, star, finish) {
    stage.innerHTML =
      '<div class="pull" id="pull">' +
        '<div class="pull__orbit" aria-hidden="true"></div>' +
        '<button class="pull__star pull__star--a" id="pullA" type="button" ' +
          'aria-label="Звезда «Ты». Потяни её к звезде «Я». На клавиатуре двигай стрелками" ' +
          'style="left:30%;top:60%">' + starSvg() + '<span class="pull__label">ты</span></button>' +
        '<span class="pull__star pull__star--b" id="pullB" aria-hidden="true" ' +
          'style="left:70%;top:42%">' + starSvg() + '<span class="pull__label">я</span></span>' +
      '</div>';

    const pull = stage.querySelector('#pull');
    const aEl = stage.querySelector('#pullA');
    const pos = { a: { x: 30, y: 60 }, b: { x: 70, y: 42 } };

    let completed = false;
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;
    let finishTimer = 0;

    function apply() {
      aEl.style.left = pos.a.x + '%';
      aEl.style.top = pos.a.y + '%';
    }

    function pct(event) {
      const rect = pull.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * 100,
        y: ((event.clientY - rect.top) / rect.height) * 100,
      };
    }

    function check() {
      if (completed) return;
      const rect = pull.getBoundingClientRect();
      const dx = ((pos.a.x - pos.b.x) / 100) * rect.width;
      const dy = ((pos.a.y - pos.b.y) / 100) * rect.height;
      const distance = Math.hypot(dx, dy);
      const threshold = rect.width * 0.24;

      pull.classList.toggle('is-near', distance < threshold * 1.65);

      if (distance <= threshold) success();
    }

    function success() {
      if (completed) return;
      completed = true;
      dragging = false;
      aEl.classList.remove('is-dragging');
      pull.classList.remove('is-near');
      pull.classList.add('is-complete');
      pos.a.x = pos.b.x;
      pos.a.y = pos.b.y;
      apply();
      finishTimer = window.setTimeout(function () { finish(star); }, 900);
    }

    aEl.addEventListener('pointerdown', function (event) {
      if (completed) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      const p = pct(event);
      offsetX = p.x - pos.a.x;
      offsetY = p.y - pos.a.y;
      dragging = true;
      aEl.classList.add('is-dragging');
      try { aEl.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
    });

    aEl.addEventListener('pointermove', function (event) {
      if (!dragging || completed) return;
      const p = pct(event);
      pos.a.x = clamp(p.x - offsetX, 8, 92);
      pos.a.y = clamp(p.y - offsetY, 8, 92);
      apply();
      check();
    });

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      aEl.classList.remove('is-dragging');
      if (!completed) check();
    }

    aEl.addEventListener('pointerup', endDrag);
    aEl.addEventListener('pointercancel', endDrag);
    aEl.addEventListener('lostpointercapture', endDrag);

    aEl.addEventListener('keydown', function (event) {
      if (completed) return;
      const step = event.shiftKey ? 8 : 4;
      let moved = false;

      if (event.key === 'ArrowRight') { pos.a.x = clamp(pos.a.x + step, 8, 92); moved = true; }
      else if (event.key === 'ArrowLeft') { pos.a.x = clamp(pos.a.x - step, 8, 92); moved = true; }
      else if (event.key === 'ArrowUp') { pos.a.y = clamp(pos.a.y - step, 8, 92); moved = true; }
      else if (event.key === 'ArrowDown') { pos.a.y = clamp(pos.a.y + step, 8, 92); moved = true; }

      if (moved) {
        event.preventDefault();
        apply();
        check();
      }
    });

    return function () {
      clearTimeout(finishTimer);
    };
  }

  /* --- 5. Завтра — коснуться пустого места -------------------------- */

  function setupPlace(stage, star, finish) {
    const dust = [
      { top: '18%', left: '24%' }, { top: '26%', left: '74%' }, { top: '34%', left: '12%' },
      { top: '44%', left: '86%' }, { top: '64%', left: '82%' }, { top: '72%', left: '18%' },
      { top: '80%', left: '46%' }, { top: '20%', left: '54%' }, { top: '60%', left: '8%' },
    ];

    const rays = [];
    for (let i = 0; i < 10; i += 1) {
      const angle = (Math.PI * 2 * i) / 10;
      rays.push(
        '<span class="place__ray" aria-hidden="true" style="--dx:' +
        (Math.cos(angle) * 92).toFixed(1) + 'px;--dy:' + (Math.sin(angle) * 92).toFixed(1) + 'px"></span>'
      );
    }

    stage.innerHTML =
      '<div class="place" id="place">' +
        dust.map(function (point) {
          return '<span class="place__dust" aria-hidden="true" style="top:' + point.top +
            ';left:' + point.left + '"></span>';
        }).join('') +
        '<button class="place__spot" id="placeSpot" type="button" aria-label="' +
          escapeAttr(star.task.prompt + '. ' + star.task.hint) + '">' +
          '<span class="place__star" aria-hidden="true">' + starSvg() + '</span>' +
        '</button>' +
        rays.join('') +
      '</div>';

    const place = stage.querySelector('#place');
    const spot = stage.querySelector('#placeSpot');

    let completed = false;
    let finishTimer = 0;

    spot.addEventListener('click', function () {
      if (completed) return;
      completed = true;
      place.classList.add('is-born');
      spot.setAttribute('aria-disabled', 'true');
      finishTimer = window.setTimeout(function () { finish(star); }, 950);
    });

    return function () {
      clearTimeout(finishTimer);
    };
  }

  /* ------------------------------------------------------------------ */
  /* История звезды                                                      */
  /* ------------------------------------------------------------------ */

  function openStory(starId, index) {
    state.storyStarId = starId;
    state.storyIndex = index || 0;
    renderStory();
  }

  function storyFrameMarkup(star, frame) {
    if (frame.type === 'photo') {
      return (
        '<div class="story-photo">' +
          '<figure class="story-photo__figure">' +
            '<img class="story-photo__img" src="' + escapeAttr(frame.photo) + '" alt="' +
              escapeAttr(frame.alt || '') + '" style="object-position:' + escapeAttr(frame.objectPosition || '50% 50%') +
              '" draggable="false">' +
          '</figure>' +
          '<div class="story-copy">' +
            '<div class="eyebrow eyebrow--line story-copy__kicker">' + escapeHtml(frame.kicker || star.eyebrow) + '</div>' +
            '<h1 class="story-title">' + rich(frame.title || star.name) + '</h1>' +
            '<p class="story-copy__text">' + rich(frame.text || '') + '</p>' +
          '</div>' +
        '</div>'
      );
    }

    if (frame.type === 'text') {
      return (
        '<div class="story-text">' +
          '<span class="story-text__ornament" aria-hidden="true">' + starSvg() + '</span>' +
          '<p class="story-text__body">' + rich(frame.text || '') + '</p>' +
        '</div>'
      );
    }

    return (
      '<div class="story-quote">' +
        '<span class="story-quote__ornament" aria-hidden="true">' + starSvg() + '</span>' +
        '<p class="story-quote__body">' + rich(frame.text || '') + '</p>' +
      '</div>'
    );
  }

  function renderStory() {
    cleanupTask();
    cleanupStoryKeys();

    const star = starById(state.storyStarId);
    if (!star) {
      renderSky();
      return;
    }

    const frames = star.frames || [];
    if (!frames.length) {
      state.storyIndex = 0;
      renderSky();
      return;
    }

    state.storyIndex = clamp(state.storyIndex, 0, frames.length - 1);

    const frame = frames[state.storyIndex];
    const pending = state.progress.pending === star.id;
    const last = state.storyIndex === frames.length - 1;
    const nextLabel = !last
      ? 'Дальше'
      : pending
        ? (allLit() ? 'Собрать созвездие' : 'К небу')
        : 'К небу';

    setView(
      '<section class="story story--' + escapeAttr(frame.type) + '">' +
        '<div class="story__top">' +
          '<button class="story__back" id="storyBack" type="button">← К небу</button>' +
          '<span class="story__name">' + escapeHtml(star.name) + '</span>' +
        '</div>' +
        '<div class="story__frame">' + storyFrameMarkup(star, frame) + '</div>' +
        '<div class="story__nav"><div class="story__nav-inner">' +
          (state.storyIndex > 0
            ? '<button class="btn btn--ghost story__prev" id="storyPrev" type="button" aria-label="Назад"><span class="arrow" aria-hidden="true">←</span></button>'
            : '<span class="story__spacer" aria-hidden="true"></span>') +
          '<button class="btn btn--gold story__next" id="storyNext" type="button">' + escapeHtml(nextLabel) + '</button>' +
        '</div></div>' +
      '</section>',
      'story'
    );

    const back = view.querySelector('#storyBack');
    const prev = view.querySelector('#storyPrev');
    const next = view.querySelector('#storyNext');

    if (back) {
      back.addEventListener('click', function () {
        if (state.progress.pending === star.id) {
          state.progress.pending = null;
          saveProgress();
        }
        renderSky();
      });
    }

    if (prev) {
      prev.addEventListener('click', function () {
        if (state.storyIndex > 0) {
          state.storyIndex -= 1;
          renderStory();
        }
      });
    }

    if (next) {
      next.addEventListener('click', function () {
        if (state.storyIndex < frames.length - 1) {
          state.storyIndex += 1;
          renderStory();
          return;
        }

        if (pending) {
          state.progress.pending = null;
          saveProgress();

          if (allLit() && !state.progress.finalSeen) {
            renderFinale();
            return;
          }
        }

        renderSky();
      });
    }

    function onKey(event) {
      if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'Enter') {
        if (event.target && /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
        if (event.key !== 'ArrowRight') return;
        event.preventDefault();
        if (next) next.click();
      } else if (event.key === 'ArrowLeft') {
        if (event.target && /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
        event.preventDefault();
        if (prev) prev.click();
      } else if (event.key === 'Escape') {
        if (back) back.click();
      }
    }

    window.addEventListener('keydown', onKey);
    storyKeyCleanup = function () {
      window.removeEventListener('keydown', onKey);
    };
  }

  /* ------------------------------------------------------------------ */
  /* Финал                                                               */
  /* ------------------------------------------------------------------ */

  function renderFinale() {
    cleanupTask();
    cleanupStoryKeys();

    state.progress.finalSeen = true;
    saveProgress();

    const finale = state.data.finale;

    setView(
      '<section class="finale">' +
        '<div class="finale__constellation" aria-hidden="true">' + constellationMarkup(false) + '</div>' +
        '<span class="eyebrow">' + escapeHtml(finale.eyebrow) + '</span>' +
        '<h1 class="finale__title">' + rich(finale.title) + '</h1>' +
        '<p class="finale__text">' + rich(finale.text) + '</p>' +
        '<figure class="finale__photo">' +
          '<img src="' + escapeAttr(finale.photo) + '" alt="' + escapeAttr(finale.alt || '') + '" ' +
            'style="object-position:' + escapeAttr(finale.objectPosition || '50% 50%') + '" draggable="false">' +
        '</figure>' +
        '<p class="finale__closing">' + rich(finale.closing) + '</p>' +
        '<p class="finale__sub">' + escapeHtml(finale.sub) + '</p>' +
        '<div class="finale__actions">' +
          '<button class="btn btn--gold" id="finaleAgain" type="button">' + escapeHtml(finale.again) + '</button>' +
          '<button class="btn btn--quiet finale__restart" id="finaleRestart" type="button">' + escapeHtml(finale.restart) + '</button>' +
        '</div>' +
      '</section>',
      'finale'
    );

    const again = view.querySelector('#finaleAgain');
    if (again) {
      again.addEventListener('click', function () { renderSky(); });
    }

    const restart = view.querySelector('#finaleRestart');
    if (restart) {
      restart.addEventListener('click', function () {
        if (window.confirm(finale.restartConfirm)) resetQuest();
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Звёздное небо на canvas                                             */
  /* ------------------------------------------------------------------ */

  function initStarfield() {
    const canvas = document.getElementById('starfield');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    let width = 0;
    let height = 0;
    let stars = [];
    let meteors = [];
    let raf = 0;
    let last = 0;
    let nextMeteor = 0;

    function buildStars() {
      const count = Math.min(230, Math.max(110, Math.round((width * height) / 7600)));
      stars = [];

      for (let i = 0; i < count; i += 1) {
        const bright = Math.random() > 0.9;
        const palette = [
          [244, 238, 225],
          [230, 214, 191],
          [213, 224, 255],
          [245, 220, 170],
        ];
        const color = palette[Math.floor(Math.random() * palette.length)];

        stars.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: bright ? 1.15 + Math.random() * 0.7 : 0.32 + Math.random() * 0.62,
          alpha: bright ? 0.72 + Math.random() * 0.24 : 0.3 + Math.random() * 0.45,
          phase: Math.random() * Math.PI * 2,
          speed: 0.35 + Math.random() * 1.0,
          color: 'rgb(' + color[0] + ',' + color[1] + ',' + color[2] + ')',
          glow: bright || Math.random() > 0.94,
        });
      }
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
      nextMeteor = performance.now() + 5000 + Math.random() * 5000;
    }

    function draw(now) {
      const t = now / 1000;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < stars.length; i += 1) {
        const s = stars[i];
        const twinkle = reduced ? 1 : 0.64 + 0.36 * Math.sin(t * s.speed + s.phase);
        ctx.globalAlpha = s.alpha * twinkle;
        ctx.fillStyle = s.color;

        if (s.glow) {
          ctx.globalAlpha = s.alpha * twinkle * 0.1;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = s.alpha * twinkle;
        }

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;

      if (reduced) return;

      // Редкий падающий метеор — совсем тихо, для настроения.
      if (now > nextMeteor && meteors.length === 0) {
        const fromLeft = Math.random() > 0.5;
        const startX = width * (fromLeft ? 0.05 + Math.random() * 0.4 : 0.55 + Math.random() * 0.4);
        const startY = height * (0.04 + Math.random() * 0.26);
        const angle = (fromLeft ? 1 : -1) * (0.35 + Math.random() * 0.25);
        const speed = 280 + Math.random() * 130;

        meteors.push({
          x: startX,
          y: startY,
          vx: Math.cos(angle) * speed,
          vy: Math.abs(Math.sin(angle)) * speed + 70,
          life: 0,
          maxLife: 1.1 + Math.random() * 0.5,
        });
        nextMeteor = now + 13000 + Math.random() * 12000;
      }

      meteors = meteors.filter(function (meteor) {
        meteor.life += 1 / 60;
        meteor.x += meteor.vx / 60;
        meteor.y += meteor.vy / 60;
        if (meteor.life >= meteor.maxLife) return false;

        const fade = Math.sin(Math.PI * clamp(meteor.life / meteor.maxLife, 0, 1));
        const tail = 0.16;
        const gradient = ctx.createLinearGradient(
          meteor.x, meteor.y,
          meteor.x - meteor.vx * tail, meteor.y - meteor.vy * tail
        );
        gradient.addColorStop(0, 'rgba(245, 222, 176, ' + (0.75 * fade).toFixed(3) + ')');
        gradient.addColorStop(1, 'rgba(245, 222, 176, 0)');
        ctx.strokeStyle = gradient;
        ctx.lineWidth = 1.15;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(meteor.x, meteor.y);
        ctx.lineTo(meteor.x - meteor.vx * tail, meteor.y - meteor.vy * tail);
        ctx.stroke();
        return true;
      });
    }

    function frame(now) {
      last = now;
      draw(now);
      raf = window.requestAnimationFrame(frame);
    }

    resize();

    if (reduced) {
      draw(performance.now());
    } else {
      raf = window.requestAnimationFrame(frame);
    }

    let resizeTimer = 0;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        cancelAnimationFrame(raf);
        resize();
        if (reduced) {
          draw(performance.now());
        } else {
          raf = window.requestAnimationFrame(frame);
        }
      }, 120);
    });

    window.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        cancelAnimationFrame(raf);
      } else {
        last = 0;
        if (!reduced) raf = window.requestAnimationFrame(frame);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Маршрут и старт                                                     */
  /* ------------------------------------------------------------------ */

  function routeInitial() {
    if (!state.data) {
      renderError();
      return;
    }

    if (
      state.progress.pending &&
      starById(state.progress.pending) &&
      isLit(state.progress.pending)
    ) {
      state.storyStarId = state.progress.pending;
      state.storyIndex = 0;
      renderStory();
      return;
    }

    if (allLit()) {
      if (state.progress.finalSeen) renderFinale();
      else renderSky();
      return;
    }

    if (state.progress.lit.length > 0) {
      renderSky();
      return;
    }

    renderIntro();
  }

  async function init() {
    renderLoading();
    initStarfield();

    const controller = new AbortController();
    const timer = window.setTimeout(function () { controller.abort(); }, 8000);

    try {
      const response = await window.fetch(DATA_URL, {
        signal: controller.signal,
        cache: 'no-store',
      });

      if (!response.ok) throw new Error('HTTP ' + response.status);

      const data = await response.json();

      if (
        !data ||
        !Array.isArray(data.stars) ||
        !data.stars.length ||
        !data.intro ||
        !data.sky ||
        !data.finale
      ) {
        throw new Error('Некорректные данные квеста');
      }

      data.stars.forEach(function (star) {
        if (!star.id || !star.task || !star.task.type || !Array.isArray(star.frames) || !star.frames.length) {
          throw new Error('Некорректная звезда: ' + (star && star.id));
        }
      });

      state.data = data;
      document.title = data.meta.title + ' — для ' + data.meta.name;

      const description = document.querySelector('meta[name="description"]');
      if (description && data.meta.description) description.setAttribute('content', data.meta.description);

      loadProgress();
      routeInitial();
    } catch (error) {
      console.error('[constellation] Не удалось загрузить квест:', error);
      state.data = null;
      renderError();
    } finally {
      window.clearTimeout(timer);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
