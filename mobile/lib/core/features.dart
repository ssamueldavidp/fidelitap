/// Funciones que se pueden apagar sin borrar datos.
///
/// Premios multinivel: APAGADOS por ahora (24 dic 2026). Los niveles ya guardados no se borran;
/// solo no se muestran ni se pueden crear. Debe coincidir con MULTI_LEVEL_ENABLED en
/// src/lib/card-levels.ts.
const bool multiLevelRewardsEnabled = false;

/// Avisos de cercanía (geocercas con ubicación en segundo plano): APAGADOS en la versión 1.0
/// para pasar la revisión de App Store y Google Play sin el permiso de ubicación "siempre".
/// La ubicación "mientras se usa" (Tiendas cercanas) sigue. Al encenderlos hay que devolver
/// ACCESS_BACKGROUND_LOCATION (Android) y el modo de fondo `location` (iOS Info.plist).
const bool proximityAlertsEnabled = false;
