import { BadRequestException } from '@nestjs/common';

export const ILLUSTRATION_KEY_PATTERN = /^[a-z0-9-]{1,64}$/;

export function parseIllustrationKey(
  value: unknown,
): string | null | undefined {
  if (value === undefined || value === null) return value;
  if (
    typeof value === 'string' &&
    ILLUSTRATION_KEY_PATTERN.exec(value)?.[0] === value
  )
    return value;
  throw new BadRequestException('INVALID_ILLUSTRATION_KEY');
}
