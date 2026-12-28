// Being somewhere for a while ("In Rome", "Trip to Uzbekistan") isn't something to do each day: the
// Calendar says the place and its time once, at the top (calendar-ui.js). Pure, on the device.

// The place a whole-day event over several days says they're in, or ''.
export function stayOf(e: { title: string; allDay: boolean; day: string; lastDay: string }): string {
  if (!e.allDay || e.lastDay <= e.day) return '';
  const m = /^(?:in|trip to|visiting|staying in|holiday in|home in)\s+(\p{Lu}[\p{L}'’. -]*)/u.exec(e.title.trim().replace(/^[A-Z]/, (c) => c.toLowerCase()));
  const place = m?.[1].trim().replace(/[\s.-]+$/, '') || '';
  return place.length <= 40 ? place : '';
}

// Countries on one time (the city zones know the rest: "Rome", "Istanbul").
const COUNTRIES: Record<string, string> = {
  uzbekistan: 'Asia/Tashkent', bukhara: 'Asia/Samarkand', khiva: 'Asia/Samarkand', turkey: 'Europe/Istanbul', türkiye: 'Europe/Istanbul', uk: 'Europe/London', england: 'Europe/London', scotland: 'Europe/London', wales: 'Europe/London',
  ireland: 'Europe/Dublin', france: 'Europe/Paris', germany: 'Europe/Berlin', italy: 'Europe/Rome', austria: 'Europe/Vienna', switzerland: 'Europe/Zurich', netherlands: 'Europe/Amsterdam', belgium: 'Europe/Brussels',
  poland: 'Europe/Warsaw', greece: 'Europe/Athens', sweden: 'Europe/Stockholm', norway: 'Europe/Oslo', denmark: 'Europe/Copenhagen', finland: 'Europe/Helsinki', hungary: 'Europe/Budapest', romania: 'Europe/Bucharest',
  japan: 'Asia/Tokyo', china: 'Asia/Shanghai', india: 'Asia/Kolkata', pakistan: 'Asia/Karachi', korea: 'Asia/Seoul', 'south korea': 'Asia/Seoul', thailand: 'Asia/Bangkok', vietnam: 'Asia/Ho_Chi_Minh', uae: 'Asia/Dubai',
  'saudi arabia': 'Asia/Riyadh', qatar: 'Asia/Qatar', egypt: 'Africa/Cairo', morocco: 'Africa/Casablanca', kenya: 'Africa/Nairobi', nigeria: 'Africa/Lagos', 'south africa': 'Africa/Johannesburg', tajikistan: 'Asia/Dushanbe',
  kyrgyzstan: 'Asia/Bishkek', turkmenistan: 'Asia/Ashgabat', azerbaijan: 'Asia/Baku', georgia: 'Asia/Tbilisi', armenia: 'Asia/Yerevan', 'san francisco': 'America/Los_Angeles', boston: 'America/New_York',
};

export function zoneOf(place: string): string {
  const p = place.trim().toLowerCase().replace(/^the /, '');
  if (Object.hasOwn(COUNTRIES, p)) return COUNTRIES[p];
  let zones: string[] = [];
  try {
    zones = Intl.supportedValuesOf('timeZone');
  } catch {}
  return zones.find((z) => z.split('/').pop()!.replace(/_/g, ' ').toLowerCase() === p) || '';
}

// The time there ("07:30"), or '' when the place's zone isn't known.
export function timeIn(place: string, now: number): string {
  const timeZone = zoneOf(place);
  return timeZone ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(now) : '';
}
