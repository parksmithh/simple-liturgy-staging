import { prayerClock, savedZone, zoneKey } from "./clock.js";

// Loaded only when the reader asks to compare clocks. No location service
// or network time lookup is needed.
var selected = savedZone();
var choices = document.getElementsByTagName("button");
function refresh() {
  for (var i = 0; i < choices.length; i++) {
    var button = choices[i];
    var zone = Number(button.value);
    var clock = prayerClock(zone);
    var date = clock.wall;
    var hour = clock.getHours();
    button.setAttribute("aria-pressed", String(zone === selected));
    button.getElementsByTagName("span")[0].innerHTML =
      (date.getUTCMonth() + 1) + "/" + date.getUTCDate() + " · " +
      (hour % 12 || 12) + ":" + ("0" + date.getUTCMinutes()).slice(-2) + (hour < 12 ? " am" : " pm");
  }
}
function choose() {
  try {
    window.localStorage.setItem(zoneKey, this.value);
    if (savedZone() !== Number(this.value)) throw new Error();
  } catch (ignored) {
    document.getElementById("notice").innerHTML = "Couldn’t save. Enable browser storage to set a time zone.";
    return;
  }
  location.replace("./");
}
for (var i = 0; i < choices.length; i++) choices[i].onclick = choose;
refresh();
window.onpageshow = window.onfocus = refresh;
