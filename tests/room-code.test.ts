import { expect, it } from 'vitest';
import { normalizeRoomCode } from '../apps/web/src/lib/roomCode';

it.each([
  ' abc-٢٣٤ ',
  'abC ۲۳۴',
  '/room/abc234/',
  'https://example.invalid/room/abc234?from=phone#join',
  'http://localhost:3100/room/ABC234',
])('extracts the invite code from %s', (text) => {
  expect(normalizeRoomCode(text)).toBe('ABC234');
});

it.each(['https://example.invalid/room/ABC234extra', '/room/ABC123', 'ABC234/other'])(
  'does not turn a malformed invite into a valid code',
  (text) => expect(normalizeRoomCode(text)).not.toMatch(/^[A-Z2-9]{6}$/),
);
