import { prayerClock, savedZone } from "./clock.js";
import { preferences as options, preference, commonOffice, cutoffHour, timedOffices, inOfficeHours, scriptureStatus, unavailableNote, pageTurn, swipeDirection, holdDelay, moved } from "../reader-rules.js";

// Keep the bookmark on /kindle/. Everything linked from here also works
// without scripts, including the dated page we load into the reader.
(function () {
  // READER_BUILD is supplied by the generator, including on staging.
  var build = READER_BUILD;
  if (document.documentElement.getAttribute("data-build") !== build) {
    var message = document.getElementById("today");
    if (message) message.innerHTML = '<a href="?refresh=' + new Date().getTime() + '">Refresh reader</a>';
    return;
  }
  // Use the saved paper color while the selected day is still loading.
  var systemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
  function darkMode(theme) {
    return theme === "dark" || (theme !== "light" && systemDark && systemDark.matches);
  }
  function saved(name) {
    var value;
    try { value = window.localStorage.getItem((timedOffices[name] || options[name]).key); } catch (ignored) {}
    return timedOffices[name] ? value === "true" : preference(name, value);
  }
  if (document.documentElement) document.documentElement.className = darkMode(saved("theme")) ? "dark" : "light";
  if (/[?&]calendar(?:=|&|$)/.test(location.search)) return;

  var zone = savedZone();

  function localDay() {
    var date = prayerClock(zone).wall;
    function two(n) { return n < 10 ? "0" + n : String(n); }
    return date.getUTCFullYear() + "-" + two(date.getUTCMonth() + 1) + "-" + two(date.getUTCDate());
  }

  function scheduledOffice() {
    var now = prayerClock(zone);
    for (var name in timedOffices) {
      if (prefs[name] && inOfficeHours(now, timedOffices[name])) return name;
    }
    return prefs["prayer-format"] === "full" ? commonOffice(now, true) : "";
  }

  function officeTitle(service) {
    return timedOffices[service] ? timedOffices[service].title :
      service === "morning" ? "Morning Prayer" : service === "evening" ? "Evening Prayer" : "Simple Prayer";
  }

  function nextBoundary(preview) {
    var now = prayerClock(zone);
    var next = 24;
    function consider(hour) {
      if (hour > now.getHours() && hour < next) next = hour;
    }
    if (preview && !timedOffices[preview]) {
      consider(timedOffices.noonday.start);
      consider(timedOffices.noonday.end);
      consider(timedOffices.compline.start);
      return now.atHour(next);
    }
    if (!preview) consider(cutoffHour(prefs["prayer-format"] === "full"));
    for (var name in timedOffices) {
      var office = timedOffices[name];
      if (prefs[name]) {
        consider(office.start);
        consider(office.end);
      } else if (name === preview) {
        consider(name === "noonday" ? 12 : office.start);
      }
    }
    return now.atHour(next);
  }

  function scheduleRefresh(boundary) {
    if (officeTimer) window.clearTimeout(officeTimer);
    if (boundary) officeTimer = window.setTimeout(refreshOffice, boundary - new Date());
  }

  function syncPreviews() {
    scheduleRefresh(nextBoundary());
    var scheduled = scheduledOffice();
    for (var name in timedOffices) {
      var button = document.getElementById("preview-" + name);
      if (button) button.style.display = scheduled === name ? "none" : "";
    }
  }

  var menuStyle;
  var today = localDay();
  var day = today;
  var reader = document.getElementById("reader");
  var pinned = {};
  var pending, refreshOffice, officeTimer, showSimple, applyTheme, fitHome;
  var kjv, loadingKjv, refreshKjv, changedBuild;
  var prefs = { "prayer-format": saved("prayer-format"), noonday: saved("noonday"), compline: saved("compline") };
  if (systemDark && systemDark.addListener) systemDark.addListener(function () {
    if (applyTheme) applyTheme();
  });

  function checkDay() {
    if (savedZone() !== zone || (reader && localDay() !== today)) location.replace("./");
    else if (refreshOffice) refreshOffice();
  }
  window.onpageshow = checkDay;
  window.onfocus = checkDay;
  if (document.addEventListener) {
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) checkDay();
    }, false);
  }

  if (!reader) {
    window.onload = function () {
      day = document.getElementsByTagName("time")[0].getAttribute("datetime");
      var list = document.getElementById("readings");
      var service = list && list.getAttribute("data-service");
      var direct = service || (location.hash && scheduledOffice());
      paginate(service || "", direct ? pinned : null, location.hash);
    };
    return;
  }
  if (day < reader.getAttribute("data-first") || day > reader.getAttribute("data-last")) {
    document.getElementById("today").innerHTML = "This date is outside the calendar. Check your device clock or choose a year.";
    return;
  }

  window.setTimeout(checkDay, prayerClock(zone).atHour(24) - new Date());
  loadOffice(scheduledOffice(), null, location.hash);

  function getText(xhr, file, receive) {
    xhr.open("GET", file + "?v=" + build, true);
    // Older WebKit may not enforce XMLHttpRequest.timeout.
    var timer = window.setTimeout(function () {
      xhr.onreadystatechange = null;
      xhr.abort();
      receive("");
    }, 15000);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4) return;
      window.clearTimeout(timer);
      receive(xhr.status === 200 ? xhr.responseText : "");
    };
    xhr.send(null);
  }

  function officeFile(date, service) {
    return date + (service ? "." + service : "") + ".html";
  }

  // Validate the small HTML response without building a second DOM on Kindle.
  function completeDay(body) {
    var required = ["today", "overview", "office", "menu", "settings-page", "open-reader-button"];
    for (var i = 0; i < required.length; i++) {
      if (body.indexOf('id="' + required[i] + '"') < 0) return false;
    }
    var list = body.match(/<div id="readings"[^>]*>([\s\S]*?)<div class="passage"/);
    if (!list) return false;
    var links = /href="#([^"]+)"/g;
    var match, count = 0;
    while ((match = links.exec(list[1]))) {
      if (body.indexOf('class="passage" id="' + match[1] + '"') < 0) return false;
      count++;
    }
    return count > 0;
  }

  function loadOffice(service, manual, hash, date) {
    date = date || day;
    var file = officeFile(date, service);
    var status = document.getElementById("today");
    if (!window.XMLHttpRequest || !status) {
      location.replace(file);
      return;
    }
    cancelLoad();
    var link = '<a href="' + file + '">Open ' + officeTitle(service) + ' (' + date + ')</a>';
    status.innerHTML = "Loading… " + link;
    if (fitHome) fitHome();
    window.scrollTo(0, 0);
    var request = pending = new XMLHttpRequest();
    getText(request, file, function (page) {
      if (request !== pending) return;
      pending = null;
      var body = page.match(/<body>([\s\S]+)<\/body>/);
      var office = page.match(/data-service="([^"]+)"/);
      if (!body || page.indexOf('data-build="' + build + '"') < 0 || page.indexOf('datetime="' + date + '"') < 0 || (office ? office[1] : "") !== service || !completeDay(body[1])) {
        status.innerHTML = "Unable to load. " + link +
          (service ? ' · <a id="use-simple" href="' + date + '.html#readings">Simple Prayer</a>' : "");
        if (service && showSimple) document.getElementById("use-simple").onclick = showSimple;
        if (fitHome) fitHome();
        return;
      }
      // Keep the visible day and its translation until the new page is valid.
      if (day !== date) {
        day = date;
        kjv = null;
        changedBuild = false;
        if (loadingKjv) loadingKjv.abort();
        loadingKjv = null;
      }
      if (!reader && window.history && window.history.replaceState) {
        try { window.history.replaceState(null, "", file); } catch (ignored) {}
      }
      (reader || document.body).innerHTML = body[1];
      paginate(service, manual, hash);
    });
  }

  // Plain controls and classic JS also work on browsers without modules.
  function preferences(panel, root) {
    var inputs = panel.getElementsByTagName("input");
    function apply() {
      root.className = (darkMode(prefs.theme) ? "dark " : "") + prefs["psalm-display"] + " " + prefs["scripture-mode"] + " " + prefs["reading-font"] +
        (prefs["prayer-format"] === "full" ? " full" : "");
    }
    function change() {
      var timed = timedOffices[this.name];
      if (!timed && !this.checked) return;
      cancelLoad();
      var value = prefs[this.name] = timed ? this.checked : this.value;
      apply();
      if (timed) syncPreviews();
      try { window.localStorage.setItem((timed || options[this.name]).key, String(value)); } catch (ignored) {}
    }
    for (var i = 0; i < inputs.length; i++) {
      var input = inputs[i];
      if (prefs[input.name] == null) prefs[input.name] = saved(input.name);
      input.checked = timedOffices[input.name] ? prefs[input.name] : prefs[input.name] === input.value;
      input.onchange = change;
    }
    applyTheme = apply;
    apply();
  }

  function cancelLoad() {
    var request = pending;
    pending = null;
    if (request) request.abort();
    var status = document.getElementById("today");
    if (status) status.innerHTML = "";
  }

  function loadKjv() {
    if (loadingKjv || kjv || !window.XMLHttpRequest || !window.JSON) return;
    changedBuild = false;
    var xhr = loadingKjv = new XMLHttpRequest();
    getText(xhr, day + ".kjv.json", function (body) {
      if (xhr !== loadingKjv) return;
      loadingKjv = null;
      if (body) {
        try {
          var data = JSON.parse(body);
          changedBuild = data.build && data.build !== build;
          if (data.build === build && data.date === day && data.readings) kjv = data.readings;
        } catch (ignored) {}
      }
      refreshKjv();
    });
  }

  function paginate(service, manual, hash) {
    var root = document.documentElement;
    var overview = document.getElementById("overview");
    var list = document.getElementById("readings");
    var office = document.getElementById("office");
    var menu = document.getElementById("menu");
    var panel = document.getElementById("settings-page");
    var close = document.getElementById("open-reader-button");
    if (!root || !overview || !list || !office || !panel || !menu || !close) return;
    var columns = "columnCount" in root.style || "webkitColumnCount" in root.style;
    var timed = timedOffices[service];
    if (manual === pinned && !timed) prefs["prayer-format"] = service ? "full" : "simple";
    preferences(panel, root);
    var links = list.getElementsByTagName("a");
    var parts = [];
    var section = -1;
    var text, stride, count, current, anchor, label, title;
    var touch, touchTime, skipTap, enterLast;
    var number = document.createElement("span");
    number.className = "number";
    number.setAttribute("aria-live", "polite");
    var bar = document.createElement("div");
    bar.id = "turns";
    bar.innerHTML = '<button>‹</button><button></button><button>›</button>';
    var buttons = bar.getElementsByTagName("button");
    var homeClass = overview.className;
    function updateFooter() {
      var reading = section >= 0;
      var now = localDay();
      var unit = reading ? " page or reading" : " day";
      overview.className = homeClass + (day === now ? "" : day < now ? " past" : " future");
      buttons[0].setAttribute("aria-label", "Previous" + unit);
      buttons[2].setAttribute("aria-label", "Next" + unit);
      buttons[0].disabled = !reading && !overview.getAttribute("data-prev");
      buttons[2].disabled = !reading && !overview.getAttribute("data-next");
      buttons[1].setAttribute("aria-label", reading ? "Return to outline" : day === now ? "Begin " + officeTitle(service) : "Today");
      buttons[1].innerHTML = reading ? '<span class="contents"></span>' : day === now ? '<span class="play"></span>' : "Today";
    }

    // Only one office is read. Together still shows both Psalm citations.
    function simpleSequence(target) {
      var morning = commonOffice(prayerClock(zone), false) === "morning";
      if (manual && manual.psalms) morning = manual.psalms === "morning";
      if (target === "#morning" || target === "#evening") morning = target === "#morning";
      var name = morning ? "Morning" : "Evening";
      if (office.innerHTML !== " · " + name) office.innerHTML = " · " + name;
      parts = [];
      for (var i = 0; i < links.length; i++) {
        var key = links[i].hash.slice(1);
        var skip = key === (morning ? "evening" : "morning");
        links[i].style.display = skip && prefs["psalm-display"] !== "together" ? "none" : "";
        if (!skip) parts.push(document.getElementById(key));
      }
    }
    refreshOffice = function () {
      if (document.body.className === "paged settings") return syncPreviews();
      if (section >= 0 || pending || document.body.className !== "paged") return;
      updateFooter();
      if (manual && manual.until && manual.until <= new Date()) manual = null;
      resume.style.display = manual && (timed || manual.until) ? "" : "none";
      scheduleRefresh(manual && manual.until || nextBoundary());
      if (!manual) {
        var target = scheduledOffice();
        if (target !== service) return loadOffice(target);
      }
      if (!service) simpleSequence();
      fitHome();
    };
    if (officeTimer) window.clearTimeout(officeTimer);

    refreshKjv = function () {
      if (section >= 0 && prefs["scripture-mode"] === "kjv" && text && text.getAttribute("data-source") === "web") {
        open(section, enterLast);
      }
    };

    function readingText(part) {
      var block = part.getElementsByTagName("div")[0];
      var source = block.getAttribute("data-source");
      if (!source) return block;
      var mode = prefs["scripture-mode"];
      if (mode === "off") return null;
      if (source === mode && !block.original) return block;
      if (!block.original) block.original = block.innerHTML;
      var verses = source === mode ? block.original : mode === "kjv" && kjv && kjv[service ? block.getAttribute("data-reading") : part.id];
      if (typeof verses === "string" && verses.trim()) {
        block.innerHTML = verses;
        return block;
      }
      // The static page can fall back to a labeled KJV passage when WEB
      // lacks it. Never present that text as the requested WEB edition.
      var citation = part.getElementsByTagName("h3")[0].innerHTML;
      var retry = mode === "kjv" && !loadingKjv;
      block.innerHTML = '<h3 class="cite">' + citation + '</h3>' +
        (mode === "web" ? unavailableNote() : scriptureStatus(retry));
      if (retry && changedBuild) {
        block.innerHTML += ' <a href="' + officeFile(day, service) + '?refresh=' + new Date().getTime() +
          '#' + part.id + '">Refresh reader</a>';
      } else if (retry) {
        var button = document.createElement("button");
        button.innerHTML = "Retry";
        button.onclick = function (event) {
          (event || window.event).cancelBubble = true;
          kjv = null;
          loadKjv();
          if (loadingKjv) refreshKjv();
        };
        block.appendChild(button);
      }
      return block;
    }

    // Keep the whole reading scrollable on browsers that cannot form columns.
    function continuous() {
      parts[section].className = "passage current continuous";
      if (text) text.style.cssText = "";
      label.innerHTML = title;
      number.innerHTML = "";
      count = 1;
      current = 0;
    }

    function showPage(index) {
      current = Math.max(0, Math.min(index, count - 1));
      number.innerHTML = count > 1 ? " (" + (current + 1) + "/" + count + ")" : "";
      if (!text) return;
      text.scrollLeft = stride * current;
      if (Math.abs(text.scrollLeft - stride * current) > 1) return continuous();
      // Anchor a resize to the first verse visible on the current page.
      var left = text.getBoundingClientRect().left;
      var heading = title;
      for (var i = 0; i < text.children.length; i++) {
        if (current && text.children[i].tagName === "H3") heading = text.children[i].innerHTML;
        if (text.children[i].getBoundingClientRect().right > left + 1) {
          anchor = text.children[i];
          break;
        }
      }
      if (label.innerHTML !== heading) label.innerHTML = heading;
    }

    // The browser controls can leave less visible space than 100vh.
    var viewport = window.visualViewport;
    function visibleHeight() {
      var height = window.innerHeight || root.clientHeight;
      return viewport && viewport.scale === 1 ? Math.min(height, viewport.height) : height;
    }
    fitHome = function () {
      if (section >= 0 || !bar.offsetHeight) return;
      overview.style.height = Math.max(0, visibleHeight() - overview.offsetTop - bar.offsetHeight - 8) + "px";
      list.className = "links";
      if (overview.scrollHeight > overview.clientHeight) list.className += " compact";
    };

    function fit(last) {
      if (section < 0) return fitHome();
      var part = parts[section];
      part.className = "passage current";
      var bottom = visibleHeight() - bar.offsetHeight - 2;
      part.style.minHeight = Math.max(0, bottom - part.offsetTop) + "px";
      count = 1;
      if (!text) return showPage(0);
      if (!columns) return continuous();
      // A continuation can have a longer chapter title than the initial label.
      // Reserve the taller header on every page so page turns never hide a line.
      var header = label.parentNode;
      header.style.minHeight = "";
      label.innerHTML = title;
      number.innerHTML = " (1/1)";
      var reserved = header.offsetHeight;
      var headings = text.getElementsByTagName("h3");
      for (var i = 0; i < headings.length; i++) {
        label.innerHTML = headings[i].innerHTML;
        reserved = Math.max(reserved, header.offsetHeight);
      }
      label.innerHTML = title;
      header.style.minHeight = reserved + "px";
      text.style.width = "auto";
      var width = text.clientWidth;
      var height = bottom - text.offsetTop;
      if (!width || height < 100) return continuous();
      text.style.width = width + "px";
      text.style.height = height + "px";
      if (text.scrollHeight > height + 1) return continuous();
      // Leave a gutter so letters on the adjacent page cannot bleed through.
      var gap = 16;
      text.style.webkitColumnGap = text.style.columnGap = gap + "px";
      stride = width + gap;
      count = Math.max(1, Math.round((text.scrollWidth + gap) / stride));
      showPage(last ? count - 1 : anchor ? Math.round(anchor.offsetLeft / stride) : 0);
    }

    function open(index, last) {
      if (section >= 0) {
        label.innerHTML = title;
        label.parentNode.style.minHeight = "";
        parts[section].className = "passage";
      }
      window.scrollTo(0, 0);
      if (index < 0 || index >= parts.length) {
        section = -1;
        document.body.className = "paged";
        refreshOffice();
        return;
      }
      section = index;
      updateFooter();
      enterLast = last;
      var part = parts[index];
      document.body.className = "paged reading";
      var header = part.getElementsByTagName("h2")[0];
      label = header.firstChild;
      title = label.innerHTML;
      header.appendChild(number);
      text = readingText(part);
      anchor = null;
      fit(last);
    }

    function turn(direction) {
      var target = pageTurn(section, parts.length, current, count, direction);
      if (target.section === section) showPage(target.page);
      else open(target.section, target.last);
    }

    function activeSelection() {
      var selection = window.getSelection && window.getSelection();
      return selection && String(selection) ? selection : null;
    }
    function useFooter(direction) {
      var selection = activeSelection();
      if (selection && selection.removeAllRanges) selection.removeAllRanges();
      if (direction) navigate(direction);
      else if (section >= 0) open(-1);
      else if (day === localDay()) start();
      else loadOffice(scheduledOffice(), null, null, localDay());
    }
    // Some WebKit browsers send a click for a hold without selecting a word.
    // Use a real text range so the browser still owns the selection and menu.
    function selectWord(x, y) {
      var range = document.caretRangeFromPoint && document.caretRangeFromPoint(x, y);
      if (!range || !range.expand || !parts[section] || !parts[section].contains(range.startContainer)) return;
      range.expand("word");
      var box = range.getBoundingClientRect();
      if (x < box.left || x > box.right || y < box.top || y > box.bottom) return;
      var selection = window.getSelection && window.getSelection();
      if (!selection || !selection.addRange || !selection.removeAllRanges) return;
      selection.removeAllRanges();
      selection.addRange(range);
    }
    function tap(event) {
      if (event && event.target && event.target.tagName === "A") return;
      if (skipTap || activeSelection()) {
        skipTap = false;
        return;
      }
      var x = (event || window.event).clientX;
      turn(x < root.clientWidth / 4 ? -1 : 1);
    }
    function beginTouch(event) {
      touch = event.touches.length === 1 ? event.touches[0] : null;
      touchTime = event.timeStamp;
      skipTap = !touch || !!activeSelection();
    }
    function swipe(event) {
      if (!touch || event.touches.length) return;
      var end = event.changedTouches[0];
      var dx = end.clientX - touch.clientX;
      var dy = end.clientY - touch.clientY;
      // Leave selection handles and the tap that dismisses them to the browser.
      if (skipTap || activeSelection()) {
        skipTap = true;
        return;
      }
      if (event.timeStamp - touchTime >= holdDelay) {
        skipTap = true;
        if (!moved(dx, dy)) selectWord(touch.clientX, touch.clientY);
        return;
      }
      var direction = swipeDirection(dx, dy);
      skipTap = moved(dx, dy);
      if (!direction) return;
      if (event.cancelable !== false && event.preventDefault) event.preventDefault();
      navigate(direction);
    }
    function navigate(direction) {
      if (section >= 0) return turn(direction);
      var date = overview.getAttribute(direction > 0 ? "data-next" : "data-prev");
      if (date) loadOffice(service || "", manual, null, date);
    }
    function start() {
      cancelLoad();
      if (!service) simpleSequence();
      open(service && !timed && this && this.hash ? this.officeIndex : 0);
      return false;
    }
    menu.title = "Settings";
    menu.setAttribute("aria-label", "Settings");
    menu.onclick = function () {
      if (!menuStyle) {
        menuStyle = document.createElement("link");
        menuStyle.rel = "stylesheet";
        menuStyle.href = "settings.min.css?v=" + build;
        menuStyle.onerror = function () { menuStyle = null; };
        document.getElementsByTagName("head")[0].appendChild(menuStyle);
      }
      cancelLoad();
      syncPreviews();
      document.body.className = "paged settings";
      window.scrollTo(0, 0);
      return false;
    };
    var other = document.getElementById("other-office");
    if (other) other.onclick = function () {
      loadOffice(service === "morning" ? "evening" : "morning", manual || pinned);
      return false;
    };
    function showOverview(selection) {
      cancelLoad();
      manual = selection;
      open(-1);
      if (!timed && !pending && prefs["scripture-mode"] === "kjv") loadKjv();
    }
    function preview(name, format) {
      var button = document.getElementById("preview-" + (format ? format + "-" : "") + name);
      if (button) button.onclick = function () {
        var simple = format === "simple";
        var target = simple ? "" : name;
        var selection = { until: nextBoundary(name), psalms: simple && name };
        if (target === service) showOverview(selection);
        else loadOffice(target, selection);
      };
    }
    preview("noonday");
    preview("compline");
    preview("morning", "simple");
    preview("evening", "simple");
    preview("morning", "traditional");
    preview("evening", "traditional");
    var savedNoonday = prefs.noonday;
    var savedCompline = prefs.compline;
    close.onclick = function () {
      var keepTab = manual === pinned && service && !timed && prefs["prayer-format"] === "full" &&
        savedNoonday === prefs.noonday && savedCompline === prefs.compline;
      showOverview(keepTab ? pinned : null);
    };
    var resume = document.createElement("button");
    resume.className = "resume";
    resume.innerHTML = "Return to schedule";
    resume.onclick = function () { showOverview(null); };
    overview.insertBefore(resume, list);
    showSimple = service ? null : function () {
      prefs["prayer-format"] = "simple";
      preferences(panel, root);
      showOverview(pinned);
      return false;
    };
    var holder = reader || document.body;
    holder.appendChild(bar);
    overview.ontouchstart = bar.ontouchstart = beginTouch;
    overview.ontouchend = bar.ontouchend = swipe;
    buttons[0].onclick = function () { useFooter(-1); };
    buttons[1].onclick = function () { useFooter(0); };
    buttons[2].onclick = function () { useFooter(1); };
    document.onkeydown = function (event) {
      event = event || window.event;
      if (event.altKey || event.ctrlKey || event.metaKey || activeSelection()) return;
      if (section < 0) {
        if (event.keyCode === 27) close.onclick();
        return;
      }
      if (event.keyCode === 37 || event.keyCode === 33) turn(-1);
      else if (event.keyCode === 39 || event.keyCode === 34) turn(1);
      else if (event.keyCode === 27) open(-1);
      else return;
      return false;
    };
    window.onresize = function () { fit(false); };
    if (viewport) viewport.onresize = window.onresize;
    var initial = -1;
    if (!service) simpleSequence(hash);
    for (var i = 0; i < links.length; i++) {
      links[i].officeIndex = i;
      links[i].onclick = start;
      var part = document.getElementById(links[i].hash.slice(1));
      if (service) parts.push(part);
      part.onclick = tap;
      part.ontouchstart = beginTouch;
      part.ontouchend = swipe;
    }
    for (i = 0; i < parts.length; i++) {
      if ("#" + parts[i].id === hash) initial = i;
    }
    if (!timed && (manual || scheduledOffice() === service) && prefs["scripture-mode"] === "kjv") loadKjv();
    open(initial);
  }
}());
