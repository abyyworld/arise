// A rough guess of calories and protein in what someone wrote they ate ("porridge with banana",
// "2 eggs and toast", "chicken burrito"), from a small table of everyday food kept in the app. No
// network and no AI: it's worked out on the device, and it's only a guess, said as "about". Words
// it doesn't know are kept apart as "not sure", never guessed.
//
// Each food has one usual portion (a bowl, a slice, an egg) with its calories and grams of protein.
// "2", "two", "half", "a bowl of", "big" and grams ("200g") change how many portions. A dish (a
// burrito, plov, a sandwich) counts as a whole: "chicken burrito" is a burrito, not chicken and a
// burrito.
//
// Pure: no store, no DOM.

export interface Food {
  name: string; // the first of its names, as shown
  names: string[]; // every way of writing it, lower case
  portion: string; // the usual portion, in words: "a bowl", "an egg"
  g: number; // grams (or ml) in that portion
  kcal: number;
  protein: number; // grams
  dish: boolean; // a whole dish: other foods named with it are what's in it
  n: number; // portions when no number is given ("sushi": a pack)
  slice?: number; // portions in a slice, when that's not one (a pizza portion is 2 slices)
}

// names | portion | grams | kcal | protein | flags (d: a dish, n3: 3 when no number, s0.5: a
// slice is half a portion). Values are rounded, typical UK and Central Asian portions.
const TABLE = `
porridge,oatmeal,oats,overnight oats|a bowl, made with milk|250|250|10
granola|a bowl|60|270|6
cereal,cornflakes,coco pops,frosties,cheerios|a bowl with milk|155|230|8
muesli|a bowl|60|220|6
weetabix|a biscuit|19|68|2.3|n2
egg,boiled egg,fried egg,scrambled egg,poached egg|an egg|50|75|6.5
omelette,omelet|a 2-egg omelette|120|200|13|d
toast|a slice|35|95|3.5
bread,white bread,brown bread|a slice|36|90|3.5
non,non bread,uzbek bread,lepyoshka,lepeshka,tandir non,obi non|a quarter of a round loaf|75|200|6.5
naan,naan bread|a naan|90|260|8
pitta,pita|a pitta|60|160|5.5
bagel|a bagel|90|250|10
croissant|a croissant|60|250|5
pancake,blini,blin,crepe|a pancake|50|110|3|n3
waffle|a waffle|75|220|6
crumpet|a crumpet|55|100|3
syrniki,syrnik|a pancake|50|120|7|n3
full english,english breakfast,fry up,fry-up,cooked breakfast|a plate|450|850|40|d
baked beans,beans|half a tin|200|160|9.5
bacon|a rasher|25|70|5|n2
sausage,banger|a sausage|50|150|7|n2
hash brown|a hash brown|60|130|1.5
yoghurt,yogurt|a pot|150|120|6
greek yoghurt,greek yogurt|a pot|170|160|15
skyr|a pot|150|95|16
kefir|a glass|250|140|8.5
ayran|a glass|250|90|4
milk|a glass|250|120|8.5
oat milk|a glass|250|120|1
cheese,cheddar|a piece|30|120|7.5
cottage cheese|a serving|100|100|11
tvorog,quark,suzma|a serving|100|120|17
butter|a knob|10|75|0
jam|a spoon|15|40|0
honey|a spoon|20|60|0
peanut butter|a spoon|16|95|4
nutella|a spoon|15|80|1
avocado|an avocado|150|240|3
banana|a banana|120|105|1.3
apple|an apple|180|95|0.5
orange,satsuma,clementine,mandarin|an orange|130|60|1.2
pear|a pear|170|100|0.6
grape|a handful|80|55|0.5
berry,strawberry,blueberry,raspberry|a handful|80|35|0.6
melon,watermelon|a slice|200|60|1.2
mango|a mango|200|120|1.6
date|a date|15|42|0.4|n3
dried fruit,dried apricot,kuraga,raisin,prune|a handful|30|75|0.8
pomegranate|a cup of seeds|175|145|3
persimmon|a persimmon|170|120|1
apricot|an apricot|35|17|0.5|n3
peach,nectarine|a peach|150|60|1.4
kiwi|a kiwi|75|45|0.8
fruit,fruit salad|a bowl|150|80|1
nut,almond,walnut,cashew,peanut,pistachio,hazelnut,mixed nuts|a handful|30|180|6
seed,sunflower seed,pumpkin seed|a handful|30|175|6
chocolate,dark chocolate,milk chocolate|a bar|45|240|3
chocolate bar,snickers,mars,twix,kitkat,kit kat,bounty|a bar|50|240|4
crisp,packet of crisps,pringles|a bag|25|130|1.6
biscuit,digestive|a biscuit|15|70|1|n2
cookie|a cookie|30|150|2
cake|a slice|80|300|4
brownie|a brownie|60|250|3
muffin|a muffin|100|400|6
doughnut,donut|a doughnut|75|270|4
ice cream|a scoop|60|130|2.3|n2
protein bar|a bar|60|220|20
protein shake,whey|a shake|30|120|24
cereal bar,granola bar,flapjack|a bar|35|140|2.5
popcorn|a bag|30|150|3
halva,halwa|a piece|30|160|4
chak-chak,chak chak|a piece|50|230|3
baursak,boorsok,bursak|a piece|25|100|2|n4
kurt,qurt|a ball|10|30|3|n3
sandwich,sarnie,butty,sub|a sandwich|200|400|18|d
toastie,panini,grilled cheese|a toastie|180|450|20|d
wrap|a wrap|220|450|22|d
burrito|a burrito|350|650|30|d
taco|a taco|100|210|9|d|n2
quesadilla|a quesadilla|200|500|25|d
nachos|a plate|200|600|15|d
jacket potato,baked potato,jacket|a potato with a filling|350|450|15|d
potato,boiled potato,new potato|a potato|170|130|3.4
mash,mashed potato|a serving|200|230|4
roast potato,roastie|a serving|150|225|4
chips,chip,fries,french fries,potato wedges,wedges|a portion|165|400|5
sweet potato|a sweet potato|150|130|2.4
roast dinner,sunday roast|a plate|550|750|45|d
fish and chips,fish & chips,fish n chips|a portion|500|1000|40|d
fish finger|a fish finger|28|55|3.5|n4
fish,cod,haddock,white fish|a fillet|140|130|28
salmon|a fillet|130|270|27
tuna|a tin|110|120|27
prawn,shrimp|a serving|100|100|22
chicken,chicken breast|a breast|150|250|46
chicken thigh|a thigh|90|190|22|n2
chicken wing,wing|a wing|40|100|9|n6
nugget,chicken nugget|a nugget|18|50|2.7|n6
chicken salad|a bowl|300|350|35|d
turkey|a serving|100|150|29
steak,beef steak|a steak|200|460|54
beef,mince,minced beef|a serving|125|250|25
lamb|a serving|120|330|30
pork,pork chop|a chop|150|320|40
ham|a slice|25|30|5|n2
burger,cheeseburger,hamburger,big mac|a burger|230|550|28|d
hot dog|a hot dog|150|300|11|d
pizza|half a medium pizza|280|750|32|d|s0.25
pasta,spaghetti,penne,macaroni,fusilli,tagliatelle|a plate|250|400|14
spaghetti bolognese,bolognese,spag bol|a plate|400|600|30|d
lasagne,lasagna|a portion|350|550|30|d
carbonara|a plate|400|750|30|d
mac and cheese,mac n cheese,macaroni cheese|a bowl|300|550|20|d
pasta bake|a portion|350|500|22|d
risotto|a plate|350|500|12|d
rice,white rice,brown rice,boiled rice|a bowl|180|230|4.5
fried rice,egg fried rice|a portion|300|520|12|d
curry,chicken curry,tikka masala,korma,jalfrezi,biryani|a portion|350|450|32|d
dal,dhal,daal,lentil curry|a bowl|250|280|15|d
lentil|a serving|150|175|13.5
chickpea|half a tin|120|145|8.5
hummus,houmous|a serving|50|150|4
falafel|a falafel|25|85|3.4|n4
couscous|a serving|150|170|6
quinoa|a serving|150|180|6.5
buckwheat,grechka,kasha|a bowl|200|200|7
stir fry,stir-fry|a plate|350|450|25|d
noodle,egg noodle|a bowl|200|280|9
pot noodle,instant noodle,doshirak,ramen noodle|a pot|300|380|8|d
ramen|a bowl|600|500|22|d
pho|a bowl|650|450|30|d
sushi|a pack of 8 pieces|240|360|14|d
poke,poke bowl|a bowl|450|600|30|d
soup,tomato soup,chicken soup,lentil soup|a bowl|300|180|6|d
salad,side salad,green salad|a bowl|200|120|3|d
tofu|a serving|150|180|19
pie,meat pie,chicken pie|a pie|230|550|20|d
cottage pie,shepherd's pie,shepherds pie|a portion|350|450|25|d
pasty,cornish pasty|a pasty|230|600|15|d
sausage roll|a sausage roll|100|330|9|d
kebab,doner,doner kebab,shawarma|a kebab|400|900|40|d
quiche|a slice|150|400|13|d
scotch egg|a scotch egg|115|280|12|d
yorkshire pudding|a yorkshire pudding|30|80|3|n2
samosa|a samosa|70|180|4|d|n2
plov,osh,palov,pilaf,pilau|a plate|350|650|20|d
lagman,laghman,lag'mon|a bowl|500|550|25|d
samsa,somsa|a samsa|150|400|12|d
manti,manty,mantu|a manti|60|120|6|d|n5
shashlik,shashlyk,shish kebab,kabob|a skewer|100|250|20|d|n2
chuchvara,pelmeni,dumpling,vareniki,khinkali|a plate|250|550|24|d
shurpa,shorpo,shorva|a bowl|450|350|20|d
mastava|a bowl|400|300|12|d
dimlama|a plate|400|450|22|d
beshbarmak|a plate|400|700|35|d
naryn|a plate|300|500|25|d
hanum,khanum|a portion|250|450|18|d
cheburek,chebureki,chiburek|a cheburek|125|350|11|d
belyash|a belyash|100|300|11|d
borscht,borsch,borshch|a bowl|350|200|8|d
kazy,kazi,qazi|a few slices|50|180|8
achichuk,shakarob|a bowl|150|40|1|d
olivier,olivier salad,olivye|a bowl|200|380|9|d
peas|a serving|80|55|4.3
carrot|a serving|80|30|0.5
broccoli|a serving|80|28|2.4
vegetable,veg,veggie,greens,salad leaves|a serving|80|35|2
tomato|a tomato|120|22|1
cucumber|half a cucumber|150|23|1
spinach|a handful|30|7|0.9
sweetcorn,corn|a serving|80|70|2.3
mushroom|a serving|80|18|2.5
gravy|a serving|50|15|0.5
ketchup|a spoon|15|15|0.2
mayo,mayonnaise|a spoon|15|100|0.2
olive oil,oil|a spoon|14|120|0
sugar|a teaspoon|4|16|0
coffee,americano,espresso,black coffee|a cup|250|15|0.8
latte|a cup|350|190|12
cappuccino|a cup|250|120|7
flat white|a cup|220|110|6
hot chocolate|a mug|250|200|8
tea,cup of tea,cuppa,builder's tea|a cup|250|20|1
green tea,kok choy,herbal tea|a cup|250|2|0
juice,orange juice,apple juice|a glass|250|110|1.7
smoothie|a bottle|250|140|2
coke,cola,pepsi,fanta,sprite,fizzy drink,soda,lemonade|a can|330|140|0
diet coke,coke zero,pepsi max,diet drink|a can|330|1|0
energy drink,red bull,monster|a can|250|115|0
kompot|a glass|250|100|0.5
beer,lager,ale,cider|a pint|568|240|2
wine,red wine,white wine,prosecco|a glass|175|160|0
vodka,whisky,whiskey,gin,rum|a shot|25|55|0
water,sparkling water|a glass|250|0|0
`;

function parse(): Food[] {
  return TABLE.trim()
    .split('\n')
    .map((row) => {
      const [names, portion, g, kcal, protein, ...flags] = row.split('|');
      const list = names.split(',').map((x) => x.trim().toLowerCase());
      const f: Food = { name: list[0], names: list, portion, g: Number(g), kcal: Number(kcal), protein: Number(protein), dish: false, n: 1 };
      for (const flag of flags) {
        if (flag === 'd') f.dish = true;
        else if (flag[0] === 'n') f.n = Number(flag.slice(1));
        else if (flag[0] === 's') f.slice = Number(flag.slice(1));
      }
      return f;
    });
}

export const FOODS: readonly Food[] = parse();

// ---------- words

// The forms a word can stand for, so "eggs", "potatoes", "sandwiches" and "berries" find "egg",
// "potato", "sandwich" and "berry".
function forms(w: string): string[] {
  const out = [w];
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) out.push(w.slice(0, -1));
  if (w.length > 4 && w.endsWith('es')) out.push(w.slice(0, -2));
  if (w.length > 4 && w.endsWith('ies')) out.push(`${w.slice(0, -3)}y`);
  return out;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/(\d)\s*(g|gr|grams?|ml|kg)\b/g, '$1$2')
    .replace(/[^a-z0-9À-ɏ'&.½/-]+/g, ' ')
    .split(' ')
    .map((w) => w.replace(/^['.-]+|['.-]+$/g, ''))
    .filter(Boolean);

// Every name as its words, longest first, so "chicken burrito" is tried before "chicken".
const NAMES: { words: string[]; food: Food }[] = FOODS.flatMap((food) => food.names.map((n) => ({ words: words(n), food }))).sort((a, b) => b.words.length - a.words.length);

function matchAt(ws: string[], i: number): { food: Food; len: number } | null {
  for (const { words: nw, food } of NAMES) {
    if (i + nw.length > ws.length) continue;
    let ok = true;
    for (let j = 0; j < nw.length && ok; j++) ok = forms(ws[i + j]).includes(nw[j]);
    if (ok) return { food, len: nw.length };
  }
  return null;
}

const NUMBERS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, dozen: 12, couple: 2, few: 3, both: 2, double: 2, triple: 3 };
const SIZES: Record<string, number> = { big: 1.5, large: 1.5, huge: 2, massive: 2, small: 0.6, little: 0.6, mini: 0.5, tiny: 0.4, extra: 1, medium: 1, regular: 1 };
// Containers and pieces: one is the food's usual portion, unless the food says otherwise (a slice).
const UNITS = new Set(['bowl', 'plate', 'cup', 'glass', 'mug', 'slice', 'piece', 'handful', 'portion', 'serving', 'can', 'tin', 'bottle', 'pint', 'pot', 'bar', 'bag', 'packet', 'pack', 'box', 'spoon', 'spoonful', 'tablespoon', 'teaspoon', 'tbsp', 'tsp', 'scoop', 'shot', 'skewer', 'stick', 'tub', 'carton', 'loaf', 'round']);
// Words that say nothing about how much or what.
const FILLER = new Set(['of', 'the', 'some', 'my', 'i', 'just', 'had', 'ate', 'eaten', 'have', 'having', 'also', 'then', 'more', 'bit', 'lot', 'lots', 'fresh', 'homemade', 'home', 'made', 'fried', 'boiled', 'grilled', 'baked', 'roasted', 'roast', 'scrambled', 'poached', 'steamed', 'raw', 'cold', 'hot', 'warm', 'spicy', 'plain', 'leftover', 'leftovers', 'quick', 'nice', 'lovely', 'tasty', 'delicious', 'healthy', 'light', 'heavy', 'proper', 'whole', 'full', 'cooked', 'own', 'mum', "mum's", 'mums', 'for', 'at', 'in', 'from', 'today', 'tonight', 'this', 'morning', 'afternoon', 'evening', 'again', 'too', 'as', 'well', 'x', 'it', 'very', 'really', 'so', 'quite']);

function numberOf(w: string): number | null {
  if (Object.hasOwn(NUMBERS, w)) return NUMBERS[w];
  const frac = /^(\d+)\/(\d+)$/.exec(w);
  if (frac) return Number(frac[2]) > 0 ? Number(frac[1]) / Number(frac[2]) : null;
  const x = /^x?(\d+(?:\.\d+)?)x?$/.exec(w);
  return x ? Number(x[1]) : null;
}

// ---------- the guess

export interface FoodItem {
  food: Food;
  count: number; // portions
  kcal: number;
  protein: number;
}

export interface Guess {
  items: FoodItem[];
  unsure: string[]; // what it didn't know, as written
  kcal: number; // rounded to 10
  protein: number; // whole grams
}

// One part ("2 boiled eggs", "a big bowl of plov", "chicken burrito"): what's in it, and the words
// left over when nothing was found.
function partOf(text: string): { items: FoodItem[]; unsure: string } {
  const ws = words(text);
  const found: Food[] = [];
  let count: number | null = null;
  let half = false;
  let size = 1;
  let grams = 0;
  let slices = false;
  const left: string[] = [];
  for (let i = 0; i < ws.length; ) {
    const m = matchAt(ws, i);
    if (m) {
      found.push(m.food);
      i += m.len;
      continue;
    }
    const w = ws[i++];
    const g = /^(\d+(?:\.\d+)?)(g|gr|grams?|ml|kg)$/.exec(w);
    if (g) {
      grams = Number(g[1]) * (g[2] === 'kg' ? 1000 : 1);
      continue;
    }
    if (w === 'half' || w === '½') {
      half = true;
      continue;
    }
    if (w === 'a' || w === 'an') continue;
    const n = numberOf(w);
    if (n != null) {
      // (A big number with no unit isn't how many: "500" of something.)
      if (n > 0 && n <= 20) count = n;
      continue;
    }
    if (Object.hasOwn(SIZES, w)) {
      size *= SIZES[w];
      continue;
    }
    const unit = forms(w).find((x) => UNITS.has(x));
    if (unit) {
      if (unit === 'slice') slices = true;
      continue;
    }
    if (FILLER.has(w) || /^(with|and|on|or|&)$/.test(w)) continue;
    left.push(w);
  }
  if (!found.length) return { items: [], unsure: left.length ? text.trim() : '' };
  // A dish takes in what was named with it: "chicken burrito" is a burrito.
  const dishes = found.filter((f) => f.dish);
  const counted = dishes.length ? dishes : found;
  if (half) count = (count ?? 1) * 0.5;
  const items = counted.map((food, i): FoodItem => {
    let n = i === 0 && count != null ? count : food.n;
    if (i === 0 && grams > 0 && food.g > 0) n = grams / food.g;
    else if (i === 0 && slices && food.slice) n = (count ?? 1) * food.slice;
    if (i === 0) n *= size;
    n = Math.round(n * 100) / 100;
    return { food, count: n, kcal: food.kcal * n, protein: food.protein * n };
  });
  return { items, unsure: '' };
}

// Words that join foods in one meal ("porridge with banana", "beans on toast", "eggs, toast").
// A food whose name has one of them in it ("fish and chips") is kept whole.
const JOIN = /\s*(?:,|;|\+|&|\band\b|\bwith\b|\bon\b|\bplus\b|\bthen\b|\balso\b)\s*/i;
const WHOLE = FOODS.flatMap((f) => f.names).filter((n) => JOIN.test(n));

export function guessFood(text: string): Guess {
  let t = ` ${text.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ')} `;
  // Names with a joining word in them: kept whole by writing them without spaces for now.
  const kept = new Map<string, string>();
  WHOLE.forEach((name, i) => {
    const key = `zzwhole${i}zz`;
    const re = new RegExp(`(^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[^a-z]|$)`, 'g');
    if (re.test(t)) {
      t = t.replace(re, `$1${key}`);
      kept.set(key, name);
    }
  });
  const parts = t
    .split(JOIN)
    .map((p) => p.replace(/zzwhole\d+zz/g, (k) => kept.get(k) || k).trim())
    .filter(Boolean);
  const items: FoodItem[] = [];
  const unsure: string[] = [];
  for (const p of parts) {
    const r = partOf(p);
    items.push(...r.items);
    if (r.unsure) unsure.push(r.unsure);
  }
  const kcal = items.reduce((n, x) => n + x.kcal, 0);
  const protein = items.reduce((n, x) => n + x.protein, 0);
  return { items, unsure, kcal: Math.round(kcal / 10) * 10, protein: Math.round(protein) };
}

// Whether it looks like food at all: something found and nothing unknown.
export const allFood = (g: Guess) => g.items.length > 0 && g.unsure.length === 0;

// "about 650 kcal and 30 g protein", or '' when nothing was found.
export function guessText(g: Pick<Guess, 'kcal' | 'protein'>, found = true): string {
  if (!found) return '';
  return `about ${g.kcal.toLocaleString('en-GB')} kcal and ${g.protein} g protein`;
}
