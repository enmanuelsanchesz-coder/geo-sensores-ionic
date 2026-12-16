# Geo Sensores — Servicios de Localización y Sensores en Ionic

Aplicación móvil Ionic + Angular + Capacitor que usa el GPS real del dispositivo y sus sensores de movimiento.

| Pantalla | Qué demuestra |
| --- | --- |
| **Ubicación** | `Geolocation.getCurrentPosition()`: latitud, longitud, precisión (con calificación), altitud, velocidad y rumbo. Estado del permiso y botón para solicitarlo. |
| **Mapa** | Mapa Leaflet.js + teselas OpenStreetMap, marcador en la posición del usuario con círculo de precisión. Rastreo continuo con `Geolocation.watchPosition()` / `clearWatch()`, ruta dibujada, contador de lecturas y distancia recorrida. |
| **Geocerca** | Simulación de geofencing con la **fórmula de Haversine**: centro y radio configurables, estado DENTRO/FUERA de la posición real, registro de eventos de entrada/salida (con vibración y aviso) y prueba de cualquier punto tocando el mapa. |
| **Sensores** | `@capacitor/motion`: acelerómetro (x, y, z), giroscopio (`rotationRate` α, β, γ), detección de sacudidas y nivel de burbuja con la gravedad y el evento `orientation`. |

## Manejo de errores y permisos

`src/app/core/location.service.ts` comprueba el permiso con `checkPermissions()` y lo solicita con `requestPermissions()` (Android/iOS) antes de leer el GPS. `src/app/core/geo-errors.ts` traduce los códigos de error del plugin (`OS-PLUG-GLOC-00xx`) y de la API web a mensajes en español con una sugerencia:

| Caso | Detección |
| --- | --- |
| Permiso denegado | `OS-PLUG-GLOC-0003` / `0008`, web `code 1` |
| GPS desactivado | `OS-PLUG-GLOC-0007` / `0009` / `0016` / `0017` (o `checkPermissions()` lanza) |
| Sin señal GPS | `OS-PLUG-GLOC-0002`, web `code 2`, o *watchdog*: 30 s sin lecturas durante el rastreo |
| Tiempo agotado | `OS-PLUG-GLOC-0010`, web `code 3` |
| Sensor no disponible | No llega ningún evento `accel` en 3 s, o se niega el permiso de movimiento en iOS |

## Estructura

```
src/app/
├── core/
│   ├── haversine.ts            # Fórmula de Haversine + checkGeofence()
│   ├── haversine.spec.ts       # Pruebas unitarias de la fórmula
│   ├── location.service.ts     # Permisos, getCurrentPosition, watchPosition, ruta
│   ├── geo-errors.ts           # Traducción de errores
│   ├── geo-error-card.component.ts
│   └── leaflet-utils.ts        # Mapa OSM e iconos
├── ubicacion/  mapa/  geocerca/  sensores/   # Pantallas (tabs)
└── tabs/
```

## Ejecutar

```bash
npm install
npm start                 # navegador: http://localhost:4200
npm run test:unit         # pruebas unitarias (Haversine)
npx playwright test       # prueba e2e en Chrome móvil
```

### Android (dispositivo real)

```bash
npm run build
npx cap sync android
npx cap open android      # Run ▶ en Android Studio con el teléfono conectado (depuración USB)
```

Los permisos `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` y `VIBRATE` están declarados en `android/app/src/main/AndroidManifest.xml`.

### iOS (requiere macOS)

```bash
npm install @capacitor/ios && npx cap add ios
```

Añadir en `ios/App/App/Info.plist`:

```xml
<key>NSLocationWhenInUseUsageDescription</key>
<string>Se usa tu ubicación para mostrarla en el mapa y calcular la geocerca.</string>
<key>NSMotionUsageDescription</key>
<string>Se usan los sensores de movimiento para mostrar el acelerómetro y el giroscopio.</string>
```

## Tecnologías

Ionic 9 · Angular 22 (componentes standalone + signals) · Capacitor 9 · @capacitor/geolocation · @capacitor/motion · @capacitor/haptics · Leaflet 1.9 · OpenStreetMap
