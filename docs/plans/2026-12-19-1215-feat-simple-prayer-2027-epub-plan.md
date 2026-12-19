---
title: Simple Liturgy 2027 EPUB Editions - Plan
type: feat
date: 2026-12-19
topic: simple-prayer-2027-epub
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-brainstorm
execution: code
---

# Simple Liturgy 2027 EPUB Editions - Plan

## Goal Capsule

- **Execution profile** One feature PR. The implementer owns the compiler, downloads, review and staging checks. Production requires a separate approved tag.
- **Objective** A reader can pray through every day of 2027 offline on an e-reader, in their chosen Bible translation, using only page turns.
- **Means** Two downloadable Simple Prayer books and a repeatable way to preview changes and rebuild both editions.
- **Product authority** Parker’s confirmed scope governs the books. The web and Kindle readers’ shared Simple Prayer calendar governs each date. Traditional Prayer and the four-office schedule remain separate work.
- **Open blockers** None. Stop delivery if either edition fails validation.

---

## Product Contract

### Summary

Offer a full year of Simple Prayer in two standalone EPUBs, one with the World English Bible (WEB) and one with the King James Version (KJV). Each day’s outline leads straight into the complete service. A maintainer can preview a layout change on a few dates before regenerating both books.

### Problem Frame

A reader who transfers books to a pocket device such as the BOOX Picco needs the full service on the device. Opening a passage in a browser or returning to a menu after each reading interrupts prayer. A reader who starts in July also needs a way to reach today without paging through six months.

### Key Decisions

- **Simple Prayer first** (session-settled: user-directed — chosen over four daily offices: one service per date keeps the first edition easy to follow). Governs R3, R5.
- **A book for each translation** (session-settled: user-directed — chosen over WEB alone: readers can take their preferred Scripture text offline). Governs R1, R2, R6.
- **Both Psalm appointments** (session-settled: user-directed — chosen over morning or evening alone: the reader has the full day regardless of when they pray). Governs R5.
- **Shared content at publication**. A reader can move between editions by date even though page numbers and device bookmarks differ. Governs R4, R8, R10.

<!-- ce-section: work-relationships -->
### How This Work Fits Together

This plan covers the 2027 Simple Prayer books and their compilation. The wider possibilities below are context for future decisions.

- The EPUB editions share daily content with the web and Kindle readers. Those readers can keep their interactive controls.
- A future Traditional Prayer collection could use the same Scripture sources. Its division into services and volumes remains undecided.

```mermaid
flowchart TB
  D["Simple Prayer calendar, prayers and appointed readings"] --> W["Web reader"]
  D --> K["Kindle browser reader"]
  D --> B["One daily sequence for the book"]
  B --> E["2027 WEB EPUB"]
  B --> J["2027 KJV EPUB"]
```

### Actors

- A1. A reader downloads a book, transfers it to an e-reader and uses the device’s reading controls.
- A2. A maintainer checks a change on sample dates and prepares the two annual downloads.

### Requirements

**Choosing a book**

- R1. Offer exactly two separate downloads for 2027, `simple-liturgy-2027-web.epub` and `simple-liturgy-2027-kjv.epub`.
- R2. Identify Simple Prayer, the year and the translation in each download label and in the e-reader’s library so both books can coexist.
- R3. Include exactly one complete service for each of the 365 dates from January 1 through December 31 in chronological order.

**Reading a day**

- R4. Start each date on a fresh page with the date, liturgical occasion or feast and a compact outline of that day’s sections and references, following the shared Simple Prayer calendar.
- R5. Print the opening prayer, morning Psalms, evening Psalms, appointed Old Testament, New Testament and Gospel readings, the Lord’s Prayer and Gloria in that order. Omit unappointed sections from both outline and body.
- R6. Include the full text of each Psalm and lesson in the book’s translation, including deuterocanonical readings. Follow the existing Simple Prayer choices for alternatives, feast eves and verse numbering in that translation.
- R7. Let ordinary page turns carry the reader through all the text offline, with the next date’s outline immediately after the Gloria. End the sequence with December 31’s Gloria.
- R8. Provide a table of contents by month and date that takes the reader directly to the selected outline without interrupting sequential reading.
- R9. Carry the readers’ heading hierarchy, spacing and verse numbering into a reflowable layout that respects device font settings. Keep sections distinguishable on a small monochrome screen.

**Compiling and checking editions**

- R10. One repeatable command must rebuild both annual books from the same current reader content and common EPUB layout. Only the Scripture translation, edition labels and source credits may differ.
- R11. Let the maintainer preview one selected day or a week in either translation using the annual layout without rebuilding or replacing the annual files.
- R12. Automatically check each book for complete dates, prayers and Scripture in the correct translation, valid EPUB structure and working contents links. Compare the two books’ dates, appointments and section order.
- R13. Fail the annual run if either edition fails validation and identify the affected edition and problem, including the date and passage when applicable. Never fill a gap with the other translation or a citation alone.

### Key Flows

- F1. **Start midyear.** A1 transfers the chosen file, goes offline and selects July 1 from the contents. Normal page turns carry them through the service to July 2’s outline, where they can close the book. **Covers R1, R2, R7, R8.**
- F2. **Revise the layout.** A2 previews a week spanning a month boundary, checks headings and verse wrapping in both translations, then rebuilds the pair. If validation fails, A2 corrects the reported problem and reruns the command. **Covers R9, R10, R11, R12, R13.**

### Acceptance Examples

- AE1. **January 1, The Holy Name.** Both outlines list Psalms 103 and 148, Genesis 17:1–12a, 15–16, Colossians 2:6–12 and John 16:23b–30. In each book the reader encounters all five selections in full, then the Lord’s Prayer and Gloria, then January 2’s outline. **Covers R3, R4, R5, R6, R7.**
- AE2. **Calendar variations.** January 3 includes Ecclesiasticus 3:3–9, 14–17 in each translation. January 28 prints Psalms 59 and 60 for the evening choice. On Easter Day, March 28, Exodus 12:1–14 leads directly to John 1:1–18 without an empty Epistle heading. **Covers R4, R5, R6.**
- AE3. **Find and finish the last day.** At a larger font size, the December 31 entry still opens at the outline. Every verse remains readable and the Gloria ends the year without looping to January 1. **Covers R3, R7, R8, R9.**
- AE4. **Preview a change.** A January 31 through February 6 sample shows revised heading spacing across the month boundary. Both annual downloads keep their previous contents until the full rebuild. **Covers R10, R11.**
- AE5. **Incomplete pair.** If the KJV text for January 3’s Ecclesiasticus reading is unavailable, the run identifies KJV, January 3 and the citation. A valid WEB file alone cannot make the run pass. A broken contents target also fails validation. **Covers R12, R13.**

### Scope Boundaries

- Each download is a snapshot. The device manages resume and bookmarks. Corrections reach existing readers through a new download. Cross-device progress sync and automatic updates are outside this release.
- No in-book translation picker, timed switching, focus pages or changes to how the web and Kindle readers navigate.
- Traditional Prayer, separate offices and other publication years are deferred.

### Dependencies / Assumptions

- The current project data supplied 365 dates and 1,812 successful Psalm and lesson lookups per translation. These checks establish coverage against the project’s appointments. They do not independently certify the lectionary or prove that a particular device renders the finished EPUBs.
- Preserve source attribution and account for the distribution terms documented in `NOTICE`, including the UK caveat, before public distribution.

### Sources / Research

- `bookmark-engine.js`, `reader-sections.js` and `scripts/build-kindle.mjs` define the daily prayer, section order and static treatment of the two Psalm appointments.
- `firmware/circuitpython/readings.active.jsonl`, `data/collects/collects.json`, `scripture-reading.js` and `scripture-resolve.js` supply the date records, opening prayers and reading choices behind the examples.
- `CONTRIBUTING.md` and `NOTICE` document the two Scripture sources and their handling.
- [BOOX Picco specifications and transfer instructions](https://shop.boox.com/products/picco/) describe EPUB transfer through BOOX Tiles and the device’s reading controls.

---

## Planning Contract

Product Contract unchanged.

### Key Technical Decisions

- KTD1. **One daily model.** Use the same Node imports and packs as `scripts/build-kindle.mjs`. Share its expansion of `simpleSections` into morning and evening rows, including the Psalm range conversion. Resolve each book strictly against its own pack. Governs R3–R6, R10, R13.
- KTD2. **One spine item per date.** Build a reflowable [EPUB 3](https://www.w3.org/TR/epub-33/) with a short title and credits page, nested month and day navigation and independent publication IDs. A chapter begins at the outline so no return links or script support are required. Governs R2, R4, R7–R9.
- KTD3. **Validate before writing.** Use locked build-only ZIP and XML dependencies. Reopen the generated archives and check their reading order, targets and rendered text against the shared dated inputs. Check pack totals and dated coverage independently of rendering to catch a missing interior verse. Stage both annual outputs before replacement and preserve the previous pair if writing fails. Keep preview names and destinations separate. Governs R10–R13.
- KTD4. **Generate at publish time.** Put two relative download links in web Settings. Build files in the Pages working copy for staging and tagged releases. Bypass the service worker for the downloads to prevent a navigation from returning HTML. Governs R1, R2, R10.

### High-Level Technical Design

```mermaid
flowchart TB
  C[Calendar dates or preview range] --> S[Simple Prayer rows]
  S --> T[Resolve each translation]
  T --> Z[Package chapters and contents]
  Z --> V{Validate all requested books}
  V -->|pass| P[Write annual files or previews]
  V -->|fail| E[Report location and exit unsuccessfully]
```

## Implementation Units

### U1. Compose and package the books

- **Files** A shared helper in `scripts/`, `scripts/build-kindle.mjs`, new EPUB scripts and stylesheet, npm manifest and lock.
- **Approach** Enumerate UTC calendar dates independently of the installed bundle. Reject missing or substituted dates and empty text. Build the two books from a common sequence. Use relative type sizes, verse numbers and natural line wrapping.
- **Test scenarios** Check AE1–AE3, both Psalm appointments and distinct titles. Exercise the edition-specific Bible text with an appointed deuterocanonical passage. Covers R2–R9.

### U2. Compile, preview and validate

- **Files** EPUB runner, archive checks and focused tests in `scripts/`, `.gitignore`, `CONTRIBUTING.md`.
- **Approach** Expose `npm run build:epub` for the annual pair. A dated preview takes a translation and one or seven days within 2027. Validate the full requested set before replacing files. Document output paths, preview flags and the separate [EPUBCheck](https://www.w3.org/publishing/epubcheck/) conformance check.
- **Test scenarios** F2, AE4, AE5. Exercise an invalid date, the same omitted reading in both outputs, a missing interior verse, a write failure, a damaged chapter and incorrect navigation. Confirm preview isolation. Depends on U1. Covers R10–R13.

### U3. Deliver the downloads

- **Files** `index.html`, `service-worker.js`, versioned shell files, `scripts/check-site.mjs` and the Pages workflows.
- **Approach** Use the existing Settings card style, label each download and explain transfer. Keep generated books out of git. Generate and verify the linked files in the clean merge gate, explicitly include both ignored files in the staging index, build them before either publish and bump the reader version using the repository script.
- **Test scenarios** F1, AE3. Download both editions on a controlled page under a subpath, verify file bytes and confirm that neither book is precached. Depends on U2. Covers R1, R2, R7–R10.

---

## Verification Contract

- Run the focused EPUB tests and `node scripts/check-site.mjs` from a clean source tree. Verify both complete books with EPUBCheck and inspect sample chapters at narrow and enlarged sizes.
- Exercise Settings on desktop and phone-sized browsers, including a service worker upgrade. Compare the two downloads with the validated artifacts. Distinguish software checks from physical Picco testing.
- After merge, check the staging build ID and download both files again. Keep production gated by `AGENTS.md`.

## Definition of Done

Both downloads open as distinct books and pass the annual and navigation checks. The preview workflow leaves annual files intact. The merge gate passes and the staging reader delivers both editions.
