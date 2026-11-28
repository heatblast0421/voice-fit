// Small Indian-first food table. Values are APPROXIMATE per 100 g (USDA/IFCT-style
// rough figures written for this project), not verified lab data. `verified: false` says so.
// Row: [id, name, aliases, [kcal, carbs, fat, protein, sodium_mg, sugar], servings(grams; first = default)]
const ROWS = [
  ['roti', 'Roti / Chapati', ['roti', 'chapati', 'phulka', 'chapatti'], [297, 50, 4.5, 9, 150, 1], { piece: 40 }],
  ['paratha', 'Plain Paratha', ['paratha', 'parantha', 'plain paratha'], [326, 42, 15, 7, 350, 1], { piece: 60 }],
  ['aloo-paratha', 'Aloo Paratha', ['aloo paratha', 'aloo parantha', 'alu paratha', 'alu parantha'], [300, 40, 12, 6, 400, 1], { piece: 80 }],
  ['paneer-paratha', 'Paneer Paratha', ['paneer paratha', 'paneer parantha'], [310, 36, 14, 10, 380, 1], { piece: 80 }],
  ['thepla', 'Thepla', ['thepla'], [300, 42, 11, 8, 400, 2], { piece: 40 }],
  ['rice', 'Rice (cooked)', ['rice', 'chawal', 'bhaat', 'steamed rice'], [130, 28, 0.3, 2.7, 1, 0.1], { katori: 150, plate: 250 }],
  ['dal', 'Dal (tadka)', ['dal', 'daal', 'dal tadka', 'toor dal', 'moong dal'], [105, 14, 3.5, 6, 220, 1.5], { katori: 180 }],
  ['rajma', 'Rajma curry', ['rajma'], [115, 17, 3, 6.5, 250, 2], { katori: 180 }],
  ['chole', 'Chole', ['chole', 'chana masala', 'chhole'], [140, 20, 4.5, 7, 300, 3], { katori: 180 }],
  ['khichdi', 'Khichdi', ['khichdi', 'khichri'], [120, 19, 3, 4.5, 250, 1], { katori: 200 }],
  ['paneer', 'Paneer', ['paneer', 'cottage cheese'], [265, 3.6, 20, 18, 22, 2.5], { katori: 100, piece: 25 }],
  ['paneer-bhurji', 'Paneer Bhurji', ['paneer bhurji'], [190, 5, 14, 11, 300, 3], { katori: 150 }],
  ['palak-paneer', 'Palak Paneer', ['palak paneer'], [120, 5, 8, 6.5, 280, 2], { katori: 180 }],
  ['paneer-tikka', 'Paneer Tikka', ['paneer tikka'], [200, 6, 14, 14, 400, 2], { piece: 25 }],
  ['aloo-sabzi', 'Aloo Sabzi', ['aloo sabzi', 'aloo ki sabzi', 'aloo gobi', 'potato curry'], [95, 15, 3.5, 2, 250, 1.5], { katori: 150 }],
  ['bhindi', 'Bhindi Sabzi', ['bhindi', 'bhindi sabzi', 'okra'], [80, 7, 5, 2, 200, 2], { katori: 150 }],
  ['sabzi', 'Mixed Veg Sabzi', ['sabzi', 'sabji', 'mixed veg', 'vegetable curry'], [70, 8, 3.5, 2, 220, 3], { katori: 150 }],
  ['chicken-curry', 'Chicken Curry', ['chicken curry', 'chicken masala'], [140, 4, 8, 13, 350, 2], { katori: 180 }],
  ['chicken-breast', 'Chicken Breast (grilled)', ['chicken breast', 'grilled chicken'], [165, 0, 3.6, 31, 74, 0], { piece: 120 }],
  ['biryani', 'Chicken Biryani', ['biryani', 'chicken biryani'], [165, 20, 6, 8, 400, 1], { plate: 300, katori: 200 }],
  ['fish-curry', 'Fish Curry', ['fish curry', 'machli', 'fish'], [120, 3, 7, 12, 330, 1], { katori: 180 }],
  ['egg', 'Egg (boiled)', ['egg', 'anda', 'ande', 'boiled egg', 'ubla anda'], [155, 1.1, 11, 13, 124, 1.1], { piece: 50 }],
  ['omelette', 'Omelette', ['omelette', 'omelet'], [154, 0.6, 12, 11, 300, 0.6], { piece: 60 }],
  ['dosa', 'Plain Dosa', ['dosa', 'plain dosa'], [168, 29, 3.7, 3.9, 300, 1], { piece: 80 }],
  ['idli', 'Idli', ['idli'], [130, 27, 0.4, 4, 250, 0.5], { piece: 40 }],
  ['sambar', 'Sambar', ['sambar', 'sambhar'], [50, 7, 1.5, 3, 300, 2], { katori: 180 }],
  ['poha', 'Poha', ['poha'], [130, 25, 3, 2.5, 280, 1], { plate: 200, katori: 150 }],
  ['upma', 'Upma', ['upma'], [140, 22, 4.5, 3.5, 300, 1], { katori: 180 }],
  ['oats', 'Oats (dry)', ['oats', 'oatmeal'], [389, 66, 7, 17, 2, 1], { katori: 40 }],
  ['bread', 'Bread slice', ['bread', 'toast'], [265, 49, 3.2, 9, 491, 5], { piece: 28 }],
  ['milk', 'Milk (toned)', ['milk', 'doodh', 'toned milk', 'dudh'], [58, 4.8, 3, 3.1, 44, 4.8], { glass: 250, cup: 150 }],
  ['curd', 'Curd / Dahi', ['curd', 'dahi', 'yogurt', 'yoghurt'], [61, 4.7, 3.3, 3.5, 46, 4.7], { katori: 100 }],
  ['chaas', 'Chaas / Buttermilk', ['chaas', 'buttermilk', 'chhach'], [15, 1.2, 0.5, 0.9, 100, 1.2], { glass: 250 }],
  ['lassi', 'Sweet Lassi', ['lassi', 'meethi lassi'], [90, 14, 2.5, 3, 50, 12], { glass: 250 }],
  ['chai', 'Chai (milk, sugar)', ['chai', 'tea', 'doodh wali chai'], [50, 7, 1.6, 1.4, 20, 6.5], { cup: 150 }],
  ['coconut-water', 'Coconut Water', ['coconut water', 'nariyal pani'], [19, 3.7, 0.2, 0.7, 105, 2.6], { glass: 250 }],
  ['banana', 'Banana', ['banana', 'kela'], [89, 23, 0.3, 1.1, 1, 12], { piece: 100 }],
  ['apple', 'Apple', ['apple', 'seb'], [52, 14, 0.2, 0.3, 1, 10], { piece: 150 }],
  ['mango', 'Mango', ['mango', 'aam'], [60, 15, 0.4, 0.8, 1, 14], { piece: 200 }],
  ['almonds', 'Almonds', ['almonds', 'badam'], [579, 22, 50, 21, 1, 4], { handful: 28 }],
  ['peanut-butter', 'Peanut Butter', ['peanut butter'], [588, 20, 50, 25, 400, 9], { tbsp: 16 }],
  ['whey', 'Whey Protein', ['whey', 'whey protein', 'protein powder', 'protein shake'], [400, 8, 6, 78, 300, 4], { scoop: 30 }],
  ['samosa', 'Samosa', ['samosa'], [262, 24, 17, 4, 420, 1], { piece: 60 }],
  ['pakora', 'Pakora', ['pakora', 'pakoda', 'bhajiya'], [280, 25, 18, 6, 450, 1], { handful: 60 }],
  ['vada-pav', 'Vada Pav', ['vada pav', 'vadapav'], [290, 36, 13, 6, 500, 3], { piece: 120 }],
  ['gulab-jamun', 'Gulab Jamun', ['gulab jamun'], [300, 45, 12, 5, 80, 35], { piece: 40 }],
  ['butter', 'Butter', ['butter', 'makhan'], [717, 0.1, 81, 0.9, 11, 0.1], { tbsp: 14 }],
  ['ghee', 'Ghee', ['ghee'], [900, 0, 100, 0, 0, 0], { tsp: 5, tbsp: 14 }],
  ['sugar', 'Sugar', ['sugar', 'cheeni'], [387, 100, 0, 0, 1, 100], { tsp: 4 }],
  ['ketchup', 'Ketchup', ['ketchup', 'sauce'], [100, 25, 0.1, 1.2, 1100, 22], { tbsp: 17 }],
];

const UNIT_G = { g: 1, ml: 1, l: 1000 };

// Devanagari names, as Chrome's Hindi speech recognition writes them (Hindi and English words alike).
const HI = {
  roti: ['रोटी', 'रोटियां', 'चपाती', 'फुल्का'],
  paratha: ['पराठा', 'परांठा', 'पराठे', 'परांठे', 'प्लेन पराठा'],
  'aloo-paratha': ['आलू पराठा', 'आलू परांठा', 'आलू पराठे', 'आलू परांठे', 'आलू के पराठे', 'अलू पराठा'],
  'paneer-paratha': ['पनीर पराठा', 'पनीर परांठा'],
  thepla: ['थेपला'],
  rice: ['राइस', 'चावल', 'भात'],
  dal: ['दाल', 'दाल तड़का', 'तूर दाल', 'मूंग दाल'],
  rajma: ['राजमा'],
  chole: ['छोले', 'छोला', 'चना मसाला'],
  khichdi: ['खिचड़ी'],
  paneer: ['पनीर'],
  'paneer-bhurji': ['पनीर भुर्जी'],
  'palak-paneer': ['पालक पनीर'],
  'paneer-tikka': ['पनीर टिक्का'],
  'aloo-sabzi': ['आलू सब्जी', 'आलू की सब्जी', 'आलू गोभी'],
  bhindi: ['भिंडी', 'भिंडी सब्जी'],
  sabzi: ['सब्जी', 'सब्ज़ी', 'मिक्स वेज'],
  'chicken-curry': ['चिकन करी', 'चिकन मसाला'],
  'chicken-breast': ['चिकन ब्रेस्ट', 'ग्रिल्ड चिकन'],
  biryani: ['बिरयानी', 'चिकन बिरयानी'],
  'fish-curry': ['फिश करी', 'मछली'],
  egg: ['एग', 'अंडा', 'अंडे', 'उबला अंडा', 'उबले अंडे'],
  omelette: ['ऑमलेट', 'आमलेट'],
  dosa: ['डोसा', 'डोसे'],
  idli: ['इडली'],
  sambar: ['सांभर', 'सांबर'],
  poha: ['पोहा'],
  upma: ['उपमा'],
  oats: ['ओट्स'],
  bread: ['ब्रेड', 'टोस्ट'],
  milk: ['दूध', 'मिल्क', 'टोंड मिल्क'],
  curd: ['दही', 'कर्ड', 'योगर्ट'],
  chaas: ['छाछ', 'मट्ठा', 'बटरमिल्क'],
  lassi: ['लस्सी'],
  chai: ['चाय', 'टी'],
  'coconut-water': ['नारियल पानी', 'कोकोनट वाटर'],
  banana: ['केला', 'केले', 'बनाना'],
  apple: ['सेब', 'एप्पल'],
  mango: ['आम', 'मैंगो'],
  almonds: ['बादाम', 'आमंड्स'],
  'peanut-butter': ['पीनट बटर'],
  whey: ['व्हे प्रोटीन', 'वे प्रोटीन', 'प्रोटीन पाउडर', 'प्रोटीन शेक'],
  samosa: ['समोसा', 'समोसे'],
  pakora: ['पकोड़ा', 'पकोड़े', 'भजिया'],
  'vada-pav': ['वड़ा पाव', 'वडापाव'],
  'gulab-jamun': ['गुलाब जामुन'],
  butter: ['बटर', 'मक्खन'],
  ghee: ['घी'],
  sugar: ['चीनी', 'शुगर'],
  ketchup: ['केचप', 'सॉस', 'टोमैटो केचप'],
};

// The name the coach says in a Hindi reply: the first Hindi alias unless a better spoken one is listed.
const HI_NAME = {
  rice: 'चावल', egg: 'अंडा', 'chicken-breast': 'चिकन ब्रेस्ट', whey: 'व्हे प्रोटीन', milk: 'दूध',
  'aloo-sabzi': 'आलू की सब्जी', sabzi: 'सब्जी', chai: 'चाय', 'peanut-butter': 'पीनट बटर', 'fish-curry': 'फिश करी',
};

// What each food contains that people commonly avoid, so advice can respect diets and allergies.
const CONTAINS = {
  dairy: ['milk', 'curd', 'chaas', 'lassi', 'chai', 'paneer', 'paneer-bhurji', 'palak-paneer', 'paneer-tikka', 'paneer-paratha', 'whey', 'butter', 'ghee', 'gulab-jamun'],
  egg: ['egg', 'omelette'],
  chicken: ['chicken-curry', 'chicken-breast', 'biryani'],
  fish: ['fish-curry'],
};
const containsOf = (id) => Object.keys(CONTAINS).filter((k) => CONTAINS[k].includes(id));

export const FOODS = ROWS.map(([id, name, aliases, n, servings]) => ({
  id,
  name,
  nameHi: HI_NAME[id] ?? HI[id]?.[0] ?? name,
  contains: containsOf(id),
  aliases: [...aliases, ...(HI[id] ?? [])],
  servings,
  per100: { kcal: n[0], carbs: n[1], fat: n[2], protein: n[3], sodium: n[4], sugar: n[5] },
  verified: false,
}));

export const FOOD_BY_ID = Object.fromEntries(FOODS.map((f) => [f.id, f]));

export function defaultUnit(food) {
  return Object.keys(food.servings)[0];
}

/** Grams for `qty` of `unit`, or null if this food has no such unit. */
export function toGrams(food, qty, unit) {
  const per = UNIT_G[unit] ?? food.servings[unit];
  return per == null ? null : qty * per;
}

export function nutrientsFor(food, grams) {
  const k = grams / 100;
  const out = {};
  for (const [key, v] of Object.entries(food.per100)) out[key] = Math.round(v * k * 10) / 10;
  out.kcal = Math.round(out.kcal);
  return out;
}
