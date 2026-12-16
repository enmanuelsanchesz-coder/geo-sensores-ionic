import { DecimalPipe } from '@angular/common';
import { Component, computed, signal } from '@angular/core';
import type { PluginListenerHandle } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import type { AccelListenerEvent, RotationRate } from '@capacitor/motion';
import { Motion } from '@capacitor/motion';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  pause,
  phonePortraitOutline,
  play,
  pulseOutline,
  syncOutline,
  warningOutline,
  waterOutline,
} from 'ionicons/icons';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Umbral (m/s²) de aceleración lineal para considerar una sacudida. */
const SHAKE_THRESHOLD = 14;
const SHAKE_COOLDOWN_MS = 800;
/** Frecuencia máxima de refresco de la UI (los sensores emiten a ~60 Hz). */
const UI_INTERVAL_MS = 100;
const GRAVITY = 9.81;

@Component({
  selector: 'app-sensores',
  templateUrl: 'sensores.page.html',
  imports: [
    DecimalPipe,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonButton,
    IonIcon,
  ],
})
export class SensoresPage {
  readonly running = signal(false);
  readonly error = signal<string | null>(null);

  readonly accel = signal<Vec3>({ x: 0, y: 0, z: 0 });
  readonly gravity = signal<Vec3>({ x: 0, y: 0, z: 0 });
  readonly gyro = signal<RotationRate>({ alpha: 0, beta: 0, gamma: 0 });
  readonly orientation = signal({ alpha: 0, beta: 0, gamma: 0 });
  readonly sampleRate = signal(0);
  readonly shakes = signal(0);
  readonly shaking = signal(false);

  readonly magnitude = computed(() => {
    const a = this.accel();
    return Math.sqrt(a.x ** 2 + a.y ** 2 + a.z ** 2);
  });

  /** Posición de la burbuja del nivel (−1..1) calculada con la gravedad. */
  readonly bubble = computed(() => {
    const g = this.gravity();
    const clamp = (v: number) => Math.max(-1, Math.min(1, v / GRAVITY));
    return { x: -clamp(g.x), y: clamp(g.y) };
  });

  readonly tilt = computed(() => {
    const g = this.gravity();
    const pitch = (Math.atan2(g.y, Math.sqrt(g.x ** 2 + g.z ** 2)) * 180) / Math.PI;
    const roll = (Math.atan2(-g.x, g.z) * 180) / Math.PI;
    return { pitch, roll };
  });

  private handles: PluginListenerHandle[] = [];
  private lastUi = 0;
  private lastShake = 0;
  private samples = 0;
  private rateTimer: ReturnType<typeof setInterval> | null = null;
  private noDataTimer: ReturnType<typeof setTimeout> | null = null;
  private gotData = false;

  constructor() {
    addIcons({ play, pause, phonePortraitOutline, warningOutline, pulseOutline, syncOutline, waterOutline });
  }

  ionViewWillLeave(): void {
    void this.stop();
  }

  async toggle(): Promise<void> {
    if (this.running()) await this.stop();
    else await this.start();
  }

  async start(): Promise<void> {
    this.error.set(null);

    // iOS 13+ (Safari / WKWebView) exige pedir permiso con un gesto del usuario.
    if (!(await this.requestIosPermission())) {
      this.error.set('Permiso de sensores de movimiento denegado. Actívalo en Ajustes y vuelve a intentarlo.');
      return;
    }

    try {
      this.handles.push(await Motion.addListener('accel', (e) => this.onAccel(e)));
      this.handles.push(
        await Motion.addListener('orientation', (e) =>
          this.orientation.set({ alpha: e.alpha ?? 0, beta: e.beta ?? 0, gamma: e.gamma ?? 0 }),
        ),
      );
    } catch (err) {
      this.error.set(`No se pudo iniciar el sensor: ${(err as Error)?.message ?? err}`);
      await this.stop();
      return;
    }

    this.running.set(true);
    this.gotData = false;
    this.samples = 0;
    this.rateTimer = setInterval(() => {
      this.sampleRate.set(this.samples);
      this.samples = 0;
    }, 1000);
    this.noDataTimer = setTimeout(() => {
      if (!this.gotData) {
        this.error.set(
          'No se reciben datos del acelerómetro. Este dispositivo (p. ej. un PC de escritorio) no tiene el sensor o el navegador lo bloquea.',
        );
      }
    }, 3000);
  }

  async stop(): Promise<void> {
    for (const h of this.handles) await h.remove();
    this.handles = [];
    if (this.rateTimer) clearInterval(this.rateTimer);
    if (this.noDataTimer) clearTimeout(this.noDataTimer);
    this.rateTimer = this.noDataTimer = null;
    this.running.set(false);
  }

  resetShakes(): void {
    this.shakes.set(0);
  }

  /** Ancho de barra (0..100%) centrado para valores con signo. */
  bar(value: number | null | undefined, max: number): { left: string; width: string } {
    const v = Math.max(-max, Math.min(max, value ?? 0));
    const pct = (Math.abs(v) / max) * 50;
    return { left: v >= 0 ? '50%' : `${50 - pct}%`, width: `${pct}%` };
  }

  private onAccel(e: AccelListenerEvent): void {
    this.samples++;
    if (!this.gotData) {
      this.gotData = true;
      this.error.set(null);
    }

    const g = e.accelerationIncludingGravity ?? { x: 0, y: 0, z: 0 };
    // Algunos dispositivos no entregan aceleración lineal: la aproximamos.
    const lin =
      e.acceleration && e.acceleration.x != null
        ? e.acceleration
        : { x: g.x, y: g.y, z: g.z - Math.sign(g.z || 1) * GRAVITY };

    const linMag = Math.sqrt(lin.x ** 2 + lin.y ** 2 + lin.z ** 2);
    const now = Date.now();
    if (linMag > SHAKE_THRESHOLD && now - this.lastShake > SHAKE_COOLDOWN_MS) {
      this.lastShake = now;
      this.shakes.update((n) => n + 1);
      this.shaking.set(true);
      setTimeout(() => this.shaking.set(false), 400);
      Haptics.impact({ style: ImpactStyle.Medium }).catch(() => undefined);
    }

    if (now - this.lastUi < UI_INTERVAL_MS) return;
    this.lastUi = now;
    this.accel.set({ x: lin.x, y: lin.y, z: lin.z });
    this.gravity.set({ x: g.x, y: g.y, z: g.z });
    if (e.rotationRate) this.gyro.set(e.rotationRate);
  }

  private async requestIosPermission(): Promise<boolean> {
    type WithPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };
    const DME = (globalThis as { DeviceMotionEvent?: WithPermission }).DeviceMotionEvent;
    const DOE = (globalThis as { DeviceOrientationEvent?: WithPermission }).DeviceOrientationEvent;
    try {
      if (typeof DME?.requestPermission === 'function' && (await DME.requestPermission()) !== 'granted') return false;
      if (typeof DOE?.requestPermission === 'function') await DOE.requestPermission();
      return true;
    } catch {
      return false;
    }
  }
}
