import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show rootBundle;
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

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load();
    // Los sellos se actualizan solos: refresco silencioso cada 15 s mientras la pantalla está abierta.
    _poll = Timer.periodic(const Duration(seconds: 15), (_) => _load(silent: true));
  }

  @override
  void dispose() {
    _poll?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _load(silent: true);
  }

  Future<void> _load({bool silent = false}) async {
    if (!mounted) return;
    if (!silent) setState(() { _loading = true; _error = null; });
    try {
      final res = await MobileApiClient().get('/api/mobile/customer-cards');
      if (!mounted) return;
      setState(() {
        _cards = res['cards'] as List<dynamic>? ?? [];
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
    if (!multiRewards || rawRewards.isEmpty) return const SizedBox.shrink();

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

  static bool _hasReward(Map<String, dynamic> c) {
    final st = c['status'] as String? ?? 'active';
    return st == 'ready_to_claim';
  }

  static bool _expiresSoon(Map<String, dynamic> c) {
    final lc = c['loyalty_cards'] as Map<String, dynamic>? ?? {};
    final exp = DateTime.tryParse(lc['expires_at'] as String? ?? '');
    return exp != null && exp.difference(DateTime.now()).inDays <= 30;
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
    final reward = _hasReward(card);
    final icon = design['stamp_icon'] as String? ?? 'ph:star';
    final bizName = biz['name'] as String? ?? '';
    final logo = design['logo_url'] as String?;
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        GestureDetector(
          onTap: () => _openDetail(card['id'] as String),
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
                      child: Text(reward ? '¡PREMIO!' : '$current/$total',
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
                ]),
              ),
            ]),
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
                _buildRewardProgress(lc, design, current),
                const SizedBox(height: 16),
                Text(
                  _hasReward(card)
                      ? 'Completaste la tarjeta. Muestra tu código en el negocio para reclamar el premio.'
                      : 'Te falta${left == 1 ? '' : 'n'} $left sello${left == 1 ? '' : 's'} para ${lc['benefit_description'] ?? 'tu premio'}.',
                  style: TextStyle(color: c.textSecondary, fontSize: 14, height: 1.4),
                ),
                const SizedBox(height: 18),
                _WalletButton(
                  loading: _walletLoading.contains(cardId),
                  onApple: () => _addToWallet(cardId, lc['name'] as String? ?? 'Tarjeta', apple: true),
                  onGoogle: () => _addToWallet(cardId, lc['name'] as String? ?? 'Tarjeta', apple: false),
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
