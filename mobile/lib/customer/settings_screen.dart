import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import '../core/ph_icons.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../geofence/geofence_repository.dart';
import '../core/app_colors.dart';
import '../core/theme.dart';
import '../shared/ui.dart';
import '../core/theme_controller.dart';
import '../shared/account_section.dart';
import '../data/mobile_api_client.dart';
import '../core/session_role.dart';
import '../shared/role_switch_button.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  List<BusinessGeoInfo> _businesses = [];
  Set<String> _disabled = {};
  bool _loading = true;

  // Preferencias guardadas en el servidor (customers.notify_*). Por defecto todo activo.
  bool _promotions = true;
  bool _reminders = true;
  bool _proximity = true;
  bool _prefsLoaded = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final prefs = await SharedPreferences.getInstance();
    final disabledList = prefs.getStringList('disabled_geofences') ?? [];
    final businesses = await GeofenceRepository().fetchEligibleBusinesses();
    Map<String, dynamic>? notif;
    try {
      final res = await MobileApiClient().get('/api/mobile/customer/notifications');
      if (res is Map<String, dynamic> && res['promotions'] is bool) notif = res;
    } catch (_) {
      // Sin conexión: se muestran los valores por defecto y no se bloquea la pantalla.
    }
    if (!mounted) return;
    setState(() {
      _businesses = businesses;
      _disabled = disabledList.toSet();
      if (notif != null) {
        _promotions = notif['promotions'] as bool;
        _reminders = notif['reminders'] as bool;
        _proximity = notif['proximity'] as bool;
        _prefsLoaded = true;
      }
      _loading = false;
    });
  }

  /// Guarda una preferencia de avisos. Si el servidor falla, vuelve al valor anterior.
  Future<void> _setPref(String key, bool value) async {
    final before = {'promotions': _promotions, 'reminders': _reminders, 'proximity': _proximity};
    void apply(Map<String, bool> v) {
      _promotions = v['promotions']!;
      _reminders = v['reminders']!;
      _proximity = v['proximity']!;
    }
    setState(() => apply({...before, key: value}));
    try {
      final res = await MobileApiClient().patch('/api/mobile/customer/notifications', {key: value});
      if (res['error'] != null) throw Exception(res['error']);
      _prefsLoaded = true;
      if (key == 'proximity' && value) await _enableProximityOnDevice();
    } catch (_) {
      if (!mounted) return;
      setState(() => apply(before));
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.')),
      );
    }
  }

  /// Encender "Cerca de un negocio" en Perfil equivale a aceptar el aviso de la pantalla de inicio
  /// (el texto del interruptor explica el uso). Pide la ubicación en dos pasos y las geocercas
  /// arrancan la próxima vez que se abra la app.
  Future<void> _enableProximityOnDevice() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('proximity_disclosure_v1', true);
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
      if (perm == LocationPermission.whileInUse && prefs.getBool('proximity_always_asked') != true) {
        await prefs.setBool('proximity_always_asked', true);
        await Geolocator.requestPermission();
      }
    } catch (_) {}
  }

  Widget _prefTile(String key, bool value, IconData icon, String title, String subtitle) {
    final colors = context.colors;
    return SwitchListTile(
      value: value,
      onChanged: (v) => _setPref(key, v),
      secondary: Icon(icon, color: colors.textPrimary),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
      subtitle: Text(subtitle),
      activeThumbColor: colors.brand,
    );
  }

  Future<void> _toggle(String businessId, bool enabled) async {
    final prefs = await SharedPreferences.getInstance();
    setState(() {
      if (enabled) {
        _disabled.remove(businessId);
      } else {
        _disabled.add(businessId);
      }
    });
    await prefs.setStringList('disabled_geofences', _disabled.toList());
  }

  Future<void> _logout() async {
    await signOutAndReset();
    if (mounted) Navigator.of(context).pushNamedAndRemoveUntil('/', (route) => false);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: _loading
            ? Center(child: CircularProgressIndicator(color: colors.brand))
            : ListView(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 120),
                children: [
                  Text('Perfil', style: displayStyle(size: 28, color: colors.textPrimary)),
                  const SizedBox(height: 20),
                  SectionHeader('Apariencia'),
                  const SizedBox(height: 12),
                  ListenableBuilder(
                    listenable: themeController,
                    builder: (context, _) => AppCard(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      child: SwitchListTile(
                        value: themeController.isDark,
                        onChanged: (v) => themeController.setDark(v),
                        secondary: Icon(themeController.isDark ? Ph.moon : Ph.sun, color: colors.textPrimary),
                        title: const Text('Tema oscuro', style: TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Text(themeController.isDark ? 'Oscuro activado' : 'Claro activado'),
                        activeThumbColor: colors.brand,
                      ),
                    ),
                  ),
                  const SizedBox(height: 28),
                  SectionHeader('Notificaciones'),
                  const SizedBox(height: 8),
                  Text(
                    'Tú decides qué avisos recibes. Puedes cambiarlo cuando quieras.',
                    style: TextStyle(color: colors.textMuted, fontSize: 13, height: 1.4),
                  ),
                  const SizedBox(height: 14),
                  AppCard(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                    child: Column(children: [
                      _prefTile('promotions', _promotions, Ph.megaphone, 'Promociones',
                          'Ofertas y novedades que envían los negocios'),
                      _prefTile('reminders', _reminders, Ph.gift, 'Sellos y premios',
                          'Cuando te falta poco, tu premio está listo o hace rato no vas'),
                      _prefTile('proximity', _proximity, Ph.navigationArrow, 'Cerca de un negocio',
                          'Cuando pasas cerca de un negocio donde tienes tarjeta, aunque la app esté cerrada. Usa tu ubicación y no la guardamos.'),
                    ]),
                  ),
                  if (!_prefsLoaded) ...[
                    const SizedBox(height: 8),
                    Text('No pudimos cargar tus preferencias. Se guardarán cuando cambies una.',
                        style: TextStyle(color: colors.textMuted, fontSize: 12)),
                  ],
                  if (_proximity && _businesses.isNotEmpty) ...[
                    const SizedBox(height: 20),
                    SectionHeader('Avisos de cercanía por negocio'),
                    const SizedBox(height: 12),
                    AppCard(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                      child: Column(children: [
                        for (final b in _businesses)
                          SwitchListTile(
                            value: !_disabled.contains(b.businessId),
                            onChanged: (v) => _toggle(b.businessId, v),
                            title: Text(b.businessName, style: const TextStyle(fontWeight: FontWeight.w700)),
                            subtitle: const Text('Avisar al entrar en radio de 300m'),
                            activeThumbColor: colors.brand,
                          ),
                      ]),
                    ),
                  ],
                  const SizedBox(height: 28),
                  SectionHeader('Cuenta'),
                  const SizedBox(height: 12),
                  const RoleSwitchButton(current: AppRole.customer),
                  OutlinedButton.icon(
                    onPressed: _logout,
                    icon: const Icon(Ph.signOut, size: 18),
                    label: const Text('Cerrar sesión'),
                  ),
                  const SizedBox(height: 16),
                  const AccountLegalSection(isOwner: false),
                ],
              ),
      ),
    );
  }
}
