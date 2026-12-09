/* =========================================================================
   app.js — вся логика приглашения
   -------------------------------------------------------------------------
   Шесть экранов живут в одном «чате»:
     1. Приветствие
     2. Выбор даты (мультивыбор + свой вариант)
     3. Выбор развлечений (мультивыбор + свой вариант)
     4. Выбор кухни (только если выбран ресторан)
     5. Колесо фортуны (необязательный шаг)
     6. Итоговая карточка и отправка на почту

   Состояние хранится в объекте state. Любой переход между экранами —
   это полная перерисовка ленты сообщений из state (см. renderStep).
   Так «история чата» всегда выглядит согласованно: ответы девушки
   показаны исходящими пузырями, а текущий шаг — панелью с выбором.
   ========================================================================= */

(function () {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* 1. Настройки: тексты, фото, варианты                                */
  /* ------------------------------------------------------------------ */

  const CONFIG = {
    // Фото: замените файлы в assets/photos/ (все необязательны)
    avatar: 'assets/photos/avatar.jpg',
    bubbleAvatar: 'assets/photos/photo2.jpg',
    greetingPhoto: 'assets/photos/photo1.jpg',

    themeStorageKey: 'romantic-invite.theme',
    // Небольшая пауза «печатает…» при первом открытии, чтобы чат ожил
    typingDelay: 850,
  };

  const EMOJI = {
    dates: '📅',
    activities: '✨',
    cuisines: '🍽️',
  };

  // Готовые варианты развлечений. Можно свободно менять/добавлять:
  // id должен быть уникальным, label — то, что увидит девушка.
  const ACTIVITY_OPTIONS = [
    { id: 'cinema', emoji: '🎬', label: 'Кино' },
    { id: 'restaurant', emoji: '🍽️', label: 'Ресторан' },
    { id: 'games', emoji: '🎲', label: 'Игры на планшете' },
    { id: 'expo', emoji: '🖼️', label: 'Выставка' },
    { id: 'walk', emoji: '🌳', label: 'Прогулка' },
    { id: 'coffee', emoji: '☕', label: 'Кофе и десерты' },
    { id: 'bowling', emoji: '🎳', label: 'Боулинг' },
  ].map((item) => ({ ...item, custom: false }));

  const CUISINE_OPTIONS = [
    { id: 'italian', emoji: '🍝', label: 'Итальянская' },
    { id: 'japanese', emoji: '🍣', label: 'Японская' },
    { id: 'georgian', emoji: '🥟', label: 'Грузинская' },
    { id: 'russian', emoji: '🥘', label: 'Русская' },
    { id: 'mexican', emoji: '🌮', label: 'Мексиканская' },
    { id: 'asian', emoji: '🍜', label: 'Азиатская' },
    { id: 'dessert', emoji: '🍰', label: 'Только десерты' },
  ].map((item) => ({ ...item, custom: false }));

  // Даты считаем от сегодняшнего дня — список всегда актуальный
  const DATE_OPTIONS = buildDateOptions(6);

  /* ------------------------------------------------------------------ */
  /* 2. Состояние и DOM                                                  */
  /* ------------------------------------------------------------------ */

  const state = {
    step: 1,
    dates: [], // [{ id, label, emoji, custom }]
    activities: [],
    cuisines: [],
    wheelResult: '',
    sent: false,
    sending: false,
    error: '', // '' | 'missing-key' | 'send-failed'
    theme: 'light',
  };

  const dom = {};
  let activeChoice = null; // текущий экран выбора для поля «свой вариант»
  let wheelRef = null; // экземпляр колеса (чтобы остановить анимацию)
  let toastTimer = null;
  let msgIndex = 0; // для каскадного появления сообщений

  /* ------------------------------------------------------------------ */
  /* 3. Вспомогательные функции                                          */
  /* ------------------------------------------------------------------ */

  /** Быстрое создание элемента: h('div', 'класс'). */
  function h(tag, className) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    return node;
  }

  /** Заглавная первая буква: «сб, 13 декабря» → «Сб, 13 декабря». */
  function capitalize(value) {
    const text = String(value);
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  /** Текущее время в формате ЧЧ:ММ — как в Telegram у пузыря. */
  function nowTime() {
    return new Date().toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  /** Ближайшие N дней в виде готовых вариантов даты. */
  function buildDateOptions(count) {
    const formatter = new Intl.DateTimeFormat('ru-RU', {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
    });

    const base = new Date();
    base.setHours(12, 0, 0, 0);

    const options = [];
    for (let i = 1; i <= count; i += 1) {
      const date = new Date(base);
      date.setDate(base.getDate() + i);
      const iso = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, '0'),
        String(date.getDate()).padStart(2, '0'),
      ].join('-');

      options.push({
        id: 'date-' + iso,
        label: capitalize(formatter.format(date)),
        emoji: EMOJI.dates,
        custom: false,
      });
    }
    return options;
  }

  /** Задержка появления сообщения — лёгкий «каскад» как в живом чате. */
  function nextDelay() {
    const delay = Math.min(msgIndex * 45, 320);
    msgIndex += 1;
    return delay;
  }

  function cacheDom() {
    dom.phone = document.getElementById('phone');
    dom.chat = document.getElementById('chat');
    dom.composer = document.getElementById('composer');
    dom.customInput = document.getElementById('customInput');
    dom.customAdd = document.getElementById('customAdd');
    dom.themeBtn = document.getElementById('themeBtn');
    dom.backBtn = document.getElementById('backBtn');
    dom.status = document.getElementById('statusText');
  }

  /* ------------------------------------------------------------------ */
  /* 4. Аватары и фото с «мягким» fallback                               */
  /* ------------------------------------------------------------------ */

  /**
   * Аватар: пытается загрузить фото, а если файла нет — показывает эмодзи
   * на градиенте. Сайт никогда не выглядит сломанным.
   */
  function makeAvatar(src, emoji, className) {
    const avatar = h('span', 'avatar' + (className ? ' ' + className : ''));

    const img = h('img', 'avatar__img');
    img.alt = '';
    img.loading = 'lazy';
    img.addEventListener('error', () => img.classList.add('is-broken'));
    img.src = src;

    const fallback = h('span', 'avatar__fallback');
    fallback.setAttribute('aria-hidden', 'true');
    fallback.textContent = emoji;

    avatar.append(img, fallback);
    return avatar;
  }

  /** Фото в пузыре сообщения: при отсутствии файла — градиент и эмодзи. */
  function makePhoto(src, emoji) {
    const photo = h('div', 'photo');

    const img = h('img', 'photo__img');
    img.alt = 'Наше фото';
    img.loading = 'lazy';
    img.addEventListener('error', () => img.classList.add('is-broken'));
    img.src = src;

    const fallback = h('span', 'photo__fallback');
    fallback.setAttribute('aria-hidden', 'true');
    fallback.textContent = emoji;

    photo.append(img, fallback);
    return photo;
  }

  /* ------------------------------------------------------------------ */
  /* 5. Рендер сообщений                                                 */
  /* ------------------------------------------------------------------ */

  function resetChat() {
    dom.chat.innerHTML = '';
    msgIndex = 0;
  }

  /**
   * Основной конструктор сообщения.
   * opts: { dir, text, avatar, cont, panel, extraClass, noMeta }
   */
  function addMessage(opts) {
    const {
      dir = 'in',
      text = '',
      avatar = false,
      cont = false,
      panel = null,
      extraClass = '',
      noMeta = false,
    } = opts;

    const wrap = h('div', 'msg msg--' + dir);

    // Панель с кнопками занимает всю ширину ленты — как клавиатура в Telegram
    if (panel) wrap.classList.add('msg--panel');

    if (dir === 'in') {
      if (avatar) {
        wrap.append(makeAvatar(CONFIG.bubbleAvatar, '💖', 'avatar--xs'));
      } else if (cont) {
        wrap.classList.add('msg--cont');
      }
    }

    const bubble = h('div', 'bubble bubble--' + dir + (extraClass ? ' ' + extraClass : ''));

    if (panel) {
      bubble.append(panel);
    } else {
      bubble.append(document.createTextNode(text));
    }

    if (!noMeta) {
      const meta = h('span', 'bubble__meta');
      meta.textContent = nowTime();
      bubble.append(meta);
    }

    wrap.append(bubble);
    wrap.style.animationDelay = nextDelay() + 'ms';
    dom.chat.append(wrap);
    return bubble;
  }

  function addIncoming(text, opts) {
    return addMessage(Object.assign({ dir: 'in', text }, opts || {}));
  }

  function addOutgoing(text) {
    return addMessage({ dir: 'out', text });
  }

  /** Панель с интерактивом (чипсы, кнопки, колесо) — отдельный пузырь. */
  function addPanel(panel, extraClass) {
    return addMessage({
      dir: 'in',
      panel,
      noMeta: true,
      extraClass: extraClass || 'bubble--panel',
    });
  }

  /** Фото-сообщение с подписью. */
  function addPhotoMessage(src, emoji, caption) {
    const wrap = h('div', 'msg msg--in msg--cont');
    const bubble = h('div', 'bubble bubble--in bubble--photo');

    bubble.append(makePhoto(src, emoji));

    const cap = h('p', 'photo__caption');
    cap.textContent = caption;
    bubble.append(cap);

    const meta = h('span', 'bubble__meta');
    meta.textContent = nowTime();
    bubble.append(meta);

    wrap.append(bubble);
    wrap.style.animationDelay = nextDelay() + 'ms';
    dom.chat.append(wrap);
  }

  function addDateSeparator() {
    const separator = h('div', 'chat__date');
    const label = h('span');
    label.textContent = 'Сегодня';
    separator.append(label);
    separator.style.animationDelay = nextDelay() + 'ms';
    dom.chat.append(separator);
  }

  function hintNode(text) {
    const hint = h('p', 'panel__hint');
    hint.textContent = text;
    return hint;
  }

  /** Кнопка. modifier — btn--primary / btn--cta / btn--soft / btn--ghost. */
  function makeBtn(label, modifier, onClick, options) {
    const settings = options || {};
    const btn = h('button', 'btn ' + modifier + (settings.block === false ? '' : ' btn--block'));
    btn.type = 'button';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  /** Прогресс-точки «печатает…». */
  function showTyping(statusText) {
    if (statusText) dom.status.textContent = statusText;

    const wrap = h('div', 'msg msg--in');
    wrap.append(makeAvatar(CONFIG.bubbleAvatar, '💖', 'avatar--xs'));

    const bubble = h('div', 'bubble bubble--in bubble--typing');
    const typing = h('span', 'typing');
    typing.setAttribute('aria-label', 'печатает');
    typing.append(h('span'), h('span'), h('span'));
    bubble.append(typing);

    wrap.append(bubble);
    dom.chat.append(wrap);
    scrollToEnd('auto');
  }

  function scrollToEnd(behavior) {
    // rAF — чтобы дождаться пересчёта высоты после вставки DOM
    requestAnimationFrame(() => {
      dom.chat.scrollTo({
        top: dom.chat.scrollHeight,
        behavior: behavior || 'auto',
      });
    });
  }

  function scrollToTop() {
    requestAnimationFrame(() => {
      dom.chat.scrollTop = 0;
    });
  }

  /** Короткая подсказка над полем ввода. */
  function toast(message) {
    let node = dom.phone.querySelector('.toast');
    if (!node) {
      node = h('div', 'toast');
      node.setAttribute('role', 'status');
      dom.phone.append(node);
    }
    node.textContent = message;
    node.classList.add('is-visible');

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => node.classList.remove('is-visible'), 2200);
  }

  /* ------------------------------------------------------------------ */
  /* 6. Общие блоки интерфейса                                           */
  /* ------------------------------------------------------------------ */

  function hasRestaurant() {
    return state.activities.some((item) => item.id === 'restaurant');
  }

  function chipNode(option, pressed, onToggle) {
    const chip = h('button', 'chip' + (option.custom ? ' chip--custom' : ''));
    chip.type = 'button';
    chip.setAttribute('aria-pressed', pressed ? 'true' : 'false');

    if (option.emoji) {
      const emoji = h('span', 'chip__emoji');
      emoji.setAttribute('aria-hidden', 'true');
      emoji.textContent = option.emoji;
      chip.append(emoji);
    }

    const label = h('span', 'chip__label');
    label.textContent = option.label;
    chip.append(label);

    // У своих вариантов показываем крестик — им же можно снять выбор
    if (option.custom) {
      const remove = h('span', 'chip__x');
      remove.setAttribute('aria-hidden', 'true');
      remove.textContent = '×';
      chip.append(remove);
    }

    chip.addEventListener('click', onToggle);
    return chip;
  }

  /**
   * Универсальный экран выбора: вступление, чипсы, свои варианты, кнопки.
   */
  function renderChoiceStep(cfg) {
    cfg.intro.forEach((text, index) => {
      addIncoming(text, { avatar: index === 0, cont: index > 0 });
    });

    const panel = h('div', 'panel');
    panel.append(hintNode(cfg.hintText));

    const chips = h('div', 'chips');
    const actions = h('div', 'panel__actions');
    panel.append(chips, actions);

    let nextBtn = null;
    if (cfg.nextLabel) {
      nextBtn = makeBtn(cfg.nextLabel, 'btn--primary', () => {
        if (!cfg.allowEmpty && list.length === 0) {
          toast('Выбери хотя бы один вариант 💛');
          return;
        }
        cfg.onNext();
      });
      actions.append(nextBtn);
    }

    if (cfg.onSkip) {
      actions.append(makeBtn(cfg.skipLabel || 'Пропустить', 'btn--ghost', cfg.onSkip));
    }

    addPanel(panel);

    const list = state[cfg.listKey];

    function refresh() {
      chips.innerHTML = '';

      // Сначала готовые варианты — в заданном порядке
      cfg.options.forEach((option) => {
        const pressed = list.some((item) => item.id === option.id);
        chips.append(chipNode(option, pressed, () => toggle(option)));
      });

      // Затем всё, что девушка добавила сама
      list
        .filter((item) => item.custom)
        .forEach((option) => {
          chips.append(chipNode(option, true, () => toggle(option)));
        });

      if (nextBtn) {
        nextBtn.disabled = !cfg.allowEmpty && list.length === 0;
      }
    }

    function toggle(option) {
      const index = list.findIndex((item) => item.id === option.id);
      if (index >= 0) {
        list.splice(index, 1);
      } else {
        list.push(option);
      }
      refresh();
    }

    refresh();

    // Запоминаем, куда добавлять «свой вариант» из нижнего поля
    activeChoice = {
      listKey: cfg.listKey,
      options: cfg.options,
      placeholder: cfg.placeholder || 'Добавить свой вариант…',
      emoji: cfg.customEmoji || '💛',
      refresh,
    };
    syncComposer();
  }

  /** Добавляет текст из нижнего поля как выбранный чипс. */
  function addCustomOption() {
    if (!activeChoice) return;

    const raw = dom.customInput.value.trim().replace(/\s+/g, ' ');
    if (!raw) {
      dom.customInput.focus();
      return;
    }

    const text = raw.slice(0, 60);
    const list = state[activeChoice.listKey];

    // Если такой вариант уже есть среди готовых — просто отмечаем его
    const preset = activeChoice.options.find(
      (option) => option.label.toLowerCase() === text.toLowerCase()
    );
    if (preset) {
      if (!list.some((item) => item.id === preset.id)) list.push(preset);
      dom.customInput.value = '';
      activeChoice.refresh();
      toast('Этот вариант уже был — отметили 😊');
      return;
    }

    const id = 'custom:' + text.toLowerCase();
    if (list.some((item) => item.id === id)) {
      toast('Такой вариант уже добавлен 😊');
      return;
    }

    list.push({ id, label: text, emoji: activeChoice.emoji, custom: true });
    dom.customInput.value = '';
    activeChoice.refresh();
    dom.customInput.focus();
    scrollToEnd('smooth');
  }

  function syncComposer() {
    const isChoiceScreen = activeChoice !== null;
    dom.composer.hidden = !isChoiceScreen;

    if (isChoiceScreen) {
      dom.customInput.placeholder = activeChoice.placeholder;
    } else {
      dom.customInput.value = '';
    }
  }

  /* ------------------------------------------------------------------ */
  /* 7. Экраны                                                           */
  /* ------------------------------------------------------------------ */

  /** Приветствие. compact = true — короткая версия для истории чата. */
  function renderGreetingMessages(compact) {
    addIncoming('Привет, солнышко ☀️', { avatar: true });
    addIncoming('У меня к тебе один очень важный вопрос 🙈', { cont: true });

    if (!compact) {
      addPhotoMessage(
        CONFIG.greetingPhoto,
        '💞',
        'Немного атмосферы для настроения ✨'
      );
    }

    addIncoming('Устроим свидание? Только ты, я и что-нибудь очень вкусное 💛', {
      avatar: true,
    });
  }
  function renderStartPanel() {
    const panel = h('div', 'panel');
    panel.append(hintNode('Это займёт минуту — обещаю 💫'));
    panel.append(makeBtn('Да, давай 💌', 'btn--cta', () => goTo(2)));
    addPanel(panel);
  }

  function renderDateStep() {
    renderChoiceStep({
      listKey: 'dates',
      options: DATE_OPTIONS,
      intro: [
        'Тогда начнём с главного — когда тебе удобно? 💫',
        'Можно выбрать несколько вариантов, я подстроюсь под любой.',
      ],
      hintText: 'Выбери дни — или добавь свой вариант в поле ниже.',
      placeholder: 'Например: в пятницу вечером',
      customEmoji: EMOJI.dates,
      nextLabel: 'Дальше →',
      onNext: () => goTo(3),
    });
  }

  function renderActivityStep() {
    renderChoiceStep({
      listKey: 'activities',
      options: ACTIVITY_OPTIONS,
      intro: [
        'Отлично, я уже предвкушаю 😌',
        'А чем займёмся? Отмечай всё, что хочется — у нас целый вечер.',
      ],
      hintText: 'Можно выбрать несколько.',
      placeholder: 'Своё занятие…',
      customEmoji: EMOJI.activities,
      nextLabel: 'Дальше →',
      onNext: () => {
        // Без ресторана кухня не нужна — чистим старый выбор
        if (!hasRestaurant()) state.cuisines = [];
        goTo(hasRestaurant() ? 4 : 5);
      },
    });
  }

  function renderCuisineStep() {
    renderChoiceStep({
      listKey: 'cuisines',
      options: CUISINE_OPTIONS,
      allowEmpty: true,
      intro: [
        'Ммм, ресторан — это по-нашему 😋',
        'А какая кухня тебе по душе?',
      ],
      hintText: 'Можно несколько. Или пропусти — решу сам.',
      placeholder: 'Своя кухня или блюдо…',
      customEmoji: EMOJI.cuisines,
      nextLabel: 'Дальше →',
      onNext: () => goTo(5),
      onSkip: () => {
        state.cuisines = [];
        goTo(5);
      },
      skipLabel: 'Пропустить',
    });
  }

  /** Варианты для колеса: выбранные развлечения либо запасной набор. */
  function wheelLabels() {
    const labels = state.activities.map((item) => item.label);
    if (labels.length >= 2) return labels.slice(0, 8);
    if (labels.length === 1) return [labels[0], 'Сюрприз'];
    return ['Кино', 'Ресторан', 'Прогулка', 'Сюрприз'];
  }

  function renderWheelStep() {
    addIncoming('Так, а если всё ещё сомневаешься — пусть решит фортуна 🎡', {
      avatar: true,
    });
    addIncoming('Крути колесо! Что выпадет — то и станет изюминкой вечера.', {
      cont: true,
    });

    const panel = h('div', 'panel panel--wheel');
    panel.append(hintNode('Крути — и доверься случаю 😊'));

    const wheelBox = h('div', 'wheel');
    const canvas = h('canvas', 'wheel__canvas');
    canvas.width = 560;
    canvas.height = 560;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Колесо фортуны с вариантами свидания');

    const pointer = h('div', 'wheel__pointer');
    pointer.setAttribute('aria-hidden', 'true');

    const hub = h('div', 'wheel__hub');
    hub.setAttribute('aria-hidden', 'true');
    hub.textContent = '❤️';

    wheelBox.append(canvas, pointer, hub);

    const result = h('p', 'wheel__result');
    const actions = h('div', 'panel__actions panel__actions--stack');

    panel.append(wheelBox, result, actions);
    addPanel(panel);

    const labels = wheelLabels();
    let spinBtn = null;

    const wheel = new window.FortuneWheel(canvas, {
      labels,
      onSpinStateChange: (spinning) => {
        if (spinBtn) spinBtn.disabled = spinning;
        if (spinning) {
          result.textContent = 'Крутится…';
          result.classList.remove('is-filled');
        }
      },
      onResult: (label) => {
        state.wheelResult = label;
        result.textContent = 'Выпало: ' + label + ' 🎉';
        result.classList.add('is-filled');
        renderActions();
        scrollToEnd('smooth');
      },
    });

    wheelRef = wheel;

    // Если колесо уже крутили и мы вернулись назад — показываем результат
    if (state.wheelResult) {
      const index = labels.indexOf(state.wheelResult);
      if (index >= 0) wheel.pointTo(index);
      result.textContent = 'Выпало: ' + state.wheelResult + ' 🎉';
      result.classList.add('is-filled');
    }

    function renderActions() {
      actions.innerHTML = '';

      if (state.wheelResult) {
        actions.append(makeBtn('Дальше →', 'btn--primary', () => goTo(6)));

        actions.append(
          makeBtn('Перезапустить колесо', 'btn--soft', () => {
            state.wheelResult = '';
            result.textContent = '';
            result.classList.remove('is-filled');
            wheel.reset();
            renderActions();
          })
        );

        actions.append(
          makeBtn('← Изменить развлечения', 'btn--link', () => goTo(3), { block: false })
        );
        return;
      }

      spinBtn = makeBtn('Крутить 🎡', 'btn--primary', () => {
        if (!wheel.spin()) toast('Нужно хотя бы два варианта 😊');
      });

      actions.append(spinBtn);
      actions.append(
        makeBtn('Пропустить', 'btn--ghost', () => {
          state.wheelResult = '';
          goTo(6);
        })
      );
    }

    renderActions();
  }

  /** Строка итоговой карточки: подпись + чипсы значений. */
  function summaryRow(label, values) {
    const row = h('div', 'summary__row');

    const dt = h('dt', 'summary__label');
    dt.textContent = label;

    const dd = h('dd', 'summary__value');
    values.forEach((value) => {
      const tag = h('span', 'tag');
      tag.textContent = value;
      dd.append(tag);
    });

    row.append(dt, dd);
    return row;
  }

  function addSummaryCard() {
    const card = h('div', 'summary');

    const head = h('div', 'summary__head');
    const badge = h('span', 'summary__badge');
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = '💌';

    const headText = h('div');
    const title = h('p', 'summary__title');
    title.textContent = 'Наше свидание';
    const subtitle = h('p', 'summary__sub');
    subtitle.textContent = 'программа, которую я исполню';

    headText.append(title, subtitle);
    head.append(badge, headText);
    card.append(head);

    const list = h('dl', 'summary__list');
    list.append(summaryRow('Когда', state.dates.map((item) => item.label)));
    list.append(summaryRow('Занятия', state.activities.map((item) => item.label)));
    list.append(
      summaryRow(
        'Кухня',
        state.cuisines.length ? state.cuisines.map((item) => item.label) : ['на твой вкус']
      )
    );
    if (state.wheelResult) {
      list.append(summaryRow('Фортуна', [state.wheelResult]));
    }
    card.append(list);

    addPanel(card, 'bubble--summary');
  }

  function renderSummaryStep() {
    if (state.sent) {
      renderSentState();
      return;
    }

    addIncoming('Готово! Вот наша программа 💌', { avatar: true });
    addSummaryCard();
    addIncoming('Осталось нажать «Отправить» — и я начну обратный отсчёт 😊', {
      avatar: true,
    });

    if (state.error) {
      const errorText =
        state.error === 'missing-key'
          ? 'Ой… письмо не улетело 😢 Похоже, я ещё не настроил отправку. Попробуй чуть позже — а я уже жду тебя ❤️'
          : 'Связь подвела 😢 Попробуй отправить ещё раз — я никуда не тороплюсь.';
      addIncoming(errorText, { avatar: true });
    }

    const panel = h('div', 'panel');
    panel.append(hintNode('Твой ответ придёт мне на почту 💌'));

    const send = makeBtn(state.error ? 'Попробовать снова' : 'Отправить 💌', 'btn--cta', doSend);
    send.id = 'sendBtn';
    panel.append(send);

    addPanel(panel);
  }

  function renderSentState() {
    addIncoming('Всё получилось! Письмо уже у меня 💌', { avatar: true });

    const success = h('div', 'success');
    success.innerHTML = [
      '<span class="success__hearts" aria-hidden="true">',
      '<span>❤️</span><span>💗</span><span>💕</span>',
      '<span>❤️</span><span>💖</span><span>💗</span>',
      '</span>',
      '<span class="success__heart" aria-hidden="true">❤️</span>',
      '<h2 class="success__title">Жду тебя ❤️</h2>',
      '<p class="success__text">Уже представляю этот вечер. Не опаздывай — я буду считать минуты 😊</p>',
    ].join('');

    addPanel(success, 'bubble--success');

    const panel = h('div', 'panel');
    panel.append(hintNode('Передумаешь — начни заново 💫'));
    panel.append(makeBtn('Начать заново', 'btn--soft', resetAll));
    addPanel(panel);
  }

  /** История ответов: то, что девушка уже выбрала, показываем её пузырями. */
  function renderHistory(step) {
    if (step > 2 && state.dates.length) {
      addOutgoing('📅 ' + state.dates.map((item) => item.label).join(' · '));
    }

    if (step > 3 && state.activities.length) {
      addOutgoing('✨ ' + state.activities.map((item) => item.label).join(' · '));
    }

    if (step > 4) {
      if (state.cuisines.length) {
        addOutgoing('🍽️ ' + state.cuisines.map((item) => item.label).join(' · '));
      } else {
        addIncoming('Кухню оставим на твой вкус 😊', { avatar: true });
      }
    }

    if (step > 5 && state.wheelResult) {
      addOutgoing('🎡 ' + state.wheelResult);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 8. Переходы между экранами                                          */
  /* ------------------------------------------------------------------ */

  function renderStep() {
    // Останавливаем возможную анимацию колеса от предыдущего рендера
    if (wheelRef) {
      wheelRef.reset();
      wheelRef = null;
    }
    activeChoice = null;

    resetChat();
    syncHeader();
    syncComposer();

    if (state.step === 1) {
      addDateSeparator();
      renderGreetingMessages(false);
      renderStartPanel();
    } else {
      addDateSeparator();

      // Приветствие показываем только в начале переписки, чтобы на шагах
      // с итогами не приходилось долго скроллить историю
      if (state.step <= 3) renderGreetingMessages(true);

      renderHistory(state.step);

      switch (state.step) {
        case 2:
          renderDateStep();
          break;
        case 3:
          renderActivityStep();
          break;
        case 4:
          renderCuisineStep();
          break;
        case 5:
          renderWheelStep();
          break;
        case 6:
          renderSummaryStep();
          break;
        default:
          break;
      }
    }

    syncComposer();

    if (state.step === 1) {
      scrollToTop();
    } else {
      scrollToEnd('auto');
    }
  }

  function syncHeader() {
    dom.backBtn.disabled = state.step <= 1 || state.sending;

    if (state.sent) {
      dom.status.textContent = 'любит тебя ❤️';
      return;
    }

    if (state.sending) {
      dom.status.textContent = 'отправляю…';
      return;
    }

    const statuses = {
      1: 'онлайн',
      2: 'ждёт твой ответ…',
      3: 'улыбается 😊',
      4: 'уже предвкушает 😋',
      5: 'надеется на фортуну 🎡',
      6: 'волнуется…',
    };
    dom.status.textContent = statuses[state.step] || 'онлайн';
  }

  function goTo(step) {
    if (state.sending) return;
    state.step = step;
    state.error = '';
    renderStep();
  }

  function goBack() {
    if (state.sending || state.step <= 1) return;

    let target = state.step - 1;
    // Если ресторан не выбран, экран кухни не существует
    if (target === 4 && !hasRestaurant()) target = 3;

    if (target < 1) return;

    state.sent = false;
    state.error = '';
    state.step = target;
    renderStep();
  }

  function resetAll() {
    state.step = 1;
    state.dates = [];
    state.activities = [];
    state.cuisines = [];
    state.wheelResult = '';
    state.sent = false;
    state.sending = false;
    state.error = '';
    renderStep();
  }

  /* ------------------------------------------------------------------ */
  /* 9. Отправка                                                         */
  /* ------------------------------------------------------------------ */

  async function doSend(event) {
    if (state.sending || state.sent) return;

    state.sending = true;
    state.error = '';

    const button = event && event.currentTarget ? event.currentTarget : null;
    if (button) {
      button.disabled = true;
      button.textContent = 'Отправляю…';
    }

    syncHeader();
    showTyping('печатает…');

    const payload = {
      dates: state.dates.map((item) => item.label),
      activities: state.activities.map((item) => item.label),
      cuisines: state.cuisines.map((item) => item.label),
      wheel: state.wheelResult,
    };

    try {
      if (!window.DateInviteForm || typeof window.DateInviteForm.sendInvite !== 'function') {
        throw new Error('Модуль отправки не загружен');
      }

      await window.DateInviteForm.sendInvite(payload);

      state.sending = false;
      state.sent = true;
      state.step = 6;
      renderStep();
      scrollToEnd('smooth');
    } catch (error) {
      const isMissingKey = error && error.code === 'missing-key';
      if (isMissingKey) {
        // Подсказка владельцу сайта — в консоли браузера, не в интерфейсе
        console.error(
          '[Приглашение] Web3Forms Access Key не настроен. ' +
            'Вставьте ключ в js/form-handler.js вместо YOUR_WEB3FORMS_ACCESS_KEY.'
        );
      } else {
        console.error('[Приглашение] Не удалось отправить письмо:', error);
      }

      state.sending = false;
      state.error = isMissingKey ? 'missing-key' : 'send-failed';
      renderStep();
      scrollToEnd('smooth');
    }
  }

  /* ------------------------------------------------------------------ */
  /* 10. Тема                                                            */
  /* ------------------------------------------------------------------ */

  function applyTheme(theme) {
    const value = theme === 'dark' ? 'dark' : 'light';
    state.theme = value;
    document.documentElement.setAttribute('data-theme', value);

    try {
      localStorage.setItem(CONFIG.themeStorageKey, value);
    } catch (error) {
      // Приватный режим — просто не сохраняем
    }

    dom.themeBtn.setAttribute(
      'aria-label',
      value === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему'
    );

    // Синхронизируем цвет адресной строки мобильных браузеров
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', value === 'dark' ? '#0e1621' : '#eef1f6');
      meta.removeAttribute('media');
    });
  }

  function initTheme() {
    let saved = null;
    try {
      saved = localStorage.getItem(CONFIG.themeStorageKey);
    } catch (error) {
      saved = null;
    }

    const prefersDark =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches;

    const initial = saved === 'dark' || saved === 'light' ? saved : prefersDark ? 'dark' : 'light';
    applyTheme(initial);
  }

  /* ------------------------------------------------------------------ */
  /* 11. Инициализация                                                   */
  /* ------------------------------------------------------------------ */

  function bindEvents() {
    dom.themeBtn.addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    dom.backBtn.addEventListener('click', goBack);

    dom.customAdd.addEventListener('click', addCustomOption);

    dom.customInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addCustomOption();
      }
    });
  }

  function init() {
    cacheDom();
    initTheme();
    bindEvents();

    // Сначала «печатает…», потом первое сообщение — как в настоящем чате
    showTyping('печатает…');
    window.setTimeout(renderStep, CONFIG.typingDelay);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
