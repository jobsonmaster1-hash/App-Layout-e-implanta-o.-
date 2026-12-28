import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTransitionDirection,
  getSectionTransitionMeta,
} from './sectionTransition';
import { SectionKey } from '../types';

test('maps cut categories to representative animal/cut emojis', () => {
  const sui = getSectionTransitionMeta('sui');
  assert.equal(sui.primaryEmoji, '🐷');
  assert.ok(sui.trailEmojis.includes('🐖'));

  const pb = getSectionTransitionMeta('pb');
  assert.equal(pb.primaryEmoji, '🐄');
  assert.ok(pb.trailEmojis.includes('🥩'));

  const bov = getSectionTransitionMeta('bov');
  assert.equal(bov.primaryEmoji, '🐂');

  const ave = getSectionTransitionMeta('ave');
  assert.equal(ave.primaryEmoji, '🐔');

  const pa = getSectionTransitionMeta('pa');
  assert.equal(pa.primaryEmoji, '🐟');
});

test('covers every SectionKey with valid transition metadata', () => {
  const keys: SectionKey[] = [
    'pa',
    'pb',
    'bov',
    'sui',
    'ave',
    'os',
    'cat',
    'list',
    'tech',
    'labels',
    'book',
    'completed',
  ];
  keys.forEach((k) => {
    const meta = getSectionTransitionMeta(k);
    assert.equal(meta.key, k);
    assert.ok(meta.primaryEmoji.length > 0);
    assert.ok(meta.trailEmojis.length >= 3);
    assert.ok(meta.label.length > 0);
  });
});

test('computes directional slide sign between sections', () => {
  assert.equal(computeTransitionDirection('pa', 'sui'), 1);
  assert.equal(computeTransitionDirection('sui', 'pa'), -1);
  assert.equal(computeTransitionDirection('pb', 'os'), 1);
  assert.equal(computeTransitionDirection('cat', 'bov'), -1);
  assert.equal(computeTransitionDirection('ave', 'ave'), 0);
});
