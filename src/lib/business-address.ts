interface AddressFields {
  address: string | null;
  area: string | null;
  district: string | null;
  coordinateSource?: string | null;
}

/**
 * The address the customer gave. Imported businesses keep it in `area`, while their `address` is
 * the map's name for the pin, which can even be another shop. Businesses added by hand have
 * their street address in `address` and only a short area name in `area`.
 */
export function writtenAddress(b: AddressFields): string | null {
  const area = b.area?.trim();
  const isImported = /^(address|import|webhook)_/.test(b.coordinateSource || "");
  if (!area || !(isImported || area.length > 15)) return b.address || area || null;
  const needsDistrict = area.length <= 15 && b.district && !area.toLowerCase().includes(b.district.toLowerCase());
  return needsDistrict ? `${area}, ${b.district}` : area;
}
