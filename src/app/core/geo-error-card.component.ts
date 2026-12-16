import { Component, input, output } from '@angular/core';
import { IonButton, IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  cloudOfflineOutline,
  constructOutline,
  lockClosedOutline,
  navigateCircleOutline,
  timeOutline,
  warningOutline,
} from 'ionicons/icons';

import type { GeoError } from './geo-errors';

/** Tarjeta reutilizable que muestra un error de geolocalización y permite reintentar. */
@Component({
  selector: 'app-geo-error-card',
  imports: [IonCard, IonCardHeader, IonCardTitle, IonCardContent, IonIcon, IonButton],
  template: `
    @if (error(); as e) {
      <ion-card color="danger" class="geo-error" role="alert">
        <ion-card-header>
          <ion-card-title>
            <ion-icon [name]="e.icon" aria-hidden="true"></ion-icon>
            {{ e.title }}
          </ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <p>{{ e.message }}</p>
          <p class="hint">{{ e.hint }}</p>
          @if (e.code) {
            <p class="code">Código: {{ e.code }}</p>
          }
          <ion-button fill="outline" color="light" size="small" (click)="retry.emit()">Reintentar</ion-button>
          <ion-button fill="clear" color="light" size="small" (click)="dismiss.emit()">Cerrar</ion-button>
        </ion-card-content>
      </ion-card>
    }
  `,
})
export class GeoErrorCardComponent {
  readonly error = input<GeoError | null>(null);
  readonly retry = output<void>();
  readonly dismiss = output<void>();

  constructor() {
    // Iconos del catálogo de errores (geo-errors.ts): se registran aquí para que
    // la tarjeta los muestre en cualquier pantalla, no solo en Ubicación.
    addIcons({
      lockClosedOutline,
      navigateCircleOutline,
      cloudOfflineOutline,
      timeOutline,
      alertCircleOutline,
      constructOutline,
      warningOutline,
    });
  }
}
