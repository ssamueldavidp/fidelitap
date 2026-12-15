import 'package:flutter/material.dart';
import '../core/ph_icons.dart';
import '../shared/ui.dart';
import 'dashboard_screen.dart';
import 'scanner_screen.dart';
import 'cards_screen.dart';
import 'customers_screen.dart';
import 'owner_settings_screen.dart';

class OwnerHomeShell extends StatefulWidget {
  const OwnerHomeShell({super.key});

  @override
  State<OwnerHomeShell> createState() => _OwnerHomeShellState();
}

class _OwnerHomeShellState extends State<OwnerHomeShell> {
  int _tab = 0;

  late final _screens = [
    DashboardScreen(onOpenTab: (i) => setState(() => _tab = i)),
    const CardsScreen(),
    const SizedBox.shrink(), // el escáner se crea solo al abrir su pestaña (evita pedir la cámara al iniciar)
    const CustomersScreen(),
    const OwnerSettingsScreen(),
  ];

  static const _items = [
    NavItem(icon: Ph.house, activeIcon: PhBold.house, label: 'Inicio'),
    NavItem(icon: Ph.cardholder, activeIcon: PhBold.cardholder, label: 'Tarjetas'),
    NavItem(icon: Ph.scan, activeIcon: PhBold.scan, label: 'Escanear'),
    NavItem(icon: Ph.users, activeIcon: PhBold.users, label: 'Clientes'),
    NavItem(icon: Ph.gear, activeIcon: PhBold.gear, label: 'Ajustes'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: IndexedStack(
        index: _tab,
        children: [
          for (var i = 0; i < _screens.length; i++) i == 2 ? (_tab == 2 ? const ScannerScreen() : const SizedBox.shrink()) : _screens[i],
        ],
      ),
      bottomNavigationBar: FloatingNavBar(
        items: _items,
        index: _tab,
        centerIndex: 2,
        onChanged: (i) => setState(() => _tab = i),
      ),
    );
  }
}
