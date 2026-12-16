import * as L from 'leaflet';

/** Centro inicial mientras no hay posición (Santo Domingo, R.D.). */
export const DEFAULT_CENTER: L.LatLngExpression = [18.4861, -69.9312];

/** Crea un mapa Leaflet con teselas de OpenStreetMap. */
export function createOsmMap(el: HTMLElement, zoom = 16, zoomControl = true): L.Map {
  const map = L.map(el, { zoomControl, attributionControl: true }).setView(DEFAULT_CENTER, zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  return map;
}

/**
 * Marcador del usuario como divIcon (evita el problema de las imágenes por
 * defecto de Leaflet con los empaquetadores).
 */
export const userIcon = L.divIcon({
  className: 'user-marker',
  html: '<span class="user-marker__pulse"></span><span class="user-marker__dot"></span>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

export function pinIcon(color: string): L.DivIcon {
  return L.divIcon({
    className: 'pin-marker',
    html: `<span style="background:${color}"></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
  });
}
