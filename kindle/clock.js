// Classic Kindle browsers may expose UTC without Intl time-zone support.
// A saved US zone is hours west of UTC in standard time, never an adjustment
// to the browser's own offset.
export var zoneKey = "simple-liturgy.kindle-zone";

export function savedZone() {
  try {
    var value = window.localStorage.getItem(zoneKey);
    if (/^[5-9]$/.test(value)) return Number(value);
  } catch (ignored) {}
  return 0;
}

var hour = 3600000;

// In standard time the US clocks change at 02:00 on the second Sunday
// in March and 01:00 on the first Sunday in November.
function daylight(date) {
  var year = date.getUTCFullYear();
  function sunday(month, last, at) {
    var end = new Date(Date.UTC(year, month, last, at));
    return end.setUTCDate(last - end.getUTCDay());
  }
  return date >= sunday(2, 14, 2) && date < sunday(10, 7, 1) ? hour : 0;
}

export function prayerClock(zone) {
  var now = new Date();
  // Read the browser's own calendar fields in device mode. UTC getters
  // below keep the Kindle from applying a second offset to the wall time.
  var wall = new Date(zone ? now.getTime() - zone * hour :
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours(), now.getMinutes()));
  if (zone) wall.setTime(wall.getTime() + daylight(wall));
  return {
    wall: wall,
    getHours: function () { return wall.getUTCHours(); },
    // Every reader boundary is midnight or 04:00 and later, outside
    // the skipped/repeated hours. Use the offset at the target, not now.
    atHour: function (next) {
      if (!zone) return new Date(now.getTime()).setHours(next, 0, 0, 0);
      var target = new Date(wall.getTime());
      target.setUTCHours(next, 0, 0, 0);
      return target.getTime() + zone * hour - daylight(target);
    }
  };
}
