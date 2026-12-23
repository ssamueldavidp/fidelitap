import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/app_colors.dart';
import '../core/env.dart';
import '../core/ph_icons.dart';
import '../core/theme.dart';
import '../customer/stores_screen.dart';
import '../data/mobile_api_client.dart';
import '../shared/ui.dart';
import 'cards_screen.dart';

/// "Tiendas cercanas" para el dueño: si su tienda sale en el directorio de la app y de
/// fidelitap.co/tiendas, qué le falta y cómo la ven los clientes. Mismo diseño sobrio que la
/// página del panel web: el verde solo marca lo que está listo o lo que se puede tocar.
class NearbyStoresScreen extends StatefulWidget {
  /// Abre "Datos del negocio" (ubicación, ciudad, categoría) en Ajustes.
  final Future<void> Function() onEditBusiness;

  /// Abre lo que incluye el plan.
  final VoidCallback onOpenPlan;

  const NearbyStoresScreen({super.key, required this.onEditBusiness, required this.onOpenPlan});

  @override
  State<NearbyStoresScreen> createState() => _NearbyStoresScreenState();
}

class _NearbyStoresScreenState extends State<NearbyStoresScreen> {
  static const _green = Color(0xFF087A47);

  Map<String, dynamic>? _data;
  bool _loading = true;
  String? _error;

  static const _benefits = [
    (Ph.sparkle, 'Publicidad incluida', 'Sin pagar anuncios aparte.'),
    (Ph.users, 'Clientes que no te conocían', 'Te encuentra quien pasa cerca o busca en tu ciudad.'),
    (Ph.gift, 'Tu premio como gancho', 'Ven lo que ganan antes de entrar.'),
  ];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _data == null;
      _error = null;
    });
    try {
      final res = await MobileApiClient().get('/api/mobile/directory/status');
      if (!mounted) return;
      if (res is Map<String, dynamic> && res['checks'] is List) {
        setState(() {
          _data = res;
          _loading = false;
        });
      } else {
        setState(() {
          _error = (res is Map ? res['error'] as String? : null) ?? 'No se pudo cargar el estado de tu tienda.';
          _loading = false;
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'No se pudo cargar el estado de tu tienda. Revisa tu conexión.';
        _loading = false;
      });
    }
  }

  Future<void> _complete(String key) async {
    switch (key) {
      case 'plan':
        widget.onOpenPlan();
        return;
      case 'card':
        await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CardsScreen()));
      default:
        await widget.onEditBusiness();
    }
    if (mounted) _load();
  }

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Scaffold(
      appBar: AppBar(title: const Text('Tiendas cercanas')),
      body: SafeArea(
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? _errorView(c)
                : RefreshIndicator(onRefresh: _load, child: _content(c)),
      ),
    );
  }

  Widget _errorView(AppColors c) => Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Icon(Ph.cloudSlash, color: c.textMuted, size: 32),
            const SizedBox(height: 10),
            Text(_error!, textAlign: TextAlign.center, style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w700)),
            const SizedBox(height: 12),
            SizedBox(width: 180, child: ElevatedButton(onPressed: _load, child: const Text('Reintentar'))),
          ]),
        ),
      );

  Widget _content(AppColors c) {
    final d = _data!;
    final listed = d['listed'] == true;
    final planOk = d['plan_ok'] == true;
    final done = (d['done_count'] as num?)?.toInt() ?? 0;
    final total = (d['total'] as num?)?.toInt() ?? 5;
    final checks = ((d['checks'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final preview = d['preview'] is Map<String, dynamic> ? StoreListingModel.fromJson(d['preview'] as Map<String, dynamic>) : null;

    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 40),
      children: [
        Align(alignment: Alignment.centerLeft, child: _statusChip(c, listed)),
        const SizedBox(height: 10),
        Text(
          'Tu negocio aparece en la app de Fidelitap y en fidelitap.co/tiendas para quienes están cerca o buscan en tu ciudad.',
          style: TextStyle(color: c.textMuted, fontSize: 14.5, height: 1.4),
        ),
        const SizedBox(height: 20),

        // Checklist
        AppCard(
          padding: const EdgeInsets.fromLTRB(18, 16, 18, 6),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Expanded(
                child: Text('Tu tienda en el directorio', style: displayStyle(size: 17, color: c.textPrimary)),
              ),
              Text('$done de $total', style: TextStyle(color: c.textMuted, fontWeight: FontWeight.w700, fontSize: 13)),
            ]),
            const SizedBox(height: 10),
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: total == 0 ? 0 : done / total,
                minHeight: 4,
                color: _green,
                backgroundColor: c.surfaceAlt,
              ),
            ),
            const SizedBox(height: 6),
            for (var i = 0; i < checks.length; i++) _checkRow(c, checks[i], first: i == 0),
          ]),
        ),
        const SizedBox(height: 24),

        // Así te ven
        Text('ASÍ TE VEN', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: c.textMuted, letterSpacing: 1.2)),
        const SizedBox(height: 4),
        Text('Con tu nombre, tu logo y tu premio', style: displayStyle(size: 19, color: c.textPrimary)),
        const SizedBox(height: 12),
        if (preview != null)
          IgnorePointer(child: StoreTile(store: preview, onTap: () {}))
        else
          AppCard(
            padding: const EdgeInsets.all(16),
            child: Text('Crea una tarjeta para ver cómo te verán los clientes.', style: TextStyle(color: c.textMuted)),
          ),
        const SizedBox(height: 14),
        for (final (i, s) in const [
          'Te buscan con su ubicación o por ciudad, en la pestaña Tiendas de la app o en fidelitap.co/tiendas.',
          'Ven tu tienda con tu categoría, tu ciudad, a qué distancia estás y tu premio.',
          'Tocan Unirme, dejan su nombre y correo y ya pueden sumar sellos contigo.',
        ].indexed)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Container(
                width: 22,
                height: 22,
                alignment: Alignment.center,
                decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: c.border)),
                child: Text('${i + 1}', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: c.textMuted)),
              ),
              const SizedBox(width: 10),
              Expanded(child: Text(s, style: TextStyle(color: c.textPrimary, fontSize: 13.5, height: 1.4))),
            ]),
          ),
        const SizedBox(height: 14),

        // Beneficios
        AppCard(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 6),
          child: Column(children: [
            for (final (icon, title, body) in _benefits)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Icon(icon, size: 22, color: _green),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(title, style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w800, fontSize: 14.5)),
                      const SizedBox(height: 2),
                      Text(body, style: TextStyle(color: c.textMuted, fontSize: 13)),
                    ]),
                  ),
                ]),
              ),
          ]),
        ),
        const SizedBox(height: 18),

        // Acción final
        if (listed)
          OutlinedButton.icon(
            onPressed: () => launchUrl(
              Uri.parse('${Env.apiBaseUrl}${d['public_url'] ?? '/tiendas'}'),
              mode: LaunchMode.externalApplication,
            ),
            icon: const Icon(Ph.arrowSquareOut, size: 18),
            label: const Text('Ver mi tienda en el directorio'),
          )
        else if (!planOk)
          ElevatedButton(onPressed: widget.onOpenPlan, child: const Text('Incluido en Pro y Premium · Ver mi plan'))
        else
          ElevatedButton(onPressed: () => _complete('card'), child: const Text('Activa una tarjeta para aparecer')),
      ],
    );
  }

  Widget _statusChip(AppColors c, bool listed) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: listed ? _green.withValues(alpha: 0.12) : c.surfaceAlt,
          borderRadius: BorderRadius.circular(999),
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Container(
            width: 7,
            height: 7,
            decoration: BoxDecoration(shape: BoxShape.circle, color: listed ? _green : c.textMuted.withValues(alpha: 0.5)),
          ),
          const SizedBox(width: 8),
          Text(
            listed ? 'Ya apareces' : 'Aún no apareces',
            style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: listed ? _green : c.textMuted),
          ),
        ]),
      );

  Widget _checkRow(AppColors c, Map<String, dynamic> ch, {required bool first}) {
    final done = ch['done'] == true;
    final required = ch['required'] == true;
    final key = ch['key'] as String? ?? '';
    return Container(
      decoration: BoxDecoration(border: first ? null : Border(top: BorderSide(color: c.border))),
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(children: [
        done
            ? Container(
                width: 20,
                height: 20,
                decoration: const BoxDecoration(shape: BoxShape.circle, color: _green),
                child: const Icon(Ph.check, size: 12, color: Colors.white),
              )
            : Container(
                width: 20,
                height: 20,
                decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: c.textMuted.withValues(alpha: 0.45), width: 1.5)),
              ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(ch['label'] as String? ?? '', style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w700, fontSize: 14.5)),
            const SizedBox(height: 2),
            Text(
              required && !done ? 'Obligatorio · ${ch['hint'] ?? ''}' : (ch['hint'] as String? ?? ''),
              style: TextStyle(color: c.textMuted, fontSize: 12.5),
            ),
          ]),
        ),
        if (!done) ...[
          const SizedBox(width: 8),
          TextButton(
            onPressed: () => _complete(key),
            style: TextButton.styleFrom(foregroundColor: _green, padding: const EdgeInsets.symmetric(horizontal: 8)),
            child: Text(key == 'plan' ? 'Ver mi plan' : 'Completar', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
          ),
        ],
      ]),
    );
  }
}
