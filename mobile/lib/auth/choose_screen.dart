import '../shared/auth_ui.dart';
import 'package:flutter/material.dart';
import '../core/session_role.dart';
import '../core/ph_icons.dart';
import '../core/app_colors.dart';
import '../core/theme.dart';
import '../shared/stamp_icons.dart';

/// Pantalla de bienvenida: pases apilados como en Apple Wallet y los dos accesos.
class ChooseScreen extends StatelessWidget {
  const ChooseScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Scaffold(
      backgroundColor: const Color(0xFF087A47),
      body: Stack(children: [
        Positioned.fill(
          child: DecoratedBox(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
                colors: [Color(0xFF0A9454), Color(0xFF087A47), Color(0xFF064D2E)],
              ),
            ),
            child: Stack(children: [
              Positioned(right: -70, top: -40, child: _Circle(260, 0.08)),
              Positioned(left: -90, top: 260, child: _Circle(240, 0.06)),
            ]),
          ),
        ),
        Column(children: [
          Expanded(
            child: SafeArea(
              bottom: false,
              child: Column(children: [
                const SizedBox(height: 14),
                const FidelitapLogo(height: 30, onBrand: true),
                const SizedBox(height: 18),
                const Expanded(child: _PassStack()),
              ]),
            ),
          ),
          Container(
            width: double.infinity,
            decoration: BoxDecoration(
              color: c.bg,
              borderRadius: const BorderRadius.vertical(top: Radius.circular(32)),
            ),
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 26, 24, 12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
                  Text('Tu tarjeta de fidelidad, siempre contigo', style: displayStyle(size: 28, color: c.textPrimary, height: 1.12)),
                  const SizedBox(height: 10),
                  Text('Junta sellos y guárdalos en Apple Wallet o Google Wallet.',
                      style: TextStyle(fontSize: 15, color: c.textMuted, height: 1.4)),
                  const SizedBox(height: 22),
                  ElevatedButton.icon(
                    onPressed: () async {
                      await setPreferredRole(AppRole.customer);
                      if (context.mounted) Navigator.of(context).pushNamed('/auth/customer');
                    },
                    icon: const Icon(Ph.user),
                    label: const Text('Soy cliente'),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: () async {
                      await setPreferredRole(AppRole.owner);
                      if (context.mounted) Navigator.of(context).pushNamed('/auth/login');
                    },
                    style: OutlinedButton.styleFrom(foregroundColor: c.textPrimary, side: BorderSide(color: c.border)),
                    icon: const Icon(Ph.storefront),
                    label: const Text('Soy dueño de un negocio'),
                  ),
                ]),
              ),
            ),
          ),
        ]),
      ]),
    );
  }
}

class _Circle extends StatelessWidget {
  const _Circle(this.size, this.alpha);
  final double size;
  final double alpha;

  @override
  Widget build(BuildContext context) =>
      Container(width: size, height: size, decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: alpha)));
}

/// Pases apilados como en Wallet: se ven las cabeceras de dos pases y el de adelante completo.
class _PassStack extends StatelessWidget {
  const _PassStack();

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, box) {
      final w = (box.maxWidth - 64).clamp(240.0, 340.0);
      return ClipRect(
        child: OverflowBox(
          alignment: Alignment.center,
          maxHeight: double.infinity,
          child: SizedBox(
            width: w,
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              _PassHeader(name: 'Panadería Doña Rosa', icon: 'ph:bread', color: const Color(0xFFB4532A), stamps: '3/6'),
              Transform.translate(
                offset: const Offset(0, -14),
                child: _PassHeader(name: 'Barbería El Parche', icon: 'ph:scissors', color: const Color(0xFF5B3FD0), stamps: '5/8'),
              ),
              Transform.translate(offset: const Offset(0, -28), child: const _FrontPass()),
            ]),
          ),
        ),
      );
    });
  }
}

class _PassLogo extends StatelessWidget {
  const _PassLogo(this.icon);
  final String icon;
  static const fg = Colors.white;

  @override
  Widget build(BuildContext context) => Container(
        width: 30,
        height: 30,
        alignment: Alignment.center,
        decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: fg.withValues(alpha: 0.7), width: 1.2)),
        child: StampIcon(icon, size: 17, color: fg),
      );
}

class _PassHeader extends StatelessWidget {
  const _PassHeader({required this.name, required this.icon, required this.color, required this.stamps});
  final String name;
  final String icon;
  final Color color;
  final String stamps;

  @override
  Widget build(BuildContext context) => Container(
        height: 62,
        padding: const EdgeInsets.fromLTRB(14, 12, 16, 0),
        alignment: Alignment.topCenter,
        decoration: BoxDecoration(
          color: color,
          borderRadius: BorderRadius.circular(16),
          boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.18), blurRadius: 12, offset: const Offset(0, -2))],
        ),
        child: Row(children: [
          _PassLogo(icon),
          const SizedBox(width: 10),
          Expanded(child: Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: displayStyle(size: 15, color: Colors.white))),
          _Field(label: 'SELLOS', value: stamps, fg: Colors.white, end: true, small: true),
        ]),
      );
}

class _FrontPass extends StatelessWidget {
  const _FrontPass();

  @override
  Widget build(BuildContext context) {
    const fg = Colors.white;
    return Container(
      padding: const EdgeInsets.fromLTRB(14, 12, 16, 18),
      decoration: BoxDecoration(
        color: const Color(0xFF15171C),
        borderRadius: BorderRadius.circular(16),
        boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.35), blurRadius: 30, offset: const Offset(0, 14))],
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
        Row(children: [
          const _PassLogo('ph:coffee'),
          const SizedBox(width: 10),
          Expanded(child: Text('Café La Esquina', maxLines: 1, overflow: TextOverflow.ellipsis, style: displayStyle(size: 15, color: fg))),
          const _Field(label: 'SELLOS', value: '7/8', fg: fg, end: true, small: true),
        ]),
        const SizedBox(height: 16),
        // Franja de sellos (como la imagen "strip" del pase)
        Container(
          padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 10),
          decoration: BoxDecoration(color: const Color(0xFF087A47), borderRadius: BorderRadius.circular(10)),
          child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            for (var i = 0; i < 8; i++)
              Container(
                width: 26,
                height: 26,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: i < 7 ? Colors.white : Colors.transparent,
                  border: Border.all(color: Colors.white.withValues(alpha: 0.8), width: 1.2),
                ),
                child: StampIcon('ph:coffee', size: 15, color: i < 7 ? const Color(0xFF087A47) : Colors.white70),
              ),
          ]),
        ),
        const SizedBox(height: 14),
        const Row(children: [
          Expanded(child: _Field(label: 'PREMIO', value: 'Capuchino gratis', fg: fg)),
          _Field(label: 'TE FALTA', value: '1 sello', fg: fg, end: true),
        ]),
        const SizedBox(height: 16),
        Center(
          child: Container(
            width: 108,
            height: 108,
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10)),
            child: const CustomPaint(painter: _QrPainter()),
          ),
        ),
      ]),
    );
  }
}

class _Field extends StatelessWidget {
  const _Field({required this.label, required this.value, required this.fg, this.end = false, this.small = false});
  final String label;
  final String value;
  final Color fg;
  final bool end;
  final bool small;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: end ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(label, style: TextStyle(color: fg.withValues(alpha: 0.65), fontSize: 9.5, fontWeight: FontWeight.w600, letterSpacing: 0.8)),
          const SizedBox(height: 2),
          Text(value, style: TextStyle(color: fg, fontSize: small ? 15 : 15, fontWeight: small ? FontWeight.w600 : FontWeight.w500)),
        ],
      );
}

/// Código QR decorativo (solo ilustración).
class _QrPainter extends CustomPainter {
  const _QrPainter();

  @override
  void paint(Canvas canvas, Size size) {
    const n = 21;
    final m = size.width / n;
    final p = Paint()..color = const Color(0xFF111111);
    bool finder(int x, int y) {
      for (final o in const [(0, 0), (14, 0), (0, 14)]) {
        final dx = x - o.$1, dy = y - o.$2;
        if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) {
          final edge = dx == 0 || dy == 0 || dx == 6 || dy == 6;
          final core = dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4;
          return edge || core;
        }
      }
      return false;
    }

    bool inFinderZone(int x, int y) => (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
    var seed = 7;
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        final on = inFinderZone(x, y) ? finder(x, y) : (seed >> 16) % 2 == 0;
        if (on) canvas.drawRect(Rect.fromLTWH(x * m, y * m, m + 0.3, m + 0.3), p);
      }
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
