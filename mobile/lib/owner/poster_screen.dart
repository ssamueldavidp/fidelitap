import 'dart:async';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../core/env.dart';
import '../core/ph_icons.dart';
import 'package:image_picker/image_picker.dart';
import 'package:share_plus/share_plus.dart';
import '../data/mobile_api_client.dart';
import '../core/app_colors.dart';
import '../shared/wallet_preview_card.dart';

const _bgColors = [
  '#0B0B0B', '#1d4ed8', '#0f766e', '#7c3aed',
  '#dc2626', '#d97706', '#16a34a', '#db2777',
];

/// Cartel y código QR de una tarjeta: muestra el QR para que los clientes lo escaneen,
/// deja editar el cartel (texto del premio, fondo, orientación) con vista previa real
/// (la misma imagen que se descarga) y lo descarga o comparte en PNG/PDF.
class PosterScreen extends StatefulWidget {
  final String cardId;
  final String cardName;
  const PosterScreen({super.key, required this.cardId, required this.cardName});

  @override
  State<PosterScreen> createState() => _PosterScreenState();
}

class _PosterScreenState extends State<PosterScreen> {
  final _api = MobileApiClient();
  final _rewardCtrl = TextEditingController();
  final _hexCtrl = TextEditingController();

  bool _loading = true;
  bool _uploadingBg = false;
  bool _generating = false;
  bool _previewLoading = false;
  bool _dirty = false;
  String? _error;

  String _bgType = 'color';
  String _bgColor = '#0B0B0B';
  String? _bgImageUrl;
  String _orientation = 'vertical';
  String? _slug;

  Uint8List? _qrBytes;
  bool _qrFailed = false;
  Uint8List? _previewBytes;
  int _previewRequest = 0;
  Timer? _debounce;

  String? get _joinUrl => _slug == null ? null : '${Env.apiBaseUrl}/c/$_slug';

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _rewardCtrl.dispose();
    _hexCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final settings = await _api.getPosterSettings();
      final card = settings.cards.firstWhere(
        (c) => c.id == widget.cardId,
        orElse: () => PosterCardModel(id: widget.cardId, name: widget.cardName, stampsRequired: 1, posterRewardText: ''),
      );
      setState(() {
        _rewardCtrl.text = card.posterRewardText;
        _slug = card.slug;
        _bgColor = settings.bgColor;
        _hexCtrl.text = settings.bgColor;
        _bgImageUrl = settings.bgImageUrl;
        _bgType = settings.bgImageUrl != null ? 'photo' : 'color';
        _loading = false;
      });
      _loadQr();
      _refreshPreview(save: false);
    } catch (e) {
      setState(() { _error = 'Error al cargar el cartel. Revisa tu conexión.'; _loading = false; });
    }
  }

  Future<void> _loadQr() async {
    try {
      final bytes = await _api.downloadPoster(widget.cardId, format: 'qr', orientation: 'vertical');
      if (mounted) setState(() => _qrBytes = Uint8List.fromList(bytes));
    } catch (_) {
      // El QR también va dentro del cartel; si falla aquí no bloquea la pantalla.
      if (mounted) setState(() => _qrFailed = true);
    }
  }

  /// Marca cambios y actualiza la vista previa al dejar de escribir/tocar.
  void _changed(VoidCallback update) {
    setState(() { update(); _dirty = true; });
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 900), () => _refreshPreview());
  }

  Future<bool> _save() async {
    final res = await _api.savePosterSettings({
      'cardId': widget.cardId,
      'rewardText': _rewardCtrl.text.trim(),
      'bgType': _bgType,
      'bgColor': _bgColor,
      if (_bgType == 'photo') 'bgImageUrl': _bgImageUrl,
    });
    if (res.containsKey('error')) {
      if (mounted) setState(() => _error = res['error'] as String);
      return false;
    }
    _dirty = false;
    return true;
  }

  /// La vista previa es el mismo PNG que se descarga (generado en el servidor), así que
  /// primero se guardan los ajustes.
  Future<void> _refreshPreview({bool save = true}) async {
    if (_bgType == 'photo' && _bgImageUrl == null) return;
    final request = ++_previewRequest;
    setState(() { _previewLoading = true; _error = null; });
    try {
      if (save && !await _save()) return;
      final bytes = await _api.downloadPoster(widget.cardId, format: 'png', orientation: _orientation);
      if (!mounted || request != _previewRequest) return;
      setState(() => _previewBytes = Uint8List.fromList(bytes));
    } catch (e) {
      if (mounted && request == _previewRequest) {
        setState(() => _error = e is PosterException ? e.message : 'No se pudo generar la vista previa');
      }
    } finally {
      if (mounted && request == _previewRequest) setState(() => _previewLoading = false);
    }
  }

  Future<void> _pickBackground() async {
    final picker = ImagePicker();
    final img = await picker.pickImage(source: ImageSource.gallery, imageQuality: 85, maxWidth: 2400);
    if (img == null) {
      if (_bgImageUrl == null && mounted) setState(() => _bgType = 'color');
      return;
    }
    final bytes = await img.readAsBytes();
    final mimeType = img.mimeType ?? 'image/jpeg';
    setState(() => _uploadingBg = true);
    try {
      final url = await _api.uploadPosterBackground(bytes, mimeType);
      setState(() { _bgImageUrl = url; _bgType = 'photo'; _uploadingBg = false; });
      _refreshPreview();
    } catch (e) {
      setState(() { _error = 'Error al subir la foto de fondo'; _uploadingBg = false; });
    }
  }

  Future<void> _download(String format) async {
    setState(() { _generating = true; _error = null; });
    try {
      if (_dirty && !await _save()) return;
      final bytes = await _api.downloadPoster(widget.cardId, format: format, orientation: _orientation);
      final ext = format == 'pdf' ? 'pdf' : 'png';
      await _shareBytes(
        Uint8List.fromList(bytes),
        mimeType: format == 'pdf' ? 'application/pdf' : 'image/png',
        name: 'cartel.$ext',
        text: 'Cartel para ${widget.cardName}',
      );
    } on PosterException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (e) {
      if (mounted) setState(() => _error = 'No se pudo compartir el cartel: $e');
    } finally {
      if (mounted) setState(() => _generating = false);
    }
  }

  Future<void> _shareQr() async {
    final bytes = _qrBytes;
    if (bytes == null) return;
    await _shareBytes(bytes, mimeType: 'image/png', name: 'codigo_qr.png',
        text: _joinUrl != null ? 'Escanea para activar tu tarjeta: $_joinUrl' : 'Código QR de ${widget.cardName}');
  }

  Future<void> _shareBytes(Uint8List bytes, {required String mimeType, required String name, required String text}) async {
    if (!mounted) return;
    final box = context.findRenderObject() as RenderBox?;
    // Se escribe a un archivo temporal: compartir bytes en memoria fallaba en algunos teléfonos.
    final dir = await Directory.systemTemp.createTemp('fidelitap_');
    final file = File('${dir.path}/$name');
    await file.writeAsBytes(bytes, flush: true);
    if (!mounted) return;
    await SharePlus.instance.share(ShareParams(
      files: [XFile(file.path, mimeType: mimeType, name: name)],
      text: text,
      // iPad necesita un punto de origen para la hoja de compartir.
      sharePositionOrigin: box != null ? box.localToGlobal(Offset.zero) & box.size : null,
    ));
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Scaffold(
      appBar: AppBar(title: const Text('Cartel y código QR')),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: Color(0xFF087A47)))
          : ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 40),
              children: [
                if (_error != null) ...[
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: const Color(0xFFEF4444).withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Text(_error!, style: const TextStyle(color: Color(0xFFEF4444))),
                  ),
                  const SizedBox(height: 16),
                ],

                // ── Código QR ──────────────────────────────────────────────
                _section(colors, 'Código QR de la tarjeta'),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: colors.surface,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: colors.border),
                  ),
                  child: Row(children: [
                    Container(
                      width: 120,
                      height: 120,
                      padding: const EdgeInsets.all(6),
                      decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(12)),
                      child: _qrBytes != null
                          ? Image.memory(_qrBytes!, fit: BoxFit.contain, filterQuality: FilterQuality.none)
                          : _qrFailed
                              ? Center(child: Icon(Ph.qrCode, size: 48, color: colors.textMuted))
                              : const Center(child: SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2))),
                    ),
                    const SizedBox(width: 16),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('Tus clientes lo escanean para activar su tarjeta.',
                            style: TextStyle(color: colors.textSecondary, fontSize: 13)),
                        if (_joinUrl != null) ...[
                          const SizedBox(height: 6),
                          Text(_joinUrl!, maxLines: 2, overflow: TextOverflow.ellipsis,
                              style: TextStyle(color: colors.textMuted, fontSize: 11)),
                        ],
                        const SizedBox(height: 10),
                        Wrap(spacing: 8, runSpacing: 8, children: [
                          _smallButton(Icons.ios_share_rounded, 'Compartir', _qrBytes == null ? null : _shareQr),
                          if (_joinUrl != null)
                            _smallButton(Icons.copy_rounded, 'Copiar enlace', () {
                              Clipboard.setData(ClipboardData(text: _joinUrl!));
                              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Enlace copiado')));
                            }),
                        ]),
                      ]),
                    ),
                  ]),
                ),
                const SizedBox(height: 28),

                // ── Vista previa del cartel ─────────────────────────────────
                _section(colors, 'Vista previa del cartel'),
                AspectRatio(
                  aspectRatio: _orientation == 'vertical' ? 794 / 1123 : 1123 / 794,
                  child: Container(
                    decoration: BoxDecoration(
                      color: colors.surfaceAlt,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: colors.border),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: Stack(fit: StackFit.expand, children: [
                      if (_previewBytes != null)
                        Image.memory(_previewBytes!, fit: BoxFit.contain, gaplessPlayback: true)
                      else if (!_previewLoading)
                        Center(
                          child: Text(
                            _bgType == 'photo' && _bgImageUrl == null ? 'Sube una foto para ver el cartel' : 'Sin vista previa',
                            style: TextStyle(color: colors.textMuted),
                          ),
                        ),
                      if (_previewLoading)
                        Container(
                          color: Colors.black.withValues(alpha: 0.25),
                          child: const Center(child: CircularProgressIndicator(color: Colors.white)),
                        ),
                    ]),
                  ),
                ),
                const SizedBox(height: 28),

                // ── Editar ──────────────────────────────────────────────────
                _section(colors, 'Texto del premio'),
                TextField(
                  controller: _rewardCtrl,
                  maxLength: 120,
                  maxLines: 2,
                  minLines: 1,
                  onChanged: (_) => _changed(() {}),
                  style: TextStyle(color: colors.textPrimary),
                  decoration: InputDecoration(
                    hintText: 'ej. ¡Tu café #10 es gratis!',
                    hintStyle: TextStyle(color: colors.textMuted),
                    filled: true,
                    fillColor: colors.surfaceAlt,
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
                  ),
                ),
                const SizedBox(height: 12),

                _section(colors, 'Fondo'),
                _toggle(colors, [('color', 'Color'), ('photo', 'Foto')], _bgType, (v) {
                  if (v == 'photo' && _bgImageUrl == null) {
                    setState(() => _bgType = 'photo');
                    _pickBackground();
                  } else {
                    _changed(() => _bgType = v);
                  }
                }),
                const SizedBox(height: 12),
                if (_bgType == 'color') ...[
                  Wrap(
                    spacing: 10,
                    runSpacing: 10,
                    children: _bgColors.map((hex) {
                      final selected = _bgColor.toLowerCase() == hex.toLowerCase();
                      return GestureDetector(
                        onTap: () => _changed(() { _bgColor = hex; _hexCtrl.text = hex; }),
                        child: Container(
                          width: 38,
                          height: 38,
                          decoration: BoxDecoration(
                            color: hexToColor(hex),
                            shape: BoxShape.circle,
                            border: Border.all(color: selected ? colors.textPrimary : colors.border, width: selected ? 3 : 1),
                          ),
                        ),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 12),
                  Row(children: [
                    Container(width: 38, height: 38, decoration: BoxDecoration(color: hexToColor(_bgColor), shape: BoxShape.circle, border: Border.all(color: colors.border))),
                    const SizedBox(width: 10),
                    SizedBox(
                      width: 130,
                      child: TextField(
                        controller: _hexCtrl,
                        maxLength: 7,
                        style: TextStyle(color: colors.textPrimary, fontFamily: 'monospace'),
                        decoration: InputDecoration(
                          counterText: '',
                          hintText: '#0B0B0B',
                          isDense: true,
                          filled: true,
                          fillColor: colors.surfaceAlt,
                          border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide.none),
                        ),
                        onChanged: (v) {
                          final hex = v.startsWith('#') ? v : '#$v';
                          if (RegExp(r'^#[0-9A-Fa-f]{6}$').hasMatch(hex)) _changed(() => _bgColor = hex);
                        },
                      ),
                    ),
                    const SizedBox(width: 8),
                    Flexible(child: Text('Color personalizado', style: TextStyle(color: colors.textMuted, fontSize: 12))),
                  ]),
                ] else
                  GestureDetector(
                    onTap: _uploadingBg ? null : _pickBackground,
                    child: Container(
                      height: 100,
                      width: double.infinity,
                      decoration: BoxDecoration(
                        color: colors.surfaceAlt,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: colors.border),
                        image: _bgImageUrl != null
                            ? DecorationImage(image: NetworkImage(_bgImageUrl!), fit: BoxFit.cover)
                            : null,
                      ),
                      child: _uploadingBg
                          ? const Center(child: CircularProgressIndicator(strokeWidth: 2))
                          : Center(
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.45), borderRadius: BorderRadius.circular(999)),
                                child: Row(mainAxisSize: MainAxisSize.min, children: [
                                  const Icon(Ph.uploadSimple, color: Colors.white, size: 16),
                                  const SizedBox(width: 6),
                                  Text(_bgImageUrl == null ? 'Subir foto de fondo' : 'Cambiar foto',
                                      style: const TextStyle(color: Colors.white, fontSize: 13)),
                                ]),
                              ),
                            ),
                    ),
                  ),
                const SizedBox(height: 20),

                _section(colors, 'Orientación'),
                _toggle(colors, [('vertical', 'Vertical'), ('horizontal', 'Horizontal')], _orientation, (v) {
                  setState(() => _orientation = v);
                  _refreshPreview(save: _dirty);
                }),
                const SizedBox(height: 28),

                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    onPressed: _generating ? null : () => _download('png'),
                    icon: const Icon(Ph.image),
                    label: _generating
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                        : const Text('Descargar o compartir PNG'),
                  ),
                ),
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton.icon(
                    onPressed: _generating ? null : () => _download('pdf'),
                    icon: const Icon(Ph.filePdf),
                    label: const Text('Descargar PDF para imprimir'),
                  ),
                ),
              ],
            ),
    );
  }

  Widget _section(AppColors colors, String text) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Text(text.toUpperCase(),
            style: TextStyle(color: colors.textMuted, fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 0.8)),
      );

  Widget _smallButton(IconData icon, String label, VoidCallback? onTap) => OutlinedButton.icon(
        onPressed: onTap,
        icon: Icon(icon, size: 16),
        label: Text(label, style: const TextStyle(fontSize: 12)),
        style: OutlinedButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          minimumSize: const Size(0, 36),
          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
        ),
      );

  Widget _toggle(AppColors colors, List<(String, String)> options, String value, ValueChanged<String> onChanged) =>
      Row(children: [
        for (var i = 0; i < options.length; i++) ...[
          if (i > 0) const SizedBox(width: 8),
          Expanded(
            child: OutlinedButton(
              onPressed: () => onChanged(options[i].$1),
              style: OutlinedButton.styleFrom(
                backgroundColor: value == options[i].$1 ? const Color(0xFF087A47).withValues(alpha: 0.08) : null,
                side: BorderSide(color: value == options[i].$1 ? const Color(0xFF087A47) : colors.border),
                foregroundColor: value == options[i].$1 ? const Color(0xFF087A47) : colors.textMuted,
              ),
              child: Text(options[i].$2),
            ),
          ),
        ],
      ]);
}

/// Abre el cartel y QR desde un menú: si hay una sola tarjeta activa va directo; si hay varias,
/// pregunta cuál. Devuelve false si no hay tarjetas activas (para mandar a crear una).
Future<bool> openPosterPicker(BuildContext context) async {
  List<LoyaltyCardModel> cards;
  try {
    cards = (await MobileApiClient().getCards()).where((c) => c.isActive).toList();
  } catch (_) {
    if (context.mounted) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('No se pudieron cargar tus tarjetas')));
    }
    return true;
  }
  if (cards.isEmpty || !context.mounted) return false;
  LoyaltyCardModel? card = cards.length == 1 ? cards.first : null;
  card ??= await showModalBottomSheet<LoyaltyCardModel>(
    context: context,
    showDragHandle: true,
    builder: (ctx) => SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        const Padding(
          padding: EdgeInsets.fromLTRB(20, 0, 20, 8),
          child: Text('¿El cartel de qué tarjeta?', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
        ),
        for (final c in cards)
          ListTile(
            leading: Icon(Ph.qrCode, color: hexToColor(c.color)),
            title: Text(c.name),
            trailing: const Icon(Ph.caretRight),
            onTap: () => Navigator.of(ctx).pop(c),
          ),
        const SizedBox(height: 8),
      ]),
    ),
  );
  if (card == null || !context.mounted) return true;
  final selected = card;
  await Navigator.of(context).push(MaterialPageRoute(
    builder: (_) => PosterScreen(cardId: selected.id, cardName: selected.name),
  ));
  return true;
}
