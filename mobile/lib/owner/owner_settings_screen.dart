import 'package:flutter/material.dart';
import '../core/ph_icons.dart';
import 'package:geolocator/geolocator.dart';
import '../data/mobile_api_client.dart';
import '../core/theme_controller.dart';
import '../core/app_colors.dart';
import '../core/theme.dart';
import '../core/business_categories.dart';
import 'nearby_stores_screen.dart';
import '../shared/account_section.dart';
import 'campaigns_screen.dart';
import 'poster_screen.dart';
import '../core/session_role.dart';
import '../core/colombia.dart';
import '../shared/role_switch_button.dart';

class OwnerSettingsScreen extends StatefulWidget {
  const OwnerSettingsScreen({super.key});
  @override
  State<OwnerSettingsScreen> createState() => _OwnerSettingsScreenState();
}

class _OwnerSettingsScreenState extends State<OwnerSettingsScreen> {
  final _name = TextEditingController();
  final _address = TextEditingController();
  final _description = TextEditingController();
  final _whatsapp = TextEditingController();
  final _instagram = TextEditingController();
  final _geofenceMessageCtrl = TextEditingController();
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _success;
  int _cooldown = 0;
  String _plan = 'free';
  String? _category;
  String? _department;
  String _city = '';
  List<String> _planFeatures = [];
  double? _lat;
  double? _lng;
  bool _locating = false;

  // Geofence state
  bool _geofenceEnabled = false;
  int _geofenceRadiusM = 300;
  int _geofenceCooldownH = 24;
  int _quietHoursStart = 22;
  int _quietHoursEnd = 6;

  static const _cooldownOptions = [
    (label: 'Sin espera', value: 0),
    (label: '1 minuto', value: 60),
    (label: '5 minutos', value: 300),
    (label: '15 minutos', value: 900),
    (label: '1 hora', value: 3600),
    (label: '1 día', value: 86400),
  ];

  static const _geoCooldownOptions = [
    (label: '1 hora', value: 1),
    (label: '6 horas', value: 6),
    (label: '12 horas', value: 12),
    (label: '24 horas', value: 24),
  ];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _name.dispose();
    _address.dispose();
    _description.dispose();
    _whatsapp.dispose();
    _instagram.dispose();
    _geofenceMessageCtrl.dispose();
    _rev.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final s = await MobileApiClient().getSettings();
      setState(() {
        _name.text = s.name;
        _address.text = s.address ?? '';
        _description.text = s.description ?? '';
        _whatsapp.text = s.whatsapp ?? '';
        _instagram.text = s.instagram ?? '';
        _category = s.category;
        _department = s.department;
        _city = s.city ?? '';
        _planFeatures = s.planFeatures;
        _lat = s.latitude;
        _lng = s.longitude;
        _cooldown = s.stampCooldownSeconds;
        _plan = s.plan;
        _geofenceEnabled = s.geofenceEnabled;
        _geofenceRadiusM = s.geofenceRadiusM;
        _geofenceMessageCtrl.text = s.geofenceMessage;
        _geofenceCooldownH = s.geofenceCooldownH;
        _quietHoursStart = s.quietHoursStart;
        _quietHoursEnd = s.quietHoursEnd;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Error al cargar ajustes';
        _loading = false;
      });
    }
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
      _success = null;
    });
    try {
      final body = <String, dynamic>{
        'name': _name.text.trim(),
        'address': _address.text.trim().isEmpty ? null : _address.text.trim(),
        'category': _category,
        'description': _description.text.trim(),
        'whatsapp': _whatsapp.text.trim(),
        'instagram': _instagram.text.trim(),
        'department': _department,
        'city': _city.trim().isEmpty ? null : _city.trim(),
        if (_lat != null && _lng != null) ...{'latitude': _lat, 'longitude': _lng},
        'stamp_cooldown_seconds': _cooldown,
      };
      if (_isPro) {
        body['geofence_enabled'] = _geofenceEnabled;
        body['geofence_radius_m'] = _geofenceRadiusM;
        body['geofence_message'] = _geofenceMessageCtrl.text.trim().isEmpty ? null : _geofenceMessageCtrl.text.trim();
        body['geofence_cooldown_h'] = _geofenceCooldownH;
        body['quiet_hours_start'] = _quietHoursStart;
        body['quiet_hours_end'] = _quietHoursEnd;
      }
      final res = await MobileApiClient().patch('/api/mobile/settings', body);
      if (res.containsKey('error')) {
        setState(() {
          _error = res['error'] as String? ?? 'Error al guardar';
          _saving = false;
        });
        return;
      }
      setState(() {
        _success = 'Ajustes guardados';
        _saving = false;
      });
    } catch (e) {
      setState(() {
        _error = 'Error de conexión';
        _saving = false;
      });
    }
  }

  Future<void> _useMyLocation() async {
    setState(() {
      _locating = true;
      _error = null;
    });
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever) {
        setState(() {
          _error = 'Activa el permiso de ubicación para fijar la ubicación de tu negocio';
          _locating = false;
        });
        return;
      }
      final pos = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.high));
      setState(() {
        _lat = pos.latitude;
        _lng = pos.longitude;
        _locating = false;
      });
    } catch (e) {
      setState(() {
        _error = 'No se pudo obtener la ubicación';
        _locating = false;
      });
    }
  }

  String _fmt(int h) => '${h.toString().padLeft(2, '0')}:00';

  Future<void> _pickTime(bool isStart) async {
    final picked = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: isStart ? _quietHoursStart : _quietHoursEnd, minute: 0),
    );
    if (picked != null) {
      setState(() {
        if (isStart) {
          _quietHoursStart = picked.hour;
        } else {
          _quietHoursEnd = picked.hour;
        }
      });
    }
  }

  bool get _isPro => ['pro', 'premium'].contains(_plan);

  Future<void> _logout() async {
    await signOutAndReset();
    if (mounted) Navigator.of(context).pushNamedAndRemoveUntil('/', (route) => false);
  }

  @override
  void setState(VoidCallback fn) {
    super.setState(fn);
    _rev.value++;
  }

  final _rev = ValueNotifier<int>(0);

  String get _cooldownLabel => _cooldownOptions.firstWhere((o) => o.value == _cooldown, orElse: () => _cooldownOptions.first).label;

  Future<void> _open(String title, List<Widget> Function() content, {bool saves = true}) {
    setState(() {
      _error = null;
      _success = null;
    });
    return Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => ValueListenableBuilder<int>(
          valueListenable: _rev,
          builder: (ctx, _, _) => Scaffold(
            appBar: AppBar(title: Text(title)),
            body: SafeArea(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
                children: [
                  ...content(),
                  if (saves) ...[
                    const SizedBox(height: 24),
                    if (_error != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Text(_error!, style: const TextStyle(color: Colors.redAccent)),
                      ),
                    if (_success != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Text(_success!, style: const TextStyle(color: Color(0xFF087A47))),
                      ),
                    ElevatedButton(
                      onPressed: _saving ? null : _save,
                      child: _saving
                          ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Text('Guardar'),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _businessSection() => [
    _field('Nombre del negocio', _name),
    const SizedBox(height: 12),
    Text('Región del negocio', style: TextStyle(color: context.colors.textPrimary, fontSize: 13, fontWeight: FontWeight.w600)),
    const SizedBox(height: 4),
    Text('Así te encuentran los clientes que buscan tiendas en su ciudad.', style: TextStyle(color: context.colors.textMuted, fontSize: 12)),
    const SizedBox(height: 8),
    DropdownButtonFormField<String>(
      initialValue: colombiaRegions.containsKey(_department) ? _department : null,
      isExpanded: true,
      decoration: _inputDeco('Departamento'),
      items: colombiaDepartments.map((d) => DropdownMenuItem(value: d, child: Text(d))).toList(),
      onChanged: (v) => setState(() {
        if (v != _department && !citiesOf(v).contains(_city)) _city = '';
        _department = v;
      }),
    ),
    const SizedBox(height: 12),
    // La ciudad se elige de la lista del departamento o se escribe si no aparece.
    Autocomplete<String>(
      key: ValueKey('city-$_department'),
      initialValue: TextEditingValue(text: _city),
      optionsBuilder: (value) {
        final q = value.text.trim().toLowerCase();
        final options = citiesOf(_department);
        return q.isEmpty ? options : options.where((c) => c.toLowerCase().contains(q));
      },
      onSelected: (v) => setState(() => _city = v),
      fieldViewBuilder: (context, controller, focusNode, onSubmit) => TextField(
        controller: controller,
        focusNode: focusNode,
        maxLength: 80,
        textCapitalization: TextCapitalization.words,
        onChanged: (v) => _city = v,
        decoration: _inputDeco('Ciudad o municipio').copyWith(counterText: ''),
      ),
    ),
    const SizedBox(height: 12),
    _field('Dirección', _address),
    const SizedBox(height: 12),
    DropdownButtonFormField<String>(
      initialValue: _category,
      decoration: _inputDeco('Categoría'),
      items: businessCategories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
      onChanged: (v) => setState(() => _category = v),
    ),
    const SizedBox(height: 20),
    Text('Sobre tu tienda', style: TextStyle(color: context.colors.textPrimary, fontSize: 13, fontWeight: FontWeight.w600)),
    const SizedBox(height: 2),
    Text('Opcional. Lo ven tus clientes al tocar tu tienda en Tiendas cercanas.',
        style: TextStyle(color: context.colors.textMuted, fontSize: 12)),
    const SizedBox(height: 10),
    TextField(
      controller: _description,
      maxLength: 160,
      minLines: 2,
      maxLines: 3,
      textCapitalization: TextCapitalization.sentences,
      decoration: _inputDeco('Descripción corta').copyWith(hintText: 'Café de especialidad y postres caseros, a una cuadra del parque.'),
    ),
    const SizedBox(height: 8),
    TextField(
      controller: _whatsapp,
      keyboardType: TextInputType.phone,
      decoration: _inputDeco('WhatsApp').copyWith(hintText: '300 123 4567'),
    ),
    const SizedBox(height: 12),
    TextField(
      controller: _instagram,
      autocorrect: false,
      decoration: _inputDeco('Instagram').copyWith(hintText: '@tutienda'),
    ),
    const SizedBox(height: 12),
    Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: context.colors.surfaceAlt,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: context.colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            _lat != null && _lng != null
                ? 'Ubicación fijada: ${_lat!.toStringAsFixed(5)}, ${_lng!.toStringAsFixed(5)}'
                : 'Sin ubicación GPS todavía',
            style: TextStyle(color: context.colors.textPrimary, fontSize: 13, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 4),
          Text(
            _isPro
                ? 'Se usa para ordenarte por cercanía en "Tiendas cercanas" y para las alertas de proximidad. Guarda los cambios al terminar.'
                : 'Solo se usa con plan Pro o Premium (Tiendas cercanas y alertas de proximidad).',
            style: TextStyle(color: context.colors.textMuted, fontSize: 12),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: _locating ? null : _useMyLocation,
            icon: _locating
                ? const SizedBox(width: 16, height: 16, child: CircularProgressIndicator(strokeWidth: 2))
                : const Icon(Ph.crosshair, size: 18),
            label: const Text('Usar mi ubicación actual'),
          ),
        ],
      ),
    ),
  ];

  List<Widget> _cooldownSection() => [
    Text(
      'Cuánto debe esperar un cliente para recibir otro sello en la misma tarjeta. Evita sellos repetidos por error.',
      style: TextStyle(color: context.colors.textMuted, fontSize: 13),
    ),
    const SizedBox(height: 16),
    DropdownButtonFormField<int>(
      initialValue: _cooldown,
      decoration: _inputDeco('Tiempo entre sellos'),
      items: _cooldownOptions.map((o) => DropdownMenuItem(value: o.value, child: Text(o.label))).toList(),
      onChanged: (v) => setState(() => _cooldown = v ?? 0),
    ),
  ];

  List<Widget> _geofenceSection() => [
    if (!_isPro)
      _proBadge()
    else ...[
      SwitchListTile(
        value: _geofenceEnabled,
        onChanged: (v) => setState(() => _geofenceEnabled = v),
        title: const Text('Activar notificaciones al acercarse'),
        subtitle: const Text('El cliente recibe un push al entrar al radio'),
        contentPadding: EdgeInsets.zero,
      ),
      if (_geofenceEnabled) ...[
        const SizedBox(height: 16),
        Text('Radio de detección', style: TextStyle(fontSize: 13, color: context.colors.textSecondary)),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          children: [100, 300, 500]
              .map(
                (r) => ChoiceChip(
                  label: Text('${r}m'),
                  selected: _geofenceRadiusM == r,
                  onSelected: (_) => setState(() => _geofenceRadiusM = r),
                ),
              )
              .toList(),
        ),
        const SizedBox(height: 16),
        TextField(controller: _geofenceMessageCtrl, decoration: _inputDeco('Mensaje personalizado (opcional)'), maxLength: 120),
        const SizedBox(height: 16),
        Text('Sin notificaciones de noche', style: TextStyle(fontSize: 13, color: context.colors.textSecondary)),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(onPressed: () => _pickTime(true), child: Text('Desde ${_fmt(_quietHoursStart)}')),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: OutlinedButton(onPressed: () => _pickTime(false), child: Text('Hasta ${_fmt(_quietHoursEnd)}')),
            ),
          ],
        ),
        const SizedBox(height: 16),
        DropdownButtonFormField<int>(
          initialValue: _geoCooldownOptions.any((o) => o.value == _geofenceCooldownH) ? _geofenceCooldownH : 24,
          decoration: _inputDeco('Tiempo entre notificaciones'),
          items: _geoCooldownOptions.map((o) => DropdownMenuItem(value: o.value, child: Text(o.label))).toList(),
          onChanged: (v) => setState(() => _geofenceCooldownH = v ?? 24),
        ),
      ],
    ],
  ];

  List<Widget> _planSection() => [
    Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: context.colors.surfaceAlt,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: context.colors.border),
      ),
      child: Row(
        children: [
          // Sin enlaces de compra: Apple (3.1.1) y Google Play no permiten llevar a pagar
          // fuera de la tienda. El plan se gestiona en la web.
          Expanded(
            child: Text(
              'Plan ${_plan[0].toUpperCase()}${_plan.substring(1)}',
              style: TextStyle(color: context.colors.textSecondary, fontSize: 13),
            ),
          ),
        ],
      ),
    ),
    if (_planFeatures.isNotEmpty) ...[
      const SizedBox(height: 10),
      ..._planFeatures.map(
        (f) => Padding(
          padding: const EdgeInsets.only(bottom: 4),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Ph.check, size: 14, color: Color(0xFF087A47)),
              const SizedBox(width: 6),
              Expanded(
                child: Text(f, style: TextStyle(color: context.colors.textSecondary, fontSize: 12)),
              ),
            ],
          ),
        ),
      ),
    ],
    if (!_isPro) ...[
      const SizedBox(height: 10),
      Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(color: const Color(0xFFFBBF24).withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10)),
        child: Text(
          'Los planes Pro y Premium incluyen aparecer en "Tiendas cercanas" y enviar notificaciones push a tus clientes.',
          style: TextStyle(color: context.colors.textSecondary, fontSize: 12),
        ),
      ),
    ],
  ];

  Future<void> _openPoster() async {
    try {
      final cards = await MobileApiClient().getCards();
      if (!mounted) return;
      if (cards.isEmpty) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Primero crea una tarjeta para tener tu cartel')));
        return;
      }
      var card = cards.first;
      if (cards.length > 1) {
        final picked = await showModalBottomSheet<LoyaltyCardModel>(
          context: context,
          builder: (ctx) => SafeArea(
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 8),
                child: Text('¿De qué tarjeta?', style: displayStyle(size: 20, color: ctx.colors.textPrimary)),
              ),
              for (final cd in cards)
                ListTile(leading: const Icon(Ph.qrCode), title: Text(cd.name), onTap: () => Navigator.of(ctx).pop(cd)),
              const SizedBox(height: 8),
            ]),
          ),
        );
        if (picked == null || !mounted) return;
        card = picked;
      }
      await Navigator.of(context).push(MaterialPageRoute(builder: (_) => PosterScreen(cardId: card.id, cardName: card.name)));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('No se pudieron cargar tus tarjetas')));
      }
    }
  }

  Widget _row(IconData icon, String title, String subtitle, VoidCallback onTap, {Widget? trailing}) {
    final c = context.colors;
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: c.border),
              ),
              child: Icon(icon, size: 20, color: c.textPrimary),
            ),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: TextStyle(color: c.textPrimary, fontWeight: FontWeight.w700, fontSize: 15),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: c.textMuted, fontSize: 12),
                  ),
                ],
              ),
            ),
            trailing ?? Icon(Ph.caretRight, color: c.textMuted),
          ],
        ),
      ),
    );
  }

  Widget _group(List<Widget> rows) {
    final c = context.colors;
    final children = <Widget>[];
    for (var i = 0; i < rows.length; i++) {
      if (i > 0) children.add(Divider(height: 1, indent: 70, color: c.divider));
      children.add(rows[i]);
    }
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: c.surface,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: c.border),
      ),
      child: Column(children: children),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    final planName = '${_plan[0].toUpperCase()}${_plan.substring(1)}';

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 120),
          children: [
            Padding(
              padding: const EdgeInsets.only(bottom: 20),
              child: Text('Ajustes', style: displayStyle(size: 28, color: context.colors.textPrimary)),
            ),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(_error!, style: const TextStyle(color: Colors.redAccent)),
              ),
            _sectionHeader('Negocio'),
            _group([
              _row(
                Ph.storefront,
                'Datos del negocio',
                [_name.text, ?_category].where((t) => t.isNotEmpty).join(' · '),
                () => _open('Datos del negocio', _businessSection),
              ),
              _row(
                Ph.mapPin,
                'Tiendas cercanas',
                _isPro ? 'Cómo te encuentran clientes nuevos' : 'Plan Pro o Premium',
                () => Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => NearbyStoresScreen(
                      onEditBusiness: () => _open('Datos del negocio', _businessSection),
                      onOpenPlan: () => _open('Plan ${_plan[0].toUpperCase()}${_plan.substring(1)}', _planSection, saves: false),
                    ),
                  ),
                ),
              ),
              _row(Ph.timer, 'Tiempo entre sellos', _cooldownLabel, () => _open('Tiempo entre sellos', _cooldownSection)),
              _row(
                Ph.navigationArrow,
                'Avisos de cercanía',
                !_isPro ? 'Plan Pro o Premium' : (_geofenceEnabled ? 'Activos · ${_geofenceRadiusM}m' : 'Apagados'),
                () => _open('Avisos de cercanía', _geofenceSection, saves: _isPro),
              ),
              _row(Ph.qrCode, 'Cartel con QR', 'Para imprimir o mostrar en el celular', _openPoster),
              _row(
                Ph.megaphone,
                'Campañas a clientes',
                _isPro ? 'Envía promociones a tus clientes' : 'Plan Pro o Premium',
                () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const CampaignsScreen())),
              ),
            ]),
            const SizedBox(height: 24),
            _sectionHeader('App'),
            _group([
              ListenableBuilder(
                listenable: themeController,
                builder: (context, _) => _row(
                  themeController.isDark ? Ph.moon : Ph.sun,
                  'Tema oscuro',
                  themeController.isDark ? 'Activado' : 'Desactivado',
                  () => themeController.setDark(!themeController.isDark),
                  trailing: Switch(value: themeController.isDark, onChanged: (v) => themeController.setDark(v)),
                ),
              ),
              _row(
                Ph.sealCheck,
                'Plan $planName',
                'Lo que incluye tu plan',
                () => _open('Plan $planName', _planSection, saves: false),
              ),
            ]),
            const SizedBox(height: 24),
            _sectionHeader('Cuenta'),
            const AccountLegalSection(isOwner: true),
            const SizedBox(height: 16),
            const RoleSwitchButton(current: AppRole.owner),
            OutlinedButton.icon(onPressed: _logout, icon: const Icon(Ph.signOut, size: 18), label: const Text('Cerrar sesión')),
          ],
        ),
      ),
    );
  }

  Widget _proBadge() => Builder(
    builder: (context) => Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: context.colors.surfaceAlt,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: context.colors.border),
      ),
      child: Row(
        children: [
          Icon(Ph.lock, size: 16, color: context.colors.textMuted),
          const SizedBox(width: 8),
          Expanded(
            child: Text('Solo disponible en Plan Pro', style: TextStyle(color: context.colors.textMuted, fontSize: 13)),
          ),
        ],
      ),
    ),
  );

  Widget _sectionHeader(String text) => Builder(
    builder: (context) => Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Text(
        text.toUpperCase(),
        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: context.colors.textMuted, letterSpacing: 1.2),
      ),
    ),
  );

  Widget _field(String label, TextEditingController ctrl) => TextField(controller: ctrl, decoration: _inputDeco(label));

  InputDecoration _inputDeco(String label) => InputDecoration(labelText: label);
}
