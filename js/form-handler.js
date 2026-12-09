/* =========================================================================
   form-handler.js — отправка результата на почту через Web3Forms
   -------------------------------------------------------------------------
   GitHub Pages умеет отдавать только статику, поэтому письма отправляем
   через бесплатный сервис Web3Forms (https://web3forms.com).

   КАК ВКЛЮЧИТЬ ОТПРАВКУ:
     1. Зарегистрируйся на web3forms.com (достаточно e-mail).
     2. Создай Access Key и укажи в личном кабинете получателя:
        demidovcyrill@yandex.ru
     3. Вставь ключ в константу WEB3FORMS_ACCESS_KEY ниже
        вместо 'YOUR_WEB3FORMS_ACCESS_KEY'.
     4. Готово: кнопка «Отправить» на последнем экране шлёт POST-запрос
        на https://api.web3forms.com/submit.

   ВАЖНО: пока ключ не вставлен, отправка не выполняется, а пользователь
   видит милое сообщение об ошибке (и подсказку для владельца сайта).
   ========================================================================= */

(function () {
  'use strict';

  /* ⚠️ ВСТАВЬ СЮДА СВОЙ ACCESS KEY С web3forms.com ⚠️ */
  const WEB3FORMS_ACCESS_KEY = 'YOUR_WEB3FORMS_ACCESS_KEY';

  /* Получатель настраивается в личном кабинете Web3Forms.
     Здесь адрес хранится для справки и для текста письма. */
  const RECIPIENT_EMAIL = 'demidovcyrill@yandex.ru';

  const ENDPOINT = 'https://api.web3forms.com/submit';
  const REQUEST_TIMEOUT_MS = 15000;

  /** Проверяем, что ключ действительно заменён, а не остался заглушкой. */
  function isConfigured() {
    const key = String(WEB3FORMS_ACCESS_KEY || '').trim();
    return key.length > 10 && !/YOUR_WEB3FORMS_ACCESS_KEY/i.test(key);
  }

  /** Красивое текстовое письмо — на случай, если почтовик покажет только текст. */
  function buildMessage(data) {
    const now = new Date().toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    return [
      'Новое приглашение на свидание 💌',
      '',
      `📅 Даты: ${data.dates.length ? data.dates.join(', ') : '—'}`,
      `✨ Чем займёмся: ${data.activities.length ? data.activities.join(', ') : '—'}`,
      `🍽️ Кухня: ${data.cuisines.length ? data.cuisines.join(', ') : 'не выбрана'}`,
      `🎡 Фортуна: ${data.wheel || 'не крутила'}`,
      '',
      `Отправлено: ${now}`,
      `Получатель: ${RECIPIENT_EMAIL}`,
    ].join('\n');
  }

  /**
   * Отправляет ответ девушки на почту.
   * @param {{dates: string[], activities: string[], cuisines: string[], wheel: string}} data
   * @returns {Promise<object>} ответ Web3Forms
   * @throws {Error} с кодом 'missing-key' | 'network' | 'server'
   */
  async function sendInvite(data) {
    if (!isConfigured()) {
      const error = new Error('Web3Forms Access Key не настроен');
      error.code = 'missing-key';
      throw error;
    }

    const payload = {
      access_key: WEB3FORMS_ACCESS_KEY,
      subject: 'Она ответила «да»: приглашение на свидание ❤️',
      from_name: 'Сайт-приглашение',
      // Отдельные поля — если в письме включена таблица, они придут строками
      dates: data.dates.join(', ') || '—',
      activities: data.activities.join(', ') || '—',
      cuisines: data.cuisines.join(', ') || '—',
      fortune_wheel: data.wheel || '—',
      message: buildMessage(data),
      // Honeypot Web3Forms: боты заполняют это поле, люди — нет
      botcheck: '',
    };

    // Ограничиваем ожидание, чтобы кнопка не «висла» вечно
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      let result = {};
      try {
        result = await response.json();
      } catch (parseError) {
        result = {};
      }

      if (!response.ok || result.success === false) {
        const message = result.message || `HTTP ${response.status}`;
        const error = new Error(message);
        error.code = 'server';
        throw error;
      }

      return result;
    } catch (error) {
      if (error.name === 'AbortError') {
        const timeoutError = new Error('Превышено время ожидания ответа');
        timeoutError.code = 'network';
        throw timeoutError;
      }
      if (!error.code) {
        error.code = 'network';
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  // Публичный API для app.js
  window.DateInviteForm = {
    sendInvite,
    isConfigured,
    RECIPIENT_EMAIL,
  };
})();
