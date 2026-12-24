/**
 * Real-sun solar position engine (own implementation, no dependency).
 *
 * NOAA solar-calculator equations (fractional year -> equation of time,
 * declination, hour angle -> zenith/azimuth), accurate to ~0.1 deg for
 * architectural shadow studies. One shared result drives BOTH the 2D SVG
 * cast shadows (archDepthEngine.computeArchDepthGeometry) and the Three.js
 * directional sun (ThreeDPreview / archThreeStudioModes), so the two views
 * always agree on shadow direction and length.
 *
 * Conventions
 *  - Azimuth: compass degrees clockwise from north (N=0, E=90, S=180, W=270).
 *  - Facing: compass direction the front facade normal points toward.
 *  - Relative azimuth = sunAzimuth - facing. Negative = sun to the viewer's
 *    right of the facade normal (e.g. morning sun on a south facade),
 *    positive = sun to the viewer's left (afternoon on a south facade).
 *  - 2D SVG shadow offset for a projection of depth d in front of the wall:
 *    dx = d * tan(relativeAzimuth), dy = d * tan(altitude) / cos(relative)
 *    (ray traced from the projecting face back onto the wall plane).
 *  - 3D local axes: x = screen right, y = up, z = out of the front facade.
 *    Sun unit vector = (-cosAlt*sinRel, sinAlt, cosAlt*cosRel).
 */

export interface SunCity {
  id: string;
  label: string;
  latitudeDeg: number;
  longitudeDeg: number;
  tzOffsetHours: number;
}

/** Indian cities (all IST, UTC+5:30). Hyderabad is the default. */
export const SUN_CITIES: SunCity[] = [
  { id: 'hyderabad', label: 'Hyderabad', latitudeDeg: 17.385, longitudeDeg: 78.4867, tzOffsetHours: 5.5 },
  { id: 'bengaluru', label: 'Bengaluru', latitudeDeg: 12.9716, longitudeDeg: 77.5946, tzOffsetHours: 5.5 },
  { id: 'chennai', label: 'Chennai', latitudeDeg: 13.0827, longitudeDeg: 80.2707, tzOffsetHours: 5.5 },
  { id: 'mumbai', label: 'Mumbai', latitudeDeg: 19.076, longitudeDeg: 72.8777, tzOffsetHours: 5.5 },
  { id: 'pune', label: 'Pune', latitudeDeg: 18.5204, longitudeDeg: 73.8567, tzOffsetHours: 5.5 },
  { id: 'delhi', label: 'Delhi', latitudeDeg: 28.6139, longitudeDeg: 77.209, tzOffsetHours: 5.5 },
  { id: 'kolkata', label: 'Kolkata', latitudeDeg: 22.5726, longitudeDeg: 88.3639, tzOffsetHours: 5.5 },
  { id: 'kochi', label: 'Kochi', latitudeDeg: 9.9312, longitudeDeg: 76.2673, tzOffsetHours: 5.5 },
];

export const DEFAULT_SUN_CITY = SUN_CITIES[0];

export const FACING_OPTIONS: Array<{ deg: number; label: string }> = [
  { deg: 0, label: 'North' },
  { deg: 45, label: 'North-East' },
  { deg: 90, label: 'East' },
  { deg: 135, label: 'South-East' },
  { deg: 180, label: 'South' },
  { deg: 225, label: 'South-West' },
  { deg: 270, label: 'West' },
  { deg: 315, label: 'North-West' },
];

/** Time-of-day presets shown in the sun popover (minutes after midnight IST). */
export const SUN_TIME_PRESETS: Array<{ minutes: number; label: string }> = [
  { minutes: 10 * 60, label: '10 AM' },
  { minutes: 13 * 60, label: '1 PM' },
  { minutes: 16 * 60, label: '4 PM' },
];

export interface SolarPosition {
  /** Compass azimuth, degrees clockwise from north. */
  azimuthDeg: number;
  /** Altitude above horizon, degrees (negative = below horizon). */
  altitudeDeg: number;
  declinationDeg: number;
  equationOfTimeMin: number;
  /** Local clock minutes of solar noon. */
  solarNoonMinutes: number;
}

const DEG = Math.PI / 180;

export function normalize180(deg: number): number {
  let d = deg % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

export function todayISODateIST(now = new Date()): string {
  const ist = new Date(now.getTime() + (5.5 * 60 + now.getTimezoneOffset()) * 60000);
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, '0');
  const d = String(ist.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidISODate(v: unknown): v is string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
}

export function solarPosition(opts: {
  latitudeDeg: number;
  longitudeDeg: number;
  dateISO: string;
  timeMinutes: number;
  tzOffsetHours?: number;
}): SolarPosition {
  const tz = opts.tzOffsetHours ?? 5.5;
  const [y, mo, da] = opts.dateISO.split('-').map(Number);
  const start = Date.UTC(y, 0, 0);
  const dayOfYear = Math.floor((Date.UTC(y, (mo || 1) - 1, da || 1) - start) / 86400000);
  const hour = opts.timeMinutes / 60;

  // Fractional year (radians) and NOAA series for eq. of time + declination.
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (hour - 12) / 24);
  const eqtime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const timeOffsetMin = eqtime + 4 * opts.longitudeDeg - 60 * tz;
  const trueSolarTimeMin = opts.timeMinutes + timeOffsetMin;
  const hourAngleDeg = normalize180(trueSolarTimeMin / 4 - 180);

  const lat = opts.latitudeDeg * DEG;
  const ha = hourAngleDeg * DEG;
  const cosZenith = Math.max(
    -1,
    Math.min(1, Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha))
  );
  const altitudeDeg = 90 - Math.acos(cosZenith) / DEG;
  const azimuthDeg =
    (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) / DEG +
      180 +
      360) %
    360;

  return {
    azimuthDeg,
    altitudeDeg,
    declinationDeg: decl / DEG,
    equationOfTimeMin: eqtime,
    solarNoonMinutes: 720 - 4 * opts.longitudeDeg - eqtime + 60 * tz,
  };
}

export interface RealSunInput {
  latitudeDeg: number;
  longitudeDeg: number;
  dateISO: string;
  timeMinutes: number;
  facingDeg: number;
  tzOffsetHours?: number;
}

export interface RealSunShadow {
  azimuthDeg: number;
  altitudeDeg: number;
  /** Sun azimuth relative to facade facing, -180..180. */
  relativeAzimuthDeg: number;
  /** cos(relative): >0 sun in front of facade, <=0 sun behind it. */
  frontFactor: number;
  /** True when the facade gets no direct sun (behind facade / below horizon). */
  facadeInShade: boolean;
  /** 2D shadow offset per unit projection depth (SVG px per px of depth). */
  dxFactor: number;
  dyFactor: number;
  /** 3D unit vector toward the sun in building-local axes (x right, y up, z front). */
  sunVector: { x: number; y: number; z: number };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function realSunShadow(input: RealSunInput): RealSunShadow {
  const pos = solarPosition(input);
  const relativeAzimuthDeg = normalize180(pos.azimuthDeg - input.facingDeg);
  const rel = relativeAzimuthDeg * DEG;
  const alt = pos.altitudeDeg * DEG;
  const frontFactor = Math.cos(rel);
  const facadeInShade = pos.altitudeDeg <= 0 || frontFactor <= 0.03;

  let dxFactor: number;
  let dyFactor: number;
  if (facadeInShade) {
    // No direct cast on this facade: keep only a soft ambient offset so the
    // drawing stays readable, leaning away from the sun side.
    dxFactor = -Math.sign(Math.sin(rel) || 1) * 0.16;
    dyFactor = 0.22;
  } else {
    dxFactor = clamp(Math.tan(rel), -1.7, 1.7);
    dyFactor = clamp(Math.tan(alt) / Math.max(frontFactor, 0.18), 0.12, 2.4);
  }

  // Clamp altitude for the 3D light so a below-horizon sun never lights the
  // model from underneath; the readout still shows the true altitude.
  const lightAlt = clamp(pos.altitudeDeg, 3, 88) * DEG;
  const sunVector = {
    x: -Math.cos(lightAlt) * Math.sin(rel),
    y: Math.sin(lightAlt),
    z: Math.cos(lightAlt) * frontFactor,
  };

  return {
    azimuthDeg: pos.azimuthDeg,
    altitudeDeg: pos.altitudeDeg,
    relativeAzimuthDeg,
    frontFactor,
    facadeInShade,
    dxFactor,
    dyFactor,
    sunVector,
  };
}

export function compassLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}
