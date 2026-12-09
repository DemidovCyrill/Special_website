/* =========================================================================
   app.js — логика приглашения
   -------------------------------------------------------------------------
   Экраны:
     greeting  — приветствие с фото и главной кнопкой
     dates     — выбор дней (готовые + своя дата)
     activities— выбор развлечений (+ необязательное колесо)
     cuisine   — кухня (только если выбран ресторан)
     summary   — итоговая карточка и отправка
     wheel     — необязательный экран колеса фортуны
     success   — «Жду тебя ❤️»

   Колесо НЕ является обязательным шагом: оно доступно кнопкой на экране
   «Планы», выбирает одно развлечение из ещё не отмеченных и добавляет его
   к общему списку. После этого можно крутить ещё или вернуться.
   ========================================================================= */

(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 1. Настройки и данные                                              */
  /* ------------------------------------------------------------------ */

  const CONFIG = {
    avatar: 'assets/photos/avatar.jpg',
    photoHero: 'assets/photos/photo1.jpg',
    photoSuccess: 'assets/photos/photo2.jpg',
    themeKey: 'romantic-invite.theme.v2',
    customMax: 60,
  };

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

  const DATE_OPTIONS = buildDateOptions(6);

  const ICONS = {
    right:
      '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h13M12.5 5.5L19 12l-6.5 6.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    left:
      '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19 12H6M11.5 5.5L5 12l6.5 6.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    sparkle:
      '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3l1.6 5.4L19 10l-5.4 1.6L12 17l-1.6-5.4L5 10l5.4-1.6L12 3z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  };

  const state = {
    view: 'greeting',
    dates: [],
    activities: [],
    cuisines: [],
    wheelPicks: [], // id развлечений, добавленных колесом
    sending: false,
    sent: false,
    error: '', // '' | 'missing-key' | 'failed'
    theme: 'light',
  };

  const dom = {};
  let toastTimer = null;

  /* ------------------------------------------------------------------ */
  /* 2. Утилиты                                                         */
  /* ------------------------------------------------------------------ */

  function h(tag, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  function capitalize(value) {
    const text = String(value);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  /** Ближайшие N дней: «Пт, 11 декабря» + части для карточки. */
  function buildDateOptions(count) {
    const weekFmt = new Intl.DateTimeFormat('ru-RU', { weekday: 'short' });
    // day + month вместе дают родительный падеж: «11 декабря», а не «11 декабрь»
    const monthFmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' });

    const base = new Date();
    base.setHours(12, 0, 0, 0);

    const options = [];
    for (let i = 1; i <= count; i += 1) {
      const date = new Date(base);
      date.setDate(base.getDate() + i);

      const weekday = weekFmt.format(date).replace(/\./g, '');
      const monthPart = monthFmt.formatToParts(date).find((part) => part.type === 'month');
      const month = monthPart ? monthPart.value : '';
      const iso = date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());

      options.push({
        id: 'date-' + iso,
        label: capitalize(weekday) + ', ' + date.getDate() + ' ' + month,
        weekday: weekday.toUpperCase(),
        day: String(date.getDate()),
        month,
        emoji: '📅',
        custom: false,
      });
    }
    return options;
  }

  function flowSteps() {
    const steps = [
      { id: 'dates', label: 'Даты' },
      { id: 'activities', label: 'Планы' },
    ];
    if (hasRestaurant()) steps.push({ id: 'cuisine', label: 'Кухня' });
    steps.push({ id: 'summary', label: 'Итог' });
    return steps;
  }

  function stepCaption(id) {
    const steps = flowSteps();
    const index = steps.findIndex((step) => step.id === id);
    if (index < 0) return '';
    return 'Шаг ' + (index + 1) + ' из ' + steps.length;
  }

  function hasRestaurant() {
    return state.activities.some((item) => item.id === 'restaurant');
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

  function remainingActivities() {
    return ACTIVITIES.filter((option) => !isSelected(state.activities, option.id));
  }

  function labelOf(list, id) {
    const found = list.find((item) => item.id === id);
    return found ? found.label : '';
  }

  /* ------------------------------------------------------------------ */
  /* 3. Мелкие конструкторы интерфейса                                  */
  /* ------------------------------------------------------------------ */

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
    if (!btn) return;
    const label = btn.querySelector('.btn__label');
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
      // Можно передать как готовую кнопку, так и описание для makeBtn
      const node = action instanceof HTMLElement ? action : makeBtn(action);
      dom.actionbarInner.append(node);
    });
  }

  function backButton(onClick, label) {
    return makeBtn({
      kind: 'secondary',
      icon: 'left',
      ariaLabel: label || 'Назад',
      onClick,
    });
  }

  function eyebrow(text, withSparkle) {
    const node = h('p', 'eyebrow');
    if (withSparkle) node.insertAdjacentHTML('beforeend', ICONS.sparkle);
    const span = h('span');
    span.textContent = text;
    node.append(span);
    return node;
  }

  function title(html) {
    const node = h('h1', 'h1');
    node.innerHTML = html;
    return node;
  }

  function lead(text) {
    const node = h('p', 'lead');
    node.textContent = text;
    return node;
  }

  function divider(text) {
    const node = h('div', 'divider');
    node.textContent = text;
    return node;
  }

  function toast(text) {
    dom.toast.textContent = text;
    dom.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => dom.toast.classList.remove('is-visible'), 2300);
  }

  /* ------------------------------------------------------------------ */
  /* 4. Фото с мягким fallback                                          */
  /* ------------------------------------------------------------------ */

  function imageWithFallback(src, imgClass, fallbackClass, emoji, alt) {
    const img = h('img', imgClass);
    img.alt = alt || '';
    img.addEventListener('error', () => img.classList.add('is-broken'));
    img.src = src;

    const fallback = h('span', fallbackClass);
    fallback.setAttribute('aria-hidden', 'true');
    fallback.textContent = emoji;

    return [img, fallback];
  }

  function polaroid(src, emoji, caption) {
    const figure = h('figure', 'polaroid');

    const tape = h('span', 'polaroid__tape');
    tape.setAttribute('aria-hidden', 'true');

    const photo = h('div', 'polaroid__photo');
    const [img, fallback] = imageWithFallback(src, 'polaroid__img', 'polaroid__fallback', emoji, 'Наше фото');
    photo.append(img, fallback);

    const sticker = h('span', 'polaroid__sticker');
    sticker.setAttribute('aria-hidden', 'true');
    sticker.textContent = '♥';

    const figcaption = h('figcaption', 'polaroid__caption');
    figcaption.textContent = caption;

    figure.append(tape, photo, sticker, figcaption);
    return figure;
  }

  /* ------------------------------------------------------------------ */
  /* 5. Выбор вариантов                                                 */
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

  /** Добавляет текст как свой вариант; возвращает статус операции. */
  function addCustomValue(key, rawText, emoji) {
    const text = String(rawText || '').trim().replace(/\s+/g, ' ').slice(0, CONFIG.customMax);
    if (!text) return 'empty';

    const list = state[key];
    const presets = key === 'dates' ? DATE_OPTIONS : key === 'activities' ? ACTIVITIES : CUISINES;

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

  /**
   * Блок «своя дата / свой вариант»: подпись, поле, кнопка и добавленные
   * варианты. Именно этот блок делает добавление своих дат очевидным.
   */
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
    input.setAttribute('aria-describedby', opts.id + '-hint');

    const add = h('button', 'custom__add');
    add.type = 'button';
    add.textContent = 'Добавить';

    row.append(input, add);

    const hint = h('p', 'custom__hint');
    hint.id = opts.id + '-hint';
    hint.textContent = opts.hint;

    const list = h('div', 'custom__list');

    wrap.append(label, row, hint, list);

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
        remove.setAttribute('aria-label', 'Убрать «' + item.label + '»');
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
        toast('Напиши вариант — и нажми «Добавить» 💛');
        return;
      }
      if (result === 'duplicate') {
        toast('Такой вариант уже есть 😊');
        return;
      }
      if (result === 'preset') {
        toast('Этот вариант уже был в списке — отметили его 😊');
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

    return {
      node: wrap,
      refreshList,
      focus: () => input.focus(),
    };
  }

  /* ------------------------------------------------------------------ */
  /* 6. Каркас: шаги, действия, переходы                                */
  /* ------------------------------------------------------------------ */

  function updateFlow() {
    const steps = flowSteps();
    const index = steps.findIndex((step) => step.id === state.view);

    if (index < 0) {
      dom.flow.hidden = true;
      return;
    }

    dom.flow.hidden = false;
    dom.stepper.innerHTML = '';

    steps.forEach((step, i) => {
      const item = h('li', 'step' + (i === index ? ' is-active' : '') + (i < index ? ' is-done' : ''));

      const num = h('span', 'step__num');
      num.textContent = i < index ? '✓' : String(i + 1);

      const text = h('span', 'step__label');
      text.textContent = step.label;

      item.append(num, text);
      dom.stepper.append(item);
    });

    dom.progress.setAttribute('aria-valuemax', String(steps.length));
    dom.progress.setAttribute('aria-valuenow', String(index + 1));
    dom.progressBar.style.width = ((index + 1) / steps.length) * 100 + '%';
  }

  function render() {
    dom.view.classList.remove('view--enter');
    dom.view.innerHTML = '';
    updateFlow();

    switch (state.view) {
      case 'greeting':
        renderGreeting();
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
        renderGreeting();
    }

    // Перезапускаем анимацию появления экрана
    void dom.view.offsetWidth;
    dom.view.classList.add('view--enter');
  }

  function go(view) {
    if (state.sending) return;
    state.view = view;
    state.error = '';
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function resetAll() {
    state.view = 'greeting';
    state.dates = [];
    state.activities = [];
    state.cuisines = [];
    state.wheelPicks = [];
    state.sending = false;
    state.sent = false;
    state.error = '';
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ------------------------------------------------------------------ */
  /* 7. Экран 1: приветствие                                            */
  /* ------------------------------------------------------------------ */

  function renderGreeting() {
    const card = h('section', 'card card--hero');
    const hero = h('div', 'hero');

    const copy = h('div', 'hero__copy');
    copy.append(eyebrow('лично для тебя', true));
    copy.append(title('Пойдём со мной<br>на <em>свидание</em>?'));
    copy.append(
      lead('Я всё придумал: дату, планы и что-нибудь вкусное. Осталось выбрать это вместе — займёт минуту 💫')
    );

    const art = h('div', 'hero__art');
    art.append(polaroid(CONFIG.photoHero, '💞', 'для тебя ✨'));

    hero.append(copy, art);
    card.append(hero);

    const note = h('p', 'hero__note');
    const noteStrong = h('strong');
    noteStrong.textContent = 'P.S. ';
    note.append(noteStrong, document.createTextNode('Тут есть колесо фортуны — если вдруг не сможешь выбрать 🎡'));
    card.append(note);

    dom.view.append(card);
    setActions([
      {
        label: 'Да, давай',
        icon: 'right',
        onClick: () => go('dates'),
      },
    ]);
  }

  /* ------------------------------------------------------------------ */
  /* 8. Экран 2: даты                                                   */
  /* ------------------------------------------------------------------ */

  function renderDates() {
    const card = h('section', 'card');
    card.append(eyebrow(stepCaption('dates') + ' · когда'));
    card.append(title('Когда тебе <em>удобно</em>?'));
    card.append(lead('Выбери один или несколько дней — я подстроюсь под любой.'));

    const grid = h('div', 'date-grid');
    card.append(grid);
    card.append(divider('или своя дата'));

    const nextBtn = makeBtn({
      label: 'Дальше',
      icon: 'right',
      onClick: () => go('activities'),
    });

    const custom = customBlock({
      key: 'dates',
      id: 'custom-date',
      label: 'Нет подходящего дня? Напиши свой',
      placeholder: 'в пятницу вечером',
      hint: 'Добавлю его к выбранным дням — можно написать как угодно.',
      emoji: '📅',
      onChange: () => refresh(),
    });

    card.append(custom.node);
    dom.view.append(card);

    function refresh() {
      grid.innerHTML = '';
      DATE_OPTIONS.forEach((option) => {
        grid.append(
          dateCard(option, isSelected(state.dates, option.id), () => {
            toggleOption(state.dates, option);
            refresh();
          })
        );
      });
      nextBtn.disabled = state.dates.length === 0;
    }

    refresh();
    setActions([backButton(() => go('greeting')), nextBtn]);
  }

  /* ------------------------------------------------------------------ */
  /* 9. Экран 3: развлечения                                            */
  /* ------------------------------------------------------------------ */

  function wheelTeaser(onClick) {
    const teaser = h('button', 'teaser');
    teaser.type = 'button';
    teaser.addEventListener('click', onClick);

    const emoji = h('span', 'teaser__emoji');
    emoji.setAttribute('aria-hidden', 'true');
    emoji.textContent = '🎡';

    const body = h('span', 'teaser__body');
    const titleNode = h('strong', 'teaser__title');
    titleNode.textContent = 'Не можешь выбрать?';
    const sub = h('span', 'teaser__sub');
    sub.textContent = 'Колесо выберет одно развлечение из оставшихся и добавит к планам.';
    body.append(titleNode, sub);

    const arrow = h('span', 'teaser__arrow');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.insertAdjacentHTML('beforeend', ICONS.right);

    teaser.append(emoji, body, arrow);
    return teaser;
  }

  function renderActivities() {
    const card = h('section', 'card');
    const eyebrowNode = eyebrow(stepCaption('activities') + ' · планы');
    card.append(eyebrowNode);
    card.append(title('Чем <em>займёмся</em>?'));
    card.append(lead('Отмечай всё, что хочется. Если не можешь выбрать — доверься колесу.'));

    const chips = h('div', 'chips');
    card.append(chips);

    const teaser = wheelTeaser(() => go('wheel'));
    card.append(teaser);

    card.append(divider('или свой вариант'));

    const nextBtn = makeBtn({
      label: 'Дальше',
      icon: 'right',
      onClick: () => {
        if (!hasRestaurant()) state.cuisines = [];
        go(hasRestaurant() ? 'cuisine' : 'summary');
      },
    });

    const custom = customBlock({
      key: 'activities',
      id: 'custom-activity',
      label: 'Своё занятие',
      placeholder: 'закат на крыше',
      hint: 'Добавлю его к планам — и оно попадёт в итоговое письмо.',
      emoji: '✨',
      onChange: () => refresh(),
    });

    card.append(custom.node);
    dom.view.append(card);

    function refresh() {
      chips.innerHTML = '';

      ACTIVITIES.forEach((option) => {
        chips.append(
          chip(option, isSelected(state.activities, option.id), () => {
            toggleOption(state.activities, option);

            // Если ресторан убрали — кухня больше не нужна
            if (!hasRestaurant()) state.cuisines = [];
            // Убрали добавленное колесом — убираем и из списка «выбрано колесом»
            if (!isSelected(state.activities, option.id)) {
              state.wheelPicks = state.wheelPicks.filter((id) => id !== option.id);
            }

            refresh();
          })
        );
      });

      nextBtn.disabled = state.activities.length === 0;
      teaser.hidden = remainingActivities().length === 0;

      // Количество шагов зависит от ресторана — обновляем и шаги, и подпись
      updateFlow();
      const caption = eyebrowNode.querySelector('span');
      if (caption) caption.textContent = stepCaption('activities') + ' · планы';
    }

    refresh();
    setActions([backButton(() => go('dates')), nextBtn]);
  }

  /* ------------------------------------------------------------------ */
  /* 10. Экран 4: кухня                                                 */
  /* ------------------------------------------------------------------ */

  function renderCuisine() {
    if (!hasRestaurant()) {
      state.view = 'activities';
      render();
      return;
    }

    const card = h('section', 'card');
    card.append(eyebrow(stepCaption('cuisine') + ' · вкусы'));
    card.append(title('А что <em>вкусненького</em>?'));
    card.append(lead('Выбери кухню — или оставь на мой вкус, я умею удивлять 😌'));

    const chips = h('div', 'chips');
    card.append(chips);
    card.append(divider('или свой вариант'));

    const nextBtn = makeBtn({
      label: 'Дальше',
      icon: 'right',
      onClick: () => go('summary'),
    });

    const custom = customBlock({
      key: 'cuisines',
      id: 'custom-cuisine',
      label: 'Своя кухня или блюдо',
      placeholder: 'паста или суши',
      hint: 'Добавлю к выбору — и в письме будет именно так.',
      emoji: '🍽️',
      onChange: () => refresh(),
    });

    card.append(custom.node);

    const skipRow = h('div', 'link-row');
    const skip = h('button', 'link-btn');
    skip.type = 'button';
    skip.textContent = 'Кухня не важна — доверюсь тебе';
    skip.addEventListener('click', () => {
      state.cuisines = [];
      go('summary');
    });
    skipRow.append(skip);
    card.append(skipRow);

    dom.view.append(card);

    function refresh() {
      chips.innerHTML = '';
      CUISINES.forEach((option) => {
        chips.append(
          chip(option, isSelected(state.cuisines, option.id), () => {
            toggleOption(state.cuisines, option);
            refresh();
          })
        );
      });
    }

    refresh();
    setActions([backButton(() => go('activities')), nextBtn]);
  }

  /* ------------------------------------------------------------------ */
  /* 11. Экран колеса (необязательный)                                  */
  /* ------------------------------------------------------------------ */

  function emptyBlock(emoji, text) {
    const box = h('div', 'empty');
    const icon = h('span', 'empty__emoji');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = emoji;
    const paragraph = h('p');
    paragraph.textContent = text;
    box.append(icon, paragraph);
    return box;
  }

  function renderWheel() {
    const card = h('section', 'card');
    card.append(eyebrow('необязательный шаг · фортуна', true));
    card.append(title('Доверимся <em>колесу</em>?'));
    card.append(
      lead('Оно выберет одно развлечение из тех, что ты ещё не отметила, и добавит его к планам вечера.')
    );

    let candidates = remainingActivities();

    if (!candidates.length) {
      card.append(emptyBlock('✨', 'Ты уже выбрала всё, что было в списке. Колесу нечего предложить 😊'));
      dom.view.append(card);
      setActions([backButton(() => go('activities'), 'К выбору')]);
      return;
    }

    const stage = h('div', 'wheel-stage');

    const canvas = h('canvas', 'wheel-canvas');
    canvas.width = 640;
    canvas.height = 640;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Колесо фортуны с оставшимися развлечениями');

    const pointer = h('div', 'wheel-pointer');
    pointer.setAttribute('aria-hidden', 'true');

    const hub = h('div', 'wheel-hub');
    hub.setAttribute('aria-hidden', 'true');
    hub.textContent = '❤️';

    stage.append(canvas, pointer, hub);

    const note = h('p', 'wheel-note');
    const result = h('div', 'result');
    result.hidden = true;
    result.setAttribute('aria-live', 'polite');

    card.append(stage, note, result);
    dom.view.append(card);

    let wheel = null;
    let mode = 'spin';

    const primary = makeBtn({
      label: 'Крутить 🎡',
      onClick: () => {
        if (mode === 'done') {
          go('activities');
          return;
        }
        if (!wheel || !wheel.spin()) {
          toast('Секунду, колесо уже крутится 😊');
        }
      },
    });

    setActions([backButton(() => go('activities'), 'К выбору'), primary]);

    function updateNote() {
      candidates = remainingActivities();
      note.textContent = candidates.length
        ? 'В колесе только то, что ты ещё не выбрала. Осталось вариантов: ' + candidates.length
        : 'Все варианты уже в планах — можно возвращаться 😊';
    }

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
              setBtnLabel(primary, 'Крутить 🎡');
            }
          },
          onResult: handleResult,
        });
      } else {
        wheel.setLabels(labels);
      }

      updateNote();
    }

    function showResult(option) {
      result.innerHTML = '';
      result.hidden = false;

      const kicker = h('span', 'result__kicker');
      kicker.textContent = 'выпало';

      const name = h('strong', 'result__name');
      name.textContent = option.emoji + ' ' + option.label;

      const sub = h('span', 'result__sub');
      sub.textContent = 'Добавили к планам вечера';

      const actions = h('div', 'result__actions');

      if (remainingActivities().length) {
        const again = h('button', 'btn btn--secondary btn--sm');
        again.type = 'button';
        again.textContent = 'Крутить ещё';
        again.addEventListener('click', () => {
          result.hidden = true;
          mode = 'spin';
          setBtnLabel(primary, 'Крутить 🎡');
          buildWheel();
          wheel.reset();
        });
        actions.append(again);
      }

      const undo = h('button', 'link-btn');
      undo.type = 'button';
      undo.textContent = 'Убрать из планов';
      undo.addEventListener('click', () => {
        removeOption(state.activities, option.id);
        state.wheelPicks = state.wheelPicks.filter((id) => id !== option.id);
        result.hidden = true;
        mode = 'spin';
        setBtnLabel(primary, 'Крутить 🎡');
        buildWheel();
        wheel.reset();
        toast('Убрали — можно крутить снова');
      });
      actions.append(undo);

      result.append(kicker, name, sub, actions);
    }

    function handleResult(label) {
      const option = candidates.find((item) => item.label === label);
      if (!option) return;

      if (!isSelected(state.activities, option.id)) state.activities.push(option);
      if (!state.wheelPicks.includes(option.id)) state.wheelPicks.push(option.id);

      mode = 'done';
      primary.disabled = false;
      setBtnLabel(primary, 'Готово');
      updateNote();
      showResult(option);
    }

    buildWheel();
  }

  /* ------------------------------------------------------------------ */
  /* 12. Экран 5: итог и отправка                                       */
  /* ------------------------------------------------------------------ */

  function planText(text) {
    const value = h('div', 'plan__value');
    const span = h('span', 'plan__text');
    span.textContent = text;
    value.append(span);
    return value;
  }

  function tags(list, isWheelPick) {
    const value = h('div', 'plan__value');

    list.forEach((item) => {
      const mark = typeof isWheelPick === 'function' && isWheelPick(item);
      const tag = h('span', 'tag' + (mark ? ' tag--wheel' : ''));
      tag.textContent = (mark ? '🎡 ' : '') + item.label;
      value.append(tag);
    });

    return value;
  }

  function planRow(icon, label, valueNode, onEdit) {
    const row = h('div', 'plan__row');

    const iconNode = h('span', 'plan__icon');
    iconNode.setAttribute('aria-hidden', 'true');
    iconNode.textContent = icon;

    const body = h('div', 'plan__body');
    const labelNode = h('span', 'plan__label');
    labelNode.textContent = label;
    body.append(labelNode, valueNode);

    row.append(iconNode, body);

    if (onEdit) {
      const edit = h('button', 'plan__edit');
      edit.type = 'button';
      edit.textContent = 'изменить';
      edit.addEventListener('click', onEdit);
      row.append(edit);
    }

    return row;
  }

  function errorBlock(kind) {
    const box = h('div', 'notice');

    const strong = h('strong');
    strong.textContent = 'Письмо не улетело 😢';

    const text = h('span');
    text.textContent =
      kind === 'missing-key'
        ? 'Похоже, я забыл настроить почту. Попробуй ещё раз чуть позже — а я уже жду тебя ❤️'
        : 'Связь подвела. Попробуй отправить ещё раз — я никуда не спешу.';

    box.append(strong, text);
    return box;
  }

  function renderSummary() {
    const card = h('section', 'card');
    card.append(eyebrow(stepCaption('summary') + ' · финал'));
    card.append(title('Наш <em>вечер</em>'));
    card.append(lead('Проверь, всё ли нравится. Если да — отправляй.'));

    const privacy = h('p', 'plan__note');
    privacy.textContent = 'Ответ придёт мне на почту — и я всё устрою ❤️';
    card.append(privacy);

    if (state.wheelPicks.length) {
      const wheelNote = h('p', 'plan__note');
      wheelNote.textContent =
        '🎡 Так отмечены развлечения, которые выбрало колесо — их можно убрать в «Планах».';
      card.append(wheelNote);
    }

    const plan = h('div', 'plan');
    plan.append(planRow('📅', 'Когда', tags(state.dates), () => go('dates')));
    plan.append(
      planRow(
        '✨',
        'Планы',
        tags(state.activities, (item) => state.wheelPicks.includes(item.id)),
        () => go('activities')
      )
    );

    if (hasRestaurant()) {
      plan.append(
        planRow(
          '🍽️',
          'Кухня',
          state.cuisines.length ? tags(state.cuisines) : planText('на твой вкус'),
          () => go('cuisine')
        )
      );
    }

    card.append(plan);

    if (state.error) card.append(errorBlock(state.error));

    if (state.sending) {
      const sending = h('p', 'sending');
      sending.textContent = 'Отправляю письмо…';
      card.append(sending);
    }

    const send = makeBtn({
      label: state.error ? 'Попробовать снова' : 'Отправить 💌',
      onClick: () => doSend(send),
      disabled: state.sending,
    });

    dom.view.append(card);
    setActions([backButton(() => go(hasRestaurant() ? 'cuisine' : 'activities')), send]);
  }

  async function doSend(button) {
    if (state.sending || state.sent) return;

    state.sending = true;
    state.error = '';
    button.disabled = true;
    setBtnLabel(button, 'Отправляю…');

    const currentCard = dom.view.querySelector('.card');
    if (currentCard) {
      const sending = h('p', 'sending');
      sending.textContent = 'Отправляю письмо…';
      currentCard.append(sending);
    }

    try {
      if (!window.DateInviteForm || typeof window.DateInviteForm.sendInvite !== 'function') {
        throw new Error('Модуль отправки не загружен');
      }

      await window.DateInviteForm.sendInvite({
        dates: state.dates.map((item) => item.label),
        activities: state.activities.map((item) => item.label),
        cuisines: state.cuisines.map((item) => item.label),
        wheel: state.wheelPicks.map((id) => labelOf(ACTIVITIES, id)).filter(Boolean),
      });

      state.sending = false;
      state.sent = true;
      state.view = 'success';
      render();
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (error) {
      if (error && error.code === 'missing-key') {
        console.error(
          '[Приглашение] Web3Forms Access Key не настроен. Вставьте ключ в js/form-handler.js.'
        );
      } else {
        console.error('[Приглашение] Не удалось отправить письмо:', error);
      }

      state.sending = false;
      state.error = error && error.code === 'missing-key' ? 'missing-key' : 'failed';
      render();
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  /* ------------------------------------------------------------------ */
  /* 13. Экран успеха                                                   */
  /* ------------------------------------------------------------------ */

  function renderSuccess() {
    const card = h('section', 'card card--success');

    const confetti = h('div', 'confetti');
    confetti.setAttribute('aria-hidden', 'true');
    ['❤️', '💗', '💕', '❤️', '💖', '💗'].forEach((heart) => {
      const span = h('span');
      span.textContent = heart;
      confetti.append(span);
    });
    card.append(confetti);

    const photo = h('div', 'success__photo');
    const [img, fallback] = imageWithFallback(
      CONFIG.photoSuccess,
      'success__img',
      'success__photo-fallback',
      '💖',
      'Фото'
    );
    photo.append(img, fallback);
    card.append(photo);

    const successTitle = h('h1', 'success__title');
    successTitle.textContent = 'Жду тебя ❤️';
    card.append(successTitle);

    const text = h('p', 'success__text');
    text.textContent = 'Письмо уже у меня. Не опаздывай — я буду считать минуты 😊';
    card.append(text);

    if (state.dates.length) {
      const first = state.dates[0].label;
      const rest = state.dates.length > 1 ? ' (+' + (state.dates.length - 1) + ')' : '';
      const date = h('span', 'success__date');
      date.textContent = 'До встречи: ' + first + rest;
      card.append(date);
    }

    dom.view.append(card);
    setActions([{ label: 'Начать заново', kind: 'secondary', onClick: resetAll }]);
  }

  /* ------------------------------------------------------------------ */
  /* 14. Тема                                                           */
  /* ------------------------------------------------------------------ */

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);

    try {
      localStorage.setItem(CONFIG.themeKey, state.theme);
    } catch (error) {
      /* приватный режим — просто не сохраняем */
    }

    dom.themeBtn.setAttribute(
      'aria-label',
      state.theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'
    );

    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', state.theme === 'dark' ? '#1B1314' : '#FCF3E7');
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
  /* 15. Инициализация                                                  */
  /* ------------------------------------------------------------------ */

  function cacheDom() {
    dom.view = document.getElementById('view');
    dom.flow = document.getElementById('flow');
    dom.stepper = document.getElementById('stepper');
    dom.progress = document.getElementById('progress');
    dom.progressBar = document.getElementById('progressBar');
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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
