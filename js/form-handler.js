/* =========================================================================
   form-handler.js — отправка ответа через Web3Forms
   -------------------------------------------------------------------------
   Отправка идёт обычным FormData (multipart/form-data), без JSON и без
   CORS-preflight. Так надёжнее для статического сайта на GitHub Pages.
   Access Key уже вставлен; получатель — demidovcyrill@yandex.ru.
   ========================================================================= */

(function () {
  'use strict';

  const WEB3FORMS_ACCESS_KEY = '90fd7524-1630-44b1-b972-75cc1de30036';
  const RECIPIENT_EMAIL = 'demidovcyrill@yandex.ru';
  const ENDPOINT = 'https://api.web3forms.com/submit';
  const REQUEST_TIMEOUT_MS = 15000;

  function isConfigured() {
    const key = String(WEB3FORMS_ACCESS_KEY || '').trim();
    return key.length > 10 && !/YOUR_WEB3FORMS_ACCESS_KEY/i.test(key);
  }

  function detailsToText(details) {
    if (!Array.isArray(details) || !details.length) return '—';

    return details
      .map((detail) => {
        const lines = ['— ' + detail.category + ': ' + detail.title];
        const when = [detail.date, detail.time].filter(Boolean).join(', ');
        if (when) lines.push('  Когда: ' + when);
        if (detail.fields) lines.push('  ' + detail.fields);
        if (detail.link) lines.push('  Ссылка: ' + detail.link);
        return lines.join('\n');
      })
      .join('\n\n');
  }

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
      '📅 Даты: ' + (data.dates.length ? data.dates.join(', ') : '—'),
      '✨ Планы: ' + (data.activities.length ? data.activities.join(', ') : '—'),
      '🍽️ Кухня: ' + (data.cuisines.length ? data.cuisines.join(', ') : 'не выбрана'),
    ];

    if (data.wheel && data.wheel.length) {
      lines.push('🎡 Колесо добавило: ' + data.wheel.join(', '));
    }

    lines.push('', 'Детали:', detailsToText(data.details));
    lines.push('', 'Отправлено: ' + now, 'Получатель: ' + RECIPIENT_EMAIL);

    return lines.join('\n');
  }

  /**
   * @param {{dates: string[], activities: string[], cuisines: string[],
   *          wheel: string[], details: Array<object>}} data
   */
  async function sendInvite(data) {
    if (!isConfigured()) {
      const error = new Error('Web3Forms Access Key не настроен');
      error.code = 'missing-key';
      throw error;
    }

    const details = Array.isArray(data.details) ? data.details : [];

    const form = new FormData();
    form.append('access_key', WEB3FORMS_ACCESS_KEY);
    form.append('subject', 'Она ответила «да»: приглашение на свидание ❤️');
    form.append('from_name', 'Приглашение для Алины');
    form.append('dates', data.dates.join(', ') || '—');
    form.append('activities', data.activities.join(', ') || '—');
    form.append('cuisines', data.cuisines.join(', ') || '—');
    form.append('fortune_wheel', (data.wheel || []).join(', ') || '—');
    form.append(
      'details',
      details
        .map((detail) => {
          return [
            detail.category + ': ' + detail.title,
            [detail.date, detail.time].filter(Boolean).join(', '),
            detail.fields,
            detail.link,
          ]
            .filter(Boolean)
            .join(' | ');
        })
        .join('\n') || '—'
    );
    form.append('message', buildMessage({ ...data, details }));
    form.append('botcheck', '');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: form,
        signal: controller.signal,
      });

      const text = await response.text();
      let result = null;
      try {
        result = JSON.parse(text);
      } catch (parseError) {
        result = null;
      }

      if (!response.ok || !result || result.success === false) {
        const message = (result && result.message) || 'HTTP ' + response.status;
        const error = new Error(message);
        error.code = 'server';
        throw error;
      }

      return result;
    } catch (error) {
      if (error.name === 'AbortError') {
        const timeoutError = new Error('Превышено время ожидания');
        timeoutError.code = 'network';
        throw timeoutError;
      }
      if (!error.code) error.code = 'network';
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  window.DateInviteForm = { sendInvite, isConfigured, RECIPIENT_EMAIL };
})();
