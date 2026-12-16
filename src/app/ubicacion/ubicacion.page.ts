import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alert,
  compassOutline,
  locateOutline,
  location,
  navigate,
  shieldCheckmarkOutline,
  speedometerOutline,
  trendingUpOutline,
} from 'ionicons/icons';

import { GeoErrorCardComponent } from '../core/geo-error-card.component';
import { LocationService } from '../core/location.service';

@Component({
  selector: 'app-ubicacion',
  templateUrl: 'ubicacion.page.html',
  imports: [
    DatePipe,
    DecimalPipe,
    GeoErrorCardComponent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonList,
    IonItem,
    IonLabel,
    IonNote,
    IonButton,
    IonIcon,
    IonSpinner,
    IonBadge,
  ],
})
export class UbicacionPage {
  readonly loc = inject(LocationService);

  constructor() {
    // Los iconos de las tarjetas de error se registran en GeoErrorCardComponent.
    addIcons({
      locateOutline,
      shieldCheckmarkOutline,
      location,
      navigate,
      alert,
      trendingUpOutline,
      speedometerOutline,
      compassOutline,
    });
  }

  /** Estado visual del radar: buscando, encontrado, error o en espera. */
  radarState(): 'scan' | 'found' | 'error' | 'idle' {
    if (this.loc.loading()) return 'scan';
    if (this.loc.error()) return 'error';
    return this.loc.position() ? 'found' : 'idle';
  }

  /** Texto bajo el radar según el estado de la lectura. */
  radarCaption(): string {
    if (this.loc.loading()) return 'Buscando satélites…';
    if (this.loc.error()) return 'No pudimos leer el GPS';
    const p = this.loc.position();
    if (p) return `¡Te encontramos! Precisión de ± ${Math.round(p.coords.accuracy)} m`;
    return 'Pulsa el botón para leer el GPS del dispositivo';
  }

  ionViewWillEnter(): void {
    // Muestra el estado del permiso al entrar, sin forzar el diálogo.
    void this.refreshPermission();
  }

  async locate(): Promise<void> {
    await this.loc.getCurrentPosition();
  }

  async requestPermission(): Promise<void> {
    this.loc.clearError();
    await this.loc.ensurePermission();
  }

  /** Calidad cualitativa de la precisión reportada por el GPS. */
  accuracyLabel(acc: number): { text: string; color: string } {
    if (acc <= 10) return { text: 'Excelente', color: 'success' };
    if (acc <= 30) return { text: 'Buena', color: 'primary' };
    if (acc <= 100) return { text: 'Moderada', color: 'warning' };
    return { text: 'Baja', color: 'danger' };
  }

  /**
   * Formatea un dato opcional del GPS (altitud, velocidad, rumbo). Android e iOS
   * los envían como null/undefined (o NaN) cuando el receptor no los conoce,
   * por ejemplo el rumbo con el teléfono quieto.
   */
  optional(value: number | null | undefined, digits: number, unit: string, factor = 1): string {
    if (typeof value !== 'number' || !Number.isFinite(value)) return 'No disponible';
    return (value * factor).toFixed(digits) + unit;
  }

  permissionColor(p: string): string {
    return p === 'granted' ? 'success' : p === 'denied' ? 'danger' : 'medium';
  }

  permissionText(p: string): string {
    return (
      { granted: 'Concedido', denied: 'Denegado', prompt: 'Pendiente', unknown: 'Sin comprobar' } as Record<
        string,
        string
      >
    )[p];
  }

  private async refreshPermission(): Promise<void> {
    try {
      const s = await Geolocation.checkPermissions();
      const granted = s.location === 'granted' || s.coarseLocation === 'granted';
      this.loc.permission.set(granted ? 'granted' : s.location === 'denied' ? 'denied' : 'prompt');
    } catch {
      /* GPS apagado o Permissions API no disponible: se informará al localizar */
    }
  }
}
