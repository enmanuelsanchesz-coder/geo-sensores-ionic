import { DatePipe, DecimalPipe } from '@angular/common';
import type { ElementRef } from '@angular/core';
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Haptics, NotificationType } from '@capacitor/haptics';
import {
  IonBadge,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonRange,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  enterOutline,
  exitOutline,
  locate,
  pause,
  play,
  radioButtonOnOutline,
  shieldCheckmark,
  warning,
} from 'ionicons/icons';
import * as L from 'leaflet';

import { GeoErrorCardComponent } from '../core/geo-error-card.component';
import type { LatLng } from '../core/haversine';
import { checkGeofence, formatDistance } from '../core/haversine';
import { createOsmMap, pinIcon, userIcon } from '../core/leaflet-utils';
import { LocationService } from '../core/location.service';

type TapMode = 'center' | 'test';

interface FenceEvent {
  type: 'enter' | 'exit';
  time: number;
  distance: number;
}

@Component({
  selector: 'app-geocerca',
  templateUrl: 'geocerca.page.html',
  imports: [
    DatePipe,
    DecimalPipe,
    GeoErrorCardComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonButton,
    IonIcon,
    IonRange,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonList,
    IonListHeader,
    IonItem,
    IonNote,
    IonBadge,
  ],
})
export class GeocercaPage {
  readonly loc = inject(LocationService);
  private readonly toast = inject(ToastController);
  readonly formatDistance = formatDistance;

  readonly center = signal<LatLng | null>(null);
  readonly radius = signal(100);
  readonly tapMode = signal<TapMode>('center');
  readonly testPoint = signal<LatLng | null>(null);
  readonly events = signal<FenceEvent[]>([]);

  /** Resultado para la posición REAL del dispositivo. */
  readonly userResult = computed(() => {
    const c = this.center();
    const p = this.loc.latLng();
    return c && p ? checkGeofence(p, c, this.radius()) : null;
  });

  /** Resultado para un punto arbitrario tocado en el mapa. */
  readonly testResult = computed(() => {
    const c = this.center();
    const t = this.testPoint();
    return c && t ? checkGeofence(t, c, this.radius()) : null;
  });

  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('map');
  private map?: L.Map;
  private fenceCircle?: L.Circle;
  private centerMarker?: L.Marker;
  private userMarker?: L.Marker;
  private testMarker?: L.Marker;
  private link?: L.Polyline;
  private lastInside: boolean | null = null;

  constructor() {
    addIcons({ locate, play, pause, enterOutline, exitOutline, radioButtonOnOutline, shieldCheckmark, warning });

    effect(() => this.render());

    // Detecta transiciones entrar/salir de la geocerca.
    effect(() => {
      const r = this.userResult();
      if (!r) return;
      untracked(() => this.onFenceState(r.inside, r.distance));
    });
  }

  async ionViewDidEnter(): Promise<void> {
    if (!this.map) {
      this.map = createOsmMap(this.mapEl().nativeElement, 16);
      this.map.on('click', (e: L.LeafletMouseEvent) => this.onMapTap(e.latlng));
      this.render();
    }
    setTimeout(() => this.map?.invalidateSize(), 50);

    if (!this.loc.position()) await this.loc.getCurrentPosition();
    if (!this.center()) this.useMyLocationAsCenter();
  }

  useMyLocationAsCenter(): void {
    const p = this.loc.latLng();
    if (!p) {
      void this.loc.getCurrentPosition().then(() => {
        const q = this.loc.latLng();
        if (q) this.setCenter(q);
      });
      return;
    }
    this.setCenter(p);
  }

  async toggleTracking(): Promise<void> {
    if (this.loc.watching()) await this.loc.stopWatch();
    else await this.loc.startWatch();
  }

  onRadius(value: number | { lower: number; upper: number }): void {
    if (typeof value === 'number') this.radius.set(value);
  }

  onMode(value: unknown): void {
    if (value === 'center' || value === 'test') this.tapMode.set(value);
  }

  clearEvents(): void {
    this.events.set([]);
  }

  retry(): void {
    void this.loc.getCurrentPosition();
  }

  private setCenter(p: LatLng): void {
    this.center.set(p);
    this.lastInside = null; // reinicia la detección de transiciones
    this.map?.setView([p.lat, p.lng], this.map.getZoom());
  }

  private onMapTap(ll: L.LatLng): void {
    const p = { lat: ll.lat, lng: ll.lng };
    if (this.tapMode() === 'center') this.setCenter(p);
    else this.testPoint.set(p);
  }

  private async onFenceState(inside: boolean, distance: number): Promise<void> {
    const prev = this.lastInside;
    this.lastInside = inside;
    if (prev === null || prev === inside) return;

    const type: FenceEvent['type'] = inside ? 'enter' : 'exit';
    this.events.update((ev) => [{ type, time: Date.now(), distance }, ...ev].slice(0, 30));

    try {
      await Haptics.notification({ type: inside ? NotificationType.Success : NotificationType.Warning });
    } catch {
      /* sin vibración en web */
    }
    const t = await this.toast.create({
      message: inside ? '✅ Has ENTRADO en la geocerca' : '⚠️ Has SALIDO de la geocerca',
      color: inside ? 'success' : 'warning',
      duration: 2500,
      position: 'top',
    });
    await t.present();
  }

  private render(): void {
    const center = this.center();
    const radius = this.radius();
    const user = this.loc.latLng();
    const accuracy = this.loc.position()?.coords.accuracy;
    const test = this.testPoint();
    const userInside = this.userResult()?.inside;
    const testInside = this.testResult()?.inside;
    const map = this.map;
    if (!map) return;

    const fenceColor = userInside === undefined ? '#3880ff' : userInside ? '#2dd36f' : '#eb445a';

    if (center) {
      const c: L.LatLngTuple = [center.lat, center.lng];
      if (!this.fenceCircle) {
        this.fenceCircle = L.circle(c, { radius, weight: 2, fillOpacity: 0.15 }).addTo(map);
        this.centerMarker = L.marker(c, { icon: pinIcon('#ec4899') })
          .addTo(map)
          .bindTooltip('Centro de la geocerca');
      }
      this.fenceCircle.setLatLng(c).setRadius(radius).setStyle({ color: fenceColor, fillColor: fenceColor });
      this.centerMarker?.setLatLng(c);
    }

    if (user) {
      const u: L.LatLngTuple = [user.lat, user.lng];
      if (!this.userMarker) this.userMarker = L.marker(u, { icon: userIcon, zIndexOffset: 1000 }).addTo(map);
      this.userMarker.setLatLng(u).bindTooltip(`Tú (± ${accuracy?.toFixed(0) ?? '?'} m)`);
      if (center) {
        const pts: L.LatLngTuple[] = [u, [center.lat, center.lng]];
        if (!this.link) this.link = L.polyline(pts, { dashArray: '6 6', weight: 2, color: '#f97316' }).addTo(map);
        else this.link.setLatLngs(pts);
      }
    }

    if (test) {
      const t: L.LatLngTuple = [test.lat, test.lng];
      const color = testInside ? '#2dd36f' : '#eb445a';
      if (this.testMarker) this.testMarker.remove();
      this.testMarker = L.marker(t, { icon: pinIcon(color) })
        .addTo(map)
        .bindTooltip(testInside ? 'Punto DENTRO' : 'Punto FUERA', {
          permanent: true,
          direction: 'top',
          offset: [0, -24],
        });
    }
  }
}
