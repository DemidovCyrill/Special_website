/* =========================================================================
   wheel.js — колесо фортуны на <canvas>
   -------------------------------------------------------------------------
   Колесо необязательное: оно выбирает одно развлечение из тех, что девушка
   ещё не отметила, и приложение добавляет его к общему списку планов.

   Возможности:
     • setLabels(labels) — заменить варианты (после каждого спина список
       «оставшихся» уменьшается);
     • spin()  — вращение с плавным замедлением (ease-out), по окончании
       вызывает onResult(выпавший_вариант);
     • reset() — вернуть колесо в исходное положение.

   Указатель — сверху. Победитель выбирается случайно, а угол поворота
   подгоняется так, чтобы его сектор встал ровно под указателем.
   ========================================================================= */

(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const POINTER_ANGLE = -Math.PI / 2;
  const START_ROTATION = -Math.PI / 2;

  // Пастельная палитра под общий тёплый стиль сайта
  const PALETTE = [
    '#f7a6b6',
    '#ffd39a',
    '#bfe8d8',
    '#c9d6ff',
    '#f6c0dd',
    '#ffe08a',
    '#d9c7ff',
    '#b7e2f2',
  ];

  const LABEL_COLOR = '#4a3b35';
  const FONT_STACK = 'Nunito, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function truncate(text, max) {
    const value = String(text);
    return value.length > max ? value.slice(0, max - 1).trimEnd() + '…' : value;
  }

  class FortuneWheel {
    /**
     * @param {HTMLCanvasElement} canvas
     * @param {{labels?: string[], onResult?: (label: string, index: number) => void,
     *          onSpinStateChange?: (spinning: boolean) => void}} options
     */
    constructor(canvas, options = {}) {
      if (!canvas || !canvas.getContext) {
        throw new Error('FortuneWheel: нужен <canvas>');
      }

      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.labels = Array.isArray(options.labels) ? options.labels.slice() : [];
      this.onResult = typeof options.onResult === 'function' ? options.onResult : function () {};
      this.onSpinStateChange =
        typeof options.onSpinStateChange === 'function' ? options.onSpinStateChange : function () {};

      this.rotation = START_ROTATION;
      this.spinning = false;
      this.resultIndex = null;
      this._frame = null;
      this._reducedMotion =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      this.draw();
    }

    /* ------------------------------ API ------------------------------ */

    setLabels(labels) {
      if (this.spinning) return;
      this.labels = Array.isArray(labels) ? labels.slice() : [];
      this.resultIndex = null;
      this.draw();
    }

    /** Запускает вращение. false — если крутить нечего или уже крутится. */
    spin() {
      if (this.spinning || this.labels.length < 1) return false;

      const count = this.labels.length;
      const step = TAU / count;

      // Победитель выбирается заранее, угол подгоняется под него
      const index = Math.floor(Math.random() * count);
      const targetBase = POINTER_ANGLE - (index + 0.5) * step;

      const current = this.rotation;
      const normalised = ((targetBase - current) % TAU + TAU) % TAU;
      const turns = 6 + Math.floor(Math.random() * 3);
      const target = current + normalised + TAU * turns;

      const duration = this._reducedMotion ? 500 : 4200 + Math.random() * 700;
      const startedAt = performance.now();

      this.spinning = true;
      this.onSpinStateChange(true);

      const tick = (now) => {
        const progress = Math.min(1, (now - startedAt) / duration);
        this.rotation = current + (target - current) * easeOutQuart(progress);
        this.draw();

        if (progress < 1) {
          this._frame = requestAnimationFrame(tick);
          return;
        }

        this._frame = null;
        this.spinning = false;
        this.rotation = target;
        this.resultIndex = index;
        this.draw();
        this.onSpinStateChange(false);
        this.onResult(this.labels[index], index);
      };

      this._frame = requestAnimationFrame(tick);
      return true;
    }

    reset() {
      if (this._frame !== null) {
        cancelAnimationFrame(this._frame);
        this._frame = null;
      }
      this.spinning = false;
      this.rotation = START_ROTATION;
      this.resultIndex = null;
      this.draw();
      this.onSpinStateChange(false);
    }

    /* ---------------------------- Отрисовка --------------------------- */

    draw() {
      const ctx = this.ctx;
      const size = this.canvas.width;
      const cx = size / 2;
      const cy = size / 2;
      const radius = size / 2 - size * 0.035;
      const count = this.labels.length;

      ctx.clearRect(0, 0, size, size);

      if (count === 0) {
        return;
      }

      const step = TAU / count;
      const labelSize = Math.max(
        17,
        Math.round(size * (count > 6 ? 0.034 : count > 4 ? 0.038 : 0.044))
      );

      // Секторы
      for (let i = 0; i < count; i += 1) {
        const from = this.rotation + i * step;
        const to = from + step;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, from, to);
        ctx.closePath();
        ctx.fillStyle = PALETTE[i % PALETTE.length];
        ctx.fill();
        ctx.lineWidth = size * 0.005;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.stroke();

        // Подпись вдоль радиуса; на левой половине разворачиваем, чтобы
        // половина названий не читалась «вверх ногами»
        const midAngle = from + step / 2;
        const isFlipped = count > 1 && Math.cos(midAngle) < 0;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(isFlipped ? midAngle + Math.PI : midAngle);
        ctx.textAlign = isFlipped ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = LABEL_COLOR;
        ctx.font = `800 ${labelSize}px ${FONT_STACK}`;
        const maxChars = count > 6 ? 12 : count > 4 ? 16 : 19;
        const labelRadius = radius - size * 0.035;
        ctx.fillText(
          truncate(this.labels[i], maxChars),
          isFlipped ? -labelRadius : labelRadius,
          0
        );
        ctx.restore();
      }

      // Светлое кольцо по краю — как у пряничного колеса
      ctx.beginPath();
      ctx.arc(cx, cy, radius - size * 0.008, 0, TAU);
      ctx.lineWidth = size * 0.026;
      ctx.strokeStyle = '#fff8ef';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius - size * 0.021, 0, TAU);
      ctx.lineWidth = size * 0.004;
      ctx.strokeStyle = 'rgba(194, 55, 90, 0.28)';
      ctx.stroke();

      // Лёгкий блик
      const gloss = ctx.createRadialGradient(
        cx - radius * 0.35,
        cy - radius * 0.4,
        radius * 0.1,
        cx,
        cy,
        radius
      );
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.25)');
      gloss.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.fillStyle = gloss;
      ctx.fill();

      // Выпавший сектор обводим белым
      if (this.resultIndex !== null && !this.spinning) {
        const from = this.rotation + this.resultIndex * step;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, from, from + step);
        ctx.closePath();
        ctx.lineWidth = size * 0.012;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.stroke();
      }
    }
  }

  window.FortuneWheel = FortuneWheel;
})();
