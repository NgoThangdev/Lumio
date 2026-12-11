import placeholderUrl from '../assets/illustrations/placeholder.svg';
const controlAssets = import.meta.glob<string>(
  '../assets/illustrations/controls/*.svg',
  {
    eager: true,
    query: '?url',
    import: 'default',
  },
);

export type IllustrationKey =
  | 'jar'
  | 'milk'
  | 'eggs'
  | 'rice'
  | 'home'
  | 'household'
  | 'inventory'
  | 'meal'
  | 'inventories'
  | 'basket'
  | 'shopping'
  | 'add'
  | 'calendar'
  | 'close'
  | 'cogwheel'
  | 'settings'
  | 'menu-bar'
  | 'menu'
  | 'minus'
  | 'plus'
  | 'profile'
  | 'refresh'
  | 'restock'
  | 'sort'
  | 'undo'
  | 'use';

const inventoryAssets = import.meta.glob<string>(
  '../assets/illustrations/inventories/*.svg',
  {
    eager: true,
    query: '?url',
    import: 'default',
  },
);

function normalize(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const inventoryUrls = new Map(
  Object.entries(inventoryAssets).map(([path, url]) => [
    normalize(
      path
        .split('/')
        .pop()!
        .replace(/\.svg$/, ''),
    ),
    url,
  ]),
);

const controlUrls = new Map(
  Object.entries(controlAssets).map(([path, url]) => [
    normalize(
      path
        .split('/')
        .pop()!
        .replace(/\.svg$/, ''),
    ),
    url,
  ]),
);

function controlUrl(asset: string, fallback?: string) {
  return (
    controlUrls.get(normalize(asset)) ??
    (fallback ? controlUrls.get(normalize(fallback)) : undefined) ??
    placeholderUrl
  );
}

const controlIllustrations: Record<
  Exclude<IllustrationKey, 'jar' | 'milk' | 'eggs' | 'rice'>,
  string
> = {
  home: controlUrl('home'),
  household: controlUrl('household'),
  inventory: controlUrl('inventory', 'inventories'),
  meal: controlUrl('meal'),
  inventories: controlUrl('inventories', 'inventory'),
  basket: controlUrl('shopping'),
  shopping: controlUrl('shopping'),
  add: controlUrl('add'),
  calendar: controlUrl('calendar'),
  close: controlUrl('close'),
  cogwheel: controlUrl('cogwheel'),
  settings: controlUrl('cogwheel'),
  'menu-bar': controlUrl('menu-bar'),
  menu: controlUrl('menu-bar'),
  minus: controlUrl('minus'),
  plus: controlUrl('plus'),
  profile: controlUrl('profile'),
  refresh: controlUrl('refresh'),
  restock: controlUrl('restock'),
  sort: controlUrl('sort'),
  undo: controlUrl('undo'),
  use: controlUrl('use'),
};

const illustrations: Record<IllustrationKey, string> = {
  jar: placeholderUrl,
  milk: inventoryUrls.get('milk') ?? placeholderUrl,
  eggs: inventoryUrls.get('egg carton') ?? placeholderUrl,
  rice: inventoryUrls.get('rice') ?? placeholderUrl,
  ...controlIllustrations,
};

// Specific names go first so a compound name selects its matching illustration.
const itemNames: [string, string][] = [
  ['peanut butter', 'peanut butter'],
  ['bo dau phong', 'peanut butter'],
  ['bo lac', 'peanut butter'],
  ['purple cabbage', 'purple cabbage'],
  ['red cabbage', 'purple cabbage'],
  ['bap cai tim', 'purple cabbage'],
  ['green onion', 'green onion'],
  ['spring onion', 'green onion'],
  ['hanh la', 'green onion'],
  ['enoki mushroom', 'enoki mushroom'],
  ['enoki', 'enoki mushroom'],
  ['nam kim cham', 'enoki mushroom'],
  ['king oyster mushroom', 'king oyster mushroom'],
  ['nam dui ga', 'king oyster mushroom'],
  ['rice noodles', 'rice noodles'],
  ['rice vermicelli', 'rice noodles'],
  ['bun kho', 'rice noodles'],
  ['bun gao', 'rice noodles'],
  ['mien dong', 'rice noodles'],
  ['mien kho', 'rice noodles'],
  ['coconut milk', 'coconut milk'],
  ['nuoc cot dua', 'coconut milk'],
  ['chili sauce', 'chili sauce'],
  ['tuong ot', 'chili sauce'],
  ['ketchup', 'ketchup'],
  ['tomato sauce', 'ketchup'],
  ['tuong ca', 'ketchup'],
  ['sot ca chua', 'ketchup'],
  ['oyster sauce', 'oyster sauce'],
  ['dau hao', 'oyster sauce'],
  ['vinegar', 'vinegar'],
  ['giam an', 'vinegar'],
  ['giam gao', 'vinegar'],
  ['juice', 'juice'],
  ['nuoc ep', 'juice'],
  ['nuoc cam', 'juice'],
  ['thai hotpot mix', 'thai hotpot mix'],
  ['lau thai', 'thai hotpot mix'],
  ['pho spice cubes', 'pho spice cubes'],
  ['gia vi pho', 'pho spice cubes'],
  ['vien pho', 'pho spice cubes'],
  ['sponge', 'sponge'],
  ['mieng rua bat', 'sponge'],
  ['mieng rua chen', 'sponge'],
  ['bui rua bat', 'sponge'],
  ['ot chuong', 'bell pepper'],
  ['chili pepper', 'chili'],
  ['chili', 'chili'],
  ['seasoning powder', 'seasoning powder'],
  ['instant noodles', 'instant noodles'],
  ['fabric softener', 'fabric softener'],
  ['nuoc xa vai', 'fabric softener'],
  ['floor cleaner', 'floor cleaner'],
  ['nuoc lau san', 'floor cleaner'],
  ['bang ca nhan', 'bandage'],
  ['mi an lien', 'instant noodles'],
  ['fish sauce', 'fish sauce'],
  ['soy sauce', 'soy sauce'],
  ['sua tuoi', 'milk'],
  ['nuoc tuong', 'soy sauce'],
  ['nuoc mam', 'fish sauce'],
  ['hat nem', 'seasoning powder'],
  ['mi goi', 'instant noodles'],
  ['banh mi', 'bread'],
  ['ca phe', 'coffee'],
  ['xi dau', 'soy sauce'],
  ['bandage', 'bandage'],
  ['medicine', 'medicine'],
  ['coffee', 'coffee'],
  ['bread', 'bread'],
  ['bell pepper', 'bell pepper'],
  ['bell peppers', 'bell pepper'],
  ['canned foods', 'canned food'],
  ['canned goods', 'canned food'],
  ['dishwasher tablet', 'tablet'],
  ['dishwasher tablets', 'tablet'],
  ['diaper', 'diapers'],
  ['diapers', 'diapers'],
  ['garbage bags', 'garbage bag'],
  ['trash bag', 'garbage bag'],
  ['trash bags', 'garbage bag'],
  ['light bulb', 'light bulbs'],
  ['mushroom', 'mushrooms'],
  ['oat', 'oats'],
  ['sausage', 'sausages'],
  ['snack', 'snacks'],
  ['toothbrushes', 'toothbrush'],
  ['toilet paper', 'toilet paper'],
  ['giay ve sinh', 'toilet paper'],
  ['cooking oil', 'cooking oil'],
  ['dau an', 'cooking oil'],
  ['egg carton', 'egg carton'],
  ['eggs', 'egg carton'],
  ['egg', 'egg carton'],
  ['trung', 'egg carton'],
  ['monosodium glutamate', 'monosodium glutamate'],
  ['bot ngot', 'monosodium glutamate'],
  ['mi chinh', 'monosodium glutamate'],
  ['washing dishes', 'washing dishes'],
  ['dishwashing', 'washing dishes'],
  ['dish soap', 'washing dishes'],
  ['nuoc rua chen', 'washing dishes'],
  ['nuoc rua bat', 'washing dishes'],
  ['toothpaste', 'toothpaste'],
  ['kem danh rang', 'toothpaste'],
  ['shampoo', 'shampoo'],
  ['dau goi', 'shampoo'],
  ['detergent', 'detergent'],
  ['bot giat', 'detergent'],
  ['nuoc giat', 'detergent'],
  ['tissues', 'tissues'],
  ['tissue', 'tissues'],
  ['khan giay', 'tissues'],
  ['wipes', 'wipes'],
  ['khan uot', 'wipes'],
  ['yogurt', 'yogurt'],
  ['yoghurt', 'yogurt'],
  ['sua chua', 'yogurt'],
  ['cabbage', 'cabbage'],
  ['bap cai', 'cabbage'],
  ['carrot', 'carrot'],
  ['ca rot', 'carrot'],
  ['garlic', 'garlic'],
  ['toi', 'garlic'],
  ['onion', 'onion'],
  ['hanh tay', 'onion'],
  ['pepper', 'pepper'],
  ['hat tieu', 'pepper'],
  ['salt', 'salt'],
  ['muoi', 'salt'],
  ['sugar', 'sugar'],
  ['duong', 'sugar'],
  ['soap', 'soap'],
  ['xa phong', 'soap'],
  ['ribs', 'ribs'],
  ['suon', 'ribs'],
  ['beef', 'beef'],
  ['thit bo', 'beef'],
  ['pork', 'pork'],
  ['thit heo', 'pork'],
  ['thit lon', 'pork'],
  ['tomato', 'tomato'],
  ['tomatoes', 'tomato'],
  ['ca chua', 'tomato'],
  ['sweet potato', 'sweet potato'],
  ['sweet potatoes', 'sweet potato'],
  ['khoai lang', 'sweet potato'],
  ['potato', 'potato'],
  ['potatoes', 'potato'],
  ['khoai tay', 'potato'],
  ['cucumber', 'cucumber'],
  ['dua chuot', 'cucumber'],
  ['dua leo', 'cucumber'],
  ['pumpkin', 'pumpkin'],
  ['bi do', 'pumpkin'],
  ['bi ngo', 'pumpkin'],
  ['corn', 'corn'],
  ['bap ngo', 'corn'],
  ['ngo ngot', 'corn'],
  ['bap my', 'corn'],
  ['ginger', 'ginger'],
  ['gung', 'ginger'],
  ['herbs', 'herbs'],
  ['rau thom', 'herbs'],
  ['rau mui', 'herbs'],
  ['rau ngo', 'herbs'],
  ['bean sprouts', 'bean sprouts'],
  ['gia do', 'bean sprouts'],
  ['sesame leaf', 'sesame leaf'],
  ['sesame leaves', 'sesame leaf'],
  ['perilla', 'sesame leaf'],
  ['la vung', 'sesame leaf'],
  ['la me', 'sesame leaf'],
  ['kimchi', 'kimchi'],
  ['kim chi', 'kimchi'],
  ['dau phu', 'tofu'],
  ['dau hu', 'tofu'],
  ['apple', 'apple'],
  ['apples', 'apple'],
  ['orange', 'orange'],
  ['oranges', 'orange'],
  ['qua cam', 'orange'],
  ['trai cam', 'orange'],
  ['watermelon', 'watermelon'],
  ['dua hau', 'watermelon'],
  ['mango', 'mango'],
  ['xoai', 'mango'],
  ['shrimp', 'shrimp'],
  ['prawn', 'shrimp'],
  ['ice cream', 'ice cream'],
  ['kem que', 'ice cream'],
  ['kem hop', 'ice cream'],
  ['cay kem', 'ice cream'],
  ['butter', 'butter'],
  ['bo lat', 'butter'],
  ['flour', 'flour'],
  ['bot mi', 'flour'],
  ['cereal', 'cereal'],
  ['ngu coc', 'cereal'],
  ['peanut', 'peanuts'],
  ['peanuts', 'peanuts'],
  ['dau phong', 'peanuts'],
  ['hat lac', 'peanuts'],
  ['pasta', 'pasta'],
  ['spaghetti', 'pasta'],
  ['mi y', 'pasta'],
  ['mayonnaise', 'mayonnaise'],
  ['mayo', 'mayonnaise'],
  ['soft drink', 'soft drink'],
  ['soda', 'soft drink'],
  ['nuoc ngot', 'soft drink'],
  ['beer', 'beer'],
  ['battery', 'battery'],
  ['batteries', 'battery'],
  ['mouthwash', 'mouthwash'],
  ['nuoc suc mieng', 'mouthwash'],
  ['sunscreen', 'sunscreen'],
  ['kem chong nang', 'sunscreen'],
  // Short, ambiguous words go last so they never override a specific match.
  ['milk', 'milk'],
  ['rice', 'rice'],
  ['gao', 'rice'],
  ['thuoc', 'medicine'],
  ['tea', 'tea'],
  ['tra', 'tea'],
  ['ot', 'chili'],
  ['tao', 'apple'],
  ['cam', 'orange'],
  ['tom', 'shrimp'],
  ['lac', 'peanuts'],
  ['giam', 'vinegar'],
  ['pin', 'battery'],
  ['bia', 'beer'],
  ['bun', 'rice noodles'],
  ['mien', 'rice noodles'],
];

function illustrationForItem(name: string) {
  const normalized = ` ${normalize(name)} `;
  const exactMatch = inventoryUrls.get(normalize(name));
  if (exactMatch) return exactMatch;

  const match = itemNames.find(([term]) => normalized.includes(` ${term} `));
  return match
    ? (inventoryUrls.get(match[1]) ?? placeholderUrl)
    : placeholderUrl;
}

export function Doodle({
  kind = 'jar',
  itemName,
  inventoryKey,
  className = '',
}: {
  kind?: IllustrationKey;
  itemName?: string;
  inventoryKey?: string | null;
  className?: string;
}) {
  const src =
    (inventoryKey ? inventoryUrls.get(normalize(inventoryKey)) : undefined) ??
    (itemName ? illustrationForItem(itemName) : illustrations[kind]);
  return (
    <img
      className={`doodle ${className}`.trim()}
      src={src}
      width={160}
      height={160}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

export function Brand() {
  return (
    <span className="wordmark">
      Lumio
      <Doodle />
    </span>
  );
}
