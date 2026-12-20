/**
 * Comprehensive bidirectional English <-> Hinglish / Hindi / Regional Indian
 * grocery, produce, dairy, spice, snack, personal care & household synonym groups.
 *
 * When a shopper searches any term in a group (e.g. "namak"), search
 * automatically expands to match sibling terms (e.g. "salt") and vice versa.
 */
const SYNONYM_GROUPS: ReadonlyArray<readonly string[]> = [
  // --- Staples, Grains, Flours & Sweeteners ---
  ['salt', 'namak', 'rock salt', 'sendha namak', 'kala namak', 'black salt'],
  ['sugar', 'cheeni', 'chini', 'shakkar', 'shakar', 'misri', 'mishri'],
  ['jaggery', 'gud', 'gur'],
  ['wheat', 'flour', 'atta', 'aata', 'gehun', 'gehu', 'sharbati'],
  ['maida', 'all purpose flour', 'refined flour'],
  ['besan', 'gram flour', 'chickpea flour'],
  ['suji', 'sooji', 'rava', 'rawa', 'semolina'],
  ['poha', 'pohe', 'flattened rice', 'beaten rice', 'aval'],
  ['daliya', 'dalia', 'broken wheat', 'cracked wheat'],
  ['sattu', 'roasted gram flour'],
  ['cornflour', 'corn flour', 'makki atta', 'makka atta', 'maize flour'],
  ['ragi', 'nachni', 'finger millet'],
  ['bajra', 'pearl millet'],
  ['jowar', 'sorghum'],
  ['sabudana', 'sago', 'tapioca'],
  ['rice', 'chawal', 'chaawal', 'basmati', 'sona masoori', 'kolam'],
  ['vermicelli', 'sewai', 'sewaiyan', 'sevai', 'semiya'],
  ['oats', 'jai'],

  // --- Pulses & Lentils (Dals) ---
  ['dal', 'daal', 'lentil', 'lentils', 'pulses'],
  ['toor', 'tur', 'arhar', 'pigeon pea'],
  ['moong', 'mung', 'green gram'],
  ['masoor', 'masur', 'red lentil'],
  ['urad', 'udad', 'black gram'],
  ['chana', 'channa', 'chole', 'chhole', 'chickpea', 'chickpeas', 'kabuli chana'],
  ['rajma', 'kidney beans', 'red beans'],
  ['lobia', 'chawli', 'black eyed peas'],
  ['matki', 'moth', 'moth beans'],
  ['soya', 'soybean', 'soyabean', 'nutrela', 'soya chunks'],

  // --- Oils, Ghee & Condiments ---
  ['oil', 'tel', 'cooking oil', 'refined oil'],
  ['mustard oil', 'sarson tel', 'sarso tel', 'sarson', 'sarso'],
  ['groundnut oil', 'peanut oil', 'moongfali tel'],
  ['coconut oil', 'nariyal tel'],
  ['sunflower oil', 'surajmukhi tel'],
  ['olive oil', 'jaitun tel', 'jaitun'],
  ['sesame oil', 'til tel', 'gingelly oil'],
  ['ghee', 'desi ghee', 'clarified butter'],
  ['vinegar', 'sirka'],
  ['pickle', 'achar', 'achaar'],
  ['chutney', 'chatni'],
  ['sauce', 'ketchup', 'tomato ketchup', 'tomato sauce'],
  ['jam', 'murabba'],
  ['honey', 'shahad', 'shehad', 'madhu'],

  // --- Spices & Masalas ---
  ['spice', 'spices', 'masala', 'masale'],
  ['turmeric', 'haldi'],
  ['chilli', 'chili', 'mirch', 'mirchi', 'lal mirch', 'red chilli'],
  ['green chilli', 'hari mirch', 'hari mirchi'],
  ['coriander', 'dhaniya', 'dhania', 'cilantro', 'kothmir'],
  ['cumin', 'jeera', 'jira'],
  ['mustard', 'rai', 'sarson', 'sarso'],
  ['fenugreek', 'methi', 'kasuri methi'],
  ['fennel', 'saunf', 'sauf'],
  ['carom', 'ajwain', 'ajwayan'],
  ['asafoetida', 'hing', 'heeng'],
  ['cardamom', 'elaichi', 'ilaychi', 'ilaichi'],
  ['clove', 'cloves', 'laung', 'lavang'],
  ['cinnamon', 'dalchini', 'daalchini'],
  ['pepper', 'black pepper', 'kali mirch', 'kalimirch'],
  ['bay leaf', 'tej patta', 'tejpatta'],
  ['nutmeg', 'jaiphal', 'jayphal'],
  ['mace', 'javitri'],
  ['star anise', 'chakra phool'],
  ['saffron', 'kesar', 'zafran'],
  ['amchur', 'aamchur', 'dry mango powder'],
  ['tamarind', 'imli'],
  ['poppy seeds', 'khus khus', 'khas khas', 'posto'],
  ['sesame', 'til'],
  ['baking soda', 'meetha soda', 'mitha soda'],

  // --- Fresh Vegetables (Sabzi) ---
  ['vegetable', 'vegetables', 'veggie', 'veggies', 'sabzi', 'sabji', 'tarkari'],
  ['potato', 'potatoes', 'aloo', 'alu', 'batata'],
  ['onion', 'onions', 'pyaz', 'pyaaz', 'kanda'],
  ['spring onion', 'hara pyaz', 'green onion', 'scallion'],
  ['tomato', 'tomatoes', 'tamatar'],
  ['garlic', 'lahsun', 'lehsun', 'lasun'],
  ['ginger', 'adrak'],
  ['lemon', 'lime', 'nimbu', 'neembu', 'limbu'],
  ['spinach', 'palak'],
  ['mint', 'pudina', 'phudina'],
  ['curry leaves', 'kadi patta', 'kadipatta', 'curry patta', 'meetha neem'],
  ['cabbage', 'patta gobhi', 'band gobhi', 'bandgobi'],
  ['cauliflower', 'phool gobhi', 'gobhi', 'gobi'],
  ['carrot', 'carrots', 'gajar'],
  ['radish', 'mooli', 'muli'],
  ['beetroot', 'beet', 'chukandar'],
  ['turnip', 'shalgam'],
  ['brinjal', 'eggplant', 'aubergine', 'baingan', 'baigan', 'brinjals'],
  ['okra', 'ladyfinger', 'lady finger', 'bhindi'],
  ['capsicum', 'bell pepper', 'shimla mirch'],
  ['peas', 'green peas', 'matar', 'mutter'],
  ['beans', 'french beans', 'fali', 'phali'],
  ['cluster beans', 'gawar', 'guar', 'gawar phali'],
  ['bottle gourd', 'lauki', 'ghiya', 'dudhi', 'doodhi'],
  ['bitter gourd', 'karela'],
  ['ridge gourd', 'turai', 'tori', 'torai'],
  ['pointed gourd', 'parwal', 'parval', 'patol'],
  ['ivy gourd', 'tindora', 'kundru', 'tendli'],
  ['apple gourd', 'tinda'],
  ['pumpkin', 'kaddu', 'bhopla'],
  ['ash gourd', 'petha'],
  ['drumstick', 'sahjan', 'moringa', 'shevga'],
  ['sweet potato', 'shakarkand', 'shakarkandi'],
  ['yam', 'jimikand', 'suran'],
  ['taro', 'arbi', 'arvi'],
  ['lotus stem', 'kamal kakdi', 'bhein'],
  ['mushroom', 'mushrooms', 'khumbi'],
  ['corn', 'sweet corn', 'bhutta', 'makka', 'makai'],
  ['cucumber', 'kheera', 'khira', 'kakdi'],
  ['jackfruit', 'kathal'],
  ['raw banana', 'kachha kela', 'kacha kela'],

  // --- Fresh Fruits (Phal) ---
  ['fruit', 'fruits', 'fal', 'phal'],
  ['mango', 'mangoes', 'aam', 'alphonso'],
  ['apple', 'apples', 'seb'],
  ['banana', 'bananas', 'kela', 'kele'],
  ['orange', 'oranges', 'santra', 'narangi'],
  ['sweet lime', 'mosambi', 'mausambi', 'mousambi'],
  ['grapes', 'grape', 'angoor', 'angur'],
  ['pomegranate', 'anar', 'anaar'],
  ['papaya', 'papita', 'papeeta'],
  ['watermelon', 'tarbooz', 'tarbuj'],
  ['muskmelon', 'kharbooja', 'kharbuja'],
  ['guava', 'amrood', 'amrud', 'peru'],
  ['pineapple', 'ananas'],
  ['coconut', 'nariyal', 'narial', 'tender coconut'],
  ['pear', 'nashpati'],
  ['plum', 'aloo bukhara'],
  ['peach', 'aadu', 'aaru'],
  ['apricot', 'khubani'],
  ['avocado', 'makhanphal'],
  ['custard apple', 'sitaphal', 'sharifa'],
  ['sapota', 'chikoo', 'chiku'],
  ['lychee', 'litchi'],
  ['fig', 'figs', 'anjeer'],
  ['dates', 'khajoor', 'khajur'],
  ['gooseberry', 'amla', 'aanwla'],
  ['sugarcane', 'ganna'],

  // --- Dry Fruits & Nuts ---
  ['dry fruit', 'dry fruits', 'mewa', 'meva'],
  ['almond', 'almonds', 'badam', 'badaam'],
  ['cashew', 'cashews', 'kaju'],
  ['walnut', 'walnuts', 'akhrot'],
  ['pistachio', 'pistachios', 'pista'],
  ['raisin', 'raisins', 'kishmish', 'kismis'],
  ['peanut', 'peanuts', 'moongfali', 'mungfali', 'singdana'],
  ['fox nut', 'foxnut', 'makhana'],
  ['flax seeds', 'alsi'],
  ['copra', 'kopra', 'khopra', 'dry coconut'],

  // --- Dairy, Bakery & Eggs ---
  ['milk', 'doodh', 'dudh'],
  ['curd', 'yogurt', 'yoghurt', 'dahi'],
  ['buttermilk', 'chaas', 'chach', 'chhachh', 'mattha'],
  ['paneer', 'cottage cheese'],
  ['butter', 'makkhan', 'makhan'],
  ['cream', 'malai'],
  ['khoya', 'mawa', 'khoa'],
  ['egg', 'eggs', 'anda', 'ande'],
  ['bread', 'pav', 'bun', 'loaf', 'sourdough'],
  ['rusk', 'toast'],
  ['biscuit', 'biscuits', 'cookie', 'cookies'],

  // --- Meat, Poultry & Seafood ---
  ['meat', 'gosht', 'maas'],
  ['chicken', 'murga', 'murgi', 'poultry'],
  ['mutton', 'lamb', 'bakra'],
  ['fish', 'machli', 'machhi'],
  ['prawn', 'prawns', 'shrimp', 'jhinga'],

  // --- Beverages, Tea, Coffee & Snacks ---
  ['tea', 'chai', 'chay', 'chai patti'],
  ['coffee', 'kapi', 'filter coffee'],
  ['juice', 'ras'],
  ['water', 'paani', 'pani', 'mineral water'],
  ['cold drink', 'soft drink', 'soda', 'cola'],
  ['snacks', 'snack', 'namkeen', 'farsan', 'munchies'],
  ['chips', 'wafers', 'potato chips'],
  ['noodles', 'maggi', 'chowmein'],
  ['sweets', 'mithai', 'sweet'],
  ['papad', 'pappad', 'papadum'],

  // --- Personal Care & Household ---
  ['soap', 'sabun', 'saabun', 'bath soap'],
  ['toothpaste', 'manjan', 'paste'],
  ['detergent', 'washing powder', 'surf'],
  ['dishwash', 'bartan', 'dish soap'],
  ['floor cleaner', 'phenyl', 'finail', 'lizol'],
  ['broom', 'jhadu', 'jhaadu'],
  ['mop', 'pocha', 'poncha'],
  ['mosquito', 'machhar', 'machar', 'repellent'],
  ['incense', 'agarbatti', 'dhoop'],
  ['matchbox', 'machis', 'maachis'],
  ['candle', 'mombatti'],
  ['garbage bag', 'trash bag', 'kachra bag'],
  ['diaper', 'diapers', 'pampers'],
  ['sanitary pad', 'pads', 'sanitary napkin'],
  ['battery', 'batteries', 'cell'],
];

/**
 * Expands a search query with bilingual grocery synonyms.
 * Always preserves the original query first and caps expansion to keep SQL fast.
 */
export function expandSearchTerms(rawQuery?: string | null): string[] {
  const trimmed = rawQuery?.trim();
  if (!trimmed) {
    return [];
  }

  const normalized = trimmed.toLowerCase();
  const tokens = normalized.split(/\s+/).filter(Boolean);
  const terms = new Set<string>([trimmed]);

  for (const group of SYNONYM_GROUPS) {
    const matched = group.some(
      (syn) => syn === normalized || tokens.includes(syn),
    );
    if (matched) {
      for (const syn of group) {
        terms.add(syn);
      }
    }
  }

  return Array.from(terms).slice(0, 16);
}
