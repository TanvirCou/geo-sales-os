export const BUSINESS_CATEGORIES = ["Restaurant", "Cafe", "Parlour", "Saloon", "General"] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

// Bangla letters such as "য়" can be stored in two ways, so both sides are normalized.
// Misspellings are common ("Restuarant", "Mekovar", "Plzza"), so the patterns are loose.
const words = (...patterns: string[]) => new RegExp(patterns.join("|").normalize("NFC"), "iu");

const BEAUTY = words(
  "beaut", "beatuy", "sajghor", "aesthetic", "bridal", "m[ae]ke?\\s*-?\\s*(up|over|ov[ae]r)", "mekap", "cosmetology",
  "বিউটি", "সাজঘর", "মেকওভার", "মেক\\s*ওভার", "মেকাপ", "মেকআপ", "ব্রাইডাল"
);
const PARLOUR = words("parl[aeo]u?r", "parlar", "পার্লার", "পারলার");
const SALOON = words("\\bsal+oo?n", "\\bselun", "barber", "\\brazor\\b", "\\bhair", "সেলুন", "স্যালন", "স্যালুন", "হেয়ার");
const SOFT_BEAUTY = words("\\bglow", "\\bglam", "\\bnails?\\b", "\\blash(es)?\\b", "\\bskin", "\\bspa\\b", "\\bmehe?ndi");
const MEN = words("\\bgents?\\b", "\\bm[ae]n'?s?\\b", "জেন্টস");
const WOMEN = words("lad+(y|ies|is)", "wom[ae]n", "লেডিস");
const CAFE = words("\\bcaf+[eé]", "\\bcof+e+\\b", "\\bkof+e+\\b", "ক্যাফে", "কফি", "কেফে");
const RESTAURANT_WORD = words("\\brest(au|ua|u|o|a|e)\\w*r", "\\brestau", "রেস্টু", "রেষ্টু", "রেস্তো", "রেঁস্তো", "রেস্টো");
const FOOD = words(
  "kitch[ei]?n", "food", "p[il][tz]*[ze](a|eria)", "burger", "\\bk[ae]b+[ao]b", "\\bbir[iy]*a+ni", "\\bka+c+hi\\b", "ch(i|ai|ay)ne+s+e?\\b",
  "\\bgrill", "\\bb\\.?b\\.?\\s?q\\b", "\\bdine\\b", "\\bdin+ing\\b", "\\bdin+er\\b", "bistro", "chicken", "\\bsushi", "\\bramen\\b",
  "\\beat(s|ery)?\\b", "\\bbites?\\b", "\\bchefs?\\b", "\\bcater", "\\bteha?ri\\b", "\\bfr(y|ied|ies)\\b", "shawarma",
  "\\bmomos?\\b", "\\bpasta\\b", "noodle", "\\bsteak", "cui?sine", "hungry", "\\bkhabar", "\\branna", "\\bcurry\\b", "\\bspic[ey]", "\\bbuf+et", "\\btast[ey]",
  "\\bdhaba\\b", "tandoor",
  "কিচেন", "ফুড", "পিজ্জা", "পিৎজা", "পিজা", "বার্গার", "কাবাব", "বিরিয়ানি", "বিরানি", "কাচ্চি", "চাইনিজ", "রান্না", "রন্ধন",
  "রসুই", "ভোজ", "ক্যাটারিং", "ফ্রাই", "খাবার", "তেহারি", "গ্রিল"
);
// "Beside Tabarq Restaurant" describes the neighbour, not the business
const LANDMARK = words(
  "beside", "\\bnear", "opposite", "front", "adjacent", "behind", "above", "\\bunder\\b", "\\bs[ah]a?mne", "\\bpas[eh]",
  "পাশে", "সামনে", "উপরে", "নিচে", "বিপরীতে", "সংলগ্ন"
);

function matchCategory(text: string): BusinessCategory | null {
  const isFood = CAFE.test(text) || RESTAURANT_WORD.test(text) || FOOD.test(text);
  // "Ice Cream Parlour" is not a beauty parlour
  const isParlour = BEAUTY.test(text) || (PARLOUR.test(text) && !isFood && !/ice\s*cream|juice/i.test(text));
  if (isParlour || SALOON.test(text)) {
    if (MEN.test(text) && !WOMEN.test(text)) return "Saloon";
    return isParlour || WOMEN.test(text) ? "Parlour" : "Saloon";
  }
  if (CAFE.test(text)) return "Cafe";
  if (isFood) return "Restaurant";
  return SOFT_BEAUTY.test(text) && !/resort/i.test(text) ? "Parlour" : null;
}

/** One of our categories for a category written elsewhere ("Burger Shop"); null when unknown. */
export function toCategory(text?: string | null): BusinessCategory | null {
  const clean = (text || "").normalize("NFC").trim();
  const exact = BUSINESS_CATEGORIES.find((c) => c.toLowerCase() === clean.toLowerCase());
  return exact ?? matchCategory(clean);
}

/** Judges by the name, then by an address that starts with the shop itself; otherwise "General". */
export function guessCategory(name?: string | null, address?: string | null): BusinessCategory {
  const byName = matchCategory((name || "").normalize("NFC"));
  if (byName) return byName;
  const start = (address || "").normalize("NFC").trim().split(/[,\n]/)[0];
  const namesShop = [PARLOUR, SALOON, CAFE, RESTAURANT_WORD].some((kind) => kind.test(start));
  return (namesShop && !LANDMARK.test(start) && matchCategory(start)) || "General";
}

/** The given category when it says something, otherwise a guess. */
export function chooseCategory(given?: string | null, name?: string | null, address?: string | null) {
  const known = toCategory(given);
  return known && known !== "General" ? known : guessCategory(name, address);
}
