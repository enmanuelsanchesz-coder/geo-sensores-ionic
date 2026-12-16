/**
 * Utilidades geodésicas basadas en la fórmula de Haversine.
 *
 * La fórmula calcula la distancia del círculo máximo (great-circle) entre dos
 * puntos de una esfera a partir de sus latitudes y longitudes:
 *
 *   a = sin²(Δφ/2) + cos φ1 · cos φ2 · sin²(Δλ/2)
 *   c = 2 · atan2(√a, √(1−a))
 *   d = R · c
 *
 * donde φ es la latitud, λ la longitud (en radianes) y R el radio medio de la
 * Tierra (6 371 km).
 */

export const EARTH_RADIUS_M = 6_371_000;

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GeofenceResult {
  /** Distancia en metros entre el punto y el centro de la geocerca. */
  distance: number;
  /** true si el punto está dentro del radio (distancia <= radio). */
  inside: boolean;
  /** Metros que faltan para entrar (positivo) o margen hasta salir (negativo). */
  delta: number;
}

const toRad = (deg: number): number => (deg * Math.PI) / 180;

/** Distancia en metros entre dos coordenadas usando la fórmula de Haversine. */
export function haversineDistance(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_M * c;
}

/** Determina si `point` se encuentra dentro de un círculo de `radius` metros alrededor de `center`. */
export function checkGeofence(point: LatLng, center: LatLng, radius: number): GeofenceResult {
  const distance = haversineDistance(point, center);
  return { distance, inside: distance <= radius, delta: distance - radius };
}

/** Formatea metros como "850 m" o "1.24 km". */
export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return '—';
  return meters < 1000 ? `${meters.toFixed(0)} m` : `${(meters / 1000).toFixed(2)} km`;
}
