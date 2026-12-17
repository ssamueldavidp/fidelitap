import 'package:shared_preferences/shared_preferences.dart';
import 'supabase_client.dart';

enum AppRole { owner, customer, none }

const _prefKey = 'preferred_role';

/// Recuerda por qué puerta entró la persona ("Soy cliente" / "Soy dueño"). Un mismo correo
/// puede ser dueño de un negocio y también cliente de otros: antes la app siempre lo mandaba
/// al panel del negocio aunque hubiera entrado como cliente.
Future<void> setPreferredRole(AppRole role) async {
  final prefs = await SharedPreferences.getInstance();
  if (role == AppRole.none) {
    await prefs.remove(_prefKey);
  } else {
    await prefs.setString(_prefKey, role.name);
  }
}

Future<AppRole?> preferredRole() async {
  final prefs = await SharedPreferences.getInstance();
  final v = prefs.getString(_prefKey);
  return AppRole.values.where((r) => r.name == v).firstOrNull;
}

/// Qué roles tiene la cuenta actual.
Future<({bool owner, bool customer})> availableRoles() async {
  final user = supabase.auth.currentUser;
  if (user == null) return (owner: false, customer: false);

  final business = await supabase.from('businesses').select('id').eq('owner_id', user.id).maybeSingle();

  var customer = await supabase
          .from('customer_cards')
          .select('id')
          .eq('linked_auth_user_id', user.id)
          .limit(1)
          .maybeSingle() !=
      null;
  // Registrado sin tarjeta todavía (ruta "no tengo código" de /auth/customer).
  customer = customer ||
      await supabase.from('customers').select('id').eq('auth_user_id', user.id).limit(1).maybeSingle() != null;

  return (owner: business != null, customer: customer);
}

Future<AppRole> resolveRole() async {
  final user = supabase.auth.currentUser;
  if (user == null) return AppRole.none;

  final roles = await availableRoles();
  final preferred = await preferredRole();

  // Entró como cliente (o cambió a modo cliente): se respeta aunque también tenga negocio.
  if (preferred == AppRole.customer) return AppRole.customer;
  if (preferred == AppRole.owner && roles.owner) return AppRole.owner;
  if (roles.owner) return AppRole.owner;
  if (roles.customer) return AppRole.customer;
  return AppRole.none;
}

/// Cierra la sesión y olvida el rol elegido.
Future<void> signOutAndForget() async {
  await setPreferredRole(AppRole.none);
  await supabase.auth.signOut();
}
