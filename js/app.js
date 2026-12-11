/* =========================================================================
   app.js — приглашение для Алины
   -------------------------------------------------------------------------
   Экраны:
     intro    — 4 фотокадра, переход по нажатию в любом месте
     dates    — даты (из data/options.json + своя дата)
     activities — чем займёмся (мультивыбор + колесо)
     cuisine  — кухня (если выбран ресторан)
     details  — конкретные варианты по каждой выбранной категории,
                отфильтрованные по выбранным датам
     wheel    — необязательное колесо фортуны
     summary  — итог и кнопка «Готово» (отправка скрыта от пользователя)
     success  — «Жду тебя ❤️»

   Все конкретные варианты (фильмы, рестораны, выставки и т.д.) лежат в
   data/options.json и содержат дату, ссылку и свои поля.
   ========================================================================= */

(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 1. Настройки, фотографии и данные                                  */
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
    {
      title: 'Привет,<br>Алина!',
      photo: PH.alina,
      pos: '50% 0%',
      emoji: '♥',
    },
    {
      title: 'Так как это<br>твой сайт,<br>я могу делать<br>на нём <em>что угодно</em>',
      photo: PH.us2,
      pos: '50% 30%',
      emoji: '♥',
    },
    {
      title: 'Поэтому я<br>спрошу<br>тебя…',
      photo: PH.us1,
      pos: '50% 35%',
      emoji: '♥',
    },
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
    details: {}, // categoryId -> itemId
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

  function photoBand(items) {
    const band = h('div', 'photo-band');
    items.forEach((item) => {
      const box = h('div', 'photo-band__item');
      const [img, fallback] = imageWithFallback(
        item.src,
        'photo-band__img',
        'photo-band__fallback',
        item.emoji || '♥',
        ''
      );
      if (item.pos) img.style.objectPosition = item.pos;
      box.append(img, fallback);
      band.append(box);
    });
    return band;
  }

  function h1(text) {
    const node = h('h1', 'h1');
    node.textContent = text;
    return node;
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
  /* 3. Даты и данные                                                    */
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
    for (let i = 1; i <= count; i += 1) {
      const date = new Date(base);
      date.setDate(base.getDate() + i);
      const iso =
        date.getFullYear() +
        '-' +
        pad(date.getMonth() + 1) +
        '-' +
        pad(date.getDate());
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
    return buildFallbackDates(6);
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

  /** Категории, для которых есть варианты на выбранные даты. */
  function getCategoryGroups() {
    if (!state.data || !state.data.categories) return [];

    const dateSet = new Set(selectedIsoDates());
    if (!dateSet.size) return [];

    const groups = [];

    state.activities.forEach((activity) => {
      const category = state.data.categories[activity.id];
      if (!category || !Array.isArray(category.items)) return;

      let items = category.items.filter((item) => dateSet.has(item.date));

      if (activity.id === 'restaurant' && state.cuisines.length) {
        const wanted = state.cuisines.map((cuisine) => cuisine.label.toLowerCase());
        const filtered = items.filter((item) => {
          const value = String(item.cuisine || '').toLowerCase();
          return wanted.some((cuisine) => value.includes(cuisine));
        });
        if (filtered.length) items = filtered;
      }

      if (!items.length) return;

      items = items
        .slice()
        .sort((a, b) => (a.date + ' ' + (a.time || '')).localeCompare(b.date + ' ' + (b.time || '')));

      groups.push({
        id: activity.id,
        label: category.label,
        emoji: category.emoji,
        fields: Array.isArray(category.fields) ? category.fields : [],
        items,
      });
    });

    return groups;
  }

  function getPickedDetails() {
    const groups = getCategoryGroups();
    const picked = [];

    Object.keys(state.details).forEach((categoryId) => {
      const group = groups.find((item) => item.id === categoryId);
      if (!group) return;
      const item = group.items.find((entry) => entry.id === state.details[categoryId]);
      if (!item) return;
      picked.push({
        categoryId,
        category: group.label,
        emoji: group.emoji,
        item,
        dateLabel: formatDate(item.date),
        fields: group.fields
          .map((field) => ({ label: field.label, value: item[field.key] }))
          .filter((field) => field.value),
      });
    });

    return picked;
  }

  function pruneDetails() {
    if (!state.data) return;
    const groups = getCategoryGroups();
    Object.keys(state.details).forEach((categoryId) => {
      const group = groups.find((item) => item.id === categoryId);
      if (!group || !group.items.some((item) => item.id === state.details[categoryId])) {
        delete state.details[categoryId];
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* 4. Шаги                                                             */
  /* ------------------------------------------------------------------ */

  function flowSteps() {
    const steps = [
      { id: 'dates', label: 'Даты' },
      { id: 'activities', label: 'Планы' },
    ];
    if (hasRestaurant()) steps.push({ id: 'cuisine', label: 'Кухня' });
    if (getCategoryGroups().length) steps.push({ id: 'details', label: 'Детали' });
    steps.push({ id: 'summary', label: 'Итог' });
    return steps;
  }

  function updateFlow() {
    const steps = flowSteps();
    const index = steps.findIndex((step) => step.id === state.view);

    if (index < 0) {
      dom.flow.hidden = true;
      return;
    }

    dom.flow.hidden = false;
    dom.flowStep.textContent = pad(index + 1) + ' / ' + pad(steps.length);
    dom.flowName.textContent = steps[index].label;
    dom.flowTrack.setAttribute('aria-valuemax', String(steps.length));
    dom.flowTrack.setAttribute('aria-valuenow', String(index + 1));
    dom.flowBar.style.width = ((index + 1) / steps.length) * 100 + '%';
  }

  /* ------------------------------------------------------------------ */
  /* 5. Маршрутизация                                                    */
  /* ------------------------------------------------------------------ */

  function render() {
    document.body.classList.toggle('is-intro', state.view === 'intro');

    dom.view.classList.remove('view--enter');
    dom.view.innerHTML = '';
    updateFlow();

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
    if (view === 'details' && !getCategoryGroups().length) view = 'summary';
    if (view === 'summary') pruneDetails();

    state.view = view;
    state.error = '';
    render();
    scrollTop();
  }

  function nextAfterActivities() {
    if (hasRestaurant()) return 'cuisine';
    return getCategoryGroups().length ? 'details' : 'summary';
  }

  function nextAfterCuisine() {
    return getCategoryGroups().length ? 'details' : 'summary';
  }

  function backFromSummary() {
    if (getCategoryGroups().length) return 'details';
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
    dom.flow.hidden = true;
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
    state.details = {};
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

    const top = h('div', 'intro__top');
    const counter = h('span', 'intro__counter');
    counter.textContent = pad(state.intro + 1) + ' / ' + pad(INTRO.length);
    top.append(counter);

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

    const bottom = h('div', 'intro__bottom');
    const dots = h('div', 'intro__dots');
    INTRO.forEach((_, index) => {
      const dot = h('span', 'intro__dot' + (index === state.intro ? ' is-active' : ''));
      dots.append(dot);
    });
    const next = h('span', 'intro__next');
    next.setAttribute('aria-hidden', 'true');
    next.insertAdjacentHTML('beforeend', ICONS.right);
    bottom.append(dots, next);

    section.append(top, titleNode, photo, bottom);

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
    card.append(
      photoBand([
        { src: PH.alina, pos: '50% 14%' },
        { src: PH.us1, pos: '50% 35%' },
      ])
    );
    card.append(h1('Когда тебе удобно?'));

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
        pruneDetails();
        go('activities');
      },
    });

    function refresh() {
      grid.innerHTML = '';
      getDateOptions().forEach((option) => {
        grid.append(
          dateCard(option, isSelected(state.dates, option.id), () => {
            toggleOption(state.dates, option);
            pruneDetails();
            refresh();
            updateFlow();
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
    card.append(
      photoBand([
        { src: PH.him, pos: '50% 16%' },
        { src: PH.us2, pos: '50% 30%' },
      ])
    );
    card.append(h1('Чем займёмся?'));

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
        pruneDetails();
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

            pruneDetails();
            refresh();
            updateFlow();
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
    card.append(
      photoBand([
        { src: PH.us1, pos: '50% 35%' },
        { src: PH.us3, pos: '50% 28%' },
      ])
    );
    card.append(h1('Какая кухня?'));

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
      pruneDetails();
      go(nextAfterCuisine());
    });
    skipRow.append(skip);
    card.append(skipRow);

    dom.view.append(card);

    const next = makeBtn({
      label: 'Дальше',
      icon: 'right',
      onClick: () => {
        pruneDetails();
        go(nextAfterCuisine());
      },
    });

    function refresh() {
      chips.innerHTML = '';
      CUISINES.forEach((option) => {
        chips.append(
          chip(option, isSelected(state.cuisines, option.id), () => {
            toggleOption(state.cuisines, option);
            pruneDetails();
            refresh();
            updateFlow();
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

  function detailGroupNode(group) {
    const section = h('section', 'detail-group');

    const title = h('h2', 'detail-group__title');
    const emoji = h('span');
    emoji.setAttribute('aria-hidden', 'true');
    emoji.textContent = group.emoji;
    title.append(emoji, document.createTextNode(group.label));

    const list = h('div', 'detail-group__options');
    const options = new Map();

    function refreshGroup() {
      options.forEach((option, itemId) => {
        const selected = state.details[group.id] === itemId;
        option.classList.toggle('is-selected', selected);
        const main = option.querySelector('.option__main');
        if (main) main.setAttribute('aria-pressed', selected ? 'true' : 'false');
      });
    }

    group.items.forEach((item) => {
      const option = h('div', 'option');

      const main = h('button', 'option__main');
      main.type = 'button';
      main.setAttribute('aria-pressed', 'false');

      const date = h('span', 'option__date');
      date.textContent = formatDate(item.date);

      const name = h('span', 'option__title');
      name.textContent = item.title;

      const meta = h('span', 'option__meta');
      group.fields.forEach((field) => {
        const value = item[field.key];
        if (!value) return;
        const row = h('span', 'meta');
        const label = h('span', 'meta__label');
        label.textContent = field.label;
        row.append(label, document.createTextNode(String(value)));
        meta.append(row);
      });

      main.append(date, name, meta);

      main.addEventListener('click', () => {
        if (state.details[group.id] === item.id) {
          delete state.details[group.id];
        } else {
          state.details[group.id] = item.id;
        }
        refreshGroup();
      });

      const link = h('a', 'option__link');
      link.href = item.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Ссылка ↗';

      const check = h('span', 'option__check');
      check.setAttribute('aria-hidden', 'true');
      check.textContent = '✓';

      option.append(main, link, check);
      options.set(item.id, option);
      list.append(option);
    });

    section.append(title, list);
    refreshGroup();
    return section;
  }

  function renderDetails() {
    const groups = getCategoryGroups();

    const card = h('section', 'card');
    card.append(
      photoBand([
        { src: PH.us2, pos: '50% 30%' },
        { src: PH.us3, pos: '50% 28%' },
      ])
    );
    card.append(h1('Что именно?'));

    groups.forEach((group) => card.append(detailGroupNode(group)));

    dom.view.append(card);

    const next = makeBtn({
      label: 'Дальше',
      icon: 'right',
      onClick: () => {
        pruneDetails();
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
    card.append(
      photoBand([
        { src: PH.us3, pos: '50% 28%' },
        { src: PH.alina, pos: '50% 14%' },
      ])
    );
    card.append(h1('Доверимся колесу?'));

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
        pruneDetails();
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
    const picked = getPickedDetails();

    state.activities.forEach((activity) => {
      const detail = picked.find((item) => item.categoryId === activity.id);

      if (!detail) {
        const tag = h('span', 'tag');
        tag.textContent = activity.emoji + ' ' + activity.label;
        wrap.append(tag);
        return;
      }

      const block = h('div', 'picked');
      const title = h('span', 'picked__title');
      title.textContent = detail.emoji + ' ' + detail.item.title;

      const meta = h('span', 'picked__meta');
      const fieldValues = detail.fields.map((field) => field.value).filter(Boolean);
      meta.textContent = detail.category + ' · ' + detail.dateLabel + (fieldValues.length ? ' · ' + fieldValues.join(' · ') : '');

      const link = h('a', 'picked__link');
      link.href = detail.item.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Ссылка ↗';

      block.append(title, meta, link);
      wrap.append(block);
    });

    if (!state.activities.length) {
      const empty = h('span', 'plan__empty');
      empty.textContent = '—';
      wrap.append(empty);
    }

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
    card.append(
      photoBand([
        { src: PH.alina, pos: '50% 14%' },
        { src: PH.him, pos: '50% 16%' },
        { src: PH.us1, pos: '50% 35%' },
      ])
    );
    card.append(h1('Наш вечер'));

    const plan = h('div', 'plan');
    plan.append(planRow('Даты', tags(state.dates), () => go('dates')));
    plan.append(planRow('Планы', plansContent(), () => go('activities')));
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
    const picked = getPickedDetails();
    if (picked.length) {
      const sorted = picked
        .slice()
        .sort((a, b) => String(a.item.date).localeCompare(String(b.item.date)));
      return formatDate(sorted[0].item.date);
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

    const details = getPickedDetails().map((detail) => ({
      category: detail.category,
      title: detail.item.title,
      date: detail.dateLabel,
      fields: detail.fields.map((field) => field.label + ': ' + field.value).join(', '),
      link: detail.item.link,
    }));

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
    dom.flow = document.getElementById('flow');
    dom.flowStep = document.getElementById('flowStep');
    dom.flowName = document.getElementById('flowName');
    dom.flowTrack = document.getElementById('flowTrack');
    dom.flowBar = document.getElementById('flowBar');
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
