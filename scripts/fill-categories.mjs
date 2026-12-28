/**
 * Gives existing businesses a category, using the same rules as the importer
 * (src/lib/business-category.ts). No internet searches are needed.
 *
 *   npm run fill:categories               preview only, nothing is saved
 *   npm run fill:categories -- --apply    back up the current categories, then save
 *
 * Only businesses without a clear category are touched: empty, "General", or an old name such as
 * "Beauty Parlour". Run it once: it cannot tell a "General" chosen by hand from the default.
 */
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const apply = process.argv.includes("--apply");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");

const source = fs.readFileSync(path.join(root, "src/lib/business-category.ts"), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { BUSINESS_CATEGORIES, chooseCategory } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

const prisma = new PrismaClient();
const csv = (values) => values.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",");

async function main() {
  const businesses = await prisma.business.findMany({
    select: { id: true, name: true, area: true, category: true },
    orderBy: { name: "asc" },
  });
  const changes = businesses
    .filter((b) => b.category === "General" || !BUSINESS_CATEGORIES.includes(b.category))
    .map((b) => ({ ...b, next: chooseCategory(b.category, b.name, b.area) }))
    .filter((b) => b.next !== b.category);

  const next = new Map(changes.map((b) => [b.id, b.next]));
  const totals = Object.fromEntries(BUSINESS_CATEGORIES.map((c) => [c, 0]));
  for (const b of businesses) totals[next.get(b.id) ?? b.category]++;

  const report = path.join(root, `category-report-${stamp}.csv`);
  const rows = businesses.map((b) => csv([b.id, b.name, b.area, b.category, next.get(b.id) ?? b.category]));
  fs.writeFileSync(report, "\uFEFF" + [csv(["id", "name", "address", "old_category", "new_category"]), ...rows].join("\n"));

  if (apply) {
    const backup = path.join(root, `category-backup-${stamp}.json`);
    fs.writeFileSync(backup, JSON.stringify(businesses.map(({ id, name, category }) => ({ id, name, category }))));
    console.log(`Backup of ${businesses.length} categories: ${backup}`);
    await prisma.$transaction(
      BUSINESS_CATEGORIES.map((category) =>
        prisma.business.updateMany({
          where: { id: { in: changes.filter((b) => b.next === category).map((b) => b.id) } },
          data: { category },
        })
      )
    );
  }

  console.log(`${apply ? "Saved" : "Preview (nothing is saved)"}: ${changes.length} of ${businesses.length} businesses change`);
  console.table(totals);
  console.log(`Report: ${report}`);
  if (!apply) console.log("Run again with -- --apply to save these changes.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
