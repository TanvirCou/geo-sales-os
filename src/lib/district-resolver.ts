// Bangladesh districts, their spellings, and well-known localities inside each of them

export interface DistrictDefinition {
  name: string;
  division: string;
  /** Spellings of the district itself. */
  names: string[];
  /** Towns, upazilas and areas that identify the district when it is not written out. */
  localities: string[];
}

export const BANGLADESH_DISTRICTS: DistrictDefinition[] = [
  {
    name: "Dhaka",
    division: "Dhaka",
    names: ["dhaka", "ঢাকা", "dacca"],
    localities: ["dhanmondi", "ধানমন্ডি", "mirpur", "মিরপুর", "uttara", "উত্তরা", "gulshan", "গুলশান", "banani", "বনানী", "motijheel", "মতিঝিল", "badda", "বাড্ডা", "mohammadpur", "মোহাম্মদপুর", "tejgaon", "তেজগাঁও", "savar", "সাভার", "ashulia", "আশুলিয়া", "keraniganj", "keranigonj", "কেরানীগঞ্জ", "dhamrai", "ধামরাই", "farmgate", "ফার্মগেট", "pallabi", "পল্লবী", "khilgaon", "খিলগাঁও", "khilkhet", "খিলক্ষেত", "ramna", "wari", "lalbagh", "লালবাগ", "diabari", "aftabnagar", "basundhara", "bashundhara", "বসুন্ধরা", "banasree", "বনশ্রী", "rampura", "রামপুরা", "jatrabari", "যাত্রাবাড়ী", "demra", "ডেমরা", "kamrangirchar", "কামরাঙ্গীরচর", "hazaribagh", "হাজারীবাগ", "malibagh", "mogbazar", "moghbazar", "shyamoli", "শ্যামলী", "agargaon", "kafrul", "puran dhaka", "old dhaka", "nawabganj dhaka"],
  },
  {
    name: "Gazipur",
    division: "Dhaka",
    names: ["gazipur", "গাজীপুর"],
    localities: ["tongi", "টঙ্গী", "joydebpur", "জয়দেবপুর", "sreepur", "শ্রীপুর", "kaliakair", "কালিয়াকৈর", "kapasia", "কাপাসিয়া", "mawna", "মাওনা"],
  },
  {
    name: "Narayanganj",
    division: "Dhaka",
    names: ["narayanganj", "narayangonj", "নারায়ণগঞ্জ", "নারায়নগঞ্জ"],
    localities: ["fatullah", "ফতুল্লা", "rupganj", "রূপগঞ্জ", "sonargaon", "সোনারগাঁও", "siddhirganj", "সিদ্ধিরগঞ্জ", "araihazar", "আড়াইহাজার"],
  },
  {
    name: "Narsingdi",
    division: "Dhaka",
    names: ["narsingdi", "narshingdi", "নরসিংদী"],
    localities: ["madhabdi", "মাধবদী", "monohardi", "raipura"],
  },
  {
    name: "Munshiganj",
    division: "Dhaka",
    names: ["munshiganj", "munshigonj", "মুন্সীগঞ্জ", "মুন্সিগঞ্জ"],
    localities: ["bikrampur", "bickrampur", "mirkadim", "louhajang", "lohajang", "sirajdikhan", "gazaria"],
  },
  {
    name: "Manikganj",
    division: "Dhaka",
    names: ["manikganj", "manikgonj", "মানিকগঞ্জ"],
    localities: ["singair", "saturia", "shibalaya"],
  },
  {
    name: "Tangail",
    division: "Dhaka",
    names: ["tangail", "টাঙ্গাইল"],
    localities: ["elenga", "madhupur", "ghatail", "mirzapur", "bhuapur", "sakhipur"],
  },
  {
    name: "Kishoreganj",
    division: "Dhaka",
    names: ["kishoreganj", "kishorganj", "kishoregonj", "kishorgonj", "কিশোরগঞ্জ"],
    localities: ["bhairab", "ভৈরব", "bajitpur", "katiadi"],
  },
  {
    name: "Faridpur",
    division: "Dhaka",
    names: ["faridpur", "ফরিদপুর"],
    localities: ["boalmari", "madhukhali"],
  },
  {
    name: "Gopalganj",
    division: "Dhaka",
    names: ["gopalganj", "gopalgonj", "গোপালগঞ্জ"],
    localities: ["tungipara", "kotalipara", "muksudpur"],
  },
  {
    name: "Madaripur",
    division: "Dhaka",
    names: ["madaripur", "মাদারীপুর"],
    localities: ["shibchar", "শিবচর", "kalkini"],
  },
  {
    name: "Shariatpur",
    division: "Dhaka",
    names: ["shariatpur", "শরীয়তপুর", "শরিয়তপুর"],
    localities: ["zajira", "jajira", "naria"],
  },
  {
    name: "Rajbari",
    division: "Dhaka",
    names: ["rajbari", "রাজবাড়ী", "রাজবাড়ি"],
    localities: ["pangsha", "goalanda", "goalando"],
  },
  {
    name: "Chattogram",
    division: "Chattogram",
    names: ["chittagong", "chattogram", "chattagram", "চট্টগ্রাম", "ctg"],
    localities: ["agrabad", "আগ্রাবাদ", "halishahar", "হালিশহর", "panchlaish", "chandgaon", "khulshi", "sitakunda", "mirsharai", "hathazari", "হাটহাজারী", "raozan", "patiya", "পটিয়া", "rangunia", "satkania", "lohagara", "sandwip", "boalkhali"],
  },
  {
    name: "Cox's Bazar",
    division: "Chattogram",
    names: ["cox's bazar", "coxs bazar", "cox bazar", "cox's bazaar", "coxsbazar", "কক্সবাজার"],
    localities: ["teknaf", "টেকনাফ", "ukhiya", "uttar ukhia", "chakaria", "চকরিয়া", "kutubdia", "maheshkhali", "inani", "patuartek"],
  },
  {
    name: "Rangamati",
    division: "Chattogram",
    names: ["rangamati", "রাঙ্গামাটি", "রাঙামাটি"],
    localities: ["kaptai"],
  },
  {
    name: "Bandarban",
    division: "Chattogram",
    names: ["bandarban", "বান্দরবান"],
    localities: ["thanchi"],
  },
  {
    name: "Khagrachhari",
    division: "Chattogram",
    names: ["khagrachhari", "khagrachari", "খাগড়াছড়ি"],
    localities: ["dighinala", "ramgarh"],
  },
  {
    name: "Cumilla",
    division: "Chattogram",
    names: ["cumilla", "comilla", "কুমিল্লা"],
    localities: ["kandirpar", "kandipar", "কান্দিরপাড়", "daudkandi", "দাউদকান্দি", "laksham", "লাকসাম", "chandina", "debidwar", "muradnagar", "chauddagram", "burichang"],
  },
  {
    name: "Chandpur",
    division: "Chattogram",
    names: ["chandpur", "চাঁদপুর"],
    localities: ["kachua", "কচুয়া", "kochua", "faridganj", "ফরিদগঞ্জ", "matlab", "মতলব", "hajiganj", "হাজীগঞ্জ", "shahrasti", "শাহরাস্তি", "haimchar", "হাইমচর"],
  },
  {
    name: "Feni",
    division: "Chattogram",
    names: ["feni", "ফেনী"],
    localities: ["parshuram", "daganbhuiyan", "dagonbhuiyan", "দাগনভূঞা", "chhagalnaiya", "sonagazi", "fulgazi"],
  },
  {
    name: "Noakhali",
    division: "Chattogram",
    names: ["noakhali", "নোয়াখালী"],
    localities: ["maijdee", "maijdi", "মাইজদী", "begumganj", "chowmuhani", "sonaimuri", "সোনাইমুড়ী", "চৌমুহনী", "hatiya", "senbagh"],
  },
  {
    name: "Lakshmipur",
    division: "Chattogram",
    names: ["lakshmipur", "laxmipur", "laxshmipur", "lakhsmipur", "lokkhipur", "laksmipur", "লক্ষ্মীপুর", "লক্ষীপুর"],
    localities: ["ramganj", "ramgonj", "রামগঞ্জ", "ramgati"],
  },
  {
    name: "Brahmanbaria",
    division: "Chattogram",
    names: ["brahmanbaria", "brahmonbaria", "b.baria", "b baria", "bbaria", "ব্রাহ্মণবাড়িয়া", "ব্রাহ্মনবাড়িয়া"],
    localities: ["akhaura", "আখাউড়া", "ashuganj", "nasirnagar", "nabinagar", "sarail", "bancharampur"],
  },
  {
    name: "Sylhet",
    division: "Sylhet",
    names: ["sylhet", "সিলেট"],
    localities: ["beanibazar", "golapganj", "jaflong", "জাফলং", "zindabazar", "gowainghat", "osmani nagar", "bishwanath"],
  },
  {
    name: "Moulvibazar",
    division: "Sylhet",
    names: ["moulvibazar", "moulovibazar", "maulvibazar", "moulavibazar", "মৌলভীবাজার"],
    localities: ["sreemangal", "srimangal", "শ্রীমঙ্গল", "kulaura", "barlekha", "rajnagar"],
  },
  {
    name: "Habiganj",
    division: "Sylhet",
    names: ["habiganj", "hobiganj", "hobigonj", "habigonj", "হবিগঞ্জ"],
    localities: ["shaistaganj", "madhabpur", "chunarughat", "nabiganj"],
  },
  {
    name: "Sunamganj",
    division: "Sylhet",
    names: ["sunamganj", "sunamgonj", "সুনামগঞ্জ"],
    localities: ["chhatak", "jagannathpur"],
  },
  {
    name: "Rajshahi",
    division: "Rajshahi",
    names: ["rajshahi", "রাজশাহী"],
    localities: ["puthia", "godagari", "charghat"],
  },
  {
    name: "Natore",
    division: "Rajshahi",
    names: ["natore", "নাটোর"],
    localities: ["baraigram", "singra", "lalpur"],
  },
  {
    name: "Naogaon",
    division: "Rajshahi",
    names: ["naogaon", "নওগাঁ"],
    localities: ["patnitala", "mohadevpur"],
  },
  {
    name: "Chapainawabganj",
    division: "Rajshahi",
    names: ["chapainawabganj", "chapai nawabganj", "chapai nawabgonj", "chapainawabgonj", "chapai", "চাঁপাইনবাবগঞ্জ", "চাপাইনবাবগঞ্জ"],
    localities: ["gomastapur", "nachole"],
  },
  {
    name: "Bogura",
    division: "Rajshahi",
    names: ["bogra", "bogura", "বগুড়া"],
    localities: ["dupchanchia", "sariakandi"],
  },
  {
    name: "Joypurhat",
    division: "Rajshahi",
    names: ["joypurhat", "jaipurhat", "জয়পুরহাট"],
    localities: ["panchbibi", "akkelpur"],
  },
  {
    name: "Sirajganj",
    division: "Rajshahi",
    names: ["sirajganj", "sirajgonj", "সিরাজগঞ্জ"],
    localities: ["shahzadpur", "belkuchi", "ullapara"],
  },
  {
    name: "Pabna",
    division: "Rajshahi",
    names: ["pabna", "পাবনা"],
    localities: ["ishwardi", "ishurdi", "ঈশ্বরদী", "chatmohar"],
  },
  {
    name: "Khulna",
    division: "Khulna",
    names: ["khulna", "খুলনা"],
    localities: ["khalishpur", "খালিশপুর", "dumuria", "rupsha", "রূপসা", "paikgachha"],
  },
  {
    name: "Jashore",
    division: "Khulna",
    names: ["jashore", "jessore", "যশোর"],
    localities: ["benapole", "বেনাপোল", "noapara", "keshabpur", "jhikargacha"],
  },
  {
    name: "Satkhira",
    division: "Khulna",
    names: ["satkhira", "সাতক্ষীরা"],
    localities: ["kalaroa", "shyamnagar"],
  },
  {
    name: "Bagerhat",
    division: "Khulna",
    names: ["bagerhat", "বাগেরহাট"],
    localities: ["mongla", "মোংলা", "morrelganj"],
  },
  {
    name: "Kushtia",
    division: "Khulna",
    names: ["kushtia", "কুষ্টিয়া"],
    localities: ["poradah", "kumarkhali", "bheramara"],
  },
  {
    name: "Jhenaidah",
    division: "Khulna",
    names: ["jhenaidah", "jhenidah", "jhinaidah", "ঝিনাইদহ"],
    localities: ["kotchandpur", "shailkupa"],
  },
  {
    name: "Magura",
    division: "Khulna",
    names: ["magura", "মাগুরা"],
    localities: [],
  },
  {
    name: "Narail",
    division: "Khulna",
    names: ["narail", "নড়াইল"],
    localities: [],
  },
  {
    name: "Chuadanga",
    division: "Khulna",
    names: ["chuadanga", "চুয়াডাঙ্গা"],
    localities: ["darsana", "darshana", "alamdanga"],
  },
  {
    name: "Meherpur",
    division: "Khulna",
    names: ["meherpur", "মেহেরপুর"],
    localities: ["gangni", "mujibnagar"],
  },
  {
    name: "Barishal",
    division: "Barishal",
    names: ["barishal", "barisal", "borishal", "বরিশাল"],
    localities: ["gournadi", "bakerganj", "hizla", "mehendiganj"],
  },
  {
    name: "Bhola",
    division: "Barishal",
    names: ["bhola", "ভোলা"],
    localities: ["charfasson", "char fasson", "lalmohan", "borhanuddin"],
  },
  {
    name: "Patuakhali",
    division: "Barishal",
    names: ["patuakhali", "পটুয়াখালী"],
    localities: ["kuakata", "কুয়াকাটা", "kalapara", "galachipa", "bauphal"],
  },
  {
    name: "Pirojpur",
    division: "Barishal",
    names: ["pirojpur", "পিরোজপুর"],
    localities: ["mathbaria", "nesarabad", "swarupkathi"],
  },
  {
    name: "Jhalokathi",
    division: "Barishal",
    names: ["jhalokathi", "jhalakathi", "jhalokati", "jhalakati", "ঝালকাঠি"],
    localities: ["nalchity", "rajapur jhalokathi"],
  },
  {
    name: "Barguna",
    division: "Barishal",
    names: ["barguna", "borguna", "বরগুনা"],
    localities: ["amtali", "patharghata"],
  },
  {
    name: "Rangpur",
    division: "Rangpur",
    names: ["rangpur", "রংপুর"],
    localities: ["pirganj rangpur", "badarganj", "mithapukur"],
  },
  {
    name: "Dinajpur",
    division: "Rangpur",
    names: ["dinajpur", "দিনাজপুর"],
    localities: ["birampur", "phulbari dinajpur", "parbatipur", "hakimpur"],
  },
  {
    name: "Kurigram",
    division: "Rangpur",
    names: ["kurigram", "কুড়িগ্রাম"],
    localities: ["ulipur", "chilmari", "nageshwari"],
  },
  {
    name: "Gaibandha",
    division: "Rangpur",
    names: ["gaibandha", "গাইবান্ধা"],
    localities: ["gobindaganj", "gobindogonj", "palashbari", "sundarganj"],
  },
  {
    name: "Lalmonirhat",
    division: "Rangpur",
    names: ["lalmonirhat", "লালমনিরহাট"],
    localities: ["patgram", "hatibandha"],
  },
  {
    name: "Nilphamari",
    division: "Rangpur",
    names: ["nilphamari", "nilfamari", "নীলফামারী"],
    localities: ["saidpur", "syedpur", "সৈয়দপুর", "jaldhaka"],
  },
  {
    name: "Panchagarh",
    division: "Rangpur",
    names: ["panchagarh", "panchagar", "ponchogor", "পঞ্চগড়"],
    localities: ["tetulia"],
  },
  {
    name: "Thakurgaon",
    division: "Rangpur",
    names: ["thakurgaon", "ঠাকুরগাঁও"],
    localities: ["baliadangi"],
  },
  {
    name: "Mymensingh",
    division: "Mymensingh",
    names: ["mymensingh", "mymensing", "mymenshing", "moymonsingh", "ময়মনসিংহ"],
    localities: ["muktagacha", "bhaluka", "ভালুকা", "trishal", "gafargaon", "phulpur"],
  },
  {
    name: "Jamalpur",
    division: "Mymensingh",
    names: ["jamalpur", "জামালপুর"],
    localities: ["sarishabari", "melandaha"],
  },
  {
    name: "Netrokona",
    division: "Mymensingh",
    names: ["netrokona", "netrakona", "নেত্রকোণা", "নেত্রকোনা"],
    localities: ["kendua", "কেন্দুয়া", "mohanganj", "durgapur netrokona"],
  },
  {
    name: "Sherpur",
    division: "Mymensingh",
    names: ["sherpur", "শেরপুর"],
    localities: ["nalitabari", "jhenaigati"],
  },
];

/** Lowercase and unify the two Unicode encodings of Bangla letters such as "য়". */
export function normalizePlaceText(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[\u2018\u2019\u02bc`´]/g, "'");
}

function buildMatcher(words: string[]): RegExp | null {
  if (words.length === 0) return null;
  const alternatives = words.map((w) => {
    const escaped = normalizePlaceText(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Bangla place names take suffixes ("ঢাকায়", "যশোরের"), Latin ones must end the word.
    return /[\u0980-\u09ff]/.test(w) ? escaped : `${escaped}(?![\\p{L}\\p{M}])`;
  });
  return new RegExp(`(?<![\\p{L}\\p{M}])(?:${alternatives.join("|")})`, "gu");
}

const MATCHERS = BANGLADESH_DISTRICTS.map((district) => ({
  district,
  names: buildMatcher(district.names),
  localities: buildMatcher(district.localities),
}));

const ROAD_AFTER = /^[\s-]*(?:road|rd|highway|hwy|expressway|bypass|রোড|সড়ক|মহাসড়ক)(?![\p{L}\p{M}])/u;

interface Hit {
  district: DistrictDefinition;
  index: number;
}

function findHits(text: string, kind: "names" | "localities"): Hit[] {
  const hits: Hit[] = [];
  for (const matcher of MATCHERS) {
    for (const match of kind === "names" ? text.matchAll(matcher.names!) : matcher.localities ? text.matchAll(matcher.localities) : []) {
      // "Comilla Road, Dhaka" is in Dhaka, not in Cumilla.
      if (kind === "names" && ROAD_AFTER.test(text.slice(match.index + match[0].length))) continue;
      hits.push({ district: matcher.district, index: match.index });
    }
  }
  return hits.sort((a, b) => a.index - b.index);
}

export function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return previous[b.length];
}

/** Last resort for misspelled district names such as "Narsingdhi" or "Chittagonj". */
function findMisspelledDistrict(text: string): string | null {
  const tokens = text.match(/[a-z]{6,}/g) || [];
  for (const token of tokens.reverse()) {
    for (const district of BANGLADESH_DISTRICTS) {
      for (const name of district.names) {
        if (!/^[a-z]{6,}$/.test(name) || name[0] !== token[0]) continue;
        if (editDistance(token, name) <= (name.length > 8 ? 2 : 1)) return district.name;
      }
    }
  }
  return null;
}

/**
 * Finds the district an address belongs to, or `fallback` (null by default) when the text does
 * not say. Never guesses: an unknown district must stay unknown instead of becoming "Dhaka".
 *
 * Addresses end with the district, so the last one mentioned wins. Divisions share their name
 * with their main district ("Feni, Chittagong"), so a more specific district beats those.
 */
export function extractDistrictFromText(
  text?: string | null,
  fallback: string | null = null
): string | null {
  if (!text) return fallback;

  const cleaned = normalizePlaceText(text)
    .replace(/[a-z]+\s+division(?![a-z])/g, " ")
    .replace(/\S+\s*বিভাগ/g, " ")
    // "Dhaka - Chittagong Highway" names a road, not a place
    .replace(/[\p{L}\p{M}]+\s*[-–]\s*[\p{L}\p{M}]+\s+(?:road|rd|highway|hwy|expressway|bypass)(?![a-z])/gu, " ");

  const named = findHits(cleaned, "names");
  const specific = named.filter((h) => h.district.name !== h.district.division);
  if (specific.length > 0) return specific[specific.length - 1].district.name;

  const localities = findHits(cleaned, "localities");
  if (named.length > 0) {
    const main = named[named.length - 1].district;
    // "Tongi, Dhaka" means Gazipur, unless the address also names a place in Dhaka itself.
    const ownLocality = localities.some((h) => h.district === main);
    const sibling = localities.filter((h) => h.district.division === main.division).pop();
    return !ownLocality && sibling ? sibling.district.name : main.name;
  }
  if (localities.length > 0) return localities[localities.length - 1].district.name;

  return findMisspelledDistrict(cleaned) || fallback;
}

export const DISTRICT_COORDINATES: Record<string, { lat: number; lng: number }> = {
  Dhaka: { lat: 23.8103, lng: 90.4125 },
  Chattogram: { lat: 22.3569, lng: 91.7832 },
  Chittagong: { lat: 22.3569, lng: 91.7832 },
  Gazipur: { lat: 23.9999, lng: 90.4203 },
  Narayanganj: { lat: 23.6238, lng: 90.5000 },
  Sylhet: { lat: 24.8949, lng: 91.8687 },
  Rajshahi: { lat: 24.3745, lng: 88.6042 },
  Bogura: { lat: 24.8465, lng: 89.3777 },
  Bogra: { lat: 24.8465, lng: 89.3777 },
  Sirajganj: { lat: 24.4534, lng: 89.7006 },
  Pabna: { lat: 24.0122, lng: 89.2519 },
  Khulna: { lat: 22.8456, lng: 89.5403 },
  Jashore: { lat: 23.1664, lng: 89.2081 },
  Jessore: { lat: 23.1664, lng: 89.2081 },
  Kushtia: { lat: 23.9013, lng: 89.1204 },
  Barishal: { lat: 22.7010, lng: 90.3535 },
  Barisal: { lat: 22.7010, lng: 90.3535 },
  Rangpur: { lat: 25.7439, lng: 89.2752 },
  Mymensingh: { lat: 24.7471, lng: 90.4203 },
  Cumilla: { lat: 23.4607, lng: 91.1809 },
  Comilla: { lat: 23.4607, lng: 91.1809 },
  Chandpur: { lat: 23.2333, lng: 90.6667 },
  Feni: { lat: 23.0159, lng: 91.3976 },
  Noakhali: { lat: 22.8696, lng: 91.0995 },
  Brahmanbaria: { lat: 23.9571, lng: 91.1115 },
  Tangail: { lat: 24.2513, lng: 89.9167 },
  Faridpur: { lat: 23.6071, lng: 89.8429 },
  Manikganj: { lat: 23.8617, lng: 90.0003 },
  Munshiganj: { lat: 23.5422, lng: 90.5305 },
  Narsingdi: { lat: 23.9197, lng: 90.7153 },
  Kishoreganj: { lat: 24.4449, lng: 90.7766 },
  Netrokona: { lat: 24.8770, lng: 90.7277 },
  Jamalpur: { lat: 24.9375, lng: 89.9378 },
  Sherpur: { lat: 25.0205, lng: 90.0153 },
  "Cox's Bazar": { lat: 21.4272, lng: 92.0058 },
  CoxsBazar: { lat: 21.4272, lng: 92.0058 },
  Bandarban: { lat: 22.1953, lng: 92.2184 },
  Rangamati: { lat: 22.6533, lng: 92.1789 },
  Khagrachhari: { lat: 23.1193, lng: 91.9847 },
  Lakshmipur: { lat: 22.9425, lng: 90.8412 },
  Sunamganj: { lat: 25.0658, lng: 91.3950 },
  Habiganj: { lat: 24.3750, lng: 91.4167 },
  Moulvibazar: { lat: 24.4829, lng: 91.7774 },
  Natore: { lat: 24.4206, lng: 89.0003 },
  Naogaon: { lat: 24.7936, lng: 88.9318 },
  Chapainawabganj: { lat: 24.5965, lng: 88.2775 },
  Joypurhat: { lat: 25.1011, lng: 89.0270 },
  Dinajpur: { lat: 25.6217, lng: 88.6355 },
  Kurigram: { lat: 25.8054, lng: 89.6362 },
  Gaibandha: { lat: 25.3288, lng: 89.5403 },
  Lalmonirhat: { lat: 25.9923, lng: 89.2847 },
  Nilphamari: { lat: 25.9318, lng: 88.8560 },
  Panchagarh: { lat: 26.3411, lng: 88.5542 },
  Thakurgaon: { lat: 26.0337, lng: 88.4617 },
  Bagerhat: { lat: 22.6516, lng: 89.7859 },
  Satkhira: { lat: 22.7185, lng: 89.0705 },
  Meherpur: { lat: 23.7622, lng: 88.6318 },
  Chuadanga: { lat: 23.6402, lng: 88.8418 },
  Jhenaidah: { lat: 23.5448, lng: 89.1539 },
  Magura: { lat: 23.4873, lng: 89.4199 },
  Narail: { lat: 23.1725, lng: 89.5127 },
  Bhola: { lat: 22.6859, lng: 90.6481 },
  Patuakhali: { lat: 22.3596, lng: 90.3299 },
  Pirojpur: { lat: 22.5841, lng: 89.9720 },
  Jhalokathi: { lat: 22.6406, lng: 90.1987 },
  Barguna: { lat: 22.0953, lng: 90.0770 },
  Gopalganj: { lat: 23.0051, lng: 89.8266 },
  Madaripur: { lat: 23.1641, lng: 90.1897 },
  Rajbari: { lat: 23.7574, lng: 89.6445 },
  Shariatpur: { lat: 23.2423, lng: 90.4348 },
};

export function getDistrictCoordinates(districtName?: string | null): { lat: number; lng: number } | null {
  if (!districtName || districtName === "ALL") return null;
  const normalized = districtName.trim();
  if (DISTRICT_COORDINATES[normalized]) {
    return DISTRICT_COORDINATES[normalized];
  }
  const key = Object.keys(DISTRICT_COORDINATES).find(
    (k) => k.toLowerCase() === normalized.toLowerCase()
  );
  return key ? DISTRICT_COORDINATES[key] : null;
}

