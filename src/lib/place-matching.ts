import {
  BANGLADESH_DISTRICTS,
  editDistance,
  extractDistrictFromText,
  getDistrictCoordinates,
  normalizePlaceText,
} from "./district-resolver";
import { findKnownAreas, type KnownArea } from "./known-areas";

/** One search result from any map provider, reduced to what is needed to judge it. */
export interface PlaceCandidate {
  latitude: number;
  longitude: number;
  placeId?: string;
  formatted: string;
  name: string;
  /** The street the place is on, or the street itself. */
  street: string;
  /** Areas around the place from the finest to the coarsest, without its own name or street. */
  areas: string[];
  /** Text naming the administrative district, most reliable first. */
  districtHints: string[];
  postcode?: string;
  kind: "poi" | "building" | "street" | "suburb" | "city" | "county" | "region";
}

export interface ScoredCandidate {
  candidate: PlaceCandidate;
  score: number;
  confidence: number;
}

export interface ParsedLocation {
  district: string | null;
  /** Address segments that name a real place, in written order. */
  segments: string[];
  tokens: string[];
  /** "mirpur" -> "10" for "Mirpur 10" */
  areaNumbers: Map<string, string>;
  numbers: Set<string>;
  postcode: string | null;
  /** Well-known areas the address names; the place must be in one of them. */
  knownAreas: KnownArea[];
  text: string;
}

// Words that appear in thousands of addresses and shop names, so they never identify a place.
const GENERIC_WORDS = new Set(
  (
    "road rd lane ln goli avenue ave street st sarani highway hwy bypass sarak house hous home h r b s holding sector sec " +
    "plot block floor flat level shop no number near opp opposite sodor beside behind front side in of the and at to by from " +
    "new old east west north south middle uttar dokkhin dakshin purba poshchim bangladesh bd sadar thana upazila upazilla " +
    "zilla district dist division city town pourashava paurashava union post office po ps area village vill para " +
    "tower plaza market super shopping complex center centre mall building bhaban bhavan mansion villa " +
    "school college university madrasa madrasha mosque masjid mashjid mosjid mandir temple hospital clinic medical bank " +
    "station stand bus rail bridge gate mor more moor circle chattar chattor chowrasta chourasta bazar bazaar hat ghat " +
    "camp park field math stadium residential abashik elaka housing society project main link 1st 2nd 3rd 4th 5th " +
    "ground first second third restaurant resturant restora cafe coffee hotel food foods fast kitchen bakery sweets " +
    "beauty parlour parlor salon saloon spa makeover makeup women womens ladies gents hair care store stores shoping " +
    "enterprise traders trading ltd limited house's fashion corner point world zone express bistro lounge grill pizza " +
    "burger kabab kebab biriyani biryani chinese thai & " +
    "collage girls garils boys court metropolitan govment government govt ward delivery point contact phone mobile lift building garden route drive songlogno name " +
    "রোড মেইনরোড নাম্বার ঠিকানা আমাদের মেইন রাস্তা সড়ক গলি লেন বাড়ি বাসা হোল্ডিং সেক্টর প্লট ব্লক ফ্লোর তলা দোকান নং নম্বর পাশে নিকট সামনে পিছনে সংলগ্ন উপরে বিপরীতে " +
    "উত্তর দক্ষিণ পূর্ব পশ্চিম দক্ষিণ-পশ্চিম উত্তর-পশ্চিম উত্তর-পূর্ব দক্ষিণ-পূর্ব মোড় বাজার হাট ঘাট চৌরাস্তা বিশ্বরোড বাসস্ট্যান্ড স্ট্যান্ড " +
    "সদর থানা উপজেলা জেলা বিভাগ পৌরসভা ইউনিয়ন গ্রাম পাড়া এলাকা বাংলাদেশ মার্কেট প্লাজা টাওয়ার ভবন কমপ্লেক্স সুপার শপিং সেন্টার " +
    "স্কুল কলেজ মাদ্রাসা মসজিদ মন্দির হাসপাতাল হসপিটাল ব্যাংক স্টেশন ব্রিজ গেট বিউটি পার্লার সেলুন হোটেল রেস্টুরেন্ট রেস্তোরাঁ ক্যাফে বেকারি স্টোর ও এর"
  )
    .split(/\s+/)
    .map((w) => normalizePlaceText(w))
);

const DISTRICT_WORDS = new Set(
  BANGLADESH_DISTRICTS.flatMap((d) => d.names.flatMap((n) => normalizePlaceText(n).replace(/'/g, "").split(/[\s.]+/)))
);

const BANGLA_DIGITS = "০১২৩৪৫৬৭৮৯";

function clean(text: string): string {
  return normalizePlaceText(text)
    .replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)))
    .replace(/(?:\+?88)?01\d{3}[\s-]?\d{6}/g, " ");
}

function words(text: string): string[] {
  return clean(text).replace(/'/g, "").match(/[\p{L}\p{M}]+|\d+/gu) || [];
}

/** Words that can identify a place: not generic, not a number, not a district name. */
export function significantTokens(text: string): string[] {
  return [
    ...new Set(
      words(text).filter(
        (w) => w.length >= 3 && !/^\d/.test(w) && !GENERIC_WORDS.has(w) && !DISTRICT_WORDS.has(w)
      )
    ),
  ];
}

const BANGLA_TO_LATIN: Record<string, string> = {
  অ: "o", আ: "a", ই: "i", ঈ: "i", উ: "u", ঊ: "u", ঋ: "ri", এ: "e", ঐ: "oi", ও: "o", ঔ: "ou",
  "া": "a", "ি": "i", "ী": "i", "ু": "u", "ূ": "u", "ৃ": "ri", "ে": "e", "ৈ": "oi", "ো": "o", "ৌ": "ou",
  ক: "k", খ: "kh", গ: "g", ঘ: "gh", ঙ: "ng", চ: "ch", ছ: "ch", জ: "j", ঝ: "jh", ঞ: "n",
  ট: "t", ঠ: "th", ড: "d", ঢ: "dh", ণ: "n", ত: "t", থ: "th", দ: "d", ধ: "dh", ন: "n",
  প: "p", ফ: "f", ব: "b", ভ: "bh", ম: "m", য: "j", র: "r", ল: "l", শ: "sh", ষ: "sh", স: "s", হ: "h",
  ড়: "r", ঢ়: "r", য়: "y", ৎ: "t", "ং": "ng", "ঃ": "", "ঁ": "", "্": "", "়": "",
};

function romanize(word: string): string {
  // Decomposed "য়/ড়/ঢ়" are a base letter plus a dot sign; treat the pair as one letter.
  return word
    .replace(/য\u09bc/g, "y")
    .replace(/[ডঢ]\u09bc/g, "r")
    .replace(/[\u0980-\u09ff]/g, (c) => BANGLA_TO_LATIN[c] ?? "");
}

/** Consonant outline of a name, so spelling variants of the same place compare equal. */
function outline(roman: string): string {
  return roman
    .replace(/x/g, "ks")
    .replace(/ph/g, "f")
    .replace(/ch+/g, "c")
    .replace(/[zj]h?/g, "j")
    .replace(/([bdgkst])h/g, "$1")
    .replace(/q/g, "k")
    .replace(/v/g, "b")
    .replace(/ng/g, "n")
    .replace(/[aeiouywh']/g, "")
    .replace(/(.)\1+/g, "$1");
}

/** True when two words are the same place name, across spellings and Bangla/Latin script. */
export function samePlaceWord(a: string, b: string): boolean {
  if (a === b) return true;
  const ra = romanize(a);
  const rb = romanize(b);
  if (ra === rb) return ra.length > 0;
  if (Math.min(ra.length, rb.length) < 4) return false;
  const initial = (w: string) => w[0].replace("z", "j").replace("v", "b").replace("q", "k");
  if (initial(ra) !== initial(rb)) return false; // Uttara is not Tara

  const longest = Math.max(ra.length, rb.length);
  const distance = editDistance(ra, rb);
  const oa = outline(ra);
  if (oa === outline(rb)) {
    return oa.length >= 3 ? distance <= Math.ceil(longest * 0.4) : longest >= 5 && distance <= 1;
  }
  return longest >= 8 && distance <= 1;
}

/** Adds joined neighbours, so that "Mohammad Pur" also reads as "Mohammadpur". */
function withJoinedWords(text: string): string[] {
  const names = significantTokens(text);
  const all = words(text);
  const joined = all
    .slice(1)
    .map((w, i) => [all[i], w])
    .filter((pair) => pair.every((w) => names.includes(w)))
    .map((pair) => pair.join(""));
  return [...names, ...joined];
}

export function parseLocation(location: string, district?: string | null): ParsedLocation {
  const text = (location || "")
    .replace(/^.*\baddress\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const segments = text
    .replace(/\([^)]*\)?/g, ",")
    .split(/[,;|।\n]+/)
    .map((s) => s.trim())
    .filter((s) => significantTokens(s).length > 0);

  const areaNumbers = new Map<string, string>();
  const all = words(text);
  all.forEach((w, i) => {
    if (/^\d+$/.test(all[i + 1] || "") && w.length >= 4 && !GENERIC_WORDS.has(w)) {
      areaNumbers.set(w, all[i + 1]);
    }
  });

  const foundDistrict = extractDistrictFromText(text) || district || null;
  return {
    district: foundDistrict,
    segments,
    tokens: significantTokens(text),
    areaNumbers,
    numbers: new Set(all.filter((w) => /^\d+$/.test(w))),
    // Written at the end, as in "Dhaka-1219"; road and house numbers come earlier
    postcode: clean(text).match(/(?:^|[^\d])([1-9]\d{3})[\s.।]*(?:bangladesh)?[\s.]*$/)?.[1] ?? null,
    knownAreas: findKnownAreas(text, foundDistrict),
    text,
  };
}

/** False when the address names a well-known area and the point is outside it. */
export function isInNamedArea(point: { latitude: number; longitude: number }, location: ParsedLocation): boolean {
  return location.knownAreas.length === 0 || location.knownAreas.some((a) => distanceKm(point, a) <= a.km);
}

/**
 * True when a saved place text ("Road 5, Mirpur, Dhaka - 1216, Bangladesh") names something the
 * address names too. Its first part may be some shop, so that must match completely.
 */
export function placeTextMatches(placeText: string, location: ParsedLocation): boolean {
  const [first, ...rest] = placeText.split(",");
  const names = withJoinedWords(location.text);
  const isNamed = (w: string) => names.some((n) => samePlaceWord(n, w));
  const firstWords = significantTokens(first);
  return (firstWords.length > 0 && firstWords.every(isNamed)) || withJoinedWords(rest.join(",")).some(isNamed);
}

/**
 * True when the district town itself is the best answer: the address names nothing finer
 * ("Feni"), or says it is in the town ("..., Jhenaidah Sadar").
 */
export function isDistrictTown(location: ParsedLocation): boolean {
  if (!location.district) return false;
  const all = words(location.text);
  const ownNames = new Set(
    BANGLADESH_DISTRICTS.find((d) => d.name === location.district)?.names.map((n) =>
      normalizePlaceText(n).replace(/'/g, "")
    )
  );
  const isSadar = (w?: string) => !!w && ["sadar", "sodor", "সদর"].includes(w);
  if (all.some((w, i) => ownNames.has(w) && (isSadar(all[i + 1]) || isSadar(all[i - 1])))) return true;

  const ignorable = new Set(["city", "town", "district", "zilla", "জেলা", "bangladesh", "বাংলাদেশ", "bd", "bus", "stand", "বাস", "স্ট্যান্ড", "বাসস্ট্যান্ড"]);
  return all.every((w) => DISTRICT_WORDS.has(w) || ignorable.has(w) || /^\d{4}$/.test(w));
}

export function distanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const rad = Math.PI / 180;
  const x = (b.longitude - a.longitude) * rad * Math.cos(((a.latitude + b.latitude) / 2) * rad);
  const y = (b.latitude - a.latitude) * rad;
  return Math.sqrt(x * x + y * y) * 6371;
}

const MAX_KM_FROM_DISTRICT_CENTER = 60;

export function candidateDistrict(c: PlaceCandidate): string | null {
  for (const hint of c.districtHints) {
    const district = extractDistrictFromText(hint);
    if (district) return district;
  }
  return null;
}

function isInDistrict(c: PlaceCandidate, district: string): boolean {
  const found = candidateDistrict(c);
  if (found) return found === district;
  const center = getDistrictCoordinates(district);
  return (
    !!center &&
    distanceKm(c, { latitude: center.lat, longitude: center.lng }) <= MAX_KM_FROM_DISTRICT_CENTER
  );
}

const ROAD_WORDS = new Set(
  "road rd lane ln avenue ave street st sarani sarak highway hwy bypass goli রোড সড়ক লেন গলি"
    .split(" ")
    .map((w) => normalizePlaceText(w))
);

const KIND_SCORE: Record<PlaceCandidate["kind"], number> = {
  suburb: 42,
  street: 36,
  city: 30,
  building: 26,
  poi: 24,
  county: 20,
  region: 0,
};

/**
 * Judges one result against the written address. Returns null when nothing in the result proves
 * it is the right place: a missing pin can be assigned by hand, a wrong one misleads the team.
 */
export function scoreCandidate(
  candidate: PlaceCandidate,
  location: ParsedLocation,
  businessName = ""
): ScoredCandidate | null {
  if (candidate.kind === "region") return null;
  if (location.district && !isInDistrict(candidate, location.district)) return null;
  if (!isInNamedArea(candidate, location)) return null;

  const locationWords = words(location.text);
  const locationNames = withJoinedWords(location.text);
  const matches = (tokens: string[], inTokens: string[]) =>
    tokens.filter((t) => inTokens.some((o) => samePlaceWord(t, o)));

  // A shop called "Bus to Jaflong" is not in Jaflong: the own name of a POI or building proves
  // nothing. A street counts only when its whole name is in the address ("Noman College Road"
  // is not "Noman Society Road").
  const isArea = ["suburb", "city", "county"].includes(candidate.kind);
  const streetWords = words(candidate.street).filter((w) => !ROAD_WORDS.has(w) && !/^\d/.test(w));
  const streetMatches =
    significantTokens(candidate.street).length > 0 &&
    matches(streetWords, locationWords).length === streetWords.length;
  const addressParts = [
    isArea ? candidate.name : "",
    ...candidate.areas,
    streetMatches ? candidate.street : "",
  ];
  const matched = matches(
    addressParts.flatMap(withJoinedWords),
    locationNames
  ).filter(
    (w, i, list) => list.findIndex((o) => samePlaceWord(o, w)) === i
  );

  const nameWords = words(candidate.name).filter((w) => !/^\d/.test(w));
  const nameTokens = significantTokens(candidate.name);
  const isLandmark =
    candidate.kind === "poi" &&
    nameTokens.length > 0 &&
    nameWords.length >= (matched.length > 0 ? 2 : 3) &&
    matches(nameTokens, locationNames).length === nameTokens.length &&
    matches(nameWords, locationWords).length >= nameWords.length * 0.75;
  const businessTokens = significantTokens(businessName).filter((t) => t.length >= 4);
  const isBusiness =
    candidate.kind === "poi" &&
    businessTokens.length > 0 &&
    matched.some((w) => !businessTokens.some((t) => samePlaceWord(t, w))) &&
    matches(businessTokens, nameTokens).length === businessTokens.length;

  const samePostcode = !!location.postcode && candidate.postcode === location.postcode;
  if (matched.length === 0 && !isLandmark && !samePostcode) return null;

  let score = KIND_SCORE[candidate.kind] + 12 * Math.min(matched.length, 4);
  if (samePostcode) score += 10;
  if (isLandmark) score += 25;
  if (isBusiness) score += 45;

  const addressWords = words([candidate.name, candidate.street, ...candidate.areas].join(" , "));
  for (const [area, number] of location.areaNumbers) {
    const at = addressWords.findIndex((w) => samePlaceWord(w, area));
    if (at >= 0 && /^\d+$/.test(addressWords[at + 1] || "")) {
      score += addressWords[at + 1] === number ? 15 : -20; // Mirpur 2 is not Mirpur 10
    }
  }
  if (candidate.kind === "building" || candidate.kind === "street") {
    const own = addressWords.filter((w) => /^\d{1,3}$/.test(w));
    if (own.length > 0) score += own.every((n) => location.numbers.has(n)) ? 10 : -15;
  }

  const confidence = isBusiness
    ? 0.95
    : isLandmark
    ? 0.9
    : candidate.kind === "county" || matched.length === 0
    ? 0.6
    : candidate.kind === "city"
    ? 0.7
    : 0.8;
  return { candidate, score, confidence };
}

/** Best result for the address, or null when none is trustworthy. */
export function pickBestCandidate(
  candidates: PlaceCandidate[],
  location: ParsedLocation,
  businessName = ""
): ScoredCandidate | null {
  const scored = candidates
    .map((c) => scoreCandidate(c, location, businessName))
    .filter((s): s is ScoredCandidate => s !== null)
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best) return null;

  // Many place names repeat across Bangladesh. Without a district, equally good results that
  // are far apart mean we do not know which one is meant.
  if (!location.district) {
    const ambiguous = scored.some(
      (s) => s.score >= best.score - 10 && distanceKm(s.candidate, best.candidate) > 25
    );
    if (ambiguous) return null;
  }
  return best;
}

/** True when two shop names mean the same shop: "Oishi Beauty Parlours" and "OISHI BEAUTY PARLOR". */
export function sameShopName(a: string, b: string): boolean {
  // Map names can carry their address after a comma
  const [x, y] = [a, b].map((name) => name.split(",")[0]);
  const [wx, wy] = [x, y].map((name) => words(name).filter((w) => w !== "new" && w !== "the"));
  if (wx.join(" ") === wy.join(" ")) return true;
  // "Quick Bite" is not "Bite N Go", and "Kabab Mahal" is not "Food Mahal"
  if (!wx[0] || !wy[0] || !samePlaceWord(wx[0], wy[0])) return false;
  const [short, long] = [significantTokens(x), significantTokens(y)].sort((s, t) => s.length - t.length);
  const shared = short.filter((w) => long.some((l) => samePlaceWord(w, l)));
  return shared.length > short.length / 2;
}

export interface BusinessIdentity {
  name: string;
  phoneNormalized?: string | null;
  area?: string | null;
  address?: string | null;
  district?: string | null;
}

/**
 * Finds the saved business an incoming row belongs to. The phone decides. A shared name alone is
 * not enough when the phones differ: two "Beauty Parlour" shops in different places must not
 * inherit each other's pin.
 */
export function findMatchingBusiness<T extends BusinessIdentity>(
  incoming: { name: string; phoneNormalized: string; location: string },
  existing: T[]
): T | undefined {
  if (incoming.phoneNormalized) {
    const byPhone = existing.find((b) => b.phoneNormalized === incoming.phoneNormalized);
    if (byPhone) return byPhone;
  }
  const name = incoming.name.toLowerCase().trim();
  const tokens = significantTokens(incoming.location);
  const district = extractDistrictFromText(incoming.location);
  return existing.find((b) => {
    if (b.name.toLowerCase().trim() !== name) return false;
    if (!incoming.phoneNormalized || !b.phoneNormalized) return true;
    const savedLocation = [b.area, b.address].filter(Boolean).join(", ");
    const savedDistrict = extractDistrictFromText(savedLocation) || b.district || null;
    if (district && savedDistrict && district !== savedDistrict) return false;
    const savedTokens = significantTokens(savedLocation);
    return tokens.some((t) => savedTokens.some((s) => samePlaceWord(t, s)));
  });
}
