import { BadRequestException } from '@nestjs/common';
import type { StockLevel, TrackingMode } from '../generated/prisma/client.js';
import { parseQuantity } from './quantity-validation.js';

const fields = [
  'targetMode',
  'expectedStockRevision',
  'currentLevel',
  'isPresent',
  'backupCount',
  'quantity',
  'primaryUnit',
  'expiryDate',
  'locationId',
];
const invalid = () => new BadRequestException('INVALID_TRACKING_MODE_CHANGE');

export function parseTrackingModeShape(body: Record<string, unknown>) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => !fields.includes(key)) ||
    !['QUANTITY', 'FIVE_LEVEL', 'PRESENCE_BACKUP'].includes(
      body.targetMode as string,
    ) ||
    !Number.isInteger(body.expectedStockRevision) ||
    (body.expectedStockRevision as number) < 0
  )
    throw invalid();
  return body.targetMode as TrackingMode;
}

export function parseTrackingModeTransition(
  from: TrackingMode,
  body: Record<string, unknown>,
) {
  const target = body.targetMode as TrackingMode;
  const allowed = ['targetMode', 'expectedStockRevision'];
  if (target === 'QUANTITY')
    allowed.push('quantity', 'primaryUnit', 'expiryDate', 'locationId');
  else {
    if (target === 'FIVE_LEVEL') allowed.push('currentLevel');
    if (from === 'QUANTITY') {
      allowed.push('backupCount');
      if (target === 'PRESENCE_BACKUP') allowed.push('isPresent');
    }
  }
  if (Object.keys(body).some((key) => !allowed.includes(key))) throw invalid();
  if (
    target === 'FIVE_LEVEL' &&
    !['EMPTY', 'QUARTER', 'HALF', 'THREE_QUARTERS', 'FULL'].includes(
      body.currentLevel as string,
    )
  )
    throw invalid();
  if (
    from === 'QUANTITY' &&
    (!Number.isInteger(body.backupCount) ||
      (body.backupCount as number) < 0 ||
      (body.backupCount as number) > 2147483647)
  )
    throw invalid();
  if (
    from === 'QUANTITY' &&
    target === 'PRESENCE_BACKUP' &&
    typeof body.isPresent !== 'boolean'
  )
    throw invalid();
  let expiryDate: Date | null = null;
  if (target === 'QUANTITY') {
    if (typeof body.quantity !== 'string') throw invalid();
    if (body.quantity !== '0') parseQuantity(body.quantity, 'Restock');
    if (
      'primaryUnit' in body &&
      (typeof body.primaryUnit !== 'string' || !body.primaryUnit.trim())
    )
      throw invalid();
    if (
      'locationId' in body &&
      (typeof body.locationId !== 'string' || !body.locationId.trim())
    )
      throw invalid();
    if (body.expiryDate != null && body.expiryDate !== '') {
      if (
        typeof body.expiryDate !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(body.expiryDate)
      )
        throw invalid();
      expiryDate = new Date(`${body.expiryDate}T00:00:00.000Z`);
      if (
        !Number.isFinite(expiryDate.getTime()) ||
        expiryDate.toISOString().slice(0, 10) !== body.expiryDate
      )
        throw invalid();
    }
    if (body.quantity === '0' && expiryDate) throw invalid();
  }
  return {
    currentLevel:
      target === 'FIVE_LEVEL' ? (body.currentLevel as StockLevel) : null,
    isPresent:
      target === 'PRESENCE_BACKUP' ? (body.isPresent as boolean) : null,
    backupCount: body.backupCount as number,
    quantity: body.quantity as string,
    primaryUnit:
      typeof body.primaryUnit === 'string'
        ? body.primaryUnit.trim()
        : undefined,
    locationId: body.locationId as string | undefined,
    expiryDate,
  };
}
