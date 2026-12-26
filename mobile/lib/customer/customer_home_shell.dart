import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/ph_icons.dart';
import 'card_list_screen.dart';
import 'stores_screen.dart';
import 'settings_screen.dart';
import '../data/mobile_api_client.dart';
import '../geofence/geofence_manager.dart';
import '../shared/ui.dart';

class CustomerHomeShell extends StatefulWidget {
  const CustomerHomeShell({super.key});

  @override
  State<CustomerHomeShell> createState() => _CustomerHomeShellState();
}

class _CustomerHomeShellState extends State<CustomerHomeShell> {
  int _tab = 0;
  final _geoManager = GeofenceManager();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _geoManager.startIfEligible(confirm: _confirmProximity);
    });
  }

  static const _disclosureKey = 'proximity_disclosure_v1';

  /// Aviso destacado antes de pedir la ubicación "siempre" (política de Google Play y Apple 5.1.1).
  /// Se pregunta una sola vez; la respuesta se guarda en el teléfono.
  Future<bool> _confirmProximity() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getBool(_disclosureKey);
    if (saved == false) return false;
    if (saved == null) {
      if (!await _showDisclosure()) {
        await prefs.setBool(_disclosureKey, false);
        // Deja "Cerca de un negocio" apagado en Perfil, para que encenderlo ahí vuelva a activarlos.
        try {
          await MobileApiClient().patch('/api/mobile/customer/notifications', {'proximity': false});
        } catch (_) {}
        return false;
      }
      await prefs.setBool(_disclosureKey, true);
    }
    return _requestAlways();
  }

  /// Permiso en dos pasos: primero "mientras se usa" y después "siempre" (Android 11+ exige
  /// pedirlos por separado). Con solo "mientras se usa" los avisos funcionan con la app abierta.
  Future<bool> _requestAlways() async {
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
      final prefs = await SharedPreferences.getInstance();
      if (perm == LocationPermission.whileInUse && prefs.getBool('proximity_always_asked') != true) {
        await prefs.setBool('proximity_always_asked', true);
        perm = await Geolocator.requestPermission();
      }
      return perm == LocationPermission.always || perm == LocationPermission.whileInUse;
    } catch (_) {
      return false;
    }
  }

  Future<bool> _showDisclosure() async {
    if (!mounted) return false;
    final ok = await showDialog<bool>(
          context: context,
          barrierDismissible: false,
          builder: (ctx) => AlertDialog(
            title: const Text('Avisos cuando pasas cerca'),
            content: const Text(
              'FideliTap recopila tu ubicación para avisarte cuando pasas cerca de un negocio donde tienes '
              'tarjeta, incluso cuando la app está cerrada o no la estás usando.\n\n'
              'Tu ubicación se usa solo en el momento para saber si estás cerca; no la guardamos ni la '
              'compartimos con los negocios. Puedes apagar estos avisos cuando quieras en Perfil.',
            ),
            actions: [
              TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Ahora no')),
              FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Activar avisos')),
            ],
          ),
        ) ??
        false;
    return ok;
  }

  @override
  void dispose() {
    _geoManager.stop();
    super.dispose();
  }

  final _screens = const [CardListScreen(), StoresScreen(), SettingsScreen()];

  static const _items = [
    NavItem(icon: Ph.cardholder, activeIcon: PhBold.cardholder, label: 'Tarjetas'),
    NavItem(icon: Ph.mapPin, activeIcon: PhBold.mapPin, label: 'Tiendas'),
    NavItem(icon: Ph.user, activeIcon: PhBold.user, label: 'Perfil'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(index: _tab, children: _screens),
      bottomNavigationBar: FloatingNavBar(
        items: _items,
        index: _tab,
        onChanged: (i) => setState(() => _tab = i),
      ),
    );
  }
}
