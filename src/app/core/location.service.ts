import { Injectable, computed, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import type { PermissionStatus, Position, PositionOptions } from '@capacitor/geolocation';
import { Geolocation } from '@capacitor/geolocation';

import type { GeoError } from './geo-errors';
import { buildGeoError, mapGeoError } from './geo-errors';
import type { LatLng } from './haversine';
import { haversineDistance } from './haversine';

export type PermissionLabel = 'granted' | 'denied' | 'prompt' | 'unknown';

export interface TrackPoint extends LatLng {
  accuracy: number;
  timestamp: number;
}

/** Si el rastreo no recibe una posición nueva en este tiempo, se avisa "sin señal". */
const NO_SIGNAL_AFTER_MS = 30_000;
/** Distancia mínima (m) para añadir un punto nuevo a la ruta. */
const MIN_TRACK_STEP_M = 3;
const MAX_TRACK_POINTS = 1000;

const HIGH_ACCURACY: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 20_000,
  maximumAge: 0,
};

/**
 * Servicio único de geolocalización. Envuelve @capacitor/geolocation y expone
 * el estado con signals para que todas las pantallas compartan la misma
 * posición y el mismo rastreo continuo.
 */
@Injectable({ providedIn: 'root' })
export class LocationService {
  readonly isNative = Capacitor.isNativePlatform();
  readonly platform = Capacitor.getPlatform();

  readonly position = signal<Position | null>(null);
  readonly error = signal<GeoError | null>(null);
  readonly permission = signal<PermissionLabel>('unknown');
  readonly loading = signal(false);
  readonly watching = signal(false);
  readonly updates = signal(0);
  readonly track = signal<TrackPoint[]>([]);
  readonly lastFixAt = signal<number | null>(null);

  readonly latLng = computed<LatLng | null>(() => {
    const p = this.position();
    return p ? { lat: p.coords.latitude, lng: p.coords.longitude } : null;
  });

  /** Distancia total recorrida (suma de tramos con Haversine). */
  readonly distanceTraveled = computed(() => {
    const t = this.track();
    let total = 0;
    for (let i = 1; i < t.length; i++) total += haversineDistance(t[i - 1], t[i]);
    return total;
  });

  private watchId: string | null = null;
  private signalTimer: ReturnType<typeof setInterval> | null = null;

  /**
   * Comprueba y, si hace falta, solicita el permiso de ubicación.
   * En Android/iOS lanza el diálogo del sistema; en web el navegador lo pide
   * automáticamente al llamar a getCurrentPosition/watchPosition.
   */
  async ensurePermission(): Promise<boolean> {
    if (!this.isNative && !('geolocation' in navigator)) {
      this.error.set(buildGeoError('not-supported'));
      return false;
    }

    let status: PermissionStatus;
    try {
      status = await Geolocation.checkPermissions();
    } catch (err) {
      if (this.isNative) {
        // En nativo checkPermissions lanza si el GPS está desactivado.
        this.error.set(mapGeoError(err));
        return false;
      }
      // Navegadores sin Permissions API: dejamos que el navegador pregunte.
      this.permission.set('unknown');
      return true;
    }

    if (this.isGranted(status)) {
      this.permission.set('granted');
      return true;
    }

    if (!this.isNative) {
      // En web no existe requestPermissions: el prompt aparece al pedir la posición.
      this.permission.set(status.location === 'denied' ? 'denied' : 'prompt');
      if (status.location === 'denied') {
        this.error.set(buildGeoError('permission-denied', 'WEB-PERM'));
        return false;
      }
      return true;
    }

    try {
      status = await Geolocation.requestPermissions({ permissions: ['location', 'coarseLocation'] });
    } catch (err) {
      this.error.set(mapGeoError(err));
      return false;
    }

    if (this.isGranted(status)) {
      this.permission.set('granted');
      return true;
    }
    this.permission.set('denied');
    this.error.set(buildGeoError('permission-denied', 'OS-PLUG-GLOC-0003'));
    return false;
  }

  /** Obtiene una única lectura de la posición actual. */
  async getCurrentPosition(): Promise<Position | null> {
    this.loading.set(true);
    this.error.set(null);
    try {
      if (!(await this.ensurePermission())) return null;
      const pos = await Geolocation.getCurrentPosition(HIGH_ACCURACY);
      this.permission.set('granted');
      this.applyPosition(pos, false);
      return pos;
    } catch (err) {
      this.handleError(err);
      return null;
    } finally {
      this.loading.set(false);
    }
  }

  /** Inicia el rastreo continuo con watchPosition(). */
  async startWatch(): Promise<boolean> {
    if (this.watchId) return true;
    this.error.set(null);
    if (!(await this.ensurePermission())) return false;

    try {
      this.watchId = await Geolocation.watchPosition(
        { ...HIGH_ACCURACY, minimumUpdateInterval: 1000, interval: 2000 },
        (pos, err) => {
          if (err) {
            this.handleError(err);
            return;
          }
          if (pos) {
            this.permission.set('granted');
            this.applyPosition(pos, true);
          }
        },
      );
    } catch (err) {
      this.handleError(err);
      return false;
    }

    this.watching.set(true);
    this.lastFixAt.set(Date.now());
    this.startSignalWatchdog();
    return true;
  }

  /** Detiene el rastreo y libera el GPS (clearWatch). */
  async stopWatch(): Promise<void> {
    const id = this.watchId;
    this.watchId = null;
    this.watching.set(false);
    this.stopSignalWatchdog();
    if (id) {
      try {
        await Geolocation.clearWatch({ id });
      } catch {
        /* el watch ya no existía */
      }
    }
  }

  clearTrack(): void {
    this.track.set([]);
    this.updates.set(0);
  }

  clearError(): void {
    this.error.set(null);
  }

  private applyPosition(pos: Position, fromWatch: boolean): void {
    this.position.set(pos);
    this.lastFixAt.set(Date.now());
    // Si había un aviso de "sin señal" y llega una posición, se limpia.
    const current = this.error();
    if (current && (current.kind === 'no-signal' || current.kind === 'timeout')) this.error.set(null);

    if (!fromWatch) return;
    this.updates.update((n) => n + 1);

    const point: TrackPoint = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      accuracy: pos.coords.accuracy,
      timestamp: pos.timestamp,
    };
    this.track.update((t) => {
      const last = t[t.length - 1];
      if (last && haversineDistance(last, point) < MIN_TRACK_STEP_M) return t;
      const next = [...t, point];
      return next.length > MAX_TRACK_POINTS ? next.slice(-MAX_TRACK_POINTS) : next;
    });
  }

  private handleError(err: unknown): void {
    const mapped = mapGeoError(err);
    this.error.set(mapped);
    if (mapped.kind === 'permission-denied') this.permission.set('denied');
    // Permisos o GPS apagados: no tiene sentido seguir rastreando.
    if (this.watching() && (mapped.kind === 'permission-denied' || mapped.kind === 'gps-disabled')) {
      void this.stopWatch();
    }
  }

  private isGranted(s: PermissionStatus): boolean {
    return s.location === 'granted' || s.coarseLocation === 'granted';
  }

  /** Vigila que lleguen lecturas; si no, informa "sin señal GPS". */
  private startSignalWatchdog(): void {
    this.stopSignalWatchdog();
    this.signalTimer = setInterval(() => {
      const last = this.lastFixAt();
      if (this.watching() && last && Date.now() - last > NO_SIGNAL_AFTER_MS && !this.error()) {
        this.error.set(buildGeoError('no-signal', 'WATCHDOG'));
      }
    }, 5000);
  }

  private stopSignalWatchdog(): void {
    if (this.signalTimer) clearInterval(this.signalTimer);
    this.signalTimer = null;
  }
}
