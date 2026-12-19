import 'package:flutter/material.dart';
import '../core/ph_icons.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/app_colors.dart';
import '../core/env.dart';
import '../data/mobile_api_client.dart';
import '../core/session_role.dart';

/// Enlaces legales + "Eliminar cuenta". Apple (5.1.1(v)) y Google Play exigen que la cuenta
/// se pueda borrar desde la app y que la política de privacidad esté accesible.
class AccountLegalSection extends StatelessWidget {
  const AccountLegalSection({super.key, required this.isOwner});

  final bool isOwner;

  Future<void> _open(String path) async {
    await launchUrl(Uri.parse('${Env.apiBaseUrl}$path'), mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            TextButton(onPressed: () => _open('/privacy'), child: const Text('Tratamiento de datos')),
            Text('·', style: TextStyle(color: colors.textMuted)),
            TextButton(onPressed: () => _open('/aviso-privacidad'), child: const Text('Aviso de privacidad')),
            Text('·', style: TextStyle(color: colors.textMuted)),
            TextButton(onPressed: () => _open('/terms'), child: const Text('Términos')),
            Text('·', style: TextStyle(color: colors.textMuted)),
            TextButton(onPressed: () => _open('/legal'), child: const Text('Legal')),
          ],
        ),
        const SizedBox(height: 4),
        TextButton.icon(
          onPressed: () => showDialog<void>(
            context: context,
            builder: (_) => _DeleteAccountDialog(isOwner: isOwner),
          ),
          icon: const Icon(Ph.trash, size: 18, color: Colors.redAccent),
          label: Text(
            isOwner ? 'Eliminar cuenta del negocio' : 'Eliminar mi cuenta',
            style: const TextStyle(color: Colors.redAccent, fontWeight: FontWeight.w600),
          ),
        ),
      ],
    );
  }
}

class _DeleteAccountDialog extends StatefulWidget {
  const _DeleteAccountDialog({required this.isOwner});

  final bool isOwner;

  @override
  State<_DeleteAccountDialog> createState() => _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends State<_DeleteAccountDialog> {
  final _confirm = TextEditingController();
  bool _loading = false;
  String? _error;
  // La cuenta es una sola: si el correo también es dueño de un negocio, borrarla en modo
  // cliente borra también el negocio. Se avisa para que no sea una sorpresa.
  bool _alsoOwner = false;

  @override
  void initState() {
    super.initState();
    if (!widget.isOwner) {
      resolveRoles().then((r) {
        if (mounted && r.isOwner) setState(() => _alsoOwner = true);
      }).catchError((_) {});
    }
  }

  @override
  void dispose() {
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _delete() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await MobileApiClient().delete('/api/mobile/account', {'confirm': 'ELIMINAR'});
      if (res['deleted'] != true) {
        setState(() {
          _loading = false;
          _error = (res['error'] as String?) ?? 'No se pudo eliminar la cuenta.';
        });
        return;
      }
      await signOutAndReset();
      if (!mounted) return;
      Navigator.of(context).pushNamedAndRemoveUntil('/', (route) => false);
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Sin conexión. Intenta de nuevo.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final ready = _confirm.text.trim() == 'ELIMINAR';
    return AlertDialog(
      title: Text(widget.isOwner ? '¿Eliminar tu negocio?' : '¿Eliminar tu cuenta?'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            widget.isOwner
                ? 'Se borran tu negocio, tus tarjetas, las tarjetas y sellos de tus clientes, campañas e imágenes. '
                    'Si tienes una suscripción activa, la cancelamos en MercadoPago. No se puede deshacer.'
                : 'Se borran tus datos, tus tarjetas, sellos y premios. No se puede deshacer.',
          ),
          if (_alsoOwner) ...[
            const SizedBox(height: 8),
            const Text(
              'Este correo también es dueño de un negocio: se borrará también el negocio, sus tarjetas y sus clientes.',
              style: TextStyle(color: Colors.redAccent, fontWeight: FontWeight.w600),
            ),
          ],
          const SizedBox(height: 12),
          TextField(
            controller: _confirm,
            enabled: !_loading,
            autocorrect: false,
            textCapitalization: TextCapitalization.characters,
            onChanged: (_) => setState(() {}),
            decoration: const InputDecoration(labelText: 'Escribe ELIMINAR para confirmar'),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: const TextStyle(color: Colors.redAccent, fontSize: 13)),
          ],
        ],
      ),
      actions: [
        TextButton(
          onPressed: _loading ? null : () => Navigator.of(context).pop(),
          child: const Text('Cancelar'),
        ),
        TextButton(
          onPressed: ready && !_loading ? _delete : null,
          child: _loading
              ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
              : const Text('Eliminar', style: TextStyle(color: Colors.redAccent, fontWeight: FontWeight.w700)),
        ),
      ],
    );
  }
}
