/* =========================================================================
   form-handler.js — отправка ответа на почту через Web3Forms
   -------------------------------------------------------------------------
   GitHub Pages отдаёт только статику, поэтому письма отправляем через
   бесплатный сервис Web3Forms (https://web3forms.com).

   Access Key уже вставлен ниже. Получатель письма — demidovcyrill@yandex.ru
   (проверьте адрес в личном кабинете Web3Forms).
   ========================================================================= */

(function () {
  'use strict';

  /* Access Key из личного кабинета Web3Forms */
  const WEB3FORMS_ACCESS_KEY = '90fd7524-1630-44b1-b972-75cc1de30036';

  /* Получатель настраивается в кабинете Web3Forms; здесь — для справки */
  const RECIPIENT_EMAIL = 'demidovcyrill@yandex.ru';

  const ENDPOINT = 'https://api.web3forms.com/submit';
  const REQUEST_TIMEOUT_MS = 15000;

  function isConfigured() {
    const key = String(WEB3FORMS_ACCESS_KEY || '').trim();
    return key.length > 10 && !/YOUR_WEB3FORMS_ACCESS_KEY/i.test(key);
  }

  /** Текст письма — обычным текстом, чтобы читалось в любом почтовике. */
  function buildMessage(data) {
    const now = new Date().toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const lines = [
      'Новое приглашение на свидание 💌',
      '',
      `📅 Даты: ${data.dates.length ? data.dates.join(', ') : '—'}`,
      `✨ Чем займёмся: ${data.activities.length ? data.activities.join(', ') : '—'}`,
      `🍽️ Кухня: ${data.cuisines.length ? data.cuisines.join(', ') : 'не выбрана'}`,
    ];

    if (data.wheel && data.wheel.length) {
      lines.push(`🎡 Колесо добавило: ${data.wheel.join(', ')}`);
    }

    lines.push('', `Отправлено: ${now}`, `Получатель: ${RECIPIENT_EMAIL}`);

    return lines.join('\n');
  }

  /**
   * Отправляет ответ девушки на почту.
   * @param {{dates: string[], activities: string[], cuisines: string[], wheel: string[]}} data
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
      from_name: 'Сайт-приглашение «Свидание?»',
      dates: data.dates.join(', ') || '—',
      activities: data.activities.join(', ') || '—',
      cuisines: data.cuisines.join(', ') || '—',
      fortune_wheel: (data.wheel || []).join(', ') || '—',
      message: buildMessage(data),
      // Honeypot Web3Forms: боты заполняют поле, люди — нет
      botcheck: '',
    };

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

  window.DateInviteForm = {
    sendInvite,
    isConfigured,
    RECIPIENT_EMAIL,
  };
})();
