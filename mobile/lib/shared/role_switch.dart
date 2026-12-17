import 'package:flutter/material.dart';
import '../core/ph_icons.dart';
import '../core/session_role.dart';

/// Si el mismo correo es dueño de un negocio y también cliente, permite pasar de un modo al
/// otro sin cerrar sesión. No se muestra si la cuenta solo tiene un rol.
class RoleSwitchButton extends StatelessWidget {
  const RoleSwitchButton({super.key, required this.target});

  /// El modo al que lleva el botón.
  final AppRole target;

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<({bool owner, bool customer})>(
      future: availableRoles(),
      builder: (context, snap) {
        final roles = snap.data;
        final can = roles != null && (target == AppRole.owner ? roles.owner : roles.customer);
        if (!can) return const SizedBox.shrink();
        return Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: OutlinedButton.icon(
            onPressed: () async {
              await setPreferredRole(target);
              if (context.mounted) Navigator.of(context).pushNamedAndRemoveUntil('/', (route) => false);
            },
            icon: Icon(target == AppRole.owner ? Ph.storefront : Ph.user, size: 18),
            label: Text(target == AppRole.owner ? 'Ir a mi negocio' : 'Ver mis tarjetas como cliente'),
          ),
        );
      },
    );
  }
}
