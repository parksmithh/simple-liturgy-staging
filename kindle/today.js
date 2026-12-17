// Keep the bookmark on /kindle/. Everything linked from here also works
// without scripts, including the dated page we load into the reader.
(function () {
  if (/[?&]calendar(?:=|&|$)/.test(location.search)) return;

  function two(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function localDay() {
    var now = new Date();
    return now.getFullYear() + "-" + two(now.getMonth() + 1) + "-" + two(now.getDate());
  }

  var day = localDay();
  var reader = document.getElementById("reader");
  var status = document.getElementById("today");
  if (day < reader.getAttribute("data-first") || day > reader.getAttribute("data-last")) {
    status.innerHTML = "This date is outside the calendar. Check your device clock or choose a year.";
    return;
  }

  var file = day + ".html";
  status.innerHTML = '<a href="' + file + '">Read today’s prayers (' + day + ')</a>';

  function checkDay() {
    if (localDay() !== day) location.replace("./");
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
    if (body) reader.innerHTML = body[1];
  };
  request.send(null);
}());
