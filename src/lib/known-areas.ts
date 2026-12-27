import { normalizePlaceText } from "./district-resolver";

/** A well-known area with its centre and a generous radius that takes in its edges. */
export interface KnownArea {
  name: string;
  district: string;
  latitude: number;
  longitude: number;
  km: number;
  names: string[];
}

const area = (
  name: string, latitude: number, longitude: number, km: number, names: string[], district = "Dhaka"
): KnownArea => ({ name, district, latitude, longitude, km, names });

/**
 * Road and market names repeat all over Dhaka ("Gudaraghat Road" is in Mirpur, Gudaraghat is in
 * Badda), so a search result only counts when it lies in the area the address names.
 */
const KNOWN_AREAS: KnownArea[] = [
  area("Uttara", 23.869, 90.393, 5, ["uttara", "uttora", "uttera", "উত্তরা"]),
  area("Diabari", 23.874, 90.367, 4, ["diabari", "diyabari", "দিয়াবাড়ি", "দিয়াবাড়ী"]),
  area("Dakshinkhan", 23.861, 90.425, 3.5, ["dakshinkhan", "dokkhinkhan", "dakkhinkhan", "দক্ষিণখান"]),
  area("Mirpur", 23.812, 90.364, 5, ["mirpur", "মিরপুর"]),
  area("Pallabi", 23.825, 90.358, 3, ["pallabi", "পল্লবী"]),
  area("Mohammadpur", 23.763, 90.36, 3, ["mohammadpur", "mohammodpur", "muhammadpur", "mohamadpur", "মোহাম্মদপুর"]),
  area("Shyamoli", 23.774, 90.365, 2, ["shyamoli", "shyamoly", "শ্যামলী"]),
  area("Dhanmondi", 23.747, 90.374, 2.5, ["dhanmondi", "dhanmandi", "ধানমন্ডি", "ধানমণ্ডি"]),
  area("Hazaribagh", 23.732, 90.368, 2.5, ["hazaribagh", "hazaribag", "হাজারীবাগ"]),
  area("Lalbagh", 23.719, 90.388, 2, ["lalbagh", "lalbag", "লালবাগ"]),
  area("Azimpur", 23.725, 90.385, 1.8, ["azimpur", "আজিমপুর"]),
  area("Farmgate", 23.757, 90.39, 2, ["farmgate", "ফার্মগেট"]),
  area("Tejgaon", 23.763, 90.396, 3, ["tejgaon", "তেজগাঁও"]),
  area("Mohakhali", 23.778, 90.398, 2, ["mohakhali", "মহাখালী"]),
  area("Banani", 23.792, 90.406, 2.2, ["banani", "বনানী"]),
  area("Gulshan", 23.792, 90.414, 4, ["gulshan", "gulsan", "গুলশান"]),
  area("Badda", 23.781, 90.428, 3.5, ["badda", "বাড্ডা"]),
  area("Bashundhara", 23.819, 90.437, 3.5, ["bashundhara", "basundhara", "boshundhara", "বসুন্ধরা"]),
  area("Khilkhet", 23.83, 90.42, 3, ["khilkhet", "khilket", "খিলক্ষেত"]),
  area("Rampura", 23.763, 90.421, 2.8, ["rampura", "রামপুরা"]),
  area("Banasree", 23.76, 90.433, 3, ["banasree", "banasri", "banashree", "bonosree", "bonosri", "বনশ্রী"]),
  area("Aftabnagar", 23.769, 90.446, 3, ["aftabnagar", "aftab nagar", "আফতাবনগর"]),
  area("Khilgaon", 23.751, 90.427, 4, ["khilgaon", "khilgoan", "খিলগাঁও"]),
  area("Malibagh", 23.747, 90.414, 2, ["malibagh", "malibag", "মালিবাগ"]),
  area("Moghbazar", 23.749, 90.405, 2, ["moghbazar", "mogbazar", "magbazar", "মগবাজার"]),
  area("Motijheel", 23.728, 90.419, 2, ["motijheel", "motijhil", "মতিঝিল"]),
  area("Wari", 23.719, 90.415, 2, ["wari", "ওয়ারী"]),
  area("Jatrabari", 23.711, 90.435, 5, ["jatrabari", "jattrabari", "যাত্রাবাড়ী", "যাত্রাবাড়ি"]),
  area("Demra", 23.72, 90.49, 5, ["demra", "ডেমরা"]),
  area("Keraniganj", 23.69, 90.36, 13, ["keraniganj", "keranigonj", "keranigong", "কেরানীগঞ্জ", "কেরানিগঞ্জ"]),
  area("Kalatiya", 23.74, 90.26, 6, ["kalatiya", "kalatia", "kolatiya", "কলাতিয়া"]),
  area("Hazratpur", 23.76, 90.25, 6, ["hazratpur", "হযরতপুর"]),
  area("Purbachal", 23.84, 90.5, 8, ["purbachal", "purbachol", "পূর্বাচল"]),
  area("Savar", 23.86, 90.27, 12, ["savar", "সাভার"]),
  area("Ashulia", 23.9, 90.31, 9, ["ashulia", "আশুলিয়া"]),
  area("Tongi", 23.9, 90.4, 5, ["tongi", "টঙ্গী", "টংগী"], "Gazipur"),
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// "Mirpur Road" runs through Dhanmondi, Bashundhara City is a shopping mall in Panthapath, and
// Tongibari is in Munshiganj
const NOT_THE_AREA = "(?![\\s-]*(?:road|rd|highway|hwy|রোড|সড়ক|city|shopping|bari|বাড়ি|বাড়ী)(?![\\p{L}\\p{M}]))";
const MATCHERS = KNOWN_AREAS.map((known) => ({
  known,
  // Bangla names take suffixes ("উত্তরায়"), Latin ones must end the word or be followed by a number
  pattern: new RegExp(
    `(?<![\\p{L}\\p{M}])(?:${known.names
      .map((n) => escape(normalizePlaceText(n)) + (/[\u0980-\u09ff]/.test(n) ? "" : "(?![\\p{L}\\p{M}])"))
      .join("|")})${normalizePlaceText(NOT_THE_AREA).replace(/\\p\{l\}/g, "\\p{L}").replace(/\\p\{m\}/g, "\\p{M}")}`,
    "u"
  ),
}));

/** The well-known areas an address names. "Mirpur, Kushtia" is not the Mirpur in Dhaka. */
export function findKnownAreas(text: string, district: string | null): KnownArea[] {
  const normalized = normalizePlaceText(text);
  return MATCHERS.filter(({ known, pattern }) => (!district || known.district === district) && pattern.test(normalized)).map(
    ({ known }) => known
  );
}
