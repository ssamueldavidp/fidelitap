import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show rootBundle, HapticFeedback;
import 'package:flutter_svg/flutter_svg.dart';
import 'package:flutter/material.dart';
import '../core/ph_icons.dart';
import 'package:url_launcher/url_launcher.dart';
import '../data/mobile_api_client.dart';
import '../core/notification_service.dart';
import '../core/app_colors.dart';
import '../core/theme.dart';
import '../shared/wallet_preview_card.dart';
import '../shared/stamp_icons.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../core/features.dart';
import '../core/supabase_client.dart';

class CardListScreen extends StatefulWidget {
  const CardListScreen({super.key});

  @override
  State<CardListScreen> createState() => _CardListScreenState();
}

class _CardListScreenState extends State<CardListScreen> with WidgetsBindingObserver {
  Timer? _poll;
  List<dynamic> _cards = [];
  bool _loading = true;
  String? _error;
  final Set<String> _walletLoading = {};

  RealtimeChannel? _live;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    _startLive();
  }

  /// Los sellos aparecen apenas el negocio escanea: escucha los cambios de las tarjetas del
  /// cliente en tiempo real (Supabase Realtime) y, por si ese canal no está disponible,
  /// refresca en silencio cada 4 s mientras la app está abierta.
  void _startLive() {
    _poll?.cancel();
    _poll = Timer.periodic(const Duration(seconds: 4), (_) => _load(silent: true));
    final uid = supabase.auth.currentUser?.id;
    if (uid == null || _live != null) return;
    try {
      _live = supabase
          .channel('customer-cards-$uid')
          .onPostgresChanges(
            event: PostgresChangeEvent.all,
            schema: 'public',
            table: 'customer_cards',
            filter: PostgresChangeFilter(type: PostgresChangeFilterType.eq, column: 'linked_auth_user_id', value: uid),
            callback: (_) => _load(silent: true),
          )
          .subscribe();
    } catch (_) {
      _live = null; // sin Realtime queda el refresco periódico
    }
  }

  void _stopLive() {
    _poll?.cancel();
    _poll = null;
    final ch = _live;
    _live = null;
    if (ch != null) supabase.removeChannel(ch);
  }

  @override
  void dispose() {
    _stopLive();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _load(silent: true);
      _startLive();
    } else if (state == AppLifecycleState.paused) {
      _stopLive();
    }
  }

  /// Avisa cuando llega un sello nuevo mientras la app está abierta.
  void _announceNewStamps(List<dynamic> before, List<dynamic> after) {
    if (before.isEmpty) return;
    final prev = {for (final c in before.cast<Map<String, dynamic>>()) c['id']: c['current_stamps'] as int? ?? 0};
    for (final c in after.cast<Map<String, dynamic>>()) {
      final old = prev[c['id']];
      final now = c['current_stamps'] as int? ?? 0;
      if (old != null && now > old) {
        final biz = ((c['loyalty_cards'] as Map<String, dynamic>? ?? {})['businesses'] as Map<String, dynamic>? ?? {})['name'];
        ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(
          content: Text(now - old == 1 ? '¡Nuevo sello en ${biz ?? 'tu tarjeta'}!' : '¡${now - old} sellos nuevos en ${biz ?? 'tu tarjeta'}!'),
          duration: const Duration(seconds: 3),
        ));
        HapticFeedback.mediumImpact();
        break;
      }
    }
  }

  Future<void> _load({bool silent = false}) async {
    if (!mounted) return;
    if (!silent) setState(() { _loading = true; _error = null; });
    try {
      final res = await MobileApiClient().get('/api/mobile/customer-cards');
      if (!mounted) return;
      final next = res['cards'] as List<dynamic>? ?? [];
      _announceNewStamps(_cards, next);
      setState(() {
        _cards = next;
        _loading = false;
        _error = null;
      });
    } on Exception catch (e) {
      if (!mounted || silent) return; // un fallo de red en el refresco silencioso no pisa lo que ya se ve
      setState(() { _error = e.toString(); _loading = false; });
    }
  }

  Future<void> _addToWallet(String customerCardId, String cardName, {required bool apple}) async {
    setState(() => _walletLoading.add(customerCardId));
    try {
      final res = await MobileApiClient().get('/api/mobile/wallet-link/$customerCardId');
      final data = res as Map<String, dynamic>;
      if (data.containsKey('error')) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(data['error'] as String)),
          );
        }
        return;
      }

      final url = apple ? data['apple_url'] as String : data['google_url'] as String;

      final launched = await launchUrl(
        Uri.parse(url),
        mode: LaunchMode.externalApplication,
      );

      if (launched) {
        await showWalletAddedNotification(cardName: cardName);
      } else {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('No se pudo abrir el Wallet')),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Error: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _walletLoading.remove(customerCardId));
    }
  }

  Widget _buildRewardProgress(
    Map<String, dynamic> lc,
    Map<String, dynamic> design,
    int currentStamps,
  ) {
    final multiRewards = design['multi_rewards'] as bool? ?? false;
    final rawRewards = lc['card_rewards'] as List<dynamic>? ?? [];
    if (!multiLevelRewardsEnabled || !multiRewards || rawRewards.isEmpty) return const SizedBox.shrink();

    final rewards = rawRewards
        .map((r) => r as Map<String, dynamic>)
        .toList()
      ..sort((a, b) =>
          ((a['sort_order'] as int? ?? 0)).compareTo(b['sort_order'] as int? ?? 0));

    return Padding(
      padding: const EdgeInsets.only(top: 8),
      child: Column(
        children: rewards.map((r) {
          final stampsRequired = r['stamps_required'] as int? ?? 1;
          final rewardLabel = r['reward_label'] as String? ?? '';
          final hex = (r['color'] as String? ?? '#00C896').replaceAll('#', '');
          final barColor = Color(int.tryParse('FF$hex', radix: 16) ?? 0xFF00C896);
          final progress = (currentStamps / stampsRequired).clamp(0.0, 1.0);
          final done = currentStamps >= stampsRequired;
          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: 0.2),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        '$currentStamps/$stampsRequired sellos',
                        style: TextStyle(
                          fontSize: 11,
                          color: Colors.white.withValues(alpha: 0.5),
                        ),
                      ),
                      Row(children: [
                        if (done) const Padding(padding: EdgeInsets.only(right: 4), child: Icon(Ph.checkCircle, size: 12, color: Color(0xFF087A47))),
                        Text(
                          rewardLabel,
                          style: TextStyle(
                            fontSize: 11,
                            color: done ? const Color(0xFF087A47) : barColor,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ]),
                    ],
                  ),
                  const SizedBox(height: 6),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(2),
                    child: LinearProgressIndicator(
                      value: progress,
                      backgroundColor: Colors.white.withValues(alpha: 0.08),
                      valueColor: AlwaysStoppedAnimation<Color>(
                        done ? const Color(0xFF087A47) : barColor,
                      ),
                      minHeight: 4,
                    ),
                  ),
                ],
              ),
            ),
          );
        }).toList(),
      ),
    );
  }

  @override
  void setState(VoidCallback fn) {
    super.setState(fn);
    _rev.value++;
  }

  final _rev = ValueNotifier<int>(0);
  String _filter = 'all';

  /// La tarjeta ya no se renueva: el cliente usó todos los premios que la tienda permite.
  static bool _isClosed(Map<String, dynamic> c) => (c['status'] as String?) == 'claimed';

  /// Mensaje amable para una tarjeta que no se renueva por configuración de la tienda.
  static String _closedMessage(Map<String, dynamic> c) {
    final lc = c['loyalty_cards'] as Map<String, dynamic>? ?? {};
    final store = (lc['businesses'] as Map<String, dynamic>? ?? {})['name'] as String? ?? 'La tienda';
    final max = lc['max_uses_per_customer'] as int?;
    final used = c['times_completed'] as int? ?? 0;
    final rule = max == null
        ? 'decidió no renovar esta tarjeta'
        : max == 1
            ? 'configuró esta tarjeta para un premio por cliente'
            : 'configuró esta tarjeta para $max premios por cliente';
    final enjoyed = used <= 1 ? 'tu premio' : 'tus $used premios';
    return '¡Ya disfrutaste $enjoyed! $store $rule, así que esta tarjeta no se vuelve a llenar. '
        'Gracias por tu visita: pregunta en la tienda por sus otras promociones.';
  }

  Future<void> _setStoreNotifications(String cardId, bool on) async {
    final idx = _cards.indexWhere((x) => (x as Map<String, dynamic>)['id'] == cardId);
    if (idx < 0) return;
    final card = _cards[idx] as Map<String, dynamic>;
    final bizId = ((card['loyalty_cards'] as Map<String, dynamic>? ?? {})['businesses'] as Map<String, dynamic>? ?? {})['id'];
    // Se aplica a todas las tarjetas de esa tienda; se muestra al instante y se revierte si falla.
    void apply(bool v) => setState(() {
          for (final x in _cards.cast<Map<String, dynamic>>()) {
            final b = ((x['loyalty_cards'] as Map<String, dynamic>? ?? {})['businesses'] as Map<String, dynamic>? ?? {})['id'];
            if (x['id'] == cardId || (bizId != null && b == bizId)) x['notify_push'] = v;
          }
        });
    apply(on);
    try {
      final res = await MobileApiClient().patch('/api/mobile/customer-cards/$cardId', {'notify_push': on});
      if (res.containsKey('error')) throw Exception(res['error']);
    } catch (_) {
      apply(!on);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('No se pudo guardar. Intenta de nuevo.')));
      }
    }
  }

  static bool _hasReward(Map<String, dynamic> c) {
    final st = c['status'] as String? ?? 'active';
    return st == 'ready_to_claim';
  }

  /// Último instante válido de la tarjeta. Una fecha sin hora (medianoche UTC) vale hasta el
  /// final de ese día en Colombia, igual que en el servidor.
  static DateTime? _expiry(Map<String, dynamic> c) {
    final lc = c['loyalty_cards'] as Map<String, dynamic>? ?? {};
    final d = DateTime.tryParse(lc['expires_at'] as String? ?? '')?.toUtc();
    if (d == null) return null;
    if (d.hour == 0 && d.minute == 0 && d.second == 0) {
      return DateTime.utc(d.year, d.month, d.day, 23, 59, 59).add(const Duration(hours: 5));
    }
    return d;
  }

  static bool _isExpired(Map<String, dynamic> c) {
    final e = _expiry(c);
    return e != null && DateTime.now().toUtc().isAfter(e);
  }

  static bool _expiresSoon(Map<String, dynamic> c) {
    final e = _expiry(c);
    return e != null && !_isExpired(c) && e.difference(DateTime.now().toUtc()).inDays <= 30;
  }

  static const _months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  /// "Vence el 31 dic 2026" / "Venció el 31 dic 2026" / null si no vence.
  static String? _expiryText(Map<String, dynamic> c) {
    final e = _expiry(c);
    if (e == null) return null;
    final co = e.subtract(const Duration(hours: 5)); // fecha en Colombia
    final date = '${co.day} ${_months[co.month - 1]} ${co.year}';
    if (_isExpired(c)) return 'Venció el $date';
    final days = e.difference(DateTime.now().toUtc()).inDays;
    if (days == 0) return 'Vence hoy';
    if (days == 1) return 'Vence mañana';
    return 'Vence el $date';
  }

  List<dynamic> get _visible => switch (_filter) {
        'reward' => _cards.where((c) => _hasReward(c as Map<String, dynamic>)).toList(),
        'soon' => _cards.where((c) => _expiresSoon(c as Map<String, dynamic>)).toList(),
        _ => _cards,
      };

  Widget _filters() {
    final c = context.colors;
    final rewards = _cards.where((x) => _hasReward(x as Map<String, dynamic>)).length;
    final soon = _cards.where((x) => _expiresSoon(x as Map<String, dynamic>)).length;
    final items = [
      ('all', 'Todas · ${_cards.length}'),
      ('reward', 'Con premio · $rewards'),
      ('soon', soon > 0 ? 'Por vencer · $soon' : 'Por vencer'),
    ];
    return SizedBox(
      height: 50,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
        children: [
          for (final it in items)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: GestureDetector(
                onTap: () => setState(() => _filter = it.$1),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: _filter == it.$1 ? c.brand : c.surface,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: _filter == it.$1 ? c.brand : c.border),
                  ),
                  child: Text(it.$2,
                      style: TextStyle(
                          color: _filter == it.$1 ? c.onBrand : c.textSecondary, fontWeight: FontWeight.w700, fontSize: 13)),
                ),
              ),
            ),
        ],
      ),
    );
  }

  /// Tarjeta compacta de la lista (como un pase en Wallet); al tocarla abre el detalle.
  Widget _compactCard(Map<String, dynamic> card) {
    final lc = card['loyalty_cards'] as Map<String, dynamic>? ?? {};
    final biz = lc['businesses'] as Map<String, dynamic>? ?? {};
    final design = lc['design_config'] as Map<String, dynamic>? ?? {};
    final current = card['current_stamps'] as int? ?? 0;
    final total = (lc['stamps_required'] as int? ?? 1).clamp(1, 50);
    final color = hexToColor(design['color'] as String? ?? '#087A47');
    final expired = _isExpired(card);
    final closed = _isClosed(card);
    final reward = _hasReward(card) && !expired;
    final expiryText = _expiryText(card);
    final icon = design['stamp_icon'] as String? ?? 'ph:star';
    final bizName = biz['name'] as String? ?? '';
    final logo = design['logo_url'] as String?;
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        GestureDetector(
          onTap: () => _openDetail(card['id'] as String),
          child: Opacity(
            opacity: expired ? 0.5 : 1,
            child: Container(
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(
              color: color,
              borderRadius: BorderRadius.circular(22),
              boxShadow: [BoxShadow(color: color.withValues(alpha: 0.28), blurRadius: 18, offset: const Offset(0, 8))],
            ),
            child: Stack(children: [
              Positioned(
                right: -40,
                top: -50,
                child: Container(
                  width: 150,
                  height: 150,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white.withValues(alpha: 0.10)),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 18),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Container(
                      width: 40,
                      height: 40,
                      clipBehavior: Clip.antiAlias,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: 0.18),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: (logo != null && logo.isNotEmpty)
                          ? Image.network(logo, fit: BoxFit.cover, width: 40, height: 40,
                              errorBuilder: (_, _, _) => StampIcon(icon, size: 22, color: Colors.white))
                          : StampIcon(icon, size: 22, color: Colors.white),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(bizName, maxLines: 1, overflow: TextOverflow.ellipsis, style: displayStyle(size: 17, color: Colors.white)),
                        const SizedBox(height: 2),
                        Text(lc['benefit_description'] as String? ?? '',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(color: Colors.white.withValues(alpha: 0.85), fontSize: 13)),
                      ]),
                    ),
                    const SizedBox(width: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: Colors.white.withValues(alpha: reward ? 0.95 : 0.22),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(expired ? 'VENCIDA' : closed ? 'COMPLETADA' : reward ? '¡PREMIO!' : '$current/$total',
                          style: TextStyle(color: reward ? color : Colors.white, fontSize: 12, fontWeight: FontWeight.w800)),
                    ),
                  ]),
                  const SizedBox(height: 22),
                  Wrap(spacing: 6, runSpacing: 6, children: [
                    for (var i = 0; i < total; i++)
                      Container(
                        width: 20,
                        height: 20,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: i < current ? Colors.white : Colors.transparent,
                          border: Border.all(color: Colors.white.withValues(alpha: 0.85), width: 1.5),
                        ),
                      ),
                  ]),
                  if (expiryText != null) ...[
                    const SizedBox(height: 14),
                    Row(children: [
                      Icon(Ph.clock, size: 14, color: Colors.white.withValues(alpha: 0.85)),
                      const SizedBox(width: 6),
                      Text(expiryText,
                          style: TextStyle(color: Colors.white.withValues(alpha: 0.9), fontSize: 12, fontWeight: FontWeight.w600)),
                    ]),
                  ],
                ]),
              ),
              // Acceso rápido al QR, sin entrar al detalle.
              if (!expired && !closed && (card['unique_code'] as String? ?? '').isNotEmpty)
                Positioned(
                  right: 12,
                  bottom: 12,
                  child: Material(
                    color: Colors.white,
                    shape: const StadiumBorder(),
                    elevation: 2,
                    child: InkWell(
                      customBorder: const StadiumBorder(),
                      onTap: () => _showQuickQr(card),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        child: Row(mainAxisSize: MainAxisSize.min, children: [
                          Icon(Ph.qrCode, size: 18, color: color),
                          const SizedBox(width: 6),
                          Text('Mi QR', style: TextStyle(color: color, fontWeight: FontWeight.w800, fontSize: 13)),
                        ]),
                      ),
                    ),
                  ),
                ),
            ]),
          ),
          ),
        ),
        if (reward)
          Container(
            margin: const EdgeInsets.only(top: 10),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            decoration: BoxDecoration(color: const Color(0xFFFEF3C7), borderRadius: BorderRadius.circular(14)),
            child: const Row(children: [
              Icon(Ph.gift, size: 18, color: Color(0xFF92400E)),
              SizedBox(width: 8),
              Expanded(
                child: Text('Ve al negocio a reclamar tu premio',
                    style: TextStyle(color: Color(0xFF92400E), fontWeight: FontWeight.w600, fontSize: 13)),
              ),
            ]),
          ),
      ]),
    );
  }

  /// QR en pantalla completa, fondo blanco y grande para que el escáner lo lea fácil.
  void _showQuickQr(Map<String, dynamic> card) {
    final code = card['unique_code'] as String? ?? '';
    if (code.isEmpty) return;
    final lc = card['loyalty_cards'] as Map<String, dynamic>? ?? {};
    final store = (lc['businesses'] as Map<String, dynamic>? ?? {})['name'] as String? ?? '';
    HapticFeedback.selectionClick();
    Navigator.of(context).push(PageRouteBuilder(
      opaque: true,
      transitionDuration: const Duration(milliseconds: 180),
      pageBuilder: (ctx, _, _) => Scaffold(
        backgroundColor: Colors.white,
        body: SafeArea(
          child: GestureDetector(
            onTap: () => Navigator.of(ctx).pop(),
            child: Column(children: [
              Align(
                alignment: Alignment.topRight,
                child: IconButton(
                  onPressed: () => Navigator.of(ctx).pop(),
                  icon: const Icon(Icons.close, color: Color(0xFF111111)),
                ),
              ),
              const Spacer(),
              Text(store,
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: Color(0xFF111111), fontSize: 22, fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              const Text('Muestra este código para recibir tu sello',
                  style: TextStyle(color: Color(0xFF555555), fontSize: 14)),
              const SizedBox(height: 24),
              LayoutBuilder(builder: (_, box) {
                final side = (box.maxWidth - 64).clamp(180.0, 340.0);
                return QrImageView(
                  data: code,
                  size: side,
                  backgroundColor: Colors.white,
                  eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: Color(0xFF000000)),
                  dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: Color(0xFF000000)),
                );
              }),
              const SizedBox(height: 16),
              Text(code.length > 12 ? '${code.substring(0, 6)}…${code.substring(code.length - 6)}' : code,
                  style: const TextStyle(color: Color(0xFF888888), fontSize: 12, letterSpacing: 1)),
              const Spacer(flex: 2),
              const Text('Toca para cerrar', style: TextStyle(color: Color(0xFFAAAAAA), fontSize: 12)),
              const SizedBox(height: 16),
            ]),
          ),
        ),
      ),
    ));
  }

  /// QR que el negocio escanea para dar el sello (el mismo que va en el pase de Wallet).
  Widget _qrBox(BuildContext ctx, String code) {
    final c = ctx.colors;
    return Container(
      margin: const EdgeInsets.only(top: 16),
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 16),
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: c.border),
      ),
      child: Column(children: [
        Text('Muestra este código en el negocio', style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w700, fontSize: 15)),
        const SizedBox(height: 4),
        Text('Lo escanean para darte tu sello. Se actualiza al instante.',
            textAlign: TextAlign.center, style: TextStyle(color: c.textSecondary, fontSize: 12)),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16)),
          child: QrImageView(
            data: code,
            size: 200,
            backgroundColor: Colors.white,
            eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: Color(0xFF111111)),
            dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: Color(0xFF111111)),
          ),
        ),
        const SizedBox(height: 10),
        SelectableText(code.length > 12 ? '${code.substring(0, 6)}…${code.substring(code.length - 6)}' : code,
            style: TextStyle(color: c.textMuted, fontSize: 12, letterSpacing: 1)),
      ]),
    );
  }

  void _openDetail(String cardId) {
    Navigator.of(context).push(MaterialPageRoute(
      builder: (_) => ValueListenableBuilder<int>(
        valueListenable: _rev,
        builder: (ctx, _, _) {
          final card = _cards.cast<Map<String, dynamic>>().firstWhere((c) => c['id'] == cardId, orElse: () => const {});
          if (card.isEmpty) return const Scaffold();
          final lc = card['loyalty_cards'] as Map<String, dynamic>? ?? {};
          final biz = lc['businesses'] as Map<String, dynamic>? ?? {};
          final design = lc['design_config'] as Map<String, dynamic>? ?? {};
          final current = card['current_stamps'] as int? ?? 0;
          final total = lc['stamps_required'] as int? ?? 1;
          final c = ctx.colors;
          final left = (total - current).clamp(0, total);
          final expired = _isExpired(card);
          final closed = _isClosed(card);
          final expiryText = _expiryText(card);
          final code = card['unique_code'] as String?;
          final storeName = biz['name'] as String? ?? 'esta tienda';
          final notifyOn = card['notify_push'] != false;
          return Scaffold(
            appBar: AppBar(title: Text(biz['name'] as String? ?? 'Tarjeta')),
            body: ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
              children: [
                WalletPreviewCard(
                  businessName: biz['name'] as String? ?? '',
                  name: lc['name'] as String? ?? '',
                  benefitDescription: lc['benefit_description'] as String? ?? '',
                  stampsRequired: total,
                  stampIcon: design['stamp_icon'] as String? ?? 'ph:star',
                  color: hexToColor(design['color'] as String? ?? '#087A47'),
                  cardStyle: cardStyleFromString(design['style'] as String?),
                  bgMode: design['bg_mode'] as String? ?? 'light',
                  bgType: design['bg_type'] as String? ?? 'solid',
                  bgImageUrl: design['bg_image_url'] as String?,
                  logoUrl: design['logo_url'] as String?,
                  filledStamps: current,
                ),
                if (expiryText != null) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: expired ? const Color(0xFFFEE2E2) : c.surface,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: expired ? const Color(0xFFFCA5A5) : c.border),
                    ),
                    child: Row(children: [
                      Icon(Ph.clock, size: 18, color: expired ? const Color(0xFFB91C1C) : c.textSecondary),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          expired ? '$expiryText. Esta tarjeta ya no acumula sellos ni premios.' : expiryText,
                          style: TextStyle(
                              color: expired ? const Color(0xFFB91C1C) : c.textPrimary, fontWeight: FontWeight.w600, fontSize: 13),
                        ),
                      ),
                    ]),
                  ),
                ],
                if (closed) ...[
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: c.brandSoft,
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Icon(Ph.gift, size: 22, color: c.brand),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(_closedMessage(card),
                            style: TextStyle(color: c.textPrimary, fontSize: 14, height: 1.4, fontWeight: FontWeight.w500)),
                      ),
                    ]),
                  ),
                ],
                if (!expired && !closed && code != null && code.isNotEmpty) _qrBox(ctx, code),
                _buildRewardProgress(lc, design, current),
                const SizedBox(height: 16),
                if (!expired && !closed) Text(
                  _hasReward(card)
                      ? 'Completaste la tarjeta. Muestra tu código en el negocio para reclamar el premio.'
                      : 'Te falta${left == 1 ? '' : 'n'} $left sello${left == 1 ? '' : 's'} para ${lc['benefit_description'] ?? 'tu premio'}.',
                  style: TextStyle(color: c.textSecondary, fontSize: 14, height: 1.4),
                ),
                const SizedBox(height: 18),
                if (!expired && !closed) _WalletButton(
                  loading: _walletLoading.contains(cardId),
                  onApple: () => _addToWallet(cardId, lc['name'] as String? ?? 'Tarjeta', apple: true),
                  onGoogle: () => _addToWallet(cardId, lc['name'] as String? ?? 'Tarjeta', apple: false),
                ),
                const SizedBox(height: 18),
                Container(
                  decoration: BoxDecoration(
                    color: c.surface,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: c.border),
                  ),
                  child: SwitchListTile.adaptive(
                    value: notifyOn,
                    onChanged: (v) => _setStoreNotifications(cardId, v),
                    secondary: Icon(notifyOn ? Ph.bell : Icons.notifications_off_outlined, color: notifyOn ? c.brand : c.textMuted),
                    title: Text('Notificaciones de $storeName',
                        style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w700, fontSize: 14)),
                    subtitle: Text(
                      notifyOn ? 'Recibes sus promociones y avisos de sellos.' : 'No recibirás notificaciones de esta tienda.',
                      style: TextStyle(color: c.textMuted, fontSize: 12),
                    ),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    ));
  }


  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 16, 12, 8),
            child: Row(children: [
              Expanded(child: Text('Mis tarjetas', style: displayStyle(size: 28, color: colors.textPrimary))),
              SizedBox(
                height: 42,
                child: ElevatedButton.icon(
                  onPressed: () => Navigator.of(context).pushNamed('/auth/claim'),
                  style: ElevatedButton.styleFrom(minimumSize: const Size(0, 42), padding: const EdgeInsets.symmetric(horizontal: 16)),
                  icon: const Icon(Ph.plus, size: 18),
                  label: const Text('Agregar', style: TextStyle(fontSize: 14)),
                ),
              ),
              const SizedBox(width: 8),
            ]),
          ),
          if (!_loading && _error == null && _cards.isNotEmpty) _filters(),
          Expanded(child: _content()),
        ]),
      ),
    );
  }

  Widget _content() {
    return Scaffold(
      backgroundColor: Colors.transparent,
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: Color(0xFF087A47)))
          : _error != null
              ? Center(child: Text('Error: $_error'))
              : RefreshIndicator(
                  onRefresh: _load,
                  color: const Color(0xFF087A47),
                  child: _cards.isEmpty
                      ? ListView(
                          padding: const EdgeInsets.fromLTRB(28, 56, 28, 120),
                          children: [
                            Center(
                              child: Container(
                                width: 96,
                                height: 96,
                                decoration: BoxDecoration(shape: BoxShape.circle, color: context.colors.brandSoft),
                                child: Icon(Ph.cardholder, size: 44, color: context.colors.brand),
                              ),
                            ),
                            const SizedBox(height: 24),
                            Text('Aún no tienes tarjetas',
                                textAlign: TextAlign.center,
                                style: displayStyle(size: 24, color: context.colors.textPrimary)),
                            const SizedBox(height: 8),
                            Text('Escanea el QR de un negocio o descubre tiendas cerca de ti para empezar a juntar sellos.',
                                textAlign: TextAlign.center,
                                style: TextStyle(color: context.colors.textMuted, fontSize: 15, height: 1.4)),
                            const SizedBox(height: 28),
                            ElevatedButton.icon(
                              onPressed: () => Navigator.of(context).pushNamed('/auth/claim'),
                              icon: const Icon(Ph.scan),
                              label: const Text('Escanear QR de un negocio'),
                            ),
                          ],
                        )
                      : ListView.builder(
                          padding: const EdgeInsets.fromLTRB(20, 8, 20, 120),
                          itemCount: _visible.length,
                          itemBuilder: (ctx, i) => _compactCard(_visible[i] as Map<String, dynamic>),
                        ),
                ),
    );
  }
}

/// Botones para agregar la tarjeta al Wallet del teléfono.
/// - Google Wallet: botón oficial de Google (SVG sin modificar).
/// - Apple Wallet: la insignia oficial de Apple (`assets/wallet/add_to_apple_wallet.svg`,
///   que Apple entrega bajo su licencia de arte de marketing). Mientras ese archivo no esté,
///   se muestra un botón negro provisional.
/// En iOS se muestra solo el de Apple, en Android solo el de Google; en web/escritorio ambos.
class _WalletButton extends StatelessWidget {
  final bool loading;
  final VoidCallback onApple;
  final VoidCallback onGoogle;
  const _WalletButton({required this.loading, required this.onApple, required this.onGoogle});

  @override
  Widget build(BuildContext context) {
    final platform = defaultTargetPlatform;
    final showApple = kIsWeb || platform == TargetPlatform.iOS || platform == TargetPlatform.macOS;
    final showGoogle = kIsWeb || platform != TargetPlatform.iOS && platform != TargetPlatform.macOS;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (loading)
        const SizedBox(height: 50, child: Center(child: SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5))))
      else ...[
        if (showApple) _AppleBadge(onTap: onApple),
        if (showApple && showGoogle) const SizedBox(height: 12),
        if (showGoogle)
          GestureDetector(
            onTap: onGoogle,
            child: Semantics(
              button: true,
              label: 'Agregar a Google Wallet',
              child: SvgPicture.asset('assets/wallet/add_to_google_wallet.svg', height: 52, fit: BoxFit.contain),
            ),
          ),
      ],
    ]);
  }
}

class _AppleBadge extends StatelessWidget {
  final VoidCallback onTap;
  const _AppleBadge({required this.onTap});

  Future<bool> _hasOfficialBadge() async {
    try {
      await rootBundle.load('assets/wallet/add_to_apple_wallet.svg');
      return true;
    } catch (_) {
      return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<bool>(
      future: _hasOfficialBadge(),
      builder: (context, snap) {
        if (snap.data == true) {
          return GestureDetector(
            onTap: onTap,
            child: Semantics(
              button: true,
              label: 'Agregar a Apple Wallet',
              child: SvgPicture.asset('assets/wallet/add_to_apple_wallet.svg', height: 52, fit: BoxFit.contain),
            ),
          );
        }
        // Provisional hasta contar con la insignia oficial de Apple.
        return GestureDetector(
          onTap: onTap,
          child: Container(
            height: 52,
            decoration: BoxDecoration(color: Colors.black, borderRadius: BorderRadius.circular(999)),
            child: const Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              Icon(Ph.wallet, color: Colors.white, size: 20),
              SizedBox(width: 8),
              Text('Agregar a Apple Wallet', style: TextStyle(color: Colors.white, fontWeight: FontWeight.w600, fontSize: 14)),
            ]),
          ),
        );
      },
    );
  }
}
