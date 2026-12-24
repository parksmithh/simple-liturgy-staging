# Contributing to Simple Liturgy

Thanks for helping improve Simple Liturgy. Bug reports, corrections, and focused pull requests are welcome.

## Working in this repository

This repository **is** the production website source. Merging to `main` publishes a staging copy at [staging.simpleliturgy.com](https://staging.simpleliturgy.com). It does **not** update [simpleliturgy.com](https://simpleliturgy.com). Live production deploys happen only after the admin's verbal approval, by tagging the tip of `main`. A staging publish is not that approval.

You do **not** need the private `daily-office-reader` repo to develop here in Cursor Cloud. Reading packs, collects, icons, and the Daily Office engine are already vendored in this tree. Use this repo for website, reader, styling, and copy changes.

Use `daily-office-reader` only when you are regenerating lectionary or firmware data, changing hardware, or cutting an official `build_pages.sh` snapshot from that source pipeline. Cursor Cloud on this repo cannot see that private project, and the production app does not need it at runtime.

### Merge gate

1. Open a pull request. Do not push unverified work straight to `main`.
2. GitHub Actions must report a green **verify** check. That job parses the site, confirms version lockstep, loads today's office, composes Traditional Morning and Evening Prayer, and smoke-tests the Pages file set over HTTP.
3. Install the locked Kindle build tool with `npm ci --ignore-scripts`. Run the same gate locally with `node scripts/check-site.mjs`.
4. After merge, `main` is the ready pile and is published to [staging.simpleliturgy.com](https://staging.simpleliturgy.com). The live site stays on the last GitHub Release / `vX.Y.Z` tag until the next promote.

Require the **verify** status check on `main` in GitHub branch protection so the gate cannot be skipped.

### Scripture packs

Optional WEB and KJV lesson text is built from eBible USFX into `data/scripture/`. The WEB pack is the Protestant canon from `engwebp` plus deuterocanonical books from `engwebu`. KJV is `eng-kjv`, including the Apocrypha. Regenerate with:

```bash
node scripts/ingest-scripture.mjs
```

Downloaded ZIPs cache under `.cache/ebible/` (not committed). Shipping pack or reader changes requires an `APP_VERSION` bump like other PWA assets.

### Daily Office appointments

Simple Prayer uses the day's readings. Traditional Morning and Evening each use their own appointed lessons. Check both offices when a source row contains more than one set of readings.

When updating `dor-engine/office-appointments.json`, run `node scripts/build-eve-psalms.mjs` to refresh the small evening Psalm lookup used by Simple Prayer. It lets the reader follow feast transfers without downloading the full calendar. Both the indexed day loader and the full office renderer must use the same Psalm selection so the required Psalter text is available on the first visit.

Run `node scripts/check-site.mjs` after a data refresh. It checks both editions, Psalm alternatives, and feast eves. The [Daily Office Lectionary](https://www.bcponline.org/DOLectionary/concerndolect.html) explains the two-year cycle and optional verses.

### First open

Use a fresh browser profile for each first visit. Check that setup fills the viewport, the reader stays hidden and the progress bar advances. After the three introductions, check that the prayer format screen offers only Simple Prayer and Traditional Prayer. Choose Simple Prayer and KJV. Confirm that the overview shows Morning Psalms before noon and Evening Psalms from noon. Switch Psalm display to Together in Settings. Both references should appear and the Psalm text should still follow local time. Repeat with Traditional Prayer and WEB. Lessons should use WEB and Psalms should keep the prayer book text.

Try Back, Skip and Escape after making changes. Reopen with the same site data and confirm the defaults remain and setup stays closed. At 9 p.m., enable Compline and check the summary and the service that opens. Repeat with it off and check that no second invitation appears. Test keyboard navigation and large text in landscape.

Update a controlled tab without clearing site data. Only a completed or skipped setup should go straight to prayer. A missing decision or the old automatic legacy bypass should show setup with existing choices selected. Check that Skip preserves those choices and that closing without deciding offers setup again. Let the worker take control during setup and check that the step and draft survive. After finishing, reopen offline.

### Web reader

Check the reader in portrait and landscape, with light and dark themes. The bottom arrows change dates on the overview and turn pages inside a service. Swipe in both places and check that a long press, text selection and dismissal all leave the page in place. Return to contents with the center icon, Escape or the up arrow. Tap the date to return to today.

In Traditional, switch between Morning and Evening on a future date. The date stays selected. Open a numbered section directly and go back into the previous section. A long canticle should reopen at its last page. In Simple, try Easter Day 2027. No empty Epistle should appear between Exodus and the Gospel.

Check the [seasonal colors](https://www.churchpublishing.org/siteassets/pdf/excerpts/prryearb_introduction.pdf#page=3) against the date in the header. Try December 17, 21 and 25, 2026 for violet Advent, red St. Thomas and gold Christmas. Gold represents white feasts so the text stays readable on light paper. In both themes, check that verse numbers in lessons, Psalms and canticles match the section label and pager. Kindle retains its own red and ink palette.

### Kindle reader

Both publish workflows run `node scripts/build-kindle.mjs` in the site copy. For a local preview, run it in a disposable copy and serve that directory over HTTP. Keep generated pages, icons and daily KJV files out of the source commit.

Open `/kindle/` to check today's prayer. The bookmark defaults to the device’s local date and time and the web reader’s saved Simple or Traditional setting. If the browser reports UTC, open Kindle Settings → Time zone and select Central. With Traditional Prayer enabled, verify that 14:00 UTC on December 24 opens Morning Prayer and 01:00 UTC on December 25 still opens December 24 Evening Prayer. Reopen the bookmark, then choose Device time to restore automatic scheduling. The correction is local to that Kindle browser and site. Simple is the default. Tap any Simple overview entry to begin with the opening prayer.

At 600 × 720, check that the footer fits above the browser controls. On today's outline, Play starts the service. Use the arrows to change dates, then tap an entry to read that day's service. The three-line button returns to the same outline. Today returns to the current date. Check this on both the bookmark and a dated page. Try switching Psalm display modes, rotating the device and increasing text size. If the list needs to scroll, its last entry should be reachable while the footer stays visible.

Swipe left on the overview to see the next day and right for the previous day. Check that the feast banner, readings and KJV text follow the selected date. The weekday badge has a thicker left border on future dates, a thicker right border on past dates and an even outline today. Tap the date to return to today. Inside a reading the same gestures turn pages. Holding text and scrolling vertically should leave the day unchanged.

Choose Traditional in the three-dot menu, then open the reader. Check Morning Prayer before 2 pm local time and Evening Prayer from 2 pm. Switch offices using the two tabs. Play starts at the opening sentence, and each numbered link opens that part of the service directly. Check that a time change leaves an active reading in place. Switching formats from a calendar date should keep that date.

Use the bottom arrows to turn pages in both directions. The center contents button returns to the overview, as does finishing the service. Check that the last line clears the controls in portrait and landscape. Browsers without CSS columns can scroll to the controls after the reading.

Noonday and Compline have one unnumbered column. With scripts enabled, tapping any of their entries starts at the opening prayer. Without scripts, section links jump to the corresponding anchor.

Keep the Kindle page solid white in Light and solid black in Dark. Try Serif, Sans-serif and Monospace, then reload. The web and Kindle readers share this preference and use local fonts. Check the opening collect, Lord’s Prayer and Gloria at the same size. The first menu open loads the settings stylesheet. The controls should still work if that request fails.

Choose Upcoming feast days from the menu or the script-free overview. The list starts on or after the selected date. Check December 19, 2026 for St. Thomas, then follow More feast days into 2027. Each date opens a dated reader. No calendar download is needed during daily prayer.

On Christmas Day, check the red banner, manger rays, labels and verse numbers. Light uses the web red. Dark uses a slightly brighter red so small numbers stay legible in grayscale. Screens with 16 or more grays can show these accents as tones. On a one-bit screen the filled banner, bold numbers and thick selection borders must still work in plain ink.

Check a wrapped verse in WEB and KJV. The number should line up with the top of the first line, and wrapped lines should start under the first word. Hold that word and check that the selection excludes the number. Both arrows should be level with the center of the contents icon in portrait and landscape.

Press and hold a word in a prayer or a reading. Check that selecting text, dragging the selection and tapping to dismiss it keep the same page. The browser controls the selection menu. Check that a quick tap or swipe still turns one page, and that using a footer arrow releases the previous selection.

Check that Scripture Off shows only lesson citations. In Simple, Together shows both Psalm appointments in a single step. With WEB or KJV, the Simple Psalm text switches to Evening at noon. Traditional always includes the appointed Rite II Psalter. Check that the bookmark loads only the selected service and that Morning and Evening load one extra file for KJV. Each dated file must fit within 32 KiB. Page turns should make no network requests.

Enable Noonday Prayer and Compline independently. Check Noonday from 10 a.m. to 2 p.m. and Compline from 9 p.m. to 4 a.m. in device time. Both use the web reader’s dated prayers with no translation download. Cross a boundary while reading and confirm the new office appears when you return to the overview. Preview all four offices, including both Morning and Evening formats, and return to the schedule without changing the saved format.

Without JavaScript, choose a year and day. Check the Noonday and Compline links above the readings and the links to Simple, Morning Prayer and Evening Prayer at the end of the page. Each dated document includes direct links and full readings, preferring WEB and labeling KJV where it supplies a missing passage. A citation stays visible if neither pack resolves it.

When testing the homepage with a Kindle user agent, check the actual network requests. A redirect alone can still let the browser preload the full app. Keep the app styles and module behind the browser check and the Kindle pages outside the service worker's navigation fallback.

Compare web settings, the Kindle bookmark and a direct dated page. All three should show the same full build ID. Keep a Kindle reading open during a staging update. Only the web app should reload. An older Kindle page should offer a direct link if the next day or translation belongs to the new build. Check that retrying an interrupted KJV download keeps the citation and restores the current reading.

The two readers share all four offices, their schedules, section order, reading preferences and page-turn rules. The web app retains seasonal color, offline packs and feast browsing. The Kindle generator bundles the shared rules into a classic script and keeps the calendar and dated links available without scripting.

### Look at stacked `main`

After merge, `main` publishes to [staging.simpleliturgy.com](https://staging.simpleliturgy.com). Give the tester the staging URL for each surface the change touches. Do not use localhost or [simpleliturgy.com](https://simpleliturgy.com) for this look.

Give https://staging.simpleliturgy.com/ when that host is serving. When the custom domain is not serving, [parksmithh.github.io/simple-liturgy-staging](https://parksmithh.github.io/simple-liturgy-staging/) is an acceptable fallback for the same surfaces. While `staging.simpleliturgy.com` is the custom domain on the Pages site, GitHub redirects that github.io URL to the custom domain. Do not remove the custom domain.

- Reader surfaces (Simple Prayer, Traditional Morning, Traditional Evening, settings): https://staging.simpleliturgy.com/
- Privacy: https://staging.simpleliturgy.com/privacy.html
- Terms: https://staging.simpleliturgy.com/terms.html

Fallback when the custom domain is not serving:

- Reader surfaces: https://parksmithh.github.io/simple-liturgy-staging/
- Privacy: https://parksmithh.github.io/simple-liturgy-staging/privacy.html
- Terms: https://parksmithh.github.io/simple-liturgy-staging/terms.html

The staging footer identifies that build as `staging-` plus the commit, with the word Staging. That id is not a `vX.Y.Z` production tag.

This does not replace a later phone check of an already-installed production PWA, and it does not replace the live check on simpleliturgy.com after a promote.

### Push to prod

A production tag needs the admin's verbal approval. Do not tag because staging looks right.

Promote only the tip of `main`. Do not tag an older commit.

Bump the installed-app version only when the promote would change files the home-screen PWA loads (reader, CSS, worker, icons, office or reading data). Docs, CI, and scripts the phone never loads do not need a bump, and they do not need a promote.

Several app PRs may share one later version. When a bump is needed:

```bash
node scripts/bump-version.mjs 0.3.144
node scripts/check-site.mjs
```

Then merge that bump to `main` if it is not already there, and push to prod:

1. Tag current `main` as `vX.Y.Z`, matching `APP_VERSION` in `version.js`.
2. Publish a GitHub Release for that tag, or push the tag.
3. Actions runs **verify** on the tagged commit. A tag that does not match `v${APP_VERSION}` fails the gate.
4. After **verify** succeeds, **Publish Pages** deploys that tagged commit. The `github-pages` environment allows the `main` branch only, so the publish job runs on `main` and checks out the tag. Add a `v*.*.*` tag rule under Settings → Environments → github-pages if you later want the tag job itself to deploy.
5. Open [simpleliturgy.com](https://simpleliturgy.com) in a normal browser. Hard-refresh if the first load looks stale. Confirm the footer version matches the tag **and** that the shipped surface is actually on the page (for a Simple Prayer change, the Simple Prayer overview). A green Actions run, a localhost look, a Cursor port-forward, or an installed PWA is not this check. Do not say the promote is live until the public hostname passes.

## Contribution terms

By submitting a contribution, you confirm that you have the right to submit it. You retain ownership of your original contribution and grant Mount Worth Creative LLC a perpetual, worldwide, royalty-free license to use, modify, distribute, sublicense, and relicense it, including under commercial or proprietary terms.

Submitting a contribution does not require Mount Worth Creative LLC to accept or use it. It also does not grant any right to use the Simple Liturgy name, logo, or associated branding.

See the [Terms & Licensing](https://simpleliturgy.com/terms.html) page for the source-code license and commercial-use policy.

### Simple Prayer EPUBs

Install the locked dependencies with `npm ci --ignore-scripts`. Run `npm run build:epub` to generate and check both 2027 editions in `epub/`. Run this before serving the source directory locally to make both Settings links available. Keep generated books out of the source commit.

For a quick layout check, use `npm run build:epub -- --preview 2027-01-01 --edition web` for one day or `npm run build:epub -- --preview 2027-01-31 --days 7` for a week in both translations. Choose `kjv` for King James only. Samples go to `.cache/epub/` and must stay within 2027.

The independent verse index in `scripts/epub-chapters.json` covers the chapters appointed in 2027. Each number is the last verse in that chapter. Edition-specific entries record different endings or missing numbers. If appointments or numbering change, review those chapters against the source before updating the index. Regenerating it automatically from each new pack would hide dropped verses.

Run `npm run test:epub` for date, text and failure cases. The build checks the archived chapters against the daily readings and validates navigation. Before distribution, also run [EPUBCheck](https://www.w3.org/publishing/epubcheck/) on each book, for example `java -jar /path/to/epubcheck.jar epub/simple-liturgy-2027-web.epub`. Check the source terms in `NOTICE`. Test a midyear jump and the next day's outline at a large font size on a small screen. Replacing a download does not update a copy already on someone's device.
