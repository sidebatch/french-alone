import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const dist = new URL('../dist/', import.meta.url);
const cssFiles = (await readdir(dist)).filter((name) => name.endsWith('.css'));
const css = {};
for (const name of cssFiles) css[name] = await readFile(new URL(name, dist), 'utf8');
test('type and spacing steps are defined once in style.css', () => {
  for (const token of ['--fs-display:32px', '--fs-title:20px', '--fs-lead:17px',
    '--fs-body:14px', '--fs-sub:12px', '--fs-caption:11px',
    '--space-1:4px', '--space-2:8px', '--space-3:12px', '--space-4:16px',
    '--space-5:20px', '--space-6:24px', '--space-7:32px']) {
    assert.ok(css['style.css'].includes(token), token);
  }
});

test('no text is set below the 11px caption step', () => {
  // Decorative glyph rules (brand mark, loading letter, medal, flower)
  // are artwork and may keep literal sizes; everything else must sit
  // on the scale, so a bare font-size under 11px is a regression.
  for (const [name, text] of Object.entries(css)) {
    for (const rule of text.split('}')) {
      if (/(brand-mark|tiny-flower|app-loading|result-medal)/.test(rule)) continue;
      for (const match of rule.matchAll(/font-size:\s*([0-9]+)px/g)) {
        assert.ok(Number(match[1]) === 0 || Number(match[1]) >= 11,
          `${name}: font-size ${match[1]}px in ${rule.slice(0, 60)}`);
      }
      for (const match of rule.matchAll(/[;{]\s*font:(?:[^;}]*?)([0-9]+)px/g)) {
        assert.ok(Number(match[1]) >= 11, `${name}: shorthand ${match[1]}px`);
      }
    }
  }
});

test('section and card spacing is pinned to the shared steps', () => {
  assert.ok(css['atelier.css'].includes('.section-heading{margin:var(--space-7) 0 var(--space-4)}'));
  assert.ok(css['atelier.css'].includes('.summary-card{padding:var(--space-5)}'));
});

test('records numbers are grouped for scanning', () => {
  assert.ok(css['records.css'].includes('.month-totals{display:grid;grid-template-columns:repeat(4,minmax(0,1fr))'),
    'month totals form one divided band');
  assert.ok(css['records.css'].includes('.month-totals span+span{border-left:1px solid'),
    'month total cells are divided');
  assert.ok(css['records.css'].includes('.day-popup .record-breakdown{border-top:1px solid'),
    'day detail lines are separated from the stat panel');
});
