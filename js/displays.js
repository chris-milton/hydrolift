'use strict';

// The letters on the computer's displays, as rectangles in a cell that is one
// high with its foot at 0: a liquid crystal's, of dots five across and seven
// down with a row under them for tails, and the seven bars of a lit figure.
// The page and the drawing of the controller both show them.
const Displays = (() => {
  // Five columns to a letter, from the space to the small z, the top dot of
  // each its lowest bit.
  const Font = `0000000000 00005f0000 0007000700 147f147f14 242a7f2a12 2313086462 3649552250 0005030000 001c224100 0041221c00 14083e0814 08083e0808 0050300000 0808080808 0060600000 2010080402
    3e5149453e 00427f4000 4261514946 2141454b31 1814127f10 2745454539 3c4a494930 0171090503 3649494936 064949291e 0036360000 0056360000 0814224100 1414141414 0041221408 0201510906
    324979413e 7e1111117e 7f49494936 3e41414122 7f4141221c 7f49494941 7f09090901 3e4149497a 7f0808087f 00417f4100 2040413f01 7f08142241 7f40404040 7f020c027f 7f0408107f 3e4141413e
    7f09090906 3e4151215e 7f09192946 4649494931 01017f0101 3f4040403f 1f2040201f 3f4038403f 6314081463 0708700807 6151494543 007f414100 0204081020 0041417f00 0402010204 4040404040
    0001020400 2054545478 7f48444438 3844444420 384444487f 3854545418 087e090102 18a4a4a47c 7f08040478 00447d4000 4080847d00 7f10284400 00417f4000 7c04180478 7c08040478 3844444438
    fc24242418 18242418fc 7c08040408 4854545420 043f444020 3c4040207c 1c2040201c 3c4030403c 4428102844 1ca0a0a07c 4464544c44`.split(/\s+/).map((hex) => hex.match(/../g).map((b) => parseInt(b, 16)));

  // The dots of a letter, each a little apart from the next, or run together
  // down each column where they are too small for that to show.
  const Row = 1 / 8, Wide = 5 * Row;
  function dots(letter, { apart = true } = {}) {
    const out = [], columns = Font[letter.charCodeAt(0) - 32] || Font[31], gap = apart ? 0.08 * Row : 0;
    columns.forEach((bits, x) => {
      for (let y = 0; y < 8; ++y) {
        if (!(bits & (1 << y))) continue;
        let to = y;
        if (!apart) while (bits & (1 << (to + 1))) ++to;
        out.push([x * Row + gap, 1 - (to + 1) * Row + gap, (x + 1) * Row - gap, 1 - y * Row - gap]);
        y = to;
      }
    });
    return out;
  }

  // Which bars make each figure: across the top, down the right, the bottom,
  // up the left, and the middle. A point follows whatever has one.
  const Bars = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', A: 'abcefg', F: 'aefg', U: 'bcdef', L: 'def', T: 'defg', t: 'defg', E: 'adefg', S: 'afgcd', V: 'bcdef', d: 'bcdeg', G: 'acdef', o: 'cdeg', n: 'ceg', e: 'abdefg', I: 'bc', ' ': '' };
  const Bar = { a: [0.06, 0.92, 0.5, 1], b: [0.48, 0.54, 0.56, 0.96], c: [0.48, 0.04, 0.56, 0.46], d: [0.06, 0, 0.5, 0.08], e: [0, 0.04, 0.08, 0.46], f: [0, 0.54, 0.08, 0.96], g: [0.06, 0.46, 0.5, 0.54] };
  const bars = (figure) => [...[...(Bars[figure[0]] || '')].map((name) => Bar[name]), ...(figure[1] ? [[0.64, 0, 0.72, 0.08]] : [])];
  // What is to show, a figure to a cell, each with the point after it.
  const figures = (text, across) => { const cells = text.match(/[^.]\.?/g) || []; return [...Array(Math.max(0, across - cells.length)).fill(' '), ...cells].slice(-across); };

  // Those rectangles as a shape facing us, so high.
  function flat(rects, z = 0) {
    const s = new Shapes.Shape();
    for (const [x0, y0, x1, y1] of rects) s.quad(...[[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => s.vertex(x, y, z, 0, 0, 1)));
    return s;
  }
  const scaled = (rects, high, x = 0, y = 0) => rects.map(([x0, y0, x1, y1]) => [x + x0 * high, y + y0 * high, x + x1 * high, y + y1 * high]);
  // Small print, its middle there: any letter at all.
  function print(text, x, y, high, z) {
    const step = 6 * Row * high, from = x - (text.length * step - Row * high) / 2;
    return flat([...text].flatMap((letter, k) => scaled(dots(letter, { apart: false }), high, from + k * step, y - high / 2)), z);
  }

  // A display on a panel: its cells, each showing whichever letter it is given.
  // The shapes are shared by all that show the same.
  class Screen {
    constructor(root, { across, down = 1, high, x, y, z, ink, kind = dots, step = 6 * Row }) {
      Object.assign(this, { across, down, kind, high, ink, shapes: new Map() });
      this.part = new Part(root);
      this.cells = Array.from({ length: down * across }, (_, k) => {
        const cell = new Part(this.part);
        cell.at(x + (k % across) * step * high, y - Math.floor(k / across) * 1.12 * high, z);
        return { part: cell, letter: '' };
      });
    }
    show(letters) {
      this.cells.forEach((cell, k) => {
        const letter = letters[k] || ' ';
        if (cell.letter === letter) return;
        cell.letter = letter;
        if (!this.shapes.has(letter)) this.shapes.set(letter, new Map([[this.ink, flat(scaled(this.kind(letter), this.high))]]));
        cell.part.shapes = this.shapes.get(letter);
        cell.part.visible = letter !== ' ';
      });
    }
  }

  return { dots, bars, figures, flat, print, Screen, Row, Wide };
})();
