'use strict';

{
  const results = [];
  // All of them, or every so many, so that several pages can share the work.
  const [, part = 1, parts = 1] = (new URLSearchParams(location.search).get('part') || '').match(/^(\d+)\/(\d+)$/) || [];
  let count = 0;
  const test = (name, body) => {
    if (count++ % parts !== part - 1) return;
    try {
      results.push({ name, ok: true, note: body() || '' });
    } catch (error) {
      results.push({ name, ok: false, note: error.stack.split('\n').slice(0, 3).join(' ') });
    }
  };
  const check = (ok, message) => { if (!ok) throw new Error(message); };

  LiftTests({ test, check });
  TractionTests({ test, check });
  if (typeof DrawingTests !== 'undefined') DrawingTests({ test, check });
  TractionDrawingTests({ test, check });
  NoiseTests({ test, check });
  ComputerTests({ test, check });
  FloorTests({ test, check });
  SelectorTests({ test, check });
  DoorTests({ test, check });
  FrameTests({ test, check });
  TrafficTests({ test, check });
  NudgingTests({ test, check });
  RelayLogicTests({ test, check });
  TwoSpeedTests({ test, check });
  MrlTests({ test, check });

  const failed = results.filter(({ ok }) => !ok).length;
  document.getElementById('summary').textContent = failed ? `${failed} of ${results.length} failed` : `All ${results.length} passed`;
  document.getElementById('results').append(...results.map(({ name, ok, note }) =>
    Object.assign(document.createElement('li'), { className: ok ? 'pass' : 'fail', textContent: `${ok ? '✓' : '✗'} ${name}${note ? ` (${note})` : ''}` })));
}
