import { expect, it } from 'vitest';
import { photoAlbums } from '../../src/core/photoAlbums.js';

function photo(messageId: number, albumId?: string, second = 1) {
  return { messageId, albumId, topicId: 7, telegramUserId: 5, forwarded: true, fromUser: true,
    timestamp: new Date(second * 1000).toISOString(), text: '[photo]' };
}

it('joins a forwarded album across seconds and gaps only for its sender and topic', () => {
  expect(photoAlbums([
    photo(1, '77'), { ...photo(2, '77'), topicId: 9 }, { ...photo(3, '77'), telegramUserId: 8 },
    { ...photo(6, '77', 3), text: '[file: map.pdf] map' },
  ])).toEqual([[0, 3]]);
});

it('separates simultaneous albums from each other and from a legacy pair', () => {
  expect(photoAlbums([photo(1, '77'), photo(2, '78'), photo(3), photo(4)])).toEqual([[2, 3]]);
});
