import 'package:flutter/material.dart';
import '../core/ph_icons.dart';
import '../core/session_role.dart';
import '../push/push_service.dart';

class RoleGateScreen extends StatefulWidget {
  const RoleGateScreen({super.key});

  @override
  State<RoleGateScreen> createState() => _RoleGateScreenState();
}

class _RoleGateScreenState extends State<RoleGateScreen> {
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _resolve();
  }

  Future<void> _resolve() async {
    if (_failed) setState(() => _failed = false);
    final AppRole role;
    try {
      role = await resolveRole();
    } catch (_) {
      // Sin conexión o servidor caído: antes la app se quedaba cargando para siempre.
      if (mounted) setState(() => _failed = true);
      return;
    }
    if (!mounted) return;
    if (role == AppRole.owner) {
      await initPush();
      if (mounted) Navigator.of(context).pushReplacementNamed('/owner');
    } else if (role == AppRole.customer) {
      await initPush();
      if (mounted) Navigator.of(context).pushReplacementNamed('/customer/cards');
    } else {
      if (mounted) Navigator.of(context).pushReplacementNamed('/auth/choose');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Ph.tag, size: 80, color: Color(0xFF087A47)),
              const SizedBox(height: 24),
              if (!_failed)
                const CircularProgressIndicator(color: Color(0xFF087A47))
              else ...[
                const Text('No pudimos conectarnos. Revisa tu internet.', textAlign: TextAlign.center),
                const SizedBox(height: 16),
                FilledButton(onPressed: _resolve, child: const Text('Reintentar')),
                TextButton(
                  onPressed: () async {
                    await signOutAndReset();
                    if (context.mounted) Navigator.of(context).pushReplacementNamed('/auth/choose');
                  },
                  child: const Text('Cerrar sesión'),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
