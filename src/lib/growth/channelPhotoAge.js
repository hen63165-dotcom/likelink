// A refusal applies to the gallery that was checked, not every future gallery.
export function photoCurrent(entry, now) {
  const age = now - Date.parse(entry?.at);
  const hours = entry?.url ? 24*13 : ["photo_unread","no_photo"].includes(entry?.reason) ? 2 : 24;
  return age>=0 && age<hours*3600000;
}
