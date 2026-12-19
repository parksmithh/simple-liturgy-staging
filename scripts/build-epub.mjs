import { lstatSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { calendar, compose, editions, packageBook, readPack } from "./epub.mjs";
import { validate } from "./validate-epub.mjs";

export function build(args = []) {
  const { values: { preview, days = "1", edition } } = parseArgs({ args, options: {
    preview: { type: "string" }, days: { type: "string" }, edition: { type: "string" },
  } });
  const sample = preview !== undefined;
  if ((!sample && args.length) || !["1", "7"].includes(days) ||
      (edition !== undefined && !Object.hasOwn(editions, edition))) {
    throw Error("Usage: npm run build:epub [-- --preview 2027-MM-DD [--days 1|7] [--edition web|kjv]]");
  }
  const dates = sample ? calendar(preview, Number(days)) : calendar();
  // Both books use the same date and appointment list. Validate each archive
  // against it before the caller can write either book.
  return (edition ? [edition] : Object.keys(editions)).map(mode => {
    const book = compose(dates, readPack(mode));
    const bytes = packageBook(book);
    validate(bytes, book);
    return { filename: book.filename, bytes };
  });
}

export function writeBooks(dir, books) {
  mkdirSync(dir, { recursive: true });
  const stage = mkdtempSync(join(dir, ".build-"));
  const installed = [];
  try {
    for (const { filename, bytes } of books) writeFileSync(join(stage, filename), bytes);
    for (const { filename } of books) {
      const path = join(dir, filename);
      const backup = join(stage, filename + ".old");
      const previous = lstatSync(path, { throwIfNoEntry: false });
      if (previous) {
        if (!previous.isFile()) throw Error(`Expected a file at ${path}`);
        renameSync(path, backup);
      }
      installed.push({ path, backup: previous && backup });
      renameSync(join(stage, filename), path);
    }
  } catch (error) {
    for (const { path, backup } of installed.reverse()) {
      if (backup) renameSync(backup, path);
      else rmSync(path, { force: true });
    }
    throw error;
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const output = args.length ? ".cache/epub" : "epub";
  const books = build(args);
  writeBooks(fileURLToPath(new URL("../" + output, import.meta.url)), books);
  for (const { filename, bytes } of books) console.log(`Validated ${output}/${filename} (${bytes.length} bytes)`);
}
