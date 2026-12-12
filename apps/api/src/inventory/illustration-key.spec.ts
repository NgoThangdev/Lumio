import { BadRequestException } from '@nestjs/common';
import { parseIllustrationKey } from './illustration-key.js';

describe('illustration key format', () => {
  it.each(['egg-carton', 'a', 'a'.repeat(64), null, undefined])(
    'accepts %j unchanged',
    (value) => {
      expect(parseIllustrationKey(value)).toBe(value);
    },
  );
  it.each(['', 'Egg', 'a'.repeat(65), 5, 'a_b', ' egg', 'egg\n', {}, true])(
    'rejects %j with the API error code',
    (value) => {
      expect(() => parseIllustrationKey(value)).toThrow(BadRequestException);
      try {
        parseIllustrationKey(value);
      } catch (error) {
        expect((error as BadRequestException).getResponse()).toMatchObject({
          statusCode: 400,
          message: 'INVALID_ILLUSTRATION_KEY',
        });
      }
    },
  );
});
