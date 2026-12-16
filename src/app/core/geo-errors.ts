/**
 * Traduce los errores de @capacitor/geolocation (Android/iOS) y de la API web
 * (GeolocationPositionError) a mensajes claros en español.
 *
 * Códigos nativos: https://capacitorjs.com/docs/apis/geolocation#errors
 * Códigos web: 1 = PERMISSION_DENIED, 2 = POSITION_UNAVAILABLE, 3 = TIMEOUT
 */

export type GeoErrorKind =
  'permission-denied' | 'gps-disabled' | 'no-signal' | 'timeout' | 'not-supported' | 'config' | 'unknown';

export interface GeoError {
  kind: GeoErrorKind;
  title: string;
  message: string;
  /** Sugerencia de cómo resolverlo. */
  hint: string;
  /** Código original (para depurar y para las capturas del informe). */
  code?: string;
  icon: string;
}

const CATALOG: Record<GeoErrorKind, Omit<GeoError, 'kind' | 'code'>> = {
  'permission-denied': {
    title: 'Permiso de ubicación denegado',
    message: 'La aplicación no tiene autorización para acceder a la ubicación del dispositivo.',
    hint: 'Ve a Ajustes → Aplicaciones → Geo Sensores → Permisos y activa "Ubicación". En el navegador, pulsa el candado de la barra de direcciones.',
    icon: 'lock-closed-outline',
  },
  'gps-disabled': {
    title: 'GPS desactivado',
    message: 'Los servicios de ubicación del dispositivo están apagados.',
    hint: 'Activa la ubicación desde el panel de ajustes rápidos y vuelve a intentarlo.',
    icon: 'navigate-circle-outline',
  },
  'no-signal': {
    title: 'Sin señal GPS',
    message: 'No fue posible determinar la posición. Puede que no haya señal de satélites ni de red.',
    hint: 'Sal a un espacio abierto o acércate a una ventana y vuelve a intentarlo.',
    icon: 'cloud-offline-outline',
  },
  timeout: {
    title: 'Tiempo de espera agotado',
    message: 'El GPS tardó demasiado en responder (señal débil).',
    hint: 'Espera unos segundos con cielo despejado y vuelve a intentarlo.',
    icon: 'time-outline',
  },
  'not-supported': {
    title: 'Geolocalización no disponible',
    message: 'Este dispositivo o navegador no soporta la geolocalización.',
    hint: 'Usa la app en un teléfono Android/iOS o en un navegador moderno con HTTPS.',
    icon: 'alert-circle-outline',
  },
  config: {
    title: 'Configuración incompleta',
    message: 'Faltan los permisos de ubicación en el manifiesto de la aplicación.',
    hint: 'Revisa AndroidManifest.xml / Info.plist.',
    icon: 'construct-outline',
  },
  unknown: {
    title: 'Error de ubicación',
    message: 'Ocurrió un error inesperado al obtener la ubicación.',
    hint: 'Vuelve a intentarlo.',
    icon: 'warning-outline',
  },
};

export function buildGeoError(kind: GeoErrorKind, code?: string, detail?: string): GeoError {
  const base = CATALOG[kind];
  return {
    kind,
    code,
    ...base,
    message: detail && kind === 'unknown' ? `${base.message} (${detail})` : base.message,
  };
}

const NATIVE_CODES: Record<string, GeoErrorKind> = {
  'OS-PLUG-GLOC-0002': 'no-signal',
  'OS-PLUG-GLOC-0003': 'permission-denied',
  'OS-PLUG-GLOC-0007': 'gps-disabled',
  'OS-PLUG-GLOC-0008': 'permission-denied',
  'OS-PLUG-GLOC-0009': 'gps-disabled',
  'OS-PLUG-GLOC-0010': 'timeout',
  'OS-PLUG-GLOC-0016': 'gps-disabled',
  'OS-PLUG-GLOC-0017': 'gps-disabled',
  'OS-PLUG-GLOC-0018': 'config',
};

export function mapGeoError(err: unknown): GeoError {
  const e = (err ?? {}) as { code?: unknown; message?: unknown };
  const message = typeof e.message === 'string' ? e.message : String(err ?? '');

  // Errores nativos de Capacitor (code: string)
  if (typeof e.code === 'string' && NATIVE_CODES[e.code]) {
    return buildGeoError(NATIVE_CODES[e.code], e.code);
  }

  // Errores de la API web (code: number)
  if (typeof e.code === 'number') {
    switch (e.code) {
      case 1:
        return buildGeoError('permission-denied', 'WEB-1');
      case 2:
        return buildGeoError('no-signal', 'WEB-2');
      case 3:
        return buildGeoError('timeout', 'WEB-3');
    }
  }

  // Respaldo por texto del mensaje
  const m = message.toLowerCase();
  if (m.includes('denied') || m.includes('permission')) return buildGeoError('permission-denied', String(e.code ?? ''));
  if (m.includes('not enabled') || m.includes('disabled') || m.includes('turned off'))
    return buildGeoError('gps-disabled', String(e.code ?? ''));
  if (m.includes('timeout') || m.includes('in time')) return buildGeoError('timeout', String(e.code ?? ''));
  if (m.includes('not supported') || m.includes('not implemented')) return buildGeoError('not-supported');

  return buildGeoError('unknown', typeof e.code === 'string' ? e.code : undefined, message);
}
