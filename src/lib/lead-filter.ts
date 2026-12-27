/** Restaurants known only by a "Hotel" name. Add a name here to keep it on the map as a lead. */
const KEEP = /\bzaman\b|\bghoroa\b|জামান|ঘরোয়া/i;

const TEA_STALL = /\btea\s*(stall|stol|shop|store)\b|চা\S*\s*(দোকান|স্টল)|টি\s*স্টল/i;
const RICE_HOTEL = /\bhot[ae]l\b|\b(bhat|vat|vaat)(er)?\b|\brice house\b|হোটেল|ভাত/i;
// Loose on purpose: "Restaurent", "Restuara" and "Birani" are common spellings
const RESTAURANT =
  /\brest|cafe|café|kabab|kebab|\bbir[iy]*a+ni|chinese|রেস্ট|রেঁ?স্তো|ক্যাফে|কাবাব|বিরিয়ানি|বিরানি|চাইনিজ/i;
const CANTEEN = /canteen|cafeteria|\bhall dining\b|ক্যান্টিন|ক্যাফেটেরিয়া/i;
const STREET_SNACKS = /\b(fuch?s?ka|phuchka|chotpoti|purir?)\b|ফুচকা|চটপটি/i;
// The last few are sweet shop chains
const SWEET_SHOP =
  /sweet|mis[ht]*an+[ao]|\bmish?ti\b|ros[ho]*gol+a|\bdodhi\b|মিষ্টি|মিষ্টান্ন|সুইট|\b(banoful|bonoful|fulkoli|modhubon|mithai)\b/i;
const OTHER_BUSINESS =
  /cosm[ae]ti|কসমেটি|decorator|transport|daily needs|\btraders\b|\benterprise\b|\bbitan\b|\bmina ba[sz][ae]r\b|7-eleven|convention|river cruise|masjid|mosque|মসজিদ|pharmacy|grocery|\bvil+a$|^none$/i;
const PARLOUR = /parl|beauty|salo+n|selun|পার্লার|বিউটি|সেলুন/i;

/**
 * We want restaurants, cafes and parlours. The map lists rice hotels, canteens and sweet shops as
 * restaurants, tea stalls as cafes and cosmetics shops as parlours, so only the name can tell.
 */
export function isWantedLead(fullName: string) {
  // Some names carry their address after a comma, which can mention another place
  const name = fullName.split(",")[0].normalize("NFC");
  if (KEEP.test(name)) return true;
  if (TEA_STALL.test(name) || CANTEEN.test(name)) return false;
  if (RESTAURANT.test(name) || PARLOUR.test(name)) return true;
  return ![RICE_HOTEL, STREET_SNACKS, SWEET_SHOP, OTHER_BUSINESS].some((kind) => kind.test(name));
}
