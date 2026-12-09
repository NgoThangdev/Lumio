// Starter catalog from docs/specs/p3-starter-templates.md, sections 1 and 2.
// Stable codes are shared with the quick-start item templates.
export const DEFAULT_CATALOG = {
  categories: [
    {
      code: 'C1',
      names: { vi: 'đồ tươi', en: 'fresh food' },
      shoppingSection: 'FRESH_FOOD',
    },
    {
      code: 'C2',
      names: { vi: 'đồ khô', en: 'pantry / dry food' },
      shoppingSection: 'PANTRY',
    },
    {
      code: 'C3',
      names: {
        vi: 'gia vị và nguyên liệu nấu',
        en: 'cooking ingredients / condiments',
      },
      shoppingSection: 'PANTRY',
    },
    {
      code: 'C4',
      names: { vi: 'đồ uống', en: 'drinks' },
      shoppingSection: 'DRINKS',
    },
    {
      code: 'C5',
      names: { vi: 'đông lạnh', en: 'frozen food' },
      shoppingSection: 'MEAT_SEAFOOD',
    },
    {
      code: 'C6',
      names: { vi: 'vệ sinh cá nhân', en: 'personal hygiene' },
      shoppingSection: 'PERSONAL_CARE',
    },
    {
      code: 'C7',
      names: { vi: 'chăm sóc cá nhân', en: 'personal care' },
      shoppingSection: 'PERSONAL_CARE',
    },
    {
      code: 'C8',
      names: { vi: 'tẩy rửa', en: 'cleaning' },
      shoppingSection: 'HOUSEHOLD',
    },
    {
      code: 'C9',
      names: { vi: 'đồ dùng một lần', en: 'disposable household goods' },
      shoppingSection: 'HOUSEHOLD',
    },
    {
      code: 'C10',
      names: { vi: 'thuốc và y tế', en: 'medicine / basic health' },
      shoppingSection: 'PERSONAL_CARE',
    },
    {
      code: 'C11',
      names: { vi: 'đồ gia dụng', en: 'household supplies' },
      shoppingSection: 'HOUSEHOLD',
    },
    { code: 'C12', names: { vi: 'khác', en: 'other' }, shoppingSection: null },
  ],
  locations: [
    { code: 'L1', names: { vi: 'tủ lạnh', en: 'fridge' } },
    { code: 'L2', names: { vi: 'tủ đông', en: 'freezer' } },
    { code: 'L3', names: { vi: 'kệ đồ khô', en: 'pantry' } },
    { code: 'L4', names: { vi: 'tủ bếp', en: 'kitchen cabinet' } },
    { code: 'L5', names: { vi: 'phòng tắm', en: 'bathroom' } },
    { code: 'L6', names: { vi: 'khu giặt', en: 'laundry area' } },
    { code: 'L7', names: { vi: 'phòng ngủ', en: 'bedroom' } },
    { code: 'L8', names: { vi: 'tủ thuốc', en: 'medicine cabinet' } },
    { code: 'L9', names: { vi: 'kho', en: 'storage room' } },
  ],
} as const;
