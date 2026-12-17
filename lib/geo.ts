export interface LatLng {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_KM = 6371;

const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in kilometers between two coordinates. */
export function haversineKm(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Linear interpolation between two coordinates (adequate for short hops). */
export function interpolate(a: LatLng, b: LatLng, fraction: number): LatLng {
  const f = Math.max(0, Math.min(1, fraction));
  return {
    lat: a.lat + (b.lat - a.lat) * f,
    lng: a.lng + (b.lng - a.lng) * f,
  };
}

/** Move from `from` toward `to` by `stepKm`. Never overshoots. */
export function moveToward(from: LatLng, to: LatLng, stepKm: number): LatLng {
  const remaining = haversineKm(from, to);
  if (remaining <= stepKm || remaining < 0.001) return { ...to };
  return interpolate(from, to, stepKm / remaining);
}

export const DEFAULT_SPEED_KMH = 35;

export interface EtaEstimate {
  distanceKm: number;
  etaMinutes: number;
  /** Estimated arrival time as a Date. */
  etaAt: Date;
  /** Straight-line distance is used, so this is always an estimate. */
  estimated: true;
}

/**
 * Estimate remaining distance and arrival time from the current location
 * to the destination. Uses great-circle distance and an assumed speed.
 */
export function computeEta(
  current: LatLng,
  destination: LatLng,
  now: Date = new Date(),
  speedKmh: number = DEFAULT_SPEED_KMH
): EtaEstimate {
  const distanceKm = haversineKm(current, destination);
  const safeSpeed = speedKmh > 0 ? speedKmh : DEFAULT_SPEED_KMH;
  const etaMinutes = (distanceKm / safeSpeed) * 60;
  const etaAt = new Date(now.getTime() + etaMinutes * 60_000);
  return { distanceKm, etaMinutes, etaAt, estimated: true };
}

export function isValidCoords(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function formatKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

export function timeAgo(value: string | null | undefined, now: Date = new Date()): string {
  if (!value) return "never";
  const diffMs = now.getTime() - new Date(value).getTime();
  if (Number.isNaN(diffMs)) return "never";
  const s = Math.max(0, Math.round(diffMs / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
}
