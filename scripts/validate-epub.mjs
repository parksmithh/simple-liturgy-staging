import { DOMParser } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";

const elements = (node, tag) => Array.from(node.getElementsByTagName(tag));
const compact = text => text.replace(/\s+/g, " ").trim();

const format = options => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
const monthName = format({ month: "long" });
const dayLabel = format({ month: "long", day: "numeric" });
const dayHeading = format({ dateStyle: "full" });

export function validate(bytes, book) {
  const files = unzipSync(bytes);
  function check(ok, message) {
    if (!ok) throw Error(`${book.title}: ${message}`);
  }
  function xml(path) {
    check(files[path], `missing ${path}`);
    return new DOMParser({ onError: (level, message) => check(false, path + ": " + message) })
      .parseFromString(strFromU8(files[path]), "application/xml");
  }
  check(Object.keys(files)[0] === "mimetype" && bytes[8] === 0 && strFromU8(files.mimetype) === "application/epub+zip",
    "mimetype must come first and be uncompressed");
  const container = xml("META-INF/container.xml");
  check(elements(container, "rootfile")[0]?.getAttribute("full-path") === "book/package.opf", "invalid rootfile");
  const opf = xml("book/package.opf");
  check(elements(opf, "dc:identifier")[0]?.textContent === book.id &&
    elements(opf, "dc:title")[0]?.textContent === book.title, "incorrect edition metadata");
  const items = new Map();
  const manifest = elements(opf, "item");
  const nav = manifest.filter(item => item.getAttribute("properties")?.split(/\s+/).includes("nav"));
  check(nav.length === 1 && nav[0].getAttribute("href") === "nav.xhtml", "invalid navigation manifest");
  for (const item of manifest) {
    const id = item.getAttribute("id");
    const href = item.getAttribute("href");
    check(!items.has(id) && files["book/" + href]?.length, `invalid manifest item ${id}: ${href}`);
    items.set(id, href);
  }
  check(xml("book/title.xhtml").documentElement.textContent.includes(book.translation), "incorrect title page");
  const spine = elements(opf, "itemref").map(item => items.get(item.getAttribute("idref")));
  const toc = elements(xml("book/nav.xhtml"), "nav").filter(node => node.getAttribute("epub:type") === "toc");
  check(toc.length === 1, "missing table of contents");
  const links = elements(toc[0], "a");
  check(spine.length === book.chapters.length + 1 && spine[0] === "title.xhtml", "invalid spine");
  let month, link = 0;
  for (const [index, { date, occasion, parts }] of book.chapters.entries()) {
    const href = date + ".xhtml";
    const when = new Date(date);
    function checkLink(formatter) {
      const a = links[link++];
      check(a?.getAttribute("href") === href && a.textContent === formatter.format(when), `${date}: wrong contents link`);
    }
    if (month !== date.slice(0, 7)) {
      month = date.slice(0, 7);
      checkLink(monthName);
    }
    checkLink(dayLabel);
    check(spine[index + 1] === href, `${date}: wrong chapter target`);
    const doc = xml("book/" + href);
    check(elements(doc, "h1")[0]?.textContent === dayHeading.format(when), `${date}: wrong date heading`);
    const outline = elements(doc, "li");
    const sections = elements(doc, "section");
    check(elements(doc, "header")[0]?.textContent.includes(occasion) &&
      sections.length === parts.length && outline.length === parts.length, `${date}: incomplete day`);
    for (const [i, part] of parts.entries()) {
      const { id, label, reference, heading, text, verses } = part;
      const where = `${date}: ${reference || label}`;
      const section = sections[i];
      check(section.getAttribute("id") === id && elements(section, "h2")[0]?.textContent === heading &&
        outline[i].textContent === label + (reference ? " · " + reference : ""), `${where}: section mismatch`);
      const lines = elements(section, "p").map(p => compact(p.textContent));
      if (text) {
        check(lines.length === 1 && lines[0] === compact(text.replaceAll("\n", "")), `${where}: incomplete prayer`);
      } else {
        const expected = verses.filter(v => v.kind !== "heading");
        check(lines.shift() === reference && lines.length === expected.length &&
          expected.every((v, j) => lines[j] === compact(v.verse + " " + v.text)), `${where}: incorrect verses`);
      }
    }
  }
  check(links.length === link, "unexpected contents links");
}
