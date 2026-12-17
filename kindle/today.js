// Keep the bookmark on /kindle/. Everything linked from here also works
// without scripts, including the dated page we load into the reader.
(function () {
  // Use the saved paper color while the selected day is still loading.
  var systemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
  function darkMode(theme) {
    return theme === "dark" || (theme !== "light" && systemDark && systemDark.matches);
  }
  var savedTheme;
  try { savedTheme = window.localStorage.getItem("daily-office-theme"); } catch (ignored) {}
  if (document.documentElement) document.documentElement.className = darkMode(savedTheme) ? "dark" : "light";
  if (/[?&]calendar(?:=|&|$)/.test(location.search)) return;

  function two(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function localDay() {
    var now = new Date();
    return now.getFullYear() + "-" + two(now.getMonth() + 1) + "-" + two(now.getDate());
  }

  var day = localDay();
  var refreshOffice;
  var reader = document.getElementById("reader");
  if (!reader) {
    // A dated page opened directly must stay on the date the reader chose.
    window.onload = paginate;
    return;
  }
  var status = document.getElementById("today");
  if (day < reader.getAttribute("data-first") || day > reader.getAttribute("data-last")) {
    status.innerHTML = "This date is outside the calendar. Check your device clock or choose a year.";
    return;
  }

  var file = day + ".html";
  status.innerHTML = '<a href="' + file + '">Read today’s prayers (' + day + ')</a>';

  function checkDay() {
    if (localDay() !== day) location.replace("./");
    else if (refreshOffice) refreshOffice();
  }
  window.onpageshow = checkDay;
  window.onfocus = checkDay;
  if (document.addEventListener) {
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) checkDay();
    }, false);
  }

  if (!window.XMLHttpRequest) {
    location.replace(file);
    return;
  }

  var request = new XMLHttpRequest();
  request.open("GET", file, true);
  request.onreadystatechange = function () {
    if (request.readyState !== 4) return;
    // A failed request leaves the direct link and calendar usable.
    if (request.status !== 200) return;
    var page = request.responseText;
    if (page.indexOf('datetime="' + day + '"') === -1) return;
    var body = page.match(/<body>([\s\S]+)<\/body>/);
    if (body) {
      reader.innerHTML = body[1];
      paginate();
    }
  };
  request.send(null);

  // Plain controls and classic JS also work on browsers without modules.
  function preferences(panel, root) {
    var keys = {
      theme: "daily-office-theme",
      "scripture-mode": "simple-liturgy.scripture",
      "psalm-display": "simple-liturgy.psalm-display"
    };
    var prefs = {};
    var inputs = panel.getElementsByTagName("input");
    function apply() {
      root.className = (darkMode(prefs.theme) ? "dark " : "") + prefs["psalm-display"] + " " + prefs["scripture-mode"];
    }
    function change() {
      if (!this.checked) return;
      prefs[this.name] = this.value;
      apply();
      try { window.localStorage.setItem(keys[this.name], this.value); } catch (ignored) {}
    }
    for (var i = 0; i < inputs.length; i++) {
      var input = inputs[i];
      if (input.defaultChecked && !prefs[input.name]) prefs[input.name] = input.value;
      try {
        if (window.localStorage.getItem(keys[input.name]) === input.value) prefs[input.name] = input.value;
      } catch (ignored) {}
      input.onchange = change;
    }
    for (i = 0; i < inputs.length; i++) inputs[i].checked = prefs[inputs[i].name] === inputs[i].value;
    if (systemDark && systemDark.addListener) systemDark.addListener(apply);
    apply();
    return prefs;
  }

  function paginate() {
    var root = document.documentElement;
    var list = document.getElementById("readings");
    var office = document.getElementById("office");
    var menu = document.getElementById("menu");
    var panel = document.getElementById("settings-page");
    var close = document.getElementById("open-reader-button");
    if (!root || !list || !office || !panel || !menu || !close) return;
    var columns = "columnCount" in root.style || "webkitColumnCount" in root.style;
    var date = document.getElementsByTagName("time")[0].getAttribute("datetime");
    var prefs = preferences(panel, root);
    var links = list.getElementsByTagName("a");
    var parts = [];
    var section = -1;
    var text, stride, count, current, anchor, label, title;
    var touch, touchTime, skipTap;
    var kjv, loading;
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
    hint.innerHTML = "Tap to focus";

    // Only one office is read. Together still shows both Psalm citations.
    function sequence(target) {
      var morning = new Date().getHours() < 12;
      if (target === "#morning" || target === "#evening") morning = target === "#morning";
      var service = morning ? "Morning" : "Evening";
      if (office.innerHTML !== " · " + service) office.innerHTML = " · " + service;
      parts = [];
      for (var i = 0; i < links.length; i++) {
        var key = links[i].hash.slice(1);
        var skip = key === (morning ? "evening" : "morning");
        links[i].style.display = skip && prefs["psalm-display"] !== "together" ? "none" : "";
        if (!skip) parts.push(document.getElementById(key));
      }
    }
    refreshOffice = function () { if (section < 0) sequence(); };

    // The dated page includes WEB for readers without JS. Only KJV needs
    // another request, scoped to the displayed date even on a calendar link.
    function loadKjv() {
      if (loading || kjv || !window.XMLHttpRequest || !window.JSON) return;
      var xhr = new XMLHttpRequest();
      xhr.open("GET", date + ".kjv.json", true);
      loading = true;
      xhr.onreadystatechange = function () {
        if (xhr.readyState !== 4) return;
        loading = false;
        if (xhr.status === 200) {
          try {
            var data = JSON.parse(xhr.responseText);
            if (data.date === date && data.readings) kjv = data.readings;
          } catch (ignored) {}
        }
        // A slow response must never move the reader or change their choice.
        if (section >= 0 && prefs["scripture-mode"] === "kjv" && text && text.getAttribute("data-source") === "web") {
          open(section);
        }
      };
      xhr.send(null);
    }

    function readingText(part) {
      var block = part.getElementsByTagName("div")[0];
      var source = block.getAttribute("data-source");
      if (!source) return block;
      var mode = prefs["scripture-mode"];
      if (mode === "off") return null;
      if (source === mode && !block.original) return block;
      if (!block.original) block.original = block.innerHTML;
      var verses = source === mode ? block.original : mode === "kjv" && kjv && kjv[part.id];
      if (!verses || typeof verses !== "string") {
        var message = mode === "kjv" && loading ? "Loading KJV…" : "Only the citation is available for this reading.";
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

    function fit(last) {
      if (section < 0) return;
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
        sequence();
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
      if (event.cancelable && event.preventDefault) event.preventDefault();
      turn(dx < 0 ? 1 : -1);
    }
    function start() {
      sequence();
      open(0);
      return false;
    }
    menu.title = "Settings";
    menu.setAttribute("aria-label", "Settings");
    menu.onclick = function () {
      document.body.className = "paged settings";
      window.scrollTo(0, 0);
      return false;
    };
    close.onclick = function () {
      open(-1);
      if (prefs["scripture-mode"] === "kjv") loadKjv();
    };
    document.body.appendChild(hint);
    document.body.appendChild(bar);
    hint.onclick = start;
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
    // As on the web reader, tapping any overview citation starts the prayer.
    // Direct links and script-free anchors can still address a specific text.
    var initial = -1;
    sequence(location.hash);
    for (var i = 0; i < links.length; i++) {
      links[i].onclick = start;
      var part = document.getElementById(links[i].hash.slice(1));
      part.onclick = tap;
      part.ontouchstart = beginTouch;
      part.ontouchend = swipe;
    }
    for (i = 0; i < parts.length; i++) {
      if ("#" + parts[i].id === location.hash) initial = i;
    }
    if (prefs["scripture-mode"] === "kjv") loadKjv();
    open(initial);
  }
}());
