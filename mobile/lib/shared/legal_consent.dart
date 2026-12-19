import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/app_colors.dart';
import '../core/env.dart';

/// Texto del consentimiento de datos (Ley 1581 de 2012) con enlaces a la política de
/// tratamiento de datos y al aviso de privacidad: la persona puede leerlos antes de aceptar.
class DataConsentText extends StatefulWidget {
  const DataConsentText({super.key});

  @override
  State<DataConsentText> createState() => _DataConsentTextState();
}

class _DataConsentTextState extends State<DataConsentText> {
  late final TapGestureRecognizer _policy = TapGestureRecognizer()..onTap = () => _open('/privacy');
  late final TapGestureRecognizer _notice = TapGestureRecognizer()..onTap = () => _open('/aviso-privacidad');

  Future<void> _open(String path) =>
      launchUrl(Uri.parse('${Env.apiBaseUrl}$path'), mode: LaunchMode.externalApplication);

  @override
  void dispose() {
    _policy.dispose();
    _notice.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final link = TextStyle(color: c.brand, fontWeight: FontWeight.w700, decoration: TextDecoration.underline);
    return Text.rich(
      TextSpan(
        style: TextStyle(fontSize: 12, color: c.textPrimary),
        children: [
          const TextSpan(text: 'Acepto el tratamiento de mis datos personales conforme a la '),
          TextSpan(text: 'Política de tratamiento de datos', style: link, recognizer: _policy),
          const TextSpan(text: ' y el '),
          TextSpan(text: 'Aviso de privacidad', style: link, recognizer: _notice),
          const TextSpan(text: ' (Ley 1581 de 2012).'),
        ],
      ),
    );
  }
}
