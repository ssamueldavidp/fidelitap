import 'package:shared_preferences/shared_preferences.dart';
import 'supabase_client.dart';

enum AppRole { owner, customer, none }

/// Qué roles tiene la cuenta. Una misma persona puede ser dueña de un negocio y también
/// clienta de otros (mismo correo = misma cuenta de Supabase).
class AccountRoles {
  const AccountRoles({required this.isOwner, required this.isCustomer});
  final bool isOwner;
  final bool isCustomer;
  bool get isBoth => isOwner && isCustomer;
}

const _kPreferredRole = 'preferred_role';

/// Guarda con qué rol entró la persona ("Soy cliente" o "Soy dueño"), para no mandarla a la
/// tienda cuando entró como cliente con un correo que también tiene negocio.
Future<void> setPreferredRole(AppRole role) async {
  final prefs = await SharedPreferences.getInstance();
  if (role == AppRole.none) {
    await prefs.remove(_kPreferredRole);
  } else {
    await prefs.setString(_kPreferredRole, role.name);
  }
}

Future<AppRole> _preferredRole() async {
  final prefs = await SharedPreferences.getInstance();
  final v = prefs.getString(_kPreferredRole);
  return AppRole.values.firstWhere((r) => r.name == v, orElse: () => AppRole.none);
}

/// Cierra sesión y olvida el rol elegido. Usar siempre en vez de `supabase.auth.signOut()`.
Future<void> signOutAndReset() async {
  await setPreferredRole(AppRole.none);
  try {
    await supabase.auth.signOut();
  } catch (_) {
    // Sin conexión: la sesión local se borra igual.
  }
}

Future<AccountRoles> resolveRoles() async {
  final user = supabase.auth.currentUser;
  if (user == null) return const AccountRoles(isOwner: false, isCustomer: false);

  final results = await Future.wait([
    supabase.from('businesses').select('id').eq('owner_id', user.id).maybeSingle(),
    supabase.from('customer_cards').select('id').eq('linked_auth_user_id', user.id).limit(1).maybeSingle(),
    // Registrado sin tarjeta todavía (camino "sin código" de /auth/customer).
    supabase.from('customers').select('id').eq('auth_user_id', user.id).maybeSingle(),
  ]);
  return AccountRoles(
    isOwner: results[0] != null,
    isCustomer: results[1] != null || results[2] != null,
  );
}

/// Rol con el que se abre la app. Respeta el rol con el que la persona entró; si la cuenta
/// no lo tiene (o no eligió), usa el que tenga.
Future<AppRole> resolveRole() async {
  if (supabase.auth.currentUser == null) return AppRole.none;
  final roles = await resolveRoles();
  final preferred = await _preferredRole();
  if (preferred == AppRole.customer && roles.isCustomer) return AppRole.customer;
  if (preferred == AppRole.owner && roles.isOwner) return AppRole.owner;
  if (roles.isOwner) return AppRole.owner;
  if (roles.isCustomer) return AppRole.customer;
  return AppRole.none;
}
