import { checkGeofence, formatDistance, haversineDistance } from './haversine';

describe('haversine', () => {
  it('devuelve 0 para el mismo punto', () => {
    const p = { lat: 18.4861, lng: -69.9312 };
    expect(haversineDistance(p, p)).toBe(0);
  });

  it('1 grado de latitud equivale a ~111.195 km', () => {
    const d = haversineDistance({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
    expect(d).toBeCloseTo(111_194.93, 1);
  });

  it('París → Londres ≈ 343.5 km', () => {
    const d = haversineDistance({ lat: 48.8566, lng: 2.3522 }, { lat: 51.5074, lng: -0.1278 });
    expect(d / 1000).toBeGreaterThan(343);
    expect(d / 1000).toBeLessThan(344);
  });

  it('es simétrica', () => {
    const a = { lat: 18.4861, lng: -69.9312 };
    const b = { lat: 19.4517, lng: -70.697 };
    expect(haversineDistance(a, b)).toBeCloseTo(haversineDistance(b, a), 6);
  });

  it('detecta puntos dentro y fuera de la geocerca', () => {
    const center = { lat: 0, lng: 0 };
    // ~55.6 m al norte
    const near = { lat: 0.0005, lng: 0 };
    expect(checkGeofence(near, center, 100).inside).toBe(true);
    expect(checkGeofence(near, center, 50).inside).toBe(false);
  });

  it('formatea distancias', () => {
    expect(formatDistance(850)).toBe('850 m');
    expect(formatDistance(1240)).toBe('1.24 km');
  });
});
