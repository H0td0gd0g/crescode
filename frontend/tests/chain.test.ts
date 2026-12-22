import { expect, test } from 'vitest';
import { findChain } from '../src/lib/chain';

/** "a>b" is the id of the arrow from a to b. */
const chain = (arrows: string, ...chosen: string[]) => {
  const calls = arrows.split(' ').map((id) => ({ id, sourceId: id.split('>')[0], targetId: id.split('>')[1] }));
  const found = findChain(calls, new Set(chosen));
  return [found.direct, found.further, found.functions].map((ids) => [...ids].sort().join(' '));
};

test('follows both directions to the end, but not other branches', () => {
  expect(chain('a>b b>c c>d d>e b>x y>d', 'c')).toEqual(['b>c c>d', 'a>b d>e', 'a b c d e']);
  expect(chain('a>b b>c', 'a')).toEqual(['a>b', 'b>c', 'a b c']);
});

test('starts from an arrow, or from several functions', () => {
  expect(chain('a>b b>c c>d b>x', 'b>c')).toEqual(['b>c', 'a>b c>d', 'a b c d']);
  expect(chain('a>b c>d d>e', 'a', 'c')).toEqual(['a>b c>d', 'd>e', 'a b c d e']);
});

test('ends when functions call each other or themselves', () => {
  expect(chain('a>b b>c c>a c>c c>d', 'a')).toEqual(['a>b c>a', 'b>c c>c c>d', 'a b c d']);
});

test('finds nothing for a function without arrows', () => {
  expect(chain('a>b', 'z')).toEqual(['', '', '']);
});
