import 'package:flutter/material.dart';
import '../core/ph_icons.dart';
import '../core/app_colors.dart';
import 'stamp_icons.dart';

const _brand = Color(0xFF087A47);

/// Botón que muestra el ícono elegido y abre el catálogo de íconos de sello
/// (mismo catálogo que el editor web: src/lib/stamp-icons.ts).
class StampIconField extends StatelessWidget {
  const StampIconField({super.key, required this.value, required this.onChanged});
  final String value;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final def = stampIconDef(value);
    return InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () async {
        final picked = await showModalBottomSheet<String>(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          backgroundColor: colors.surface,
          shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
          builder: (_) => StampIconPickerSheet(value: value),
        );
        if (picked != null) onChanged(picked);
      },
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: colors.surfaceAlt,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: colors.border),
        ),
        child: Row(children: [
          Container(
            width: 44,
            height: 44,
            alignment: Alignment.center,
            decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: _brand, width: 1.2)),
            child: StampIcon(value, size: 24, color: _brand),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(def?.label ?? 'Ícono anterior',
                  style: TextStyle(color: colors.textPrimary, fontWeight: FontWeight.w600)),
              Text(def != null ? def.area : 'Toca para elegir uno de línea',
                  style: TextStyle(color: colors.textMuted, fontSize: 12)),
            ]),
          ),
          Text('Cambiar', style: TextStyle(color: _brand, fontWeight: FontWeight.w600)),
        ]),
      ),
    );
  }
}

class StampIconPickerSheet extends StatefulWidget {
  const StampIconPickerSheet({super.key, required this.value});
  final String value;

  @override
  State<StampIconPickerSheet> createState() => _StampIconPickerSheetState();
}

class _StampIconPickerSheetState extends State<StampIconPickerSheet> {
  String _query = '';
  String? _area;

  static String _norm(String s) => s
      .toLowerCase()
      .replaceAll('á', 'a').replaceAll('é', 'e').replaceAll('í', 'i')
      .replaceAll('ó', 'o').replaceAll('ú', 'u').replaceAll('ñ', 'n');

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final areas = <String>[];
    for (final i in kStampIcons) {
      if (!areas.contains(i.area)) areas.add(i.area);
    }
    final q = _norm(_query.trim());
    final items = kStampIcons.where((i) {
      if (_area != null && i.area != _area) return false;
      if (q.isEmpty) return true;
      return _norm(i.label).contains(q) || _norm(i.area).contains(q) || i.key.contains(q);
    }).toList();

    return SizedBox(
      height: MediaQuery.of(context).size.height * 0.8,
      child: Column(children: [
        const SizedBox(height: 10),
        Container(width: 40, height: 4, decoration: BoxDecoration(color: colors.border, borderRadius: BorderRadius.circular(2))),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 8),
          child: Row(children: [
            Expanded(
              child: Text('Ícono del sello',
                  style: TextStyle(color: colors.textPrimary, fontSize: 18, fontWeight: FontWeight.w700)),
            ),
            Text('${kStampIcons.length} íconos', style: TextStyle(color: colors.textMuted, fontSize: 12)),
          ]),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: TextField(
            onChanged: (v) => setState(() => _query = v),
            decoration: InputDecoration(
              hintText: 'Buscar: café, control, uñas…',
              prefixIcon: const Icon(Ph.magnifyingGlass, size: 20),
              filled: true,
              fillColor: colors.surfaceAlt,
              isDense: true,
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide.none),
            ),
          ),
        ),
        SizedBox(
          height: 48,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            children: [null, ...areas].map((a) {
              final sel = _area == a;
              return Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: ChoiceChip(
                  label: Text(a ?? 'Todos'),
                  selected: sel,
                  showCheckmark: false,
                  selectedColor: _brand,
                  labelStyle: TextStyle(color: sel ? Colors.white : colors.textSecondary, fontSize: 12),
                  shape: const StadiumBorder(),
                  onSelected: (_) => setState(() => _area = a),
                ),
              );
            }).toList(),
          ),
        ),
        Expanded(
          child: items.isEmpty
              ? Center(child: Text('Sin resultados', style: TextStyle(color: colors.textMuted)))
              : GridView.builder(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 5, mainAxisSpacing: 6, crossAxisSpacing: 6, childAspectRatio: 0.82),
                  itemCount: items.length,
                  itemBuilder: (_, idx) {
                    final i = items[idx];
                    final v = '$kStampPrefix${i.key}';
                    final sel = v == widget.value;
                    return InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () => Navigator.of(context).pop(v),
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                        Container(
                          width: 46,
                          height: 46,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: sel ? _brand.withValues(alpha: 0.12) : null,
                            border: Border.all(color: sel ? _brand : colors.border, width: sel ? 1.5 : 1),
                          ),
                          child: StampIcon(v, size: 24, color: sel ? _brand : colors.textPrimary),
                        ),
                        const SizedBox(height: 4),
                        Text(i.label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(color: colors.textMuted, fontSize: 10)),
                      ]),
                    );
                  },
                ),
        ),
      ]),
    );
  }
}
