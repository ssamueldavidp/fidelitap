import 'package:flutter/material.dart';
import '../core/ph_icons.dart';
import '../core/session_role.dart';

/// Si el mismo correo es dueño de un negocio y también cliente, permite pasar de un modo al
/// otro sin cerrar sesión. Si la cuenta tiene un solo rol, no muestra nada.
class RoleSwitchButton extends StatefulWidget {
  const RoleSwitchButton({super.key, required this.current});

  final AppRole current;

  @override
  State<RoleSwitchButton> createState() => _RoleSwitchButtonState();
}

class _RoleSwitchButtonState extends State<RoleSwitchButton> {
  bool _show = false;

  @override
  void initState() {
    super.initState();
    resolveRoles().then((r) {
      if (mounted && r.isBoth) setState(() => _show = true);
    }).catchError((_) {});
  }

  Future<void> _switch() async {
    final target = widget.current == AppRole.owner ? AppRole.customer : AppRole.owner;
    await setPreferredRole(target);
    if (!mounted) return;
    Navigator.of(context).pushNamedAndRemoveUntil('/', (route) => false);
  }

  @override
  Widget build(BuildContext context) {
    if (!_show) return const SizedBox.shrink();
    final toCustomer = widget.current == AppRole.owner;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: OutlinedButton.icon(
        onPressed: _switch,
        icon: Icon(toCustomer ? Ph.wallet : Ph.storefront, size: 18),
        label: Text(toCustomer ? 'Ver mis tarjetas como cliente' : 'Ir a mi negocio'),
      ),
    );
  }
}
