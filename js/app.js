/* =========================================================================
   app.js — приглашение для Алины
   -------------------------------------------------------------------------
   intro      — 4 фотокадра, переход по нажатию в любом месте
   dates      — даты из data/options.json + своя дата
   activities — чем займёмся
   cuisine    — кухня (если выбран ресторан)
   details    — карточки конкретных вариантов: несколько дат и сеансов
   wheel      — необязательное колесо
   summary    — итог и кнопка «Готово» (отправка скрыта от пользователя)
   success    — «Жду тебя ❤️»

   В data/options.json один и тот же фильм/ресторан может встречаться на
   нескольких датах. Такие записи группируются в одну карточку, внутри
   которой выбираются даты и сеансы. Можно отметить несколько сеансов.
   ========================================================================= */

(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 1. Фото, настройки, данные                                          */
  /* ------------------------------------------------------------------ */

  const PH = {
    alina: 'assets/photos/alina.jpg',
    him: 'assets/photos/him.jpg',
    us1: 'assets/photos/us-1.jpg',
    us2: 'assets/photos/us-2.jpg',
    us3: 'assets/photos/us-3.jpg',
  };

  const CONFIG = {
    dataUrl: 'data/options.json',
    themeKey: 'alina-invite.theme',
    customMax: 60,
  };

  const INTRO = [
    { title: 'Привет,<br>Алина!', photo: PH.alina, pos: '50% 0%', emoji: '♥' },
    {
      title: 'Так как это<br>твой сайт,<br>я могу делать<br>на нём <em>что угодно</em>',
      photo: PH.us2,
      pos: '50% 30%',
      emoji: '♥',
    },
    { title: 'Поэтому я<br>спрошу<br>тебя…', photo: PH.us1, pos: '50% 35%', emoji: '♥' },
    {
      title: 'Пойдёшь<br>со мной<br>на <em>свидание</em>?',
      photo: PH.us3,
      pos: '50% 28%',
      emoji: '♥',
    },
  ];

  const ACTIVITIES = [
    { id: 'cinema', emoji: '🎬', label: 'Кино' },
    { id: 'restaurant', emoji: '🍽️', label: 'Ресторан' },
    { id: 'games', emoji: '🎲', label: 'Игры на планшете' },
    { id: 'expo', emoji: '🖼️', label: 'Выставка' },
    { id: 'walk', emoji: '🌳', label: 'Прогулка' },
    { id: 'coffee', emoji: '☕', label: 'Кофе и десерты' },
    { id: 'bowling', emoji: '🎳', label: 'Боулинг' },
  ].map((item) => ({ ...item, custom: false }));

  const CUISINES = [
    { id: 'italian', emoji: '🍝', label: 'Итальянская' },
    { id: 'japanese', emoji: '🍣', label: 'Японская' },
    { id: 'georgian', emoji: '🥟', label: 'Грузинская' },
    { id: 'russian', emoji: '🥘', label: 'Русская' },
    { id: 'mexican', emoji: '🌮', label: 'Мексиканская' },
    { id: 'asian', emoji: '🍜', label: 'Азиатская' },
    { id: 'dessert', emoji: '🍰', label: 'Только десерты' },
  ].map((item) => ({ ...item, custom: false }));

  const ICONS = {
    right:
      '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h13M12.5 5.5L19 12l-6.5 6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    left:
      '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 12H6M11.5 5.5L5 12l6.5 6.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  };

  const state = {
    view: 'intro',
    intro: 0,
    dates: [],
    activities: [],
    cuisines: [],
    picks: [], // выбранные сеансы
    activeDates: {}, // categoryId|cardKey -> ISO активной даты
    wheelPicks: [],
    data: null,
    dataError: false,
    sending: false,
    sent: false,
    error: '',
    theme: 'light',
  };

  const dom = {};
  let dataPromise = null;
  let toastTimer = null;

  /* ------------------------------------------------------------------ */
  /* 2. Утилиты                                                          */
  /* ------------------------------------------------------------------ */

  function h(tag, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function capitalize(value) {
    const text = String(value);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function scrollTop() {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function toast(text) {
    dom.toast.textContent = text;
    dom.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), 2200);
  }

  function imageWithFallback(src, imgClass, fallbackClass, emoji, alt, loading) {
    const img = h('img', imgClass);
    img.alt = alt || '';
    img.loading = loading || 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => img.classList.add('is-broken'));
    img.src = src;

    const fallback = h('span', fallbackClass);
    fallback.setAttribute('aria-hidden', 'true');
    fallback.textContent = emoji || '♥';

    return [img, fallback];
  }

  /** Заголовок и фото в одной строке. */
  function pageHead(titleText, src, pos) {
    const head = h('div', 'page-head');

    const titleNode = h('h1', 'h1');
    titleNode.textContent = titleText;

    const photo = h('div', 'page-head__photo');
    const [img, fallback] = imageWithFallback(src, 'page-head__img', 'page-head__fallback', '♥', '');
    if (pos) img.style.objectPosition = pos;
    photo.append(img, fallback);

    head.append(titleNode, photo);
    return head;
  }

  function makeBtn(opts) {
    const {
      label = '',
      kind = 'primary',
      icon = null,
      onClick = null,
      disabled = false,
      ariaLabel = null,
    } = opts;

    const btn = h('button', 'btn btn--' + kind);
    btn.type = 'button';
    if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
    if (!label) btn.classList.add('btn--icon');
    btn.disabled = Boolean(disabled);

    if (label) {
      const span = h('span', 'btn__label');
      span.textContent = label;
      btn.append(span);
    }
    if (icon && ICONS[icon]) btn.insertAdjacentHTML('beforeend', ICONS[icon]);
    if (onClick) btn.addEventListener('click', onClick);
    return btn;
  }

  function setBtnLabel(btn, text) {
    const label = btn && btn.querySelector('.btn__label');
    if (label) label.textContent = text;
  }

  function setActions(actions) {
    dom.actionbarInner.innerHTML = '';
    if (!actions || !actions.length) {
      dom.actionbar.hidden = true;
      return;
    }
    dom.actionbar.hidden = false;
    actions.forEach((action) => {
      dom.actionbarInner.append(action instanceof HTMLElement ? action : makeBtn(action));
    });
  }

  function backButton(onClick) {
    return makeBtn({ kind: 'secondary', icon: 'left', ariaLabel: 'Назад', onClick });
  }

  function isSelected(list, id) {
    return list.some((item) => item.id === id);
  }

  function toggleOption(list, option) {
    const index = list.findIndex((item) => item.id === option.id);
    if (index >= 0) list.splice(index, 1);
    else list.push(option);
  }

  function removeOption(list, id) {
    const index = list.findIndex((item) => item.id === id);
    if (index >= 0) list.splice(index, 1);
  }

  function labelOf(list, id) {
    const found = list.find((item) => item.id === id);
    return found ? found.label : '';
  }

  function hasRestaurant() {
    return isSelected(state.activities, 'restaurant');
  }

  function remainingActivities() {
    return ACTIVITIES.filter((item) => !isSelected(state.activities, item.id));
  }

  /* ------------------------------------------------------------------ */
  /* 3. Даты и загрузка данных                                           */
  /* ------------------------------------------------------------------ */

  function dateParts(iso) {
    const date = new Date(iso + 'T12:00:00');
    if (Number.isNaN(date.getTime())) return null;

    const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' })
      .format(date)
      .replace(/\./g, '');
    const month = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' })
      .formatToParts(date)
      .find((part) => part.type === 'month');

    return {
      weekday,
      day: String(date.getDate()),
      month: month ? month.value : '',
      label: capitalize(weekday) + ', ' + date.getDate() + ' ' + (month ? month.value : ''),
    };
  }

  function formatDate(iso) {
    const parts = dateParts(iso);
    return parts ? parts.label : iso;
  }

  function formatShortDate(iso) {
    const date = new Date(iso + 'T12:00:00');
    if (Number.isNaN(date.getTime())) return iso;
    const month = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
      .formatToParts(date)
      .find((part) => part.type === 'month');
    return date.getDate() + ' ' + (month ? month.value.replace(/\./g, '') : '');
  }

  function toDateOption(iso) {
    const parts = dateParts(iso);
    if (!parts) return null;
    return {
      id: 'date-' + iso,
      iso,
      label: parts.label,
      weekday: parts.weekday.toUpperCase(),
      day: parts.day,
      month: parts.month,
      emoji: '📅',
      custom: false,
    };
  }

  function buildFallbackDates(count) {
    const options = [];
    const base = new Date();
    base.setHours(12, 0, 0, 0);
    for (let i = 0; i < count; i += 1) {
      const date = new Date(base);
      date.setDate(base.getDate() + i);
      const iso =
        date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
      const option = toDateOption(iso);
      if (option) options.push(option);
    }
    return options;
  }

  function getDateOptions() {
    if (state.data && Array.isArray(state.data.dates) && state.data.dates.length) {
      return state.data.dates
        .map(toDateOption)
        .filter(Boolean)
        .sort((a, b) => a.iso.localeCompare(b.iso));
    }
    return buildFallbackDates(7);
  }

  async function loadData() {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(CONFIG.dataUrl, {
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!data || !data.categories || !Array.isArray(data.dates)) {
        throw new Error('Некорректный data/options.json');
      }
      state.data = data;
    } catch (error) {
      state.data = null;
      state.dataError = true;
      console.warn('[invite] data/options.json не загрузился:', error);
    } finally {
      window.clearTimeout(timer);
    }
  }

  function selectedIsoDates() {
    return state.dates.map((item) => item.iso).filter(Boolean);
  }

  function parseTimes(value) {
    if (Array.isArray(value)) {
      return value.map((item) => String(item).trim()).filter(Boolean);
    }
    if (typeof value === 'string') {
      return value.split(',').map((item) => item.trim()).filter(Boolean);
    }
    return [];
  }

  function buildMeta(fields, item) {
    const meta = [];
    const seen = new Set();

    (fields || []).forEach((field) => {
      if (field.key === 'time') return;
      const value = item[field.key];
      if (!value) return;
      const normalized = String(value).toLowerCase();
      if (seen.has(normalized)) return;
      seen.add(normalized);
      meta.push({ label: field.label, value: String(value) });
    });

    return meta;
  }

  /**
   * Карточки конкретных вариантов. Одинаковые фильмы/рестораны на разных
   * датах собираются в одну карточку с набором дат и сеансов.
   */
  function getDetailsModel() {
    if (!state.data || !state.data.categories) return [];

    const dateSet = new Set(selectedIsoDates());
    if (!dateSet.size) return [];

    const model = [];

    state.activities.forEach((activity) => {
      const category = state.data.categories[activity.id];
      if (!category || !Array.isArray(category.items)) return;

      let items = category.items.filter((item) => {
        const dates = Array.isArray(item.dates) ? item.dates : [item.date];
        return dates.some((date) => dateSet.has(date));
      });

      if (activity.id === 'restaurant' && state.cuisines.length) {
        const wanted = state.cuisines.map((cuisine) => cuisine.label.toLowerCase());
        const filtered = items.filter((item) =>
          wanted.some((cuisine) =>
            String(item.cuisine || '').toLowerCase().includes(cuisine)
          )
        );
        if (filtered.length) items = filtered;
      }

      if (!items.length) return;

      const cards = new Map();

      items.forEach((item) => {
        const dates = (Array.isArray(item.dates) ? item.dates : [item.date]).filter((date) =>
          dateSet.has(date)
        );
        if (!dates.length) return;

        const venue = item.cinema || item.place || item.museum || item.address || '';
        const cardKey = String(item.title || '') + '||' + String(venue);
        const times = parseTimes(item.times !== undefined ? item.times : item.time);

        let card = cards.get(cardKey);
        if (!card) {
          card = {
            key: cardKey,
            title: item.title || '',
            categoryId: activity.id,
            categoryLabel: category.label,
            emoji: category.emoji,
            meta: buildMeta(category.fields, item),
            dates: [],
          };
          cards.set(cardKey, card);
        }

        dates.forEach((iso) => {
          let entry = card.dates.find((date) => date.iso === iso);
          if (!entry) {
            entry = {
              iso,
              label: formatDate(iso),
              short: formatShortDate(iso),
              times: [],
              link: item.link || '',
            };
            card.dates.push(entry);
          }

          if (item.link && !entry.link) entry.link = item.link;

          times.forEach((time) => {
            if (!entry.times.some((t) => t.value === time)) {
              entry.times.push({ value: time, itemId: item.id, link: item.link || '' });
            }
          });
        });
      });

      const cardList = [...cards.values()].filter((card) => card.dates.length);
      cardList.forEach((card) => {
        card.dates.sort((a, b) => a.iso.localeCompare(b.iso));
        card.dates.forEach((date) => date.times.sort((a, b) => a.value.localeCompare(b.value)));
        card.hasTimes = card.dates.some((date) => date.times.length > 0);
      });

      if (cardList.length) {
        model.push({
          id: activity.id,
          label: category.label,
          emoji: category.emoji,
          cards: cardList,
        });
      }
    });

    return model;
  }

  /* ------------------------------------------------------------------ */
  /* 4. Выбранные сеансы                                                 */
  /* ------------------------------------------------------------------ */

  function pickKey(pick) {
    return [pick.categoryId, pick.cardKey, pick.date, pick.time || ''].join('|');
  }

  function hasPick(categoryId, cardKey, date, time) {
    return state.picks.some(
      (pick) =>
        pick.categoryId === categoryId &&
        pick.cardKey === cardKey &&
        pick.date === date &&
        (pick.time || '') === (time || '')
    );
  }

  function picksForCard(categoryId, cardKey) {
    return state.picks.filter(
      (pick) => pick.categoryId === categoryId && pick.cardKey === cardKey
    );
  }

  function togglePick(pick) {
    const key = pickKey(pick);
    const index = state.picks.findIndex((item) => pickKey(item) === key);
    if (index >= 0) state.picks.splice(index, 1);
    else state.picks.push(pick);
  }

  function prunePicks() {
    if (!state.data) return;
    const model = getDetailsModel();

    state.picks = state.picks.filter((pick) => {
      const group = model.find((item) => item.id === pick.categoryId);
      const card = group && group.cards.find((item) => item.key === pick.cardKey);
      if (!card) return false;
      const entry = card.dates.find((date) => date.iso === pick.date);
      if (!entry) return false;
      if (pick.time) return entry.times.some((time) => time.value === pick.time);
      return entry.times.length === 0;
    });
  }

  function buildSendDetails() {
    const map = new Map();

    state.picks.forEach((pick) => {
      const key = [pick.categoryId, pick.cardKey, pick.date].join('|');
      let entry = map.get(key);
      if (!entry) {
        entry = {
          category: pick.categoryLabel,
          title: pick.title,
          date: pick.dateLabel,
          times: [],
          fields: (pick.meta || []).map((item) => item.label + ': ' + item.value).join(', '),
          link: pick.link || '',
        };
        map.set(key, entry);
      }
      if (pick.time) entry.times.push(pick.time);
      if (!entry.link && pick.link) entry.link = pick.link;
    });

    return [...map.values()].map((entry) => ({
      ...entry,
      time: entry.times.sort().join(', '),
    }));
  }

  /* ------------------------------------------------------------------ */
  /* 5. Маршрутизация                                                    */
  /* ------------------------------------------------------------------ */

  function render() {
    document.body.classList.toggle('is-intro', state.view === 'intro');

    dom.view.classList.remove('view--enter');
    dom.view.innerHTML = '';

    switch (state.view) {
      case 'intro':
        renderIntro();
        break;
      case 'dates':
        renderDates();
        break;
      case 'activities':
        renderActivities();
        break;
      case 'cuisine':
        renderCuisine();
        break;
      case 'details':
        renderDetails();
        break;
      case 'wheel':
        renderWheel();
        break;
      case 'summary':
        renderSummary();
        break;
      case 'success':
        renderSuccess();
        break;
      default:
        renderIntro();
    }

    void dom.view.offsetWidth;
    dom.view.classList.add('view--enter');
  }

  function go(view) {
    if (state.sending) return;

    if (view === 'cuisine' && !hasRestaurant()) view = 'activities';
    if (view === 'details' && !getDetailsModel().length) view = 'summary';
    if (view === 'summary') prunePicks();

    state.view = view;
    state.error = '';
    render();
    scrollTop();
  }

  function nextAfterActivities() {
    if (hasRestaurant()) return 'cuisine';
    return getDetailsModel().length ? 'details' : 'summary';
  }

  function nextAfterCuisine() {
    return getDetailsModel().length ? 'details' : 'summary';
  }

  function backFromSummary() {
    if (getDetailsModel().length) return 'details';
    if (hasRestaurant()) return 'cuisine';
    return 'activities';
  }

  function advanceIntro() {
    if (state.intro < INTRO.length - 1) {
      state.intro += 1;
      render();
      scrollTop();
      return;
    }

    state.view = 'dates';

    if (!state.data && !state.dataError) {
      showWaitingForData();
      if (dataPromise) {
        dataPromise.then(() => {
          if (state.view === 'dates') {
            render();
            scrollTop();
          }
        });
      }
      return;
    }

    render();
    scrollTop();
  }

  function showWaitingForData() {
    document.body.classList.remove('is-intro');
    dom.view.innerHTML = '';
    const card = h('section', 'card card--loading');
    const spinner = h('div', 'spinner');
    spinner.setAttribute('aria-label', 'Загрузка');
    card.append(spinner);
    dom.view.append(card);
    setActions([]);
  }

  function resetAll() {
    state.view = 'intro';
    state.intro = 0;
    state.dates = [];
    state.activities = [];
    state.cuisines = [];
    state.picks = [];
    state.activeDates = {};
    state.wheelPicks = [];
    state.sending = false;
    state.sent = false;
    state.error = '';
    render();
    scrollTop();
  }

  /* ------------------------------------------------------------------ */
  /* 6. Интро                                                            */
  /* ------------------------------------------------------------------ */

  function renderIntro() {
    const frame = INTRO[state.intro] || INTRO[0];

    const section = h('section', 'intro');
    section.tabIndex = 0;
    section.setAttribute('role', 'button');
    section.setAttribute('aria-label', 'Далее');

    const titleNode = h('h1', 'intro__title');
    titleNode.innerHTML = frame.title;

    const photo = h('div', 'intro__photo');
    const [img, fallback] = imageWithFallback(
      frame.photo,
      'intro__img',
      'intro__fallback',
      frame.emoji,
      '',
      'eager'
    );
    img.style.objectPosition = frame.pos || '50% 30%';
    photo.append(img, fallback);

    const next = h('span', 'intro__next');
    next.setAttribute('aria-hidden', 'true');
    next.insertAdjacentHTML('beforeend', ICONS.right);

    section.append(titleNode, photo, next);

    section.addEventListener('click', advanceIntro);
    section.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        advanceIntro();
      }
    });

    dom.view.append(section);
    setActions([]);
  }

  /* ------------------------------------------------------------------ */
  /* 7. Даты                                                            */
  /* ------------------------------------------------------------------ */

  function dateCard(option, pressed, onClick) {
    const card = h('button', 'date-card');
    card.type = 'button';
    card.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    card.setAttribute('aria-label', option.label);

    const week = h('span', 'date-card__week');
    week.textContent = option.weekday;

    const day = h('span', 'date-card__day');
    day.textContent = option.day;

    const month = h('span', 'date-card__month');
    month.textContent = option.month;

    const check = h('span', 'date-card__check');
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';

    card.append(week, day, month, check);
    card.addEventListener('click', onClick);
    return card;
  }

  function renderDates() {
    const card = h('section', 'card');
    card.append(pageHead('Когда тебе удобно?', PH.us1, '50% 30%'));

    const grid = h('div', 'date-grid');
    card.append(grid);

    const custom = customBlock({
      key: 'dates',
      id: 'custom-date',
      label: 'Своя дата',
      placeholder: 'другая дата',
      emoji: '📅',
      onChange: () => refresh(),
    });
    card.append(custom.node);

    dom.view.append(card);

    const next = makeBtn({
      label: 'Дальше',
      icon: 'right',
      onClick: () => {
        prunePicks();
        go('activities');
      },
    });

    function refresh() {
      grid.innerHTML = '';
      getDateOptions().forEach((option) => {
        grid.append(
          dateCard(option, isSelected(state.dates, option.id), () => {
            toggleOption(state.dates, option);
            prunePicks();
            refresh();
          })
        );
      });
      next.disabled = state.dates.length === 0;
    }

    refresh();
    setActions([
      backButton(() => {
        state.intro = INTRO.length - 1;
        go('intro');
      }),
      next,
    ]);
  }

  /* ------------------------------------------------------------------ */
  /* 8. Свои варианты                                                    */
  /* ------------------------------------------------------------------ */

  function addCustomValue(key, rawText, emoji) {
    const text = String(rawText || '').trim().replace(/\s+/g, ' ').slice(0, CONFIG.customMax);
    if (!text) return 'empty';

    const list = state[key];
    const presets = key === 'dates' ? getDateOptions() : key === 'activities' ? ACTIVITIES : CUISINES;

    const preset = presets.find((option) => option.label.toLowerCase() === text.toLowerCase());
    if (preset) {
      if (!isSelected(list, preset.id)) list.push(preset);
      return 'preset';
    }

    const id = 'custom:' + text.toLowerCase();
    if (list.some((item) => item.id === id)) return 'duplicate';

    list.push({ id, label: text, emoji, custom: true });
    return 'added';
  }

  function customBlock(opts) {
    const wrap = h('div', 'custom');

    const label = h('label', 'custom__label');
    label.setAttribute('for', opts.id);
    label.textContent = opts.label;

    const row = h('div', 'custom__row');
    const input = h('input', 'custom__input');
    input.id = opts.id;
    input.type = 'text';
    input.maxLength = CONFIG.customMax;
    input.autocomplete = 'off';
    input.placeholder = opts.placeholder;

    const add = h('button', 'custom__add');
    add.type = 'button';
    add.textContent = 'Добавить';

    row.append(input, add);

    const list = h('div', 'custom__list');
    wrap.append(label, row, list);

    function refreshList() {
      list.innerHTML = '';
      const customs = state[opts.key].filter((item) => item.custom);
      list.hidden = customs.length === 0;

      customs.forEach((item) => {
        const pill = h('span', 'custom-pill');

        const text = h('span', 'custom-pill__text');
        text.textContent = item.label;

        const remove = h('button', 'custom-pill__x');
        remove.type = 'button';
        remove.setAttribute('aria-label', 'Убрать ' + item.label);
        remove.textContent = '×';
        remove.addEventListener('click', () => {
          removeOption(state[opts.key], item.id);
          refreshList();
          opts.onChange();
          input.focus();
        });

        pill.append(text, remove);
        list.append(pill);
      });
    }

    function submit() {
      const result = addCustomValue(opts.key, input.value, opts.emoji);

      if (result === 'empty') {
        input.focus();
        return;
      }
      if (result === 'duplicate') {
        toast('Уже есть');
        return;
      }
      if (result === 'preset') {
        toast('Уже в списке');
      }

      input.value = '';
      refreshList();
      opts.onChange();
      input.focus();
    }

    add.addEventListener('click', submit);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        submit();
      }
    });

    refreshList();

    return { node: wrap, refreshList };
  }

  /* ------------------------------------------------------------------ */
  /* 9. Чипсы                                                            */
  /* ------------------------------------------------------------------ */

  function chip(option, pressed, onClick) {
    const node = h('button', 'chip');
    node.type = 'button';
    node.setAttribute('aria-pressed', pressed ? 'true' : 'false');

    if (option.emoji) {
      const emoji = h('span', 'chip__emoji');
      emoji.setAttribute('aria-hidden', 'true');
      emoji.textContent = option.emoji;
      node.append(emoji);
    }

    const label = h('span', 'chip__label');
    label.textContent = option.label;
    node.append(label);

    const check = h('span', 'chip__check');
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';
    node.append(check);

    node.addEventListener('click', onClick);
    return node;
  }

  /* ------------------------------------------------------------------ */
  /* 10. Планы                                                           */
  /* ------------------------------------------------------------------ */

  function renderActivities() {
    const card = h('section', 'card');
    card.append(pageHead('Чем займёмся?', PH.us2, '50% 30%'));

    const chips = h('div', 'chips');
    card.append(chips);

    const wheelLink = h('button', 'wheel-link');
    wheelLink.type = 'button';
    wheelLink.innerHTML = '<span aria-hidden="true">🎡</span> Не могу выбрать';
    wheelLink.addEventListener('click', () => go('wheel'));
    card.append(wheelLink);

    const custom = customBlock({
      key: 'activities',
      id: 'custom-activity',
      label: 'Свой вариант',
      placeholder: 'что ещё',
      emoji: '✨',
      onChange: () => refresh(),
    });
    card.append(custom.node);

    dom.view.append(card);

    const next = makeBtn({
      label: 'Дальше',
      icon: 'right',
      onClick: () => {
        prunePicks();
        go(nextAfterActivities());
      },
    });

    function refresh() {
      chips.innerHTML = '';

      ACTIVITIES.forEach((option) => {
        chips.append(
          chip(option, isSelected(state.activities, option.id), () => {
            toggleOption(state.activities, option);

            if (!hasRestaurant()) state.cuisines = [];
            if (!isSelected(state.activities, option.id)) {
              state.wheelPicks = state.wheelPicks.filter((id) => id !== option.id);
            }

            prunePicks();
            refresh();
          })
        );
      });

      next.disabled = state.activities.length === 0;
      wheelLink.hidden = remainingActivities().length === 0;
    }

    refresh();
    setActions([backButton(() => go('dates')), next]);
  }

  /* ------------------------------------------------------------------ */
  /* 11. Кухня                                                           */
  /* ------------------------------------------------------------------ */

  function renderCuisine() {
    const card = h('section', 'card');
    card.append(pageHead('Какая кухня?', PH.us3, '50% 28%'));

    const chips = h('div', 'chips');
    card.append(chips);

    const custom = customBlock({
      key: 'cuisines',
      id: 'custom-cuisine',
      label: 'Своя кухня',
      placeholder: 'что-нибудь ещё',
      emoji: '🍽️',
      onChange: () => refresh(),
    });
    card.append(custom.node);

    const skipRow = h('div', 'text-row');
    const skip = h('button', 'text-btn');
    skip.type = 'button';
    skip.textContent = 'Не важно';
    skip.addEventListener('click', () => {
      state.cuisines = [];
      prunePicks();
      go(nextAfterCuisine());
    });
    skipRow.append(skip);
    card.append(skipRow);

    dom.view.append(card);

    const next = makeBtn({
      label: 'Дальше',
      icon: 'right',
      onClick: () => {
        prunePicks();
        go(nextAfterCuisine());
      },
    });

    function refresh() {
      chips.innerHTML = '';
      CUISINES.forEach((option) => {
        chips.append(
          chip(option, isSelected(state.cuisines, option.id), () => {
            toggleOption(state.cuisines, option);
            prunePicks();
            refresh();
          })
        );
      });
    }

    refresh();
    setActions([backButton(() => go('activities')), next]);
  }

  /* ------------------------------------------------------------------ */
  /* 12. Детали                                                          */
  /* ------------------------------------------------------------------ */

  function detailCardNode(card) {
    const node = h('div', 'option');

    const head = h('div', 'option__head');
    const title = h('span', 'option__title');
    title.textContent = card.title;

    const check = h('span', 'option__check');
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';

    head.append(title, check);
    node.append(head);

    if (card.meta.length) {
      const meta = h('div', 'option__meta');
      card.meta.forEach((item) => {
        const row = h('span', 'meta');
        const label = h('span', 'meta__label');
        label.textContent = item.label;
        row.append(label, document.createTextNode(item.value));
        meta.append(row);
      });
      node.append(meta);
    }

    const datesRow = h('div', 'option__dates');
    const timesRow = h('div', 'option__times');
    const link = h('a', 'option__link');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Ссылка ↗';

    node.append(datesRow);
    if (card.hasTimes) node.append(timesRow);
    node.append(link);

    const stateKey = card.categoryId + '|' + card.key;
    let active = state.activeDates[stateKey];

    if (!active || !card.dates.some((entry) => entry.iso === active)) {
      const picked = state.picks.find(
        (pick) => pick.categoryId === card.categoryId && pick.cardKey === card.key
      );
      active = picked ? picked.date : card.dates[0].iso;
      state.activeDates[stateKey] = active;
    }

    function cardPicks() {
      return picksForCard(card.categoryId, card.key);
    }

    function activeEntry() {
      return card.dates.find((entry) => entry.iso === active) || card.dates[0];
    }

    function refresh() {
      datesRow.innerHTML = '';

      card.dates.forEach((entry) => {
        const datePicks = cardPicks().filter((pick) => pick.date === entry.iso);
        const chipNode = h('button', 'date-chip');
        chipNode.type = 'button';
        chipNode.textContent = entry.short;

        if (card.hasTimes) {
          chipNode.classList.toggle('is-active', entry.iso === active);
          if (datePicks.length) {
            const dot = h('span', 'dot');
            dot.setAttribute('aria-hidden', 'true');
            chipNode.append(dot);
          }
          chipNode.setAttribute('aria-label', 'Дата ' + entry.label);
          chipNode.addEventListener('click', () => {
            active = entry.iso;
            state.activeDates[stateKey] = active;
            refresh();
          });
        } else {
          const selected = datePicks.length > 0;
          chipNode.classList.toggle('is-selected', selected);
          chipNode.setAttribute('aria-pressed', selected ? 'true' : 'false');
          chipNode.setAttribute('aria-label', 'Дата ' + entry.label);
          chipNode.addEventListener('click', () => {
            togglePick({
              categoryId: card.categoryId,
              cardKey: card.key,
              title: card.title,
              emoji: card.emoji,
              categoryLabel: card.categoryLabel,
              meta: card.meta,
              date: entry.iso,
              dateLabel: entry.label,
              time: '',
              itemId: entry.times[0] ? entry.times[0].itemId : '',
              link: entry.link || '',
            });
            refresh();
          });
        }

        datesRow.append(chipNode);
      });

      if (card.hasTimes) {
        timesRow.innerHTML = '';
        const entry = activeEntry();

        entry.times.forEach((time) => {
          const chipNode = h('button', 'time-chip');
          chipNode.type = 'button';
          chipNode.textContent = time.value;

          const selected = hasPick(card.categoryId, card.key, entry.iso, time.value);
          chipNode.classList.toggle('is-selected', selected);
          chipNode.setAttribute('aria-pressed', selected ? 'true' : 'false');

          chipNode.addEventListener('click', () => {
            togglePick({
              categoryId: card.categoryId,
              cardKey: card.key,
              title: card.title,
              emoji: card.emoji,
              categoryLabel: card.categoryLabel,
              meta: card.meta,
              date: entry.iso,
              dateLabel: entry.label,
              time: time.value,
              itemId: time.itemId,
              link: time.link || entry.link || '',
            });
            refresh();
          });

          timesRow.append(chipNode);
        });
      }

      let linkEntry = activeEntry();
      if (!card.hasTimes) {
        const picked = cardPicks()[0];
        if (picked) {
          linkEntry = card.dates.find((entry) => entry.iso === picked.date) || linkEntry;
        }
      }

      if (linkEntry && linkEntry.link) {
        link.href = linkEntry.link;
        link.hidden = false;
      } else {
        link.removeAttribute('href');
        link.hidden = true;
      }

      const selected = cardPicks().length > 0;
      node.classList.toggle('is-selected', selected);
      check.classList.toggle('is-on', selected);
    }

    refresh();
    return node;
  }

  function detailGroupNode(group) {
    const section = h('section', 'detail-group');

    const title = h('h2', 'detail-group__title');
    const emoji = h('span');
    emoji.setAttribute('aria-hidden', 'true');
    emoji.textContent = group.emoji;
    title.append(emoji, document.createTextNode(group.label));

    const list = h('div', 'detail-group__options');
    group.cards.forEach((card) => list.append(detailCardNode(card)));

    section.append(title, list);
    return section;
  }

  function renderDetails() {
    const model = getDetailsModel();

    const card = h('section', 'card');
    card.append(pageHead('Что именно?', PH.alina, '50% 8%'));
    model.forEach((group) => card.append(detailGroupNode(group)));

    dom.view.append(card);

    const next = makeBtn({
      label: 'Дальше',
      icon: 'right',
      onClick: () => {
        prunePicks();
        go('summary');
      },
    });

    setActions([
      backButton(() => go(hasRestaurant() ? 'cuisine' : 'activities')),
      next,
    ]);
  }

  /* ------------------------------------------------------------------ */
  /* 13. Колесо                                                          */
  /* ------------------------------------------------------------------ */

  function renderWheel() {
    const card = h('section', 'card');
    card.append(pageHead('Доверимся колесу?', PH.him, '50% 4%'));

    let candidates = remainingActivities();

    if (!candidates.length) {
      const empty = h('p', 'empty');
      empty.textContent = 'Всё уже выбрано.';
      card.append(empty);
      dom.view.append(card);
      setActions([backButton(() => go('activities'))]);
      return;
    }

    const stage = h('div', 'wheel-stage');

    const canvas = h('canvas', 'wheel-canvas');
    canvas.width = 640;
    canvas.height = 640;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Колесо фортуны');

    const pointer = h('div', 'wheel-pointer');
    pointer.setAttribute('aria-hidden', 'true');

    const hub = h('div', 'wheel-hub');
    hub.setAttribute('aria-hidden', 'true');
    hub.textContent = '♥';

    stage.append(canvas, pointer, hub);

    const result = h('div', 'result');
    result.hidden = true;
    result.setAttribute('aria-live', 'polite');

    card.append(stage, result);
    dom.view.append(card);

    let wheel = null;
    let mode = 'spin';

    const primary = makeBtn({
      label: 'Крутить',
      onClick: () => {
        if (mode === 'done') {
          go('activities');
          return;
        }
        if (!wheel || !wheel.spin()) {
          toast('Секунду');
        }
      },
    });

    setActions([backButton(() => go('activities')), primary]);

    function buildWheel() {
      candidates = remainingActivities();
      const labels = candidates.map((option) => option.label);

      if (!wheel) {
        wheel = new window.FortuneWheel(canvas, {
          labels,
          onSpinStateChange: (spinning) => {
            primary.disabled = spinning;
            if (spinning) {
              setBtnLabel(primary, 'Крутится…');
            } else if (mode === 'spin') {
              setBtnLabel(primary, 'Крутить');
            }
          },
          onResult: handleResult,
        });
      } else {
        wheel.setLabels(labels);
      }
    }

    function showResult(option) {
      result.innerHTML = '';
      result.hidden = false;

      const kicker = h('span', 'result__kicker');
      kicker.textContent = 'Выпало';

      const name = h('strong', 'result__name');
      name.textContent = option.emoji + ' ' + option.label;

      const actions = h('div', 'result__actions');

      if (remainingActivities().length) {
        const again = h('button', 'text-btn');
        again.type = 'button';
        again.textContent = 'Ещё';
        again.addEventListener('click', () => {
          result.hidden = true;
          mode = 'spin';
          setBtnLabel(primary, 'Крутить');
          buildWheel();
          wheel.reset();
        });
        actions.append(again);
      }

      const undo = h('button', 'text-btn');
      undo.type = 'button';
      undo.textContent = 'Убрать';
      undo.addEventListener('click', () => {
        removeOption(state.activities, option.id);
        state.wheelPicks = state.wheelPicks.filter((id) => id !== option.id);
        result.hidden = true;
        mode = 'spin';
        setBtnLabel(primary, 'Крутить');
        buildWheel();
        wheel.reset();
        prunePicks();
      });
      actions.append(undo);

      result.append(kicker, name, actions);
    }

    function handleResult(label) {
      const option = candidates.find((item) => item.label === label);
      if (!option) return;

      if (!isSelected(state.activities, option.id)) state.activities.push(option);
      if (!state.wheelPicks.includes(option.id)) state.wheelPicks.push(option.id);

      mode = 'done';
      primary.disabled = false;
      setBtnLabel(primary, 'Готово');
      showResult(option);
    }

    buildWheel();
  }

  /* ------------------------------------------------------------------ */
  /* 14. Итог                                                            */
  /* ------------------------------------------------------------------ */

  function planRow(label, content, onEdit) {
    const row = h('div', 'plan__row');

    const name = h('span', 'plan__label');
    name.textContent = label;

    const value = h('div', 'plan__value');
    value.append(content);

    row.append(name, value);

    if (onEdit) {
      const edit = h('button', 'plan__edit');
      edit.type = 'button';
      edit.textContent = 'изменить';
      edit.addEventListener('click', onEdit);
      row.append(edit);
    }

    return row;
  }

  function tags(list) {
    const wrap = h('div');
    list.forEach((item) => {
      const tag = h('span', 'tag');
      tag.textContent = item.label;
      wrap.append(tag);
    });
    return wrap;
  }

  function plansContent() {
    const wrap = h('div');

    if (!state.activities.length) {
      const empty = h('span', 'plan__empty');
      empty.textContent = '—';
      wrap.append(empty);
      return wrap;
    }

    state.activities.forEach((activity) => {
      const activityPicks = state.picks.filter((pick) => pick.categoryId === activity.id);

      if (!activityPicks.length) {
        const tag = h('span', 'tag');
        tag.textContent = activity.emoji + ' ' + activity.label;
        wrap.append(tag);
        return;
      }

      const byCard = new Map();
      activityPicks.forEach((pick) => {
        if (!byCard.has(pick.cardKey)) byCard.set(pick.cardKey, []);
        byCard.get(pick.cardKey).push(pick);
      });

      byCard.forEach((cardPicks) => {
        const first = cardPicks[0];
        const block = h('div', 'picked');

        const category = h('span', 'picked__category');
        category.textContent = first.categoryLabel;

        const title = h('span', 'picked__title');
        title.textContent = first.title;

        block.append(category, title);

        if (first.meta && first.meta.length) {
          const meta = h('span', 'picked__meta');
          meta.textContent = first.meta
            .map((item) => item.label + ': ' + item.value)
            .join(' · ');
          block.append(meta);
        }

        const byDate = new Map();
        cardPicks.forEach((pick) => {
          if (!byDate.has(pick.date)) {
            byDate.set(pick.date, {
              date: pick.date,
              label: pick.dateLabel,
              times: [],
              link: pick.link || '',
            });
          }
          const entry = byDate.get(pick.date);
          if (pick.time) entry.times.push(pick.time);
          if (!entry.link && pick.link) entry.link = pick.link;
        });

        const sessions = h('div', 'picked__sessions');
        [...byDate.values()]
          .sort((a, b) => a.date.localeCompare(b.date))
          .forEach((entry) => {
            const row = h('div', 'picked__session');

            const label = h('span');
            label.textContent =
              entry.label + (entry.times.length ? ' — ' + entry.times.sort().join(', ') : '');

            row.append(label);

            if (entry.link) {
              const link = h('a', 'picked__link');
              link.href = entry.link;
              link.target = '_blank';
              link.rel = 'noopener noreferrer';
              link.textContent = 'Ссылка ↗';
              row.append(link);
            }

            sessions.append(row);
          });

        block.append(sessions);
        wrap.append(block);
      });
    });

    return wrap;
  }

  function cuisinesContent() {
    if (!state.cuisines.length) {
      const empty = h('span', 'plan__empty');
      empty.textContent = 'не важно';
      return empty;
    }
    return tags(state.cuisines);
  }

  function renderSummary() {
    const card = h('section', 'card');
    card.append(pageHead('Наш вечер', PH.us1, '50% 30%'));

    const plan = h('div', 'plan');
    plan.append(planRow('Даты', tags(state.dates), () => go('dates')));
    plan.append(
      planRow('Планы', plansContent(), () =>
        go(getDetailsModel().length ? 'details' : 'activities')
      )
    );
    if (hasRestaurant()) {
      plan.append(planRow('Кухня', cuisinesContent(), () => go('cuisine')));
    }
    card.append(plan);

    if (state.error) {
      const notice = h('div', 'notice');
      notice.textContent = 'Не получилось. Попробуй ещё раз.';
      card.append(notice);
    }

    dom.view.append(card);

    const send = makeBtn({
      label: state.error ? 'Попробовать снова' : state.sending ? 'Секунду…' : 'Готово',
      disabled: state.sending,
      onClick: () => doSend(send),
    });

    setActions([backButton(() => go(backFromSummary())), send]);
  }

  function successDateLabel() {
    if (state.picks.length) {
      const sorted = state.picks
        .slice()
        .sort((a, b) => a.date.localeCompare(b.date));
      return formatDate(sorted[0].date);
    }
    return state.dates.length ? state.dates[0].label : '';
  }

  function renderSuccess() {
    const card = h('section', 'card card--success');

    const photo = h('div', 'success__photo');
    const [img, fallback] = imageWithFallback(
      PH.us1,
      'success__img',
      'success__fallback',
      '♥',
      '',
      'eager'
    );
    img.style.objectPosition = '50% 35%';
    photo.append(img, fallback);
    card.append(photo);

    const title = h('h1', 'success__title');
    title.textContent = 'Жду тебя ❤️';
    card.append(title);

    const text = h('p', 'success__text');
    text.textContent = 'До встречи, Алина.';
    card.append(text);

    const date = successDateLabel();
    if (date) {
      const dateNode = h('span', 'success__date');
      dateNode.textContent = date;
      card.append(dateNode);
    }

    dom.view.append(card);
    setActions([makeBtn({ label: 'Начать заново', kind: 'secondary', onClick: resetAll })]);
  }

  /* ------------------------------------------------------------------ */
  /* 15. Отправка                                                        */
  /* ------------------------------------------------------------------ */

  async function doSend(button) {
    if (state.sending || state.sent) return;

    state.sending = true;
    state.error = '';
    button.disabled = true;
    setBtnLabel(button, 'Секунду…');

    const details = buildSendDetails();

    try {
      if (!window.DateInviteForm || typeof window.DateInviteForm.sendInvite !== 'function') {
        throw new Error('Модуль отправки не загружен');
      }

      await window.DateInviteForm.sendInvite({
        dates: state.dates.map((item) => item.label),
        activities: state.activities.map((item) => item.label),
        cuisines: state.cuisines.map((item) => item.label),
        wheel: state.wheelPicks.map((id) => labelOf(ACTIVITIES, id)).filter(Boolean),
        details,
      });

      state.sending = false;
      state.sent = true;
      state.view = 'success';
      render();
      scrollTop();
    } catch (error) {
      console.error('[invite] Не удалось отправить:', error);
      state.sending = false;
      state.error = 'failed';
      render();
      scrollTop();
    }
  }

  /* ------------------------------------------------------------------ */
  /* 16. Тема                                                            */
  /* ------------------------------------------------------------------ */

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);

    try {
      localStorage.setItem(CONFIG.themeKey, state.theme);
    } catch (error) {
      /* приватный режим */
    }

    dom.themeBtn.setAttribute(
      'aria-label',
      state.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'
    );

    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', state.theme === 'dark' ? '#121110' : '#F7F4EE');
      meta.removeAttribute('media');
    });
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(CONFIG.themeKey);
    } catch (error) {
      saved = null;
    }

    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    applyTheme(saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light');
  }

  /* ------------------------------------------------------------------ */
  /* 17. Старт                                                           */
  /* ------------------------------------------------------------------ */

  function cacheDom() {
    dom.view = document.getElementById('view');
    dom.actionbar = document.getElementById('actionbar');
    dom.actionbarInner = document.getElementById('actionbarInner');
    dom.themeBtn = document.getElementById('themeBtn');
    dom.toast = document.getElementById('toast');
  }

  function init() {
    cacheDom();
    initTheme();

    dom.themeBtn.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    render();
    dataPromise = loadData();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
