import type { StockLevel } from '../generated/prisma/client.js';
import type { DEFAULT_CATALOG } from '../households/default-catalog.js';

type Localized = Readonly<{ vi: string; en: string }>;
type TemplateBase = {
  readonly name: Localized;
  readonly illustrationKey: string | null;
  readonly unit: Localized;
  readonly categoryCode: (typeof DEFAULT_CATALOG.categories)[number]['code'];
  readonly locationCode: (typeof DEFAULT_CATALOG.locations)[number]['code'];
  readonly neverRunOut: boolean;
  readonly predictionEnabled: boolean;
};

export type ItemTemplate = TemplateBase &
  (
    | {
        readonly trackingMode: 'QUANTITY';
        readonly config: {
          readonly start: number;
          readonly low: number;
          readonly buy: number;
          readonly target: number;
        };
      }
    | {
        readonly trackingMode: 'FIVE_LEVEL';
        readonly config: {
          readonly start: StockLevel;
          readonly lowAtLevel: StockLevel;
          readonly buyAtLevel: StockLevel;
        };
      }
    | {
        readonly trackingMode: 'PRESENCE_BACKUP';
        readonly config: { readonly backupCount: number };
      }
  );

// Approved source: docs/specs/p3-starter-templates.md, section 3.
export const ITEM_TEMPLATES = {
  T1: {
    illustrationKey: 'egg-carton',
    name: { vi: 'Trứng gà', en: 'Eggs' },
    unit: { vi: 'quả', en: 'egg' },
    categoryCode: 'C1',
    locationCode: 'L1',
    trackingMode: 'QUANTITY',
    neverRunOut: false,
    predictionEnabled: true,
    config: { start: 10, low: 6, buy: 4, target: 20 },
  },
  T2: {
    illustrationKey: 'milk',
    name: { vi: 'Sữa tươi', en: 'Milk' },
    unit: { vi: 'hộp', en: 'box' },
    categoryCode: 'C4',
    locationCode: 'L1',
    trackingMode: 'QUANTITY',
    neverRunOut: false,
    predictionEnabled: true,
    config: { start: 6, low: 4, buy: 2, target: 12 },
  },
  T3: {
    illustrationKey: 'yogurt',
    name: { vi: 'Sữa chua', en: 'Yogurt' },
    unit: { vi: 'hộp', en: 'cup' },
    categoryCode: 'C1',
    locationCode: 'L1',
    trackingMode: 'QUANTITY',
    neverRunOut: false,
    predictionEnabled: true,
    config: { start: 8, low: 4, buy: 2, target: 16 },
  },
  T4: {
    illustrationKey: 'pork',
    name: { vi: 'Thịt heo', en: 'Pork' },
    unit: { vi: 'kg', en: 'kg' },
    categoryCode: 'C5',
    locationCode: 'L2',
    trackingMode: 'QUANTITY',
    neverRunOut: false,
    predictionEnabled: true,
    config: { start: 1, low: 0.5, buy: 0.5, target: 2 },
  },
  T5: {
    illustrationKey: 'rice',
    name: { vi: 'Gạo', en: 'Rice' },
    unit: { vi: 'kg', en: 'kg' },
    categoryCode: 'C2',
    locationCode: 'L3',
    trackingMode: 'QUANTITY',
    neverRunOut: true,
    predictionEnabled: true,
    config: { start: 5, low: 3, buy: 2, target: 10 },
  },
  T6: {
    illustrationKey: 'instant-noodles',
    name: { vi: 'Mì gói', en: 'Instant noodles' },
    unit: { vi: 'gói', en: 'pack' },
    categoryCode: 'C2',
    locationCode: 'L4',
    trackingMode: 'QUANTITY',
    neverRunOut: false,
    predictionEnabled: true,
    config: { start: 10, low: 5, buy: 3, target: 20 },
  },
  T7: {
    illustrationKey: 'water',
    name: { vi: 'Nước suối', en: 'Bottled water' },
    unit: { vi: 'chai', en: 'bottle' },
    categoryCode: 'C4',
    locationCode: 'L9',
    trackingMode: 'QUANTITY',
    neverRunOut: false,
    predictionEnabled: true,
    config: { start: 12, low: 6, buy: 4, target: 24 },
  },
  T8: {
    illustrationKey: 'toilet-paper',
    name: { vi: 'Giấy vệ sinh', en: 'Toilet paper' },
    unit: { vi: 'cuộn', en: 'roll' },
    categoryCode: 'C9',
    locationCode: 'L9',
    trackingMode: 'QUANTITY',
    neverRunOut: true,
    predictionEnabled: true,
    config: { start: 10, low: 6, buy: 4, target: 20 },
  },
  T9: {
    illustrationKey: 'tissues',
    name: { vi: 'Khăn giấy', en: 'Tissues' },
    unit: { vi: 'gói', en: 'pack' },
    categoryCode: 'C9',
    locationCode: 'L9',
    trackingMode: 'QUANTITY',
    neverRunOut: false,
    predictionEnabled: true,
    config: { start: 4, low: 2, buy: 1, target: 6 },
  },
  T10: {
    illustrationKey: 'garbage-bag',
    name: { vi: 'Túi rác', en: 'Trash bags' },
    unit: { vi: 'cuộn', en: 'roll' },
    categoryCode: 'C9',
    locationCode: 'L4',
    trackingMode: 'QUANTITY',
    neverRunOut: false,
    predictionEnabled: true,
    config: { start: 2, low: 1, buy: 1, target: 4 },
  },
  T11: {
    illustrationKey: null,
    name: { vi: 'Nước mắm', en: 'Fish sauce' },
    unit: { vi: 'chai', en: 'bottle' },
    categoryCode: 'C3',
    locationCode: 'L4',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: true,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T12: {
    illustrationKey: 'cooking-oil',
    name: { vi: 'Dầu ăn', en: 'Cooking oil' },
    unit: { vi: 'chai', en: 'bottle' },
    categoryCode: 'C3',
    locationCode: 'L4',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: true,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T13: {
    illustrationKey: null,
    name: { vi: 'Nước tương', en: 'Soy sauce' },
    unit: { vi: 'chai', en: 'bottle' },
    categoryCode: 'C3',
    locationCode: 'L4',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: false,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T14: {
    illustrationKey: 'sugar',
    name: { vi: 'Đường', en: 'Sugar' },
    unit: { vi: 'gói', en: 'bag' },
    categoryCode: 'C3',
    locationCode: 'L4',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: false,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'QUARTER', buyAtLevel: 'QUARTER' },
  },
  T15: {
    illustrationKey: null,
    name: { vi: 'Hạt nêm', en: 'Seasoning powder' },
    unit: { vi: 'gói', en: 'bag' },
    categoryCode: 'C3',
    locationCode: 'L4',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: false,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'QUARTER', buyAtLevel: 'QUARTER' },
  },
  T16: {
    illustrationKey: null,
    name: { vi: 'Cà phê', en: 'Coffee' },
    unit: { vi: 'gói', en: 'bag' },
    categoryCode: 'C4',
    locationCode: 'L4',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: false,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T17: {
    illustrationKey: 'shampoo',
    name: { vi: 'Dầu gội', en: 'Shampoo' },
    unit: { vi: 'chai', en: 'bottle' },
    categoryCode: 'C7',
    locationCode: 'L5',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: false,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T18: {
    illustrationKey: 'body-wash',
    name: { vi: 'Sữa tắm', en: 'Body wash' },
    unit: { vi: 'chai', en: 'bottle' },
    categoryCode: 'C6',
    locationCode: 'L5',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: false,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T19: {
    illustrationKey: 'soap',
    name: { vi: 'Nước rửa tay', en: 'Hand soap' },
    unit: { vi: 'chai', en: 'bottle' },
    categoryCode: 'C6',
    locationCode: 'L5',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: false,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T20: {
    illustrationKey: 'detergent',
    name: { vi: 'Nước giặt', en: 'Laundry detergent' },
    unit: { vi: 'can', en: 'bottle' },
    categoryCode: 'C8',
    locationCode: 'L6',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: true,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T21: {
    illustrationKey: null,
    name: { vi: 'Nước xả vải', en: 'Fabric softener' },
    unit: { vi: 'can', en: 'bottle' },
    categoryCode: 'C8',
    locationCode: 'L6',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: false,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T22: {
    illustrationKey: 'washing-dishes',
    name: { vi: 'Nước rửa chén', en: 'Dish soap' },
    unit: { vi: 'chai', en: 'bottle' },
    categoryCode: 'C8',
    locationCode: 'L4',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: true,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'HALF', buyAtLevel: 'QUARTER' },
  },
  T23: {
    illustrationKey: null,
    name: { vi: 'Nước lau sàn', en: 'Floor cleaner' },
    unit: { vi: 'can', en: 'bottle' },
    categoryCode: 'C8',
    locationCode: 'L9',
    trackingMode: 'FIVE_LEVEL',
    neverRunOut: false,
    predictionEnabled: false,
    config: { start: 'FULL', lowAtLevel: 'QUARTER', buyAtLevel: 'QUARTER' },
  },
  T24: {
    illustrationKey: 'salt',
    name: { vi: 'Muối', en: 'Salt' },
    unit: { vi: 'gói', en: 'bag' },
    categoryCode: 'C3',
    locationCode: 'L4',
    trackingMode: 'PRESENCE_BACKUP',
    neverRunOut: false,
    predictionEnabled: false,
    config: { backupCount: 0 },
  },
  T25: {
    illustrationKey: 'pepper',
    name: { vi: 'Tiêu', en: 'Pepper' },
    unit: { vi: 'lọ', en: 'jar' },
    categoryCode: 'C3',
    locationCode: 'L4',
    trackingMode: 'PRESENCE_BACKUP',
    neverRunOut: false,
    predictionEnabled: false,
    config: { backupCount: 0 },
  },
  T26: {
    illustrationKey: 'toothpaste',
    name: { vi: 'Kem đánh răng', en: 'Toothpaste' },
    unit: { vi: 'tuýp', en: 'tube' },
    categoryCode: 'C6',
    locationCode: 'L5',
    trackingMode: 'PRESENCE_BACKUP',
    neverRunOut: true,
    predictionEnabled: false,
    config: { backupCount: 1 },
  },
  T27: {
    illustrationKey: 'toothbrush',
    name: { vi: 'Bàn chải đánh răng', en: 'Toothbrush' },
    unit: { vi: 'cái', en: 'piece' },
    categoryCode: 'C6',
    locationCode: 'L5',
    trackingMode: 'PRESENCE_BACKUP',
    neverRunOut: false,
    predictionEnabled: false,
    config: { backupCount: 1 },
  },
  T28: {
    illustrationKey: null,
    name: { vi: 'Băng cá nhân', en: 'Bandages' },
    unit: { vi: 'hộp', en: 'box' },
    categoryCode: 'C10',
    locationCode: 'L8',
    trackingMode: 'PRESENCE_BACKUP',
    neverRunOut: false,
    predictionEnabled: false,
    config: { backupCount: 0 },
  },
  T29: {
    illustrationKey: null,
    name: { vi: 'Thuốc hạ sốt', en: 'Fever reducer' },
    unit: { vi: 'hộp', en: 'box' },
    categoryCode: 'C10',
    locationCode: 'L8',
    trackingMode: 'PRESENCE_BACKUP',
    neverRunOut: true,
    predictionEnabled: false,
    config: { backupCount: 0 },
  },
  T30: {
    illustrationKey: 'detergent',
    name: { vi: 'Bột giặt dự phòng', en: 'Laundry powder' },
    unit: { vi: 'túi', en: 'bag' },
    categoryCode: 'C8',
    locationCode: 'L6',
    trackingMode: 'PRESENCE_BACKUP',
    neverRunOut: false,
    predictionEnabled: false,
    config: { backupCount: 0 },
  },
} as const satisfies Readonly<Record<string, ItemTemplate>>;

export type ItemTemplateKey = keyof typeof ITEM_TEMPLATES;
