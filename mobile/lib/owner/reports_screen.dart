import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/app_colors.dart';
import '../core/env.dart';
import '../core/ph_icons.dart';
import '../core/theme.dart';
import '../data/mobile_api_client.dart';
import '../shared/ui.dart';

/// Reportes del negocio: los mismos totales que /reports en la web (sin datos personales).
class ReportsScreen extends StatefulWidget {
  const ReportsScreen({super.key});

  @override
  State<ReportsScreen> createState() => _ReportsScreenState();
}

const _dowShort = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const _dowLong = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];

class _ReportsScreenState extends State<ReportsScreen> {
  int _days = 30;
  /// null hasta que el servidor diga qué incluye el plan: mientras tanto no se muestran candados.
  List<int>? _periods;
  List<String> _sections = const [];
  Map<String, dynamic> _unlocks = const {};
  List<Map<String, dynamic>> _planTable = const [];
  String _planLabel = '';
  String _plan = '';
  Map<String, dynamic>? _report;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await MobileApiClient().get('/api/mobile/reports?days=$_days');
      if (!mounted) return;
      if (res is Map<String, dynamic> && res['report'] is Map<String, dynamic>) {
        setState(() {
          _report = res['report'] as Map<String, dynamic>;
          _periods = ((res['periods'] as List?) ?? const [7]).map((e) => (e as num).toInt()).toList();
          _sections = ((res['sections'] as List?) ?? const []).cast<String>();
          _unlocks = (res['unlocks'] as Map<String, dynamic>?) ?? const {};
          _planTable = ((res['plan_table'] as List?) ?? const []).cast<Map<String, dynamic>>();
          _planLabel = res['plan_label'] as String? ?? '';
          _plan = res['plan'] as String? ?? '';
          _days = (_report!['days'] as num?)?.toInt() ?? _days;
          _loading = false;
        });
      } else {
        setState(() {
          _error = (res is Map ? res['error'] as String? : null) ?? 'No se pudieron cargar tus reportes.';
          _loading = false;
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'No se pudieron cargar tus reportes. Revisa tu conexión.';
        _loading = false;
      });
    }
  }

  bool _has(String section) => _sections.contains(section);
  String _unlockPlan(String kind, String key) => ((_unlocks[kind] as Map?)?[key] as String?) ?? 'superior';
  static String _periodLabel(int d) => d == 365 ? '1 año' : '$d días';

  void _setDays(int d) {
    if (d == _days) return;
    if (_periods != null && !_periods!.contains(d)) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(
        content: Text('${_periodLabel(d)} está disponible desde el plan ${_unlockPlan('periods', '$d')}. '
            'Tu plan actual es $_planLabel; puedes cambiarlo en fidelitap.co.'),
      ));
      return;
    }
    setState(() => _days = d);
    _load();
  }

  int _n(Map<String, dynamic>? m, String k) => ((m?[k] as num?) ?? 0).toInt();

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Scaffold(
      backgroundColor: c.bg,
      appBar: AppBar(
        backgroundColor: c.bg,
        elevation: 0,
        title: Text('Reportes', style: displayStyle(size: 22, color: c.textPrimary)),
        actions: [
          IconButton(
            tooltip: 'Ver en la web',
            icon: const Icon(Ph.arrowSquareOut),
            onPressed: () => launchUrl(Uri.parse('${Env.apiBaseUrl}/reports?days=$_days'), mode: LaunchMode.externalApplication),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 32),
          children: [
            _periodPicker(c),
            if (_planLabel.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text('Plan $_planLabel', textAlign: TextAlign.center, style: TextStyle(color: c.textMuted, fontSize: 12, fontWeight: FontWeight.w700)),
              ),
            const SizedBox(height: 16),
            if (_loading && _report == null)
              const Padding(padding: EdgeInsets.only(top: 80), child: Center(child: CircularProgressIndicator()))
            else if (_error != null && _report == null)
              _message(c, _error!, retry: true)
            else if (_report != null)
              ..._content(c, _report!),
          ],
        ),
      ),
    );
  }

  Widget _periodPicker(AppColors c) {
    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(color: c.surface, borderRadius: BorderRadius.circular(999), border: Border.all(color: c.border)),
      child: Row(
        children: [7, 30, 90, 365].map((d) {
          final active = d == _days;
          final locked = _periods != null && !_periods!.contains(d);
          return Expanded(
            child: GestureDetector(
              onTap: () => _setDays(d),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 150),
                padding: const EdgeInsets.symmetric(vertical: 10),
                decoration: BoxDecoration(color: active ? c.brand : Colors.transparent, borderRadius: BorderRadius.circular(999)),
                child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                  if (locked) ...[Icon(Ph.lock, size: 13, color: c.textMuted), const SizedBox(width: 4)],
                  Text(_periodLabel(d),
                      style: TextStyle(
                        color: active ? c.onBrand : (locked ? c.textMuted : c.textPrimary),
                        fontWeight: FontWeight.w800,
                        fontSize: 13,
                      )),
                ]),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }

  Widget _locked(AppColors c, String title, String section) => AppCard(
        padding: const EdgeInsets.all(16),
        child: Row(children: [
          Icon(Ph.lock, color: c.textMuted, size: 22),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w800, fontSize: 15)),
              const SizedBox(height: 2),
              Text('Disponible desde el plan ${_unlockPlan('sections', section)}.', style: TextStyle(color: c.textMuted, fontSize: 13)),
            ]),
          ),
        ]),
      );

  Widget _message(AppColors c, String text, {bool retry = false}) => Padding(
        padding: const EdgeInsets.only(top: 60),
        child: Column(children: [
          Icon(Ph.sparkle, color: c.textMuted, size: 32),
          const SizedBox(height: 10),
          Text(text, textAlign: TextAlign.center, style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w700)),
          if (retry) ...[
            const SizedBox(height: 12),
            SizedBox(width: 180, child: ElevatedButton(onPressed: _load, child: const Text('Reintentar'))),
          ],
        ]),
      );

  List<Widget> _content(AppColors c, Map<String, dynamic> r) {
    final s = r['summary'] as Map<String, dynamic>?;
    final p = r['previous'] as Map<String, dynamic>?;
    if (_n(s, 'total_customers') == 0) {
      return [_message(c, 'Aún no hay datos. Cuando tus clientes activen su tarjeta y les des sellos, aquí verás cómo crece tu negocio.')];
    }
    final active = _n(s, 'active_customers');
    final returning = _n(s, 'returning_customers');
    final rate = active > 0 ? (returning * 100 / active).round() : 0;
    final prevActive = _n(p, 'active_customers');
    final prevRate = prevActive > 0 ? (_n(p, 'returning_customers') * 100 / prevActive).round() : 0;

    final weekday = ((r['by_weekday'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final hours = ((r['by_hour'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final daily = ((r['daily'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final cards = ((r['by_card'] as List?) ?? const []).cast<Map<String, dynamic>>();
    final seg = r['segments'] as Map<String, dynamic>?;
    final prog = r['progress'] as Map<String, dynamic>?;

    Map<String, dynamic>? top(List<Map<String, dynamic>> l) {
      if (l.isEmpty) return null;
      final t = l.reduce((a, b) => _n(b, 'stamps') > _n(a, 'stamps') ? b : a);
      return _n(t, 'stamps') > 0 ? t : null;
    }

    final topDow = top(weekday);
    final topHour = top(hours);
    final near = cards.fold<int>(0, (a, x) => a + _n(x, 'near_reward'));
    final tips = !_has('insights') ? const <String>[] : <String>[
      if (topDow != null) 'Tus clientes vienen más los ${_dowLong[_n(topDow, 'dow')]}.',
      if (topHour != null) 'La hora con más visitas es a las ${_n(topHour, 'hour')}:00.',
      if (near > 0) '$near ${near == 1 ? 'cliente está' : 'clientes están'} a 1 o 2 sellos de su premio.',
      if (_n(seg, 'at_risk') > 0) '${_n(seg, 'at_risk')} ${_n(seg, 'at_risk') == 1 ? 'cliente no viene' : 'clientes no vienen'} hace más de un mes.',
      if (_n(prog, 'ready') > 0) '${_n(prog, 'ready')} ${_n(prog, 'ready') == 1 ? 'premio está listo' : 'premios están listos'} para entregar.',
    ];

    // En 90 días se agrupa por semana para que las barras se lean.
    final series = <(String, int)>[];
    const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    if (_days == 365) {
      final byMonth = <String, int>{};
      for (final d in daily) {
        final k = (d['date'] as String).substring(0, 7);
        byMonth[k] = (byMonth[k] ?? 0) + _n(d, 'stamps');
      }
      byMonth.forEach((k, v) => series.add(('${months[int.parse(k.substring(5)) - 1]} ${k.substring(2, 4)}', v)));
    } else if (_days == 90) {
      for (var i = 0; i < daily.length; i += 7) {
        final chunk = daily.sublist(i, (i + 7).clamp(0, daily.length));
        series.add(((chunk.first['date'] as String).substring(5), chunk.fold<int>(0, (a, d) => a + _n(d, 'stamps'))));
      }
    } else {
      for (final d in daily) {
        final date = d['date'] as String;
        final label = _days == 7 ? _dowShort[DateTime.parse('${date}T12:00:00Z').weekday % 7] : date.substring(8);
        series.add((label, _n(d, 'stamps')));
      }
    }

    return [
      GridView.count(
        crossAxisCount: 2,
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
        childAspectRatio: 1.25,
        children: [
          _Kpi(icon: Ph.checkCircle, label: 'Sellos dados', value: _n(s, 'stamps'), prev: _n(p, 'stamps')),
          _Kpi(icon: Ph.userPlus, label: 'Clientes nuevos', value: _n(s, 'new_customers'), prev: _n(p, 'new_customers')),
          _Kpi(icon: Ph.gift, label: 'Premios canjeados', value: _n(s, 'rewards'), prev: _n(p, 'rewards')),
          _Kpi(icon: Ph.trendUp, label: 'Tasa de retorno', value: rate, prev: prevRate, suffix: '%', showPrevAsText: true),
        ],
      ),
      const SizedBox(height: 6),
      Text('${_days == 365 ? 'Comparado con el año anterior' : 'Comparado con los $_days días anteriores'}. Tasa de retorno: clientes que volvieron 2 días o más.',
          style: TextStyle(color: c.textMuted, fontSize: 12)),
      if (!_has('insights')) ...[
        const SizedBox(height: 20),
        _locked(c, 'Lo que dicen tus datos', 'insights'),
      ],
      if (tips.isNotEmpty) ...[
        const SizedBox(height: 20),
        AppCard(
          padding: const EdgeInsets.all(16),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(Ph.sparkle, color: c.brand, size: 18),
              const SizedBox(width: 6),
              Text('Lo que dicen tus datos', style: displayStyle(size: 17, color: c.textPrimary)),
            ]),
            const SizedBox(height: 8),
            ...tips.map((t) => Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text('•  $t', style: TextStyle(color: c.textPrimary, fontSize: 14)),
                )),
          ]),
        ),
      ],
      const SizedBox(height: 20),
      _ChartCard(
        title: _days == 365 ? 'Sellos por mes' : _days == 90 ? 'Sellos por semana' : 'Sellos por día',
        subtitle: '${_n(s, 'stamps')} sellos · ${_n(s, 'active_customers')} clientes',
        bars: series,
      ),
      const SizedBox(height: 16),
      if (!_has('weekday')) _locked(c, 'Días y horas con más visitas', 'weekday') else _ChartCard(
        title: 'Días con más visitas',
        bars: weekday.map((d) => (_dowShort[_n(d, 'dow')], _n(d, 'stamps'))).toList(),
        highlight: topDow != null ? _dowShort[_n(topDow, 'dow')] : null,
        height: 110,
      ),
      if (_has('hours')) ...[const SizedBox(height: 16), _ChartCard(
        title: 'Horas con más visitas',
        bars: hours.where((h) => _n(h, 'hour') >= 6).map((h) => ('${_n(h, 'hour')}', _n(h, 'stamps'))).toList(),
        highlight: topHour != null ? '${_n(topHour, 'hour')}' : null,
        height: 110,
      )],
      const SizedBox(height: 16),
      if (!_has('segments')) _locked(c, 'Tus clientes', 'segments') else AppCard(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Tus clientes', style: displayStyle(size: 17, color: c.textPrimary)),
          const SizedBox(height: 2),
          Text('Según su última visita', style: TextStyle(color: c.textMuted, fontSize: 12)),
          const SizedBox(height: 12),
          Row(children: [
            _Segment(value: _n(seg, 'active'), label: 'Activos\n≤30 días', color: c.brand),
            _Segment(value: _n(seg, 'at_risk'), label: 'En riesgo\n31–60 días', color: const Color(0xFFF59E0B)),
            _Segment(value: _n(seg, 'inactive'), label: 'Inactivos\n+60 días', color: c.textMuted),
          ]),
        ]),
      ),
      const SizedBox(height: 16),
      if (!_has('progress')) _locked(c, 'Progreso hacia el premio y tarjetas más usadas', 'progress') else AppCard(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Progreso hacia el premio', style: displayStyle(size: 17, color: c.textPrimary)),
          const SizedBox(height: 10),
          ...[
            ('Recién empiezan', _n(prog, 'p0_25')),
            ('Van en camino', _n(prog, 'p25_50')),
            ('Más de la mitad', _n(prog, 'p50_75')),
            ('Casi lo logran', _n(prog, 'p75_100')),
            ('Premio listo', _n(prog, 'ready')),
          ].map((row) {
            final total = [_n(prog, 'p0_25'), _n(prog, 'p25_50'), _n(prog, 'p50_75'), _n(prog, 'p75_100'), _n(prog, 'ready')]
                .fold<int>(0, (a, b) => a + b);
            return Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Row(children: [
                SizedBox(width: 120, child: Text(row.$1, style: TextStyle(color: c.textMuted, fontSize: 13))),
                Expanded(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(99),
                    child: LinearProgressIndicator(
                      value: total == 0 ? 0 : row.$2 / total,
                      minHeight: 8,
                      backgroundColor: c.surfaceAlt,
                      color: c.brand,
                    ),
                  ),
                ),
                SizedBox(width: 32, child: Text('${row.$2}', textAlign: TextAlign.right, style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w700))),
              ]),
            );
          }),
        ]),
      ),
      if (_has('cards')) ...[
      const SizedBox(height: 16),
      Text('Tarjetas más usadas', style: displayStyle(size: 17, color: c.textPrimary)),
      const SizedBox(height: 8),
      ...cards.map((card) => Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: AppCard(
              padding: const EdgeInsets.all(14),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(card['name'] as String? ?? '', style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w800, fontSize: 15)),
                const SizedBox(height: 4),
                Text(
                  '${_n(card, 'customers')} clientes · ${_n(card, 'stamps')} sellos · ${_n(card, 'rewards')} premios · ${_n(card, 'near_reward')} a 1–2 sellos',
                  style: TextStyle(color: c.textMuted, fontSize: 12),
                ),
                const SizedBox(height: 8),
                Row(children: [
                  Expanded(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(
                        value: _n(card, 'avg_progress_pct') / 100,
                        minHeight: 6,
                        backgroundColor: c.surfaceAlt,
                        color: c.brand,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Text('${_n(card, 'avg_progress_pct')}% promedio', style: TextStyle(color: c.textMuted, fontSize: 12)),
                ]),
              ]),
            ),
          )),
      ],
      if (_planTable.isNotEmpty) ...[
        const SizedBox(height: 20),
        Text('Reportes por plan', style: displayStyle(size: 17, color: c.textPrimary)),
        const SizedBox(height: 8),
        ..._planTable.map((f) {
          final current = f['plan'] == _plan;
          return Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: current ? c.brandSoft : c.surface,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: current ? c.brand : c.border),
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Text(f['label'] as String? ?? '', style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w800, fontSize: 15)),
                if (current) ...[
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                    decoration: BoxDecoration(color: c.brand, borderRadius: BorderRadius.circular(99)),
                    child: Text('Tu plan', style: TextStyle(color: c.onBrand, fontSize: 11, fontWeight: FontWeight.w800)),
                  ),
                ],
              ]),
              const SizedBox(height: 4),
              ...((f['items'] as List?) ?? const []).map((i) => Text('•  $i', style: TextStyle(color: c.textMuted, fontSize: 13))),
            ]),
          );
        }),
      ],
      const SizedBox(height: 8),
      Text('Solo se muestran totales de tu negocio, sin datos personales de tus clientes. Hora de Colombia.',
          style: TextStyle(color: c.textMuted, fontSize: 11)),
    ];
  }
}

class _Kpi extends StatelessWidget {
  const _Kpi({required this.icon, required this.label, required this.value, required this.prev, this.suffix = '', this.showPrevAsText = false});
  final IconData icon;
  final String label;
  final int value;
  final int prev;
  final String suffix;
  final bool showPrevAsText;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    Widget delta;
    if (showPrevAsText) {
      delta = Text('antes $prev$suffix', style: TextStyle(color: c.textMuted, fontSize: 11, fontWeight: FontWeight.w700));
    } else if (prev == 0) {
      delta = Text(value > 0 ? 'nuevo' : '—', style: TextStyle(color: c.textMuted, fontSize: 11, fontWeight: FontWeight.w700));
    } else {
      final pct = ((value - prev) * 100 / prev).round();
      final up = pct >= 0;
      delta = Text('${up ? '▲' : '▼'} ${pct.abs()}%',
          style: TextStyle(color: up ? c.brand : c.coral, fontSize: 11, fontWeight: FontWeight.w800));
    }
    return AppCard(
      padding: const EdgeInsets.all(14),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Icon(icon, color: c.brand, size: 20), delta]),
        const Spacer(),
        Text('$value$suffix', style: displayStyle(size: 28, color: c.textPrimary)),
        const SizedBox(height: 2),
        Text(label, style: TextStyle(color: c.textMuted, fontSize: 12, fontWeight: FontWeight.w600)),
      ]),
    );
  }
}

class _ChartCard extends StatelessWidget {
  const _ChartCard({required this.title, required this.bars, this.subtitle, this.highlight, this.height = 140});
  final String title;
  final String? subtitle;
  final List<(String, int)> bars;
  final String? highlight;
  final double height;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    final max = bars.fold<int>(1, (a, b) => b.$2 > a ? b.$2 : a);
    // Con muchas barras se muestran solo algunas etiquetas para que no se encimen.
    final every = bars.length > 16 ? (bars.length / 8).ceil() : 1;
    return AppCard(
      padding: const EdgeInsets.all(16),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title, style: displayStyle(size: 17, color: c.textPrimary)),
        if (subtitle != null) Text(subtitle!, style: TextStyle(color: c.textMuted, fontSize: 12)),
        const SizedBox(height: 14),
        SizedBox(
          height: height + 18,
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              for (var i = 0; i < bars.length; i++)
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 1.5),
                    child: Column(mainAxisAlignment: MainAxisAlignment.end, children: [
                      Container(
                        height: bars[i].$2 == 0 ? 3 : (bars[i].$2 / max * height).clamp(6, height).toDouble(),
                        decoration: BoxDecoration(
                          color: bars[i].$2 == 0 ? c.border : (bars[i].$1 == highlight ? c.brand : c.brandSoft),
                          borderRadius: BorderRadius.circular(4),
                        ),
                      ),
                      const SizedBox(height: 4),
                      SizedBox(
                        height: 14,
                        child: i % every == 0
                            ? FittedBox(child: Text(bars[i].$1, style: TextStyle(color: c.textMuted, fontSize: 10, fontWeight: FontWeight.w700)))
                            : null,
                      ),
                    ]),
                  ),
                ),
            ],
          ),
        ),
      ]),
    );
  }
}

class _Segment extends StatelessWidget {
  const _Segment({required this.value, required this.label, required this.color});
  final int value;
  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final c = context.colors;
    return Expanded(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('$value', style: displayStyle(size: 24, color: c.textPrimary)),
        const SizedBox(height: 2),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Container(width: 8, height: 8, decoration: BoxDecoration(color: color, shape: BoxShape.circle)),
          ),
          const SizedBox(width: 4),
          Expanded(child: Text(label, style: TextStyle(color: c.textMuted, fontSize: 11))),
        ]),
      ]),
    );
  }
}
