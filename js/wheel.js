/* =========================================================================
   wheel.js — колесо фортуны на <canvas>
   -------------------------------------------------------------------------
   Класс FortuneWheel создаёт колесо, рисует секторы и умеет:
     • spin()  — запустить вращение с плавным замедлением (ease-out);
     • reset() — вернуть колесо в исходное положение, чтобы крутить снова;
     • setLabels() — заменить список вариантов.

   Позиция указателя — сверху (угол -90°). Победитель определяется
   по сектору, который оказался под указателем после остановки.
   ========================================================================= */

(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const POINTER_ANGLE = -Math.PI / 2; // указатель смотрит сверху вниз
  const START_ROTATION = -Math.PI / 2;

  // Палитра секторов: спокойные «телеграмные» синие + тёплые розовые акценты
  const PALETTE = [
    '#4c9aff',
    '#ff7fa8',
    '#56c2b6',
    '#ffb457',
    '#9b8cff',
    '#7bc86c',
    '#ff9166',
    '#6fb6ff',
  ];

  const FONT_STACK =
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, Arial, sans-serif';

  /** Плавное замедление: быстро стартуем — мягко останавливаемся. */
  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  /** Обрезаем длинный текст, чтобы он влез в сектор. */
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

    /**
     * Запускает вращение. Возвращает false, если крутить нечего или
     * колесо уже крутится.
     */
    spin() {
      if (this.spinning || this.labels.length < 2) return false;

      const count = this.labels.length;
      const step = TAU / count;

      // Заранее выбираем победителя — а угол подгоняем так, чтобы его
      // сектор встал ровно под указателем. Так результат честный и точный.
      const index = Math.floor(Math.random() * count);
      const targetBase = POINTER_ANGLE - (index + 0.5) * step;

      // Минимум 6 полных оборотов, чтобы выглядело эффектно
      const current = this.rotation;
      const normalised = ((targetBase - current) % TAU + TAU) % TAU;
      const turns = 6 + Math.floor(Math.random() * 3);
      const target = current + normalised + TAU * turns;

      const duration = this._reducedMotion ? 500 : 4200 + Math.random() * 700;
      const start = current;
      const delta = target - start;
      const startedAt = performance.now();

      this.spinning = true;
      this.onSpinStateChange(true);

      const tick = (now) => {
        const progress = Math.min(1, (now - startedAt) / duration);
        this.rotation = start + delta * easeOutQuart(progress);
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

    /**
     * Ставит колесо так, чтобы сектор index оказался под указателем.
     * Нужно, когда возвращаемся на экран с уже выпавшим результатом.
     */
    pointTo(index) {
      const count = this.labels.length;
      if (this.spinning || count === 0) return;
      const safeIndex = Math.max(0, Math.min(count - 1, Number(index) || 0));
      const step = TAU / count;
      this.rotation = POINTER_ANGLE - (safeIndex + 0.5) * step;
      this.resultIndex = safeIndex;
      this.draw();
    }

    /** Возвращает колесо в исходное состояние (можно крутить заново). */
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
      const radius = size / 2 - size * 0.03;
      const count = this.labels.length;

      ctx.clearRect(0, 0, size, size);

      if (count === 0) {
        return;
      }

      const step = TAU / count;
      const labelSize = Math.max(16, Math.round(size * (count > 6 ? 0.036 : 0.043)));

      for (let i = 0; i < count; i += 1) {
        const from = this.rotation + i * step;
        const to = from + step;

        // Сектор
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, from, to);
        ctx.closePath();
        ctx.fillStyle = PALETTE[i % PALETTE.length];
        ctx.fill();
        ctx.lineWidth = size * 0.006;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.stroke();

        // Подпись вдоль радиуса. На левой половине колеса поворачиваем текст
        // на 180°, иначе половина названий читается «вверх ногами».
        const midAngle = from + step / 2;
        const isFlipped = Math.cos(midAngle) < 0;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(isFlipped ? midAngle + Math.PI : midAngle);
        ctx.textAlign = isFlipped ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.font = `600 ${labelSize}px ${FONT_STACK}`;
        ctx.shadowColor = 'rgba(12, 28, 48, 0.35)';
        ctx.shadowBlur = size * 0.008;
        ctx.shadowOffsetY = 1;
        const maxChars = count > 6 ? 11 : count > 4 ? 14 : 18;
        const labelRadius = radius - size * 0.045;
        ctx.fillText(
          truncate(this.labels[i], maxChars),
          isFlipped ? -labelRadius : labelRadius,
          0
        );
        ctx.restore();
      }

      // Внешнее кольцо
      ctx.beginPath();
      ctx.arc(cx, cy, radius - size * 0.012, 0, TAU);
      ctx.lineWidth = size * 0.024;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.stroke();

      // Лёгкий внутренний отблеск
      const gloss = ctx.createRadialGradient(
        cx - radius * 0.35,
        cy - radius * 0.4,
        radius * 0.1,
        cx,
        cy,
        radius
      );
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      gloss.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, TAU);
      ctx.fillStyle = gloss;
      ctx.fill();

      // Отмечаем выпавший сектор тонкой обводкой
      if (this.resultIndex !== null && !this.spinning) {
        const from = this.rotation + this.resultIndex * step;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, from, from + step);
        ctx.closePath();
        ctx.lineWidth = size * 0.014;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.stroke();
      }
    }
  }

  // Отдаём класс в глобальную область — app.js подхватит его при инициализации
  window.FortuneWheel = FortuneWheel;
})();
