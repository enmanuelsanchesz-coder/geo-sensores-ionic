import { DecimalPipe } from '@angular/common';
import type { ElementRef } from '@angular/core';
import { Component, effect, inject, signal, viewChild } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { locate, pause, play, trashOutline } from 'ionicons/icons';
import * as L from 'leaflet';

import { GeoErrorCardComponent } from '../core/geo-error-card.component';
import { formatDistance } from '../core/haversine';
import { createOsmMap, userIcon } from '../core/leaflet-utils';
import { LocationService } from '../core/location.service';

@Component({
  selector: 'app-mapa',
  templateUrl: 'mapa.page.html',
  imports: [
    DecimalPipe,
    GeoErrorCardComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonContent,
    IonFab,
    IonFabButton,
    IonIcon,
  ],
})
export class MapaPage {
  readonly loc = inject(LocationService);
  readonly follow = signal(true);
  readonly formatDistance = formatDistance;

  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('map');
  private map?: L.Map;
  private marker?: L.Marker;
  private accuracyCircle?: L.Circle;
  private route?: L.Polyline;
  /** Trazo blanco más ancho bajo la ruta, para que resalte sobre el mapa. */
  private routeHalo?: L.Polyline;

  constructor() {
    addIcons({ play, pause, locate, trashOutline });
    // Redibuja cuando cambia la posición o la ruta.
    effect(() => this.renderPosition());
    effect(() => this.renderRoute());
  }

  async ionViewDidEnter(): Promise<void> {
    if (!this.map) {
      // Sin botones +/− (taparían el panel); se usa el gesto de pellizco.
      this.map = createOsmMap(this.mapEl().nativeElement, 16, false);
      this.routeHalo = L.polyline([], { color: '#ffffff', weight: 10, opacity: 0.9, lineCap: 'round' }).addTo(this.map);
      this.route = L.polyline([], {
        color: '#c026d3',
        weight: 6,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(this.map);
      // Si el usuario arrastra el mapa, deja de seguir la posición.
      this.map.on('dragstart', () => this.follow.set(false));
      this.renderPosition();
      this.renderRoute();
    }
    // Ionic monta la página antes de conocer su tamaño final.
    setTimeout(() => this.map?.invalidateSize(), 50);

    if (!this.loc.position()) await this.loc.getCurrentPosition();
  }

  async toggleTracking(): Promise<void> {
    if (this.loc.watching()) {
      await this.loc.stopWatch();
    } else {
      this.follow.set(true);
      await this.loc.startWatch();
    }
  }

  recenter(): void {
    this.follow.set(true);
    const p = this.loc.latLng();
    if (p) this.map?.setView([p.lat, p.lng], Math.max(this.map.getZoom(), 17));
    else void this.loc.getCurrentPosition();
  }

  clearRoute(): void {
    this.loc.clearTrack();
  }

  retry(): void {
    if (this.loc.watching()) void this.loc.stopWatch().then(() => this.loc.startWatch());
    else void this.loc.getCurrentPosition();
  }

  private renderPosition(): void {
    const pos = this.loc.position();
    if (!this.map || !pos) return;
    const ll: L.LatLngTuple = [pos.coords.latitude, pos.coords.longitude];

    if (!this.marker) {
      this.marker = L.marker(ll, { icon: userIcon, zIndexOffset: 1000 }).addTo(this.map);
      this.marker.bindPopup('Estás aquí');
      this.accuracyCircle = L.circle(ll, {
        radius: pos.coords.accuracy,
        color: '#0ea5e9',
        weight: 2,
        fillColor: '#0ea5e9',
        fillOpacity: 0.15,
      }).addTo(this.map);
      this.map.setView(ll, 17);
    } else {
      this.marker.setLatLng(ll);
      this.accuracyCircle?.setLatLng(ll).setRadius(pos.coords.accuracy);
      if (this.follow()) this.map.panTo(ll);
    }
    this.marker.setPopupContent(
      `<b>Estás aquí</b><br>${ll[0].toFixed(6)}, ${ll[1].toFixed(6)}<br>± ${pos.coords.accuracy.toFixed(0)} m`,
    );
  }

  private renderRoute(): void {
    const track = this.loc.track();
    const latLngs = track.map((p) => [p.lat, p.lng] as L.LatLngTuple);
    this.routeHalo?.setLatLngs(latLngs);
    this.route?.setLatLngs(latLngs);
  }
}
