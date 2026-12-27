/**
 * Finds saved map pins that do not match the written address, using the same matching rules as
 * the importer (src/lib/geocoding.ts).
 *
 *   npm run fix:locations                  preview only, nothing is saved
 *   npm run fix:locations -- --apply       save the changes
 *   npm run fix:locations -- --limit=300   check fewer businesses in this run (default 700)
 *   npm run fix:locations -- --recheck     look again at checked pins that the address does not
 *                                          support (add --apply to save)
 *
 * Geoapify's free plan allows 3,000 searches a day and one business takes up to five, so a
 * large database needs several runs. With --apply every checked business is marked, and the
 * next run continues with the rest. Pins that were set by hand are never touched. The old pin
 * of every change is kept in the CSV report, and --apply first saves all pins to a
 * location-backup file.
 */
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const apply = process.argv.includes("--apply");
const recheck = process.argv.includes("--recheck");
const limit = Number(process.argv.find((a) => a.startsWith("--limit="))?.split("=")[1] || 700);
const MOVE_KM = 3;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// The app's TypeScript modules are compiled to a temp folder so any Node version can run them.
async function loadAppModules() {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "geosales-"));
  const names = ["district-resolver", "known-areas", "place-matching", "geocoding"];
  for (const name of names) {
    const source = fs.readFileSync(path.join(root, "src/lib", `${name}.ts`), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    fs.writeFileSync(path.join(out, `${name}.mjs`), outputText.replace(/from "(\.\/[\w-]+)"/g, 'from "$1.mjs"'));
  }
  const modules = await Promise.all(
    names.map((name) => import(pathToFileURL(path.join(out, `${name}.mjs`)).href))
  );
  fs.rmSync(out, { recursive: true, force: true });
  return Object.assign({}, ...modules);
}

const {
  geocodeGeoapify, extractDistrictFromText, getDistrictCoordinates, distanceKm,
  parseLocation, isInNamedArea, placeTextMatches, significantTokens,
} = await loadAppModules();
const prisma = new PrismaClient();

const isFarFrom = (district, pin) => {
  const center = getDistrictCoordinates(district);
  return !!center && distanceKm(pin, { latitude: center.lat, longitude: center.lng }) > 60;
};
const csv = (values) => values.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",");

const pinOf = (b) => {
  const [lat, lng] = b.osmLatitude != null ? [b.osmLatitude, b.osmLongitude] : [b.latitude, b.longitude];
  return lat != null && lng != null ? { latitude: Number(lat), longitude: Number(lng) } : null;
};
const placeOf = (b) => b.osmFormattedAddress || b.googleFormattedAddress || b.address || "";

/** Why a saved pin cannot be trusted, judged without any search; null when it looks right. */
function doubtAbout(b) {
  const location = parseLocation(b.area);
  const pin = pinOf(b);
  if (!pin) return location.knownAreas.length ? "no pin" : null;
  if (!isInNamedArea(pin, location)) return "wrong area";
  if (location.knownAreas.length || placeTextMatches(placeOf(b), location)) return null;
  // "Naogaon, Bangladesh" is vague but honest; another shop's address is not
  return significantTokens(placeOf(b)).length > 0 ? "unproven" : null;
}

/** Saves every pin, so that any run can be undone. */
async function backUpPins() {
  const pins = await prisma.business.findMany({
    select: {
      id: true, name: true, area: true, address: true, district: true, coordinateSource: true,
      latitude: true, longitude: true,
      osmLatitude: true, osmLongitude: true, osmPlaceId: true, osmFormattedAddress: true,
      googleLatitude: true, googleLongitude: true, googlePlaceId: true, googleFormattedAddress: true,
      customLatitude: true, customLongitude: true,
    },
  });
  const file = path.join(root, `location-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(file, JSON.stringify(pins));
  console.log(`Backup of ${pins.length} pins: ${file}`);
}

async function main() {
  const found = await prisma.business.findMany({
    where: {
      isActive: true,
      customLatitude: null,
      area: { not: null },
      OR: recheck
        ? [{ coordinateSource: { in: ["address_checked", "address_repaired"] } }]
        : [{ coordinateSource: null }, { coordinateSource: { in: ["import_geocoded", "webhook_dual_geocoded"] } }],
    },
    orderBy: { id: "asc" },
    ...(!recheck && { take: limit }),
  });
  const businesses = recheck ? found.filter(doubtAbout).slice(0, limit) : found;
  if (apply) await backUpPins();
  console.log(`${apply ? "Fixing" : "Preview (nothing is saved)"}: checking ${businesses.length} businesses...`);

  const report = [csv(["id", "name", "address", "action", "old_lat", "old_lng", "old_place", "old_district", "new_lat", "new_lng", "new_place", "new_district", "moved_km"])];
  const counts = { ok: 0, moved: 0, added: 0, cleared: 0, "not found": 0, unsure: 0, "lookup failed": 0 };
  let next = 0;

  const worker = async () => {
    while (next < businesses.length) {
      const b = businesses[next++];
      const result = await geocodeGeoapify(b.name, b.area);
      const old = pinOf(b);
      const location = parseLocation(b.area);
      const written = extractDistrictFromText(b.area);
      const oldPlace = b.googleFormattedAddress || b.osmFormattedAddress;
      const oldDistrict = extractDistrictFromText(oldPlace);
      const km = result.success && old ? distanceKm(old, result) : null;

      let action = "ok";
      // An outage or used-up quota says nothing about the pin
      if (!result.success && /HTTP|fetch|timeout|aborted/i.test(result.error || "")) action = "lookup failed";
      else if (result.success) action = !old ? "added" : km > MOVE_KM || !isInNamedArea(old, location) ? "moved" : "ok";
      else if (!old) action = "not found";
      else if (written && oldDistrict && written !== oldDistrict) action = "cleared";
      else if (!isInNamedArea(old, location) || isFarFrom(written, old)) action = "cleared";
      else if (doubtAbout(b)) action = "unsure"; // Right district, but nothing shows it is the right place
      counts[action]++;

      const district = written || extractDistrictFromText(result.formattedAddress) || b.district;
      if (action !== "ok") {
        report.push(csv([b.id, b.name, b.area, action, b.latitude, b.longitude, oldPlace, b.district, result.latitude, result.longitude, result.formattedAddress, district, km?.toFixed(1)]));
      }
      if (!apply || action === "lookup failed") continue;

      const pin =
        action === "moved" || action === "added"
          ? { lat: result.latitude, lng: result.longitude, place: result.formattedAddress, id: result.placeId ?? null }
          : action === "cleared"
          ? { lat: null, lng: null, place: null, id: null }
          : null;
      await prisma.business.update({
        where: { id: b.id },
        data: {
          district,
          coordinateSource: recheck ? "address_rechecked" : pin ? "address_repaired" : "address_checked",
          ...(pin && {
            latitude: pin.lat,
            longitude: pin.lng,
            osmLatitude: pin.lat,
            osmLongitude: pin.lng,
            osmPlaceId: pin.id,
            osmFormattedAddress: pin.place,
            googleLatitude: null,
            googleLongitude: null,
            googlePlaceId: null,
            googleFormattedAddress: null,
          }),
        },
      });
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));

  const file = path.join(root, `location-report-${new Date().toISOString().replace(/[:.]/g, "-")}.csv`);
  fs.writeFileSync(file, "\ufeff" + report.join("\n"));
  console.table(counts);
  console.log(`Report: ${file}`);
  if (!apply) console.log("Run again with -- --apply to save these changes.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
