import assert from "node:assert/strict";
import { test } from "node:test";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { calendar, compose, packageBook, readPack } from "./epub.mjs";

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build, writeBooks } from "./build-epub.mjs";
import { validate } from "./validate-epub.mjs";

const days = calendar();
const web = readPack("web");
const kjv = readPack("kjv");

test("Simple Prayer follows the calendar, including alternatives and omitted lessons", () => {
  assert.equal(days.length, 365);
  assert.equal(days.at(-1).date, "2027-12-31");
  assert.deepEqual(days[0].parts.map(p => p.reference || p.id), [
    "opening", "Psalm 103", "Psalm 148", "Genesis 17:1-12a, 15-16",
    "Colossians 2:6-12", "John 16:23b-30", "closing", "gloria",
  ]);
  assert.equal(days[27].parts[2].reference, "Psalm 59; Psalm 60");
  assert.equal(days.find(d => d.date === "2027-03-28").parts.some(p => p.id === "second"), false);
});

test("each book has its own text, title and identity", () => {
  const samples = [web, kjv].map(pack => {
    const book = compose(days.slice(0, 3), pack);
    const files = unzipSync(packageBook(book));
    const page = strFromU8(files["book/2027-01-01.xhtml"]);
    assert.match(page, /The Holy Name/);
    assert.match(page, /Psalm 103[\s\S]*Psalm 148[\s\S]*Genesis 17/);
    assert.match(strFromU8(files["book/2027-01-03.xhtml"]), /Ecclus\. 3/);
    assert.match(strFromU8(files["book/package.opf"]), new RegExp(pack.label));
    return { page, id: book.id };
  });
  assert.notEqual(samples[0].id, samples[1].id);
  assert.match(samples[0].page, /Praise the LORD, my soul/i);
  assert.match(samples[1].page, /Bless the LORD, O my soul/i);
});

test("missing readings and even a single missing interior verse fail closed", () => {
  const damaged = readPack("kjv");
  damaged.verse_count--;
  assert.throws(() => compose(days.slice(2, 3), damaged), /KJV.*verse count/);
  delete damaged.books.SIR[3][4];
  assert.throws(() => compose(days.slice(2, 3), damaged), /KJV 2027-01-03.*Ecclus/);
  delete damaged.books.SIR;
  assert.throws(() => compose(days.slice(2, 3), damaged), /KJV 2027-01-03.*Ecclus/);
});

test("validate the archived files independently of the renderer", () => {
  for (const pack of [web, kjv]) {
    const book = compose(days.slice(0, 2), pack);
    const bytes = packageBook(book);
    validate(bytes, book);
    for (const [file, pattern, replacement] of [
      ["package.opf", /properties="nav"/, ""],
      ["nav.xhtml", /epub:type="toc"/, ""],
      ["nav.xhtml", />January</, ">March<"],
      ["nav.xhtml", />January 2</, ">December 31<"],
      ["2027-01-01.xhtml", /<h1>Friday/, "<h1>Saturday"],
      ["nav.xhtml", /2027-01-02.xhtml/, "2027-01-01.xhtml"],
      ["package.opf", /idref="d2027-01-02"/, 'idref="d2027-01-01"'],
      ["2027-01-01.xhtml", /<section id="first">[\s\S]*?<\/section>/, ""],
      ["2027-01-01.xhtml", /<sup>1<\/sup> [^<]+/, "incorrect verse"],
    ]) {
      const files = unzipSync(bytes);
      const path = "book/" + file;
      files[path] = strToU8(strFromU8(files[path]).replace(pattern, replacement));
      files.mimetype = [files.mimetype, { level: 0 }];
      assert.throws(() => validate(zipSync(files), book), new RegExp(pack.label));
    }
  }
});

test("preview range is strict and separate from annual downloads", () => {
  for (const args of [["--preview", "2027-02-29"], ["--preview", "2027-12-31", "--days", "7"],
    ["--days", "1"], ["--edition", "web"], ["--preview", "2027-01-01", "--edition", "bad"]]) {
    assert.throws(() => build(args));
  }
  const [sample] = build(["--preview", "2027-01-31", "--edition", "kjv", "--days", "7"]);
  assert.match(sample.filename, /kjv-sample/);
  const pages = Object.keys(unzipSync(sample.bytes)).filter(name => name.startsWith("book/2027-"));
  assert.equal(pages.length, 7);
  assert.equal(pages.at(-1), "book/2027-02-06.xhtml");
});

test("a failed second write leaves the old pair in place", () => {
  const dir = mkdtempSync(join(tmpdir(), "epub-test-"));
  try {
    for (const name of ["one", "two"]) writeFileSync(join(dir, name), "original");
    assert.throws(() => writeBooks(dir, [{ filename: "one", bytes: "new" }, { filename: "two", bytes: null }]));
    for (const name of ["one", "two"]) assert.equal(readFileSync(join(dir, name), "utf8"), "original");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a failed install restores the first book and removes the staging directory", () => {
  const dir = mkdtempSync(join(tmpdir(), "epub-test-"));
  try {
    writeFileSync(join(dir, "one"), "original");
    mkdirSync(join(dir, "two"));
    const pair = ["one", "two"].map(filename => ({ filename, bytes: "new" }));
    assert.throws(() => writeBooks(dir, pair), /Expected a file at .*two/);
    assert.equal(readFileSync(join(dir, "one"), "utf8"), "original");
    assert.deepEqual(readdirSync(dir).sort(), ["one", "two"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
