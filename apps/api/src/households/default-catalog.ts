// Starter catalog from docs/specs/p3-starter-templates.md, sections 1 and 2.
// Stable codes are shared with the quick-start item templates.
export const DEFAULT_CATALOG = {
  categories: [
    {
      code: 'C1',
      names: { vi: 'Đồ tươi', en: 'Fresh food' },
      shoppingSection: 'FRESH_FOOD',
    },
    {
      code: 'C2',
      names: { vi: 'Đồ khô', en: 'Pantry / dry food' },
      shoppingSection: 'PANTRY',
    },
    {
      code: 'C3',
      names: {
        vi: 'Gia vị và nguyên liệu nấu',
        en: 'Cooking ingredients / condiments',
      },
      shoppingSection: 'PANTRY',
    },
    {
      code: 'C4',
      names: { vi: 'Đồ uống', en: 'Drinks' },
      shoppingSection: 'DRINKS',
    },
    {
      code: 'C5',
      names: { vi: 'Đông lạnh', en: 'Frozen food' },
      shoppingSection: 'MEAT_SEAFOOD',
    },
    {
      code: 'C6',
      names: { vi: 'Vệ sinh cá nhân', en: 'Personal hygiene' },
      shoppingSection: 'PERSONAL_CARE',
    },
    {
      code: 'C7',
      names: { vi: 'Chăm sóc cá nhân', en: 'Personal care' },
      shoppingSection: 'PERSONAL_CARE',
    },
    {
      code: 'C8',
      names: { vi: 'Tẩy rửa', en: 'Cleaning' },
      shoppingSection: 'HOUSEHOLD',
    },
    {
      code: 'C9',
      names: { vi: 'Đồ dùng một lần', en: 'Disposable household goods' },
      shoppingSection: 'HOUSEHOLD',
    },
    {
      code: 'C10',
      names: { vi: 'Thuốc và y tế', en: 'Medicine / basic health' },
      shoppingSection: 'PERSONAL_CARE',
    },
    {
      code: 'C11',
      names: { vi: 'Đồ gia dụng', en: 'Household supplies' },
      shoppingSection: 'HOUSEHOLD',
    },
    { code: 'C12', names: { vi: 'Khác', en: 'Other' }, shoppingSection: null },
  ],
  locations: [
    { code: 'L1', names: { vi: 'Tủ lạnh', en: 'Fridge' } },
    { code: 'L2', names: { vi: 'Tủ đông', en: 'Freezer' } },
    { code: 'L3', names: { vi: 'Kệ đồ khô', en: 'Pantry' } },
    { code: 'L4', names: { vi: 'Tủ bếp', en: 'Kitchen cabinet' } },
    { code: 'L5', names: { vi: 'Phòng tắm', en: 'Bathroom' } },
    { code: 'L6', names: { vi: 'Khu giặt', en: 'Laundry area' } },
    { code: 'L7', names: { vi: 'Phòng ngủ', en: 'Bedroom' } },
    { code: 'L8', names: { vi: 'Tủ thuốc', en: 'Medicine cabinet' } },
    { code: 'L9', names: { vi: 'Kho', en: 'Storage room' } },
  ],
} as const;
