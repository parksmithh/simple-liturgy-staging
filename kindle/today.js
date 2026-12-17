// Keep the bookmark on /kindle/. Everything linked from here also works
// without scripts, including the dated page we load into the reader.
(function () {
  // Use the saved paper color while the selected day is still loading.
  var systemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
  function darkMode(theme) {
    return theme === "dark" || (theme !== "light" && systemDark && systemDark.matches);
  }
  function saved(key) {
    try { return window.localStorage.getItem(key); } catch (ignored) {}
  }
  if (document.documentElement) document.documentElement.className = darkMode(saved("daily-office-theme")) ? "dark" : "light";
  if (/[?&]calendar(?:=|&|$)/.test(location.search)) return;

  function two(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function localDay() {
    var now = new Date();
    return now.getFullYear() + "-" + two(now.getMonth() + 1) + "-" + two(now.getDate());
  }

  function scheduledOffice() {
    return new Date().getHours() < 14 ? "morning" : "evening";
  }

  var today = localDay();
  var day = today;
  var reader = document.getElementById("reader");
  var traditional = saved("simple-liturgy.prayer-format") === "full";
  var pending, refreshOffice, officeTimer, showSimple, applyTheme, fitHome;
  var kjv, loadingKjv, refreshKjv;
  var prefs = {};
  if (systemDark && systemDark.addListener) systemDark.addListener(function () {
    if (applyTheme) applyTheme();
  });

  if (!reader) {
    window.onload = function () {
      day = document.getElementsByTagName("time")[0].getAttribute("datetime");
      var list = document.getElementById("readings");
      var service = list && list.getAttribute("data-service");
      paginate(service, !!service, location.hash);
      if (!service && traditional && !location.hash) loadOffice(scheduledOffice());
    };
    return;
  }
  if (day < reader.getAttribute("data-first") || day > reader.getAttribute("data-last")) {
    document.getElementById("today").innerHTML = "This date is outside the calendar. Check your device clock or choose a year.";
    return;
  }

  function checkDay() {
    if (localDay() !== today) location.replace("./");
    else if (refreshOffice) refreshOffice();
  }
  window.onpageshow = checkDay;
  window.onfocus = checkDay;
  if (document.addEventListener) {
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) checkDay();
    }, false);
  }
  loadOffice(traditional ? scheduledOffice() : "", false, location.hash);

  function getText(xhr, file, receive) {
    xhr.open("GET", file, true);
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

  function loadOffice(service, manual, hash, date) {
    date = date || day;
    var file = date + (service ? "." + service : "") + ".html";
    var status = document.getElementById("today");
    if (!window.XMLHttpRequest || !status) {
      location.replace(file);
      return;
    }
    cancelLoad();
    var link = '<a href="' + file + '">Open ' + (service === "morning" ? "Morning Prayer" :
      service === "evening" ? "Evening Prayer" : "Simple Prayer") + ' (' + date + ')</a>';
    status.innerHTML = "Loading… " + link;
    if (fitHome) fitHome();
    window.scrollTo(0, 0);
    var request = pending = new XMLHttpRequest();
    getText(request, file, function (page) {
      if (request !== pending) return;
      pending = null;
      var body = page.match(/<body>([\s\S]+)<\/body>/);
      var office = page.match(/data-service="([^"]+)"/);
      if (!body || page.indexOf('datetime="' + date + '"') < 0 || (office ? office[1] : "") !== service) {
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
  function preferences(panel, root, service) {
    var keys = {
      theme: "daily-office-theme",
      "prayer-format": "simple-liturgy.prayer-format",
      "scripture-mode": "simple-liturgy.scripture",
      "psalm-display": "simple-liturgy.psalm-display"
    };
    var restore = !prefs.theme;
    prefs["prayer-format"] = service ? "full" : "simple";
    var inputs = panel.getElementsByTagName("input");
    function apply() {
      root.className = (darkMode(prefs.theme) ? "dark " : "") + prefs["psalm-display"] + " " + prefs["scripture-mode"] +
        (prefs["prayer-format"] === "full" ? " full" : "");
    }
    function change() {
      if (!this.checked) return;
      cancelLoad();
      prefs[this.name] = this.value;
      apply();
      try { window.localStorage.setItem(keys[this.name], this.value); } catch (ignored) {}
    }
    for (var i = 0; i < inputs.length; i++) {
      var input = inputs[i];
      if (input.defaultChecked && !prefs[input.name]) prefs[input.name] = input.value;
      if (restore && input.name !== "prayer-format" && saved(keys[input.name]) === input.value) prefs[input.name] = input.value;
      input.onchange = change;
    }
    for (i = 0; i < inputs.length; i++) inputs[i].checked = prefs[inputs[i].name] === inputs[i].value;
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
    var xhr = loadingKjv = new XMLHttpRequest();
    getText(xhr, day + ".kjv.json", function (body) {
      if (xhr !== loadingKjv) return;
      loadingKjv = null;
      if (body) {
        try {
          var data = JSON.parse(body);
          if (data.date === day && data.readings) kjv = data.readings;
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
    if (day !== today) overview.className += day < today ? " past" : " future";
    var columns = "columnCount" in root.style || "webkitColumnCount" in root.style;
    preferences(panel, root, service);
    var links = list.getElementsByTagName("a");
    var parts = [];
    var section = -1;
    var text, stride, count, current, anchor, label, title;
    var touch, touchTime, skipTap;
    var number = document.createElement("span");
    number.className = "number";
    number.setAttribute("aria-live", "polite");
    var bar = document.createElement("div");
    bar.id = "turns";
    bar.innerHTML = '<button aria-label="Previous page or reading">‹</button>' +
      '<button aria-label="Return to overview" title="Overview"><span class="contents"></span></button>' +
      '<button aria-label="Next page or reading">›</button>';
    var buttons = bar.getElementsByTagName("button");
    var hint = document.createElement("button");
    hint.id = "hint";
    hint.innerHTML = service ? "Begin " + (service === "morning" ? "Morning" : "Evening") + " Prayer" : "Tap to focus";

    // Only one office is read. Together still shows both Psalm citations.
    function simpleSequence(target) {
      var morning = new Date().getHours() < 12;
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
      if (section >= 0 || pending || document.body.className !== "paged") return;
      if (service && !manual && scheduledOffice() !== service) return loadOffice(scheduledOffice());
      if (!service) simpleSequence();
      fitHome();
    };
    if (officeTimer) window.clearTimeout(officeTimer);
    if (service === "morning" && !manual) {
      var cutoff = new Date();
      cutoff.setHours(14, 0, 0, 0);
      officeTimer = window.setTimeout(refreshOffice, cutoff - new Date());
    }

    refreshKjv = function () {
      if (section >= 0 && prefs["scripture-mode"] === "kjv" && text && text.getAttribute("data-source") === "web") {
        open(section);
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
      if (!verses || typeof verses !== "string") {
        var message = mode === "kjv" && loadingKjv ? "Loading KJV…" : "Only the citation is available for this reading.";
        verses = '<h3 class="cite">' + part.getElementsByTagName("h3")[0].innerHTML + '</h3>' + message;
      }
      block.innerHTML = verses;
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
    fitHome = function () {
      if (!hint.offsetHeight) return;
      var height = window.innerHeight || root.clientHeight;
      if (viewport && viewport.scale === 1) height = Math.min(height, viewport.height);
      overview.style.height = Math.max(0, height - overview.offsetTop - hint.offsetHeight - 8) + "px";
      list.className = "links";
      if (overview.scrollHeight > overview.clientHeight) list.className += " compact";
    };

    function fit(last) {
      if (section < 0) return fitHome();
      var part = parts[section];
      part.className = "passage current";
      var bottom = (window.innerHeight || root.clientHeight) - bar.offsetHeight - 2;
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
      var next = current + direction;
      if (next < 0 || next >= count) open(section + direction, direction < 0);
      else showPage(next);
    }

    function activeSelection() {
      var selection = window.getSelection && window.getSelection();
      return selection && String(selection) ? selection : null;
    }
    function useFooter(direction) {
      var selection = activeSelection();
      if (selection && selection.removeAllRanges) selection.removeAllRanges();
      if (direction) turn(direction);
      else open(-1);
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
      if (event.timeStamp - touchTime >= 450) {
        skipTap = true;
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) selectWord(touch.clientX, touch.clientY);
        return;
      }
      if (Math.abs(dx) < 48 || Math.abs(dx) <= Math.abs(dy)) return;
      if (event.cancelable !== false && event.preventDefault) event.preventDefault();
      if (section >= 0) return turn(dx < 0 ? 1 : -1);
      var date = overview.getAttribute(dx < 0 ? "data-next" : "data-prev");
      if (date) loadOffice(service || "", manual, null, date);
    }
    function start() {
      cancelLoad();
      if (!service) simpleSequence();
      open(service && this.hash ? this.officeIndex : 0);
      return false;
    }
    menu.title = "Settings";
    menu.setAttribute("aria-label", "Settings");
    menu.onclick = function () {
      cancelLoad();
      document.body.className = "paged settings";
      window.scrollTo(0, 0);
      return false;
    };
    var other = document.getElementById("other-office");
    if (other) other.onclick = function () {
      loadOffice(service === "morning" ? "evening" : "morning", true);
      return false;
    };
    close.onclick = function () {
      if ((prefs["prayer-format"] === "full") !== !!service) {
        loadOffice(service ? "" : scheduledOffice());
        return;
      }
      open(-1);
      if (prefs["scripture-mode"] === "kjv") loadKjv();
    };
    showSimple = service ? null : function () {
      cancelLoad();
      preferences(panel, root, "");
      close.onclick();
      return false;
    };
    var holder = reader || document.body;
    holder.appendChild(hint);
    holder.appendChild(bar);
    hint.onclick = start;
    overview.ontouchstart = hint.ontouchstart = beginTouch;
    overview.ontouchend = hint.ontouchend = swipe;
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
    if (viewport) viewport.onresize = fitHome;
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
    if (prefs["scripture-mode"] === "kjv") loadKjv();
    open(initial);
  }
}());
