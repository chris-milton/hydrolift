'use strict';

// The programmer's tools on the page: the same displays as in the controller,
// with buttons that work them.
class ToolView {
  static Lcd = { lit: '#a3b93c', dark: '#6d7657', ink: '#161c06' };
  static Figures = { back: '#160605', ink: '#ff3b22' };

  // A liquid crystal of two lines on this canvas.
  static lcd(canvas, across) {
    const dot = 5, edge = 2.5, wide = 6 * across - 1 + 2 * edge, high = 17 + 2 * edge, pen = canvas.getContext('2d');
    canvas.width = wide * dot;
    canvas.height = high * dot;
    return (lines, live, cursor) => {
      pen.fillStyle = live ? ToolView.Lcd.lit : ToolView.Lcd.dark;
      pen.fillRect(0, 0, canvas.width, canvas.height);
      canvas.setAttribute('aria-label', live ? lines.map((l) => l.trim()).join(', ') : 'Off');
      if (!live) return;
      pen.fillStyle = ToolView.Lcd.ink;
      const top = (line) => edge + 9 * line;
      lines.forEach((text, line) => [...text].forEach((letter, k) => {
        for (const [x0, y0, x1, y1] of Displays.dots(letter)) pen.fillRect((edge + 6 * k + 8 * x0) * dot, (top(line) + 8 * (1 - y1)) * dot, 8 * (x1 - x0) * dot, 8 * (y1 - y0) * dot);
      }));
      if (cursor) pen.fillRect((edge + 6 * cursor.at) * dot, (top(cursor.line) + 7.25) * dot, 5 * dot, 0.75 * dot);
    };
  }
  // Lit figures on this one.
  static figures(canvas, across) {
    const high = 90, step = 0.74 * high, edge = 16, pen = canvas.getContext('2d');
    canvas.width = across * step + 2 * edge;
    canvas.height = high + 2 * edge;
    return (text) => {
      pen.fillStyle = ToolView.Figures.back;
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.fillStyle = ToolView.Figures.ink;
      Displays.figures(text, across).forEach((figure, k) => { for (const [x0, y0, x1, y1] of Displays.bars(figure)) pen.fillRect(edge + k * step + x0 * high, edge + (1 - y1) * high, (x1 - x0) * high, (y1 - y0) * high); });
      canvas.setAttribute('aria-label', text || 'Off');
    };
  }

  // Set up in the panel, with a way of having something written whenever it
  // changes, and one of having the page drawn again.
  constructor($, lift, bind, refresh) {
    const { tool } = lift, computer = () => lift.controller;
    for (const [name, across] of [['screen', 24], ['guard', 8]]) {
      const draw = ToolView.lcd($(`tool-${name}`), across), display = tool[name];
      const showing = () => (computer().live ? { lines: display.lines, cursor: display.cursor } : null);
      let now;
      bind(() => JSON.stringify((now = showing())), () => draw(now ? now.lines : [], !!now, now?.cursor));
      this.keys($(`${name}-keys`), (button) => { tool.press(name, button); refresh(); });
    }
    bind(() => (computer().live && tool.screen.note) || 'Mode opens the menu, and goes back. Up and Down go through a list, and Enter picks.', (v) => { $('tool-note').textContent = v; });
    if (tool.keypad) {
      const draw = ToolView.figures($('tool-keypad'), 6), { keypad } = tool;
      bind(() => keypad.shown.text, draw);
      bind(() => { const { name, unit } = keypad.shown; return name ? `${/^\d/.test(name) ? '' : keypad.number + ', '}${name}${unit ? `, in ${unit}` : ''}` : 'Off'; }, (v) => { $('keypad-name').textContent = v; });
      this.keys($('keypad-keys'), (button) => { keypad.press(button); refresh(); });
    }
  }
  // Buttons that each press one of its own, and the arrow keys with them.
  keys(row, press) {
    for (const b of row.querySelectorAll('[data-button]')) b.onclick = () => press(b.dataset.button);
    row.addEventListener('keydown', (e) => {
      const button = { ArrowUp: 'up', ArrowDown: 'down', Escape: 'mode' }[e.key];
      if (!button) return;
      e.preventDefault();
      e.stopPropagation();
      press(button);
    });
  }
}
