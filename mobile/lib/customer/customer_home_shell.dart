import 'package:flutter/material.dart';
import '../core/ph_icons.dart';
import 'card_list_screen.dart';
import 'stores_screen.dart';
import 'settings_screen.dart';
import '../core/features.dart';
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
    if (proximityAlertsEnabled) _geoManager.startIfEligible();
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
