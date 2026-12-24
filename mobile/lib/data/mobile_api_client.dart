import 'package:http/http.dart' as http;
import 'dart:convert';
import 'package:http_parser/http_parser.dart';
import '../core/supabase_client.dart';
import '../core/env.dart';

// ── Models ────────────────────────────────────────────────────────────────

class CardRewardModel {
  final String id;
  final int stampsRequired;
  final String rewardLabel;
  final String color;
  final int sortOrder;

  const CardRewardModel({
    required this.id,
    required this.stampsRequired,
    required this.rewardLabel,
    required this.color,
    required this.sortOrder,
  });

  factory CardRewardModel.fromJson(Map<String, dynamic> j) => CardRewardModel(
        id: j['id'] as String,
        stampsRequired: j['stamps_required'] as int,
        rewardLabel: j['reward_label'] as String,
        color: (j['color'] as String?) ?? '#00C896',
        sortOrder: (j['sort_order'] as int?) ?? 0,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'stamps_required': stampsRequired,
        'reward_label': rewardLabel,
        'color': color,
        'sort_order': sortOrder,
      };
}

class LoyaltyCardModel {
  final String id;
  final String name;
  final int stampsRequired;
  final String benefitDescription;
  final int pushNotifyThreshold;
  final String stampIcon;
  final String color;
  final String style;
  final String bgMode;
  final String bgType;
  final String bgValue;
  final String? bgImageUrl;
  final String font;
  final String? logoUrl;
  final String? expiresAt;
  final int? maxUsesPerCustomer;
  final bool multiRewards;
  final bool isActive;
  final String? slug;
  final List<CardRewardModel> rewards;

  const LoyaltyCardModel({
    required this.id,
    required this.name,
    required this.stampsRequired,
    required this.benefitDescription,
    this.pushNotifyThreshold = 1,
    required this.stampIcon,
    required this.color,
    this.style = 'clean',
    this.bgMode = 'light',
    required this.bgType,
    required this.bgValue,
    this.bgImageUrl,
    required this.font,
    this.logoUrl,
    this.expiresAt,
    this.maxUsesPerCustomer,
    required this.multiRewards,
    required this.isActive,
    this.slug,
    required this.rewards,
  });

  factory LoyaltyCardModel.fromJson(Map<String, dynamic> j) => LoyaltyCardModel(
        id: j['id'] as String,
        name: j['name'] as String,
        stampsRequired: j['stamps_required'] as int,
        benefitDescription: j['benefit_description'] as String,
        pushNotifyThreshold: (j['push_notify_threshold'] as int?) ?? 1,
        stampIcon: (j['stamp_icon'] as String?) ?? 'ph:star',
        color: (j['color'] as String?) ?? '#00C896',
        style: (j['style'] as String?) ?? 'clean',
        bgMode: (j['bg_mode'] as String?) ?? 'light',
        bgType: (j['bg_type'] as String?) ?? 'solid',
        bgValue: (j['bg_value'] as String?) ?? '#0f172a',
        bgImageUrl: j['bg_image_url'] as String?,
        font: (j['font'] as String?) ?? 'default',
        logoUrl: j['logo_url'] as String?,
        expiresAt: j['expires_at'] as String?,
        maxUsesPerCustomer: j['max_uses_per_customer'] as int?,
        multiRewards: (j['multi_rewards'] as bool?) ?? false,
        isActive: j['is_active'] as bool? ?? true,
        slug: j['slug'] as String?,
        rewards: ((j['rewards'] as List<dynamic>?) ?? [])
            .map((e) => CardRewardModel.fromJson(e as Map<String, dynamic>))
            .toList(),
      );
}

class CustomerModel {
  final String customerId;
  final String customerName;
  final String cardName;
  final String loyaltyCardId;
  final int currentStamps;
  final int stampsRequired;
  final int timesCompleted;
  final String? lastVisit;
  final String? customerCardId;
  /// active | ready_to_claim | claimed (ya usó todos los premios que permite la tarjeta)
  final String status;
  final int? maxUsesPerCustomer;

  const CustomerModel({
    required this.customerId,
    required this.customerName,
    required this.cardName,
    required this.loyaltyCardId,
    required this.currentStamps,
    required this.stampsRequired,
    required this.timesCompleted,
    this.lastVisit,
    this.customerCardId,
    this.status = 'active',
    this.maxUsesPerCustomer,
  });

  factory CustomerModel.fromJson(Map<String, dynamic> j) => CustomerModel(
        customerId: j['customer_id'] as String,
        customerName: j['customer_name'] as String,
        cardName: j['card_name'] as String,
        loyaltyCardId: j['loyalty_card_id'] as String,
        currentStamps: j['current_stamps'] as int,
        stampsRequired: j['stamps_required'] as int,
        timesCompleted: j['times_completed'] as int,
        lastVisit: j['last_visit'] as String?,
        customerCardId: j['customer_card_id'] as String?,
        status: j['status'] as String? ??
            ((j['current_stamps'] as int) >= (j['stamps_required'] as int) ? 'ready_to_claim' : 'active'),
        maxUsesPerCustomer: j['max_uses_per_customer'] as int?,
      );
}

class PosterCardModel {
  final String id;
  final String name;
  final String? slug;
  final int stampsRequired;
  final String posterRewardText;

  const PosterCardModel({
    required this.id,
    required this.name,
    this.slug,
    required this.stampsRequired,
    required this.posterRewardText,
  });

  factory PosterCardModel.fromJson(Map<String, dynamic> j) => PosterCardModel(
        id: j['id'] as String,
        name: j['name'] as String,
        slug: j['slug'] as String?,
        stampsRequired: j['stamps_required'] as int,
        posterRewardText: (j['poster_reward_text'] as String?) ?? '',
      );
}

class PosterSettings {
  final List<PosterCardModel> cards;
  final String bgColor;
  final String? bgImageUrl;

  const PosterSettings({
    required this.cards,
    required this.bgColor,
    this.bgImageUrl,
  });

  factory PosterSettings.fromJson(Map<String, dynamic> j) => PosterSettings(
        cards: ((j['cards'] as List<dynamic>?) ?? [])
            .map((e) => PosterCardModel.fromJson(e as Map<String, dynamic>))
            .toList(),
        bgColor: (j['bg_color'] as String?) ?? '#0B0B0B',
        bgImageUrl: j['bg_image_url'] as String?,
      );
}

/// Una tarjeta de una tienda del directorio. Un negocio puede tener varias.
class StoreCardModel {
  final String id;
  final String slug;
  final String name;
  final String benefitDescription;
  final int stampsRequired;
  final String? expiresAt;
  final Map<String, dynamic> designConfig;
  /// El cliente ya tiene esta tarjeta.
  final bool joined;

  const StoreCardModel({
    required this.id,
    required this.slug,
    required this.name,
    required this.benefitDescription,
    required this.stampsRequired,
    this.expiresAt,
    required this.designConfig,
    this.joined = false,
  });

  factory StoreCardModel.fromJson(Map<String, dynamic> j, {bool joined = false}) => StoreCardModel(
        id: j['id'] as String,
        slug: j['slug'] as String,
        name: j['name'] as String,
        benefitDescription: j['benefit_description'] as String,
        stampsRequired: j['stamps_required'] as int,
        expiresAt: j['expires_at'] as String?,
        designConfig: (j['design_config'] as Map<String, dynamic>?) ?? {},
        joined: joined,
      );
}

class StoreListingModel {
  final String id;
  final String name;
  final String? category;
  final String? address;
  final String? avatarUrl;
  final double? distanceKm;
  final String? city;
  /// Perfil corto de la tienda (opcional).
  final String? description;
  final String? whatsapp;
  final String? instagram;
  final double? latitude;
  final double? longitude;
  /// Todas las tarjetas activas de la tienda, la más antigua primero (nunca vacía).
  final List<StoreCardModel> cards;

  const StoreListingModel({
    required this.id,
    required this.name,
    this.category,
    this.address,
    this.avatarUrl,
    this.distanceKm,
    this.city,
    this.description,
    this.whatsapp,
    this.instagram,
    this.latitude,
    this.longitude,
    required this.cards,
  });

  StoreCardModel get primaryCard => cards.first;
  String get benefitDescription => primaryCard.benefitDescription;
  int get stampsRequired => primaryCard.stampsRequired;
  String? get expiresAt => primaryCard.expiresAt;
  Map<String, dynamic> get designConfig => primaryCard.designConfig;
  /// El cliente ya tiene todas las tarjetas de esta tienda.
  bool get joined => cards.every((c) => c.joined);

  factory StoreListingModel.fromJson(Map<String, dynamic> j) {
    // `cards` + `joined_card_ids` llegan desde que el directorio lista todas las tarjetas;
    // un servidor viejo solo manda `primary_card` + `joined`.
    final joinedIds = ((j['joined_card_ids'] as List?) ?? const []).cast<String>().toSet();
    final rawCards = (j['cards'] as List?)?.cast<Map<String, dynamic>>();
    final cards = rawCards != null && rawCards.isNotEmpty
        ? rawCards.map((c) => StoreCardModel.fromJson(c, joined: joinedIds.contains(c['id']))).toList()
        : [StoreCardModel.fromJson(j['primary_card'] as Map<String, dynamic>, joined: j['joined'] == true)];
    return StoreListingModel(
      id: j['id'] as String,
      name: j['name'] as String,
      category: j['category'] as String?,
      address: j['address'] as String?,
      avatarUrl: j['avatar_url'] as String?,
      distanceKm: (j['distance_km'] as num?)?.toDouble(),
      city: j['city'] as String?,
      description: j['description'] as String?,
      whatsapp: j['whatsapp'] as String?,
      instagram: j['instagram'] as String?,
      latitude: (j['latitude'] as num?)?.toDouble(),
      longitude: (j['longitude'] as num?)?.toDouble(),
      cards: cards,
    );
  }
}

class CampaignModel {
  final String id;
  final String title;
  final String body;
  final String status;
  final String? scheduledAt;
  final int? recipientsCount;

  const CampaignModel({
    required this.id,
    required this.title,
    required this.body,
    required this.status,
    this.scheduledAt,
    this.recipientsCount,
  });

  factory CampaignModel.fromJson(Map<String, dynamic> j) => CampaignModel(
        id: j['id'] as String,
        title: j['title'] as String,
        body: j['body'] as String,
        status: j['status'] as String,
        scheduledAt: j['scheduled_at'] as String?,
        recipientsCount: j['recipients_count'] as int?,
      );
}

class CampaignsData {
  final bool eligible;
  final List<({String id, String name})> cards;
  final List<CampaignModel> campaigns;
  const CampaignsData({required this.eligible, required this.cards, required this.campaigns});
}

class BusinessSettings {
  final String name;
  final String? address;
  final String? department;
  final String? city;
  final String? category;
  final String? description;
  final String? whatsapp;
  final String? instagram;
  final double? latitude;
  final double? longitude;
  final int stampCooldownSeconds;
  final String plan;
  final List<String> planFeatures;
  final bool geofenceEnabled;
  final int geofenceRadiusM;
  final String geofenceMessage;
  final int geofenceCooldownH;
  final int quietHoursStart;
  final int quietHoursEnd;

  const BusinessSettings({
    required this.name,
    this.address,
    this.department,
    this.city,
    this.category,
    this.description,
    this.whatsapp,
    this.instagram,
    this.latitude,
    this.longitude,
    required this.stampCooldownSeconds,
    required this.plan,
    this.planFeatures = const [],
    required this.geofenceEnabled,
    required this.geofenceRadiusM,
    required this.geofenceMessage,
    required this.geofenceCooldownH,
    required this.quietHoursStart,
    required this.quietHoursEnd,
  });

  factory BusinessSettings.fromJson(Map<String, dynamic> j) => BusinessSettings(
        name: j['name'] as String,
        address: j['address'] as String?,
        department: j['department'] as String?,
        description: j['description'] as String?,
        whatsapp: j['whatsapp'] as String?,
        instagram: j['instagram'] as String?,
        city: j['city'] as String?,
        category: j['category'] as String?,
        latitude: (j['latitude'] as num?)?.toDouble(),
        longitude: (j['longitude'] as num?)?.toDouble(),
        stampCooldownSeconds: j['stamp_cooldown_seconds'] as int? ?? 0,
        plan: j['plan'] as String? ?? 'free',
        planFeatures: ((j['plan_features'] as List<dynamic>?) ?? []).map((e) => e as String).toList(),
        geofenceEnabled: j['geofence_enabled'] as bool? ?? false,
        geofenceRadiusM: j['geofence_radius_m'] as int? ?? 300,
        geofenceMessage: j['geofence_message'] as String? ?? '',
        geofenceCooldownH: j['geofence_cooldown_h'] as int? ?? 24,
        quietHoursStart: j['quiet_hours_start'] as int? ?? 22,
        quietHoursEnd: j['quiet_hours_end'] as int? ?? 6,
      );
}

// ── HTTP Client ───────────────────────────────────────────────────────────

class MobileApiClient {
  String get _base => Env.apiBaseUrl;
  String get _supabaseBase => Env.supabaseUrl;

  /// Decodifica la respuesta JSON. Si el servidor devuelve algo que no es JSON
  /// (p. ej. un 500 en texto plano), devuelve un mapa con `error` en vez de
  /// lanzar una excepción que la UI mostraría como "error inesperado".
  Map<String, dynamic> _decode(http.Response res) {
    try {
      final data = jsonDecode(res.body);
      if (data is Map<String, dynamic>) return data;
    } on FormatException {
      // cae al mensaje genérico
    }
    return {
      'error': 'El servidor no respondió como esperábamos (código ${res.statusCode}). Intenta de nuevo en un momento.',
    };
  }

  Map<String, String> get _headers => {
        'Content-Type': 'application/json',
        'Authorization':
            'Bearer ${supabase.auth.currentSession?.accessToken ?? ''}',
      };

  Future<dynamic> get(String path) async {
    final res = await http.get(Uri.parse('$_base$path'), headers: _headers);
    return jsonDecode(res.body);
  }

  Future<Map<String, dynamic>> post(String path, Map<String, dynamic> body) async {
    final res = await http.post(
      Uri.parse('$_base$path'),
      headers: _headers,
      body: jsonEncode(body),
    );
    return _decode(res);
  }

  Future<Map<String, dynamic>> patch(String path, Map<String, dynamic> body) async {
    final res = await http.patch(
      Uri.parse('$_base$path'),
      headers: _headers,
      body: jsonEncode(body),
    );
    return _decode(res);
  }

  Future<Map<String, dynamic>> delete(String path, [Map<String, dynamic>? body]) async {
    final req = http.Request('DELETE', Uri.parse('$_base$path'));
    _headers.forEach((k, v) => req.headers[k] = v);
    if (body != null) req.body = jsonEncode(body);
    final streamed = await req.send();
    final bytes = await streamed.stream.toBytes();
    final text = utf8.decode(bytes);
    if (text.isEmpty) return {};
    return jsonDecode(text) as Map<String, dynamic>;
  }

  Future<Map<String, dynamic>> postFunction(
      String functionName, Map<String, dynamic> body) async {
    final res = await http.post(
      Uri.parse('$_supabaseBase/functions/v1/$functionName'),
      headers: _headers,
      body: jsonEncode(body),
    );
    return _decode(res);
  }

  Future<String> uploadLogo(List<int> bytes, String mimeType) =>
      _uploadImage('/api/mobile/upload/logo', bytes, mimeType, 'logo');

  Future<String> uploadBackground(List<int> bytes, String mimeType) =>
      _uploadImage('/api/mobile/upload/background', bytes, mimeType, 'background');

  Future<String> _uploadImage(String path, List<int> bytes, String mimeType, String filenamePrefix) async {
    final mimeSubtype = mimeType.contains('png')
        ? 'png'
        : mimeType.contains('webp')
            ? 'webp'
            : 'jpeg';  // ← 'jpeg', not 'jpg'
    final ext = mimeSubtype == 'jpeg' ? 'jpg' : mimeSubtype;  // filename uses .jpg
    // La sesión pudo vencer mientras la persona elegía la foto: se renueva antes de subir.
    final session = supabase.auth.currentSession;
    if (session != null && session.isExpired) {
      try {
        await supabase.auth.refreshSession();
      } catch (_) {}
    }
    final req = http.MultipartRequest(
      'POST',
      Uri.parse('$_base$path'),
    );
    req.headers['Authorization'] =
        'Bearer ${supabase.auth.currentSession?.accessToken ?? ''}';
    req.files.add(http.MultipartFile.fromBytes(
      'file',
      bytes,
      filename: '$filenamePrefix.$ext',
      contentType: MediaType('image', mimeSubtype),  // ← use mimeSubtype here
    ));
    final streamed = await req.send().timeout(const Duration(seconds: 60));
    final body = await streamed.stream.bytesToString();
    Map<String, dynamic>? json;
    try {
      json = jsonDecode(body) as Map<String, dynamic>;
    } catch (_) {
      json = null; // p. ej. 413 del servidor con texto plano
    }
    if (streamed.statusCode != 201 || json?['public_url'] is! String) {
      final msg = json?['error'] as String? ??
          (streamed.statusCode == 413
              ? 'La imagen es muy pesada. Elige otra o recórtala.'
              : 'No se pudo subir la imagen (código ${streamed.statusCode}).');
      throw UploadException(msg);
    }
    return json!['public_url'] as String;
  }

  // ── Typed API methods ─────────────────────────────────────────────────

  Future<List<LoyaltyCardModel>> getCards() async {
    final data = await get('/api/mobile/cards') as List<dynamic>;
    return data.map((e) => LoyaltyCardModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<Map<String, dynamic>> createCard(Map<String, dynamic> body) =>
      post('/api/mobile/cards', body);

  Future<Map<String, dynamic>> updateCard(String id, Map<String, dynamic> body) =>
      patch('/api/mobile/cards/$id', body);

  Future<void> deleteCard(String id) => delete('/api/mobile/cards/$id');

  Future<List<CustomerModel>> getCustomers({String? cardId}) async {
    final path = cardId != null
        ? '/api/mobile/customers?card_id=$cardId'
        : '/api/mobile/customers';
    final data = await get(path) as List<dynamic>;
    return data.map((e) => CustomerModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<BusinessSettings> getSettings() async {
    final data = await get('/api/mobile/settings') as Map<String, dynamic>;
    return BusinessSettings.fromJson(data);
  }

  Future<Map<String, dynamic>> saveSettings(Map<String, dynamic> body) =>
      patch('/api/mobile/settings', body);

  Future<PosterSettings> getPosterSettings() async {
    final data = await get('/api/mobile/poster/settings') as Map<String, dynamic>;
    return PosterSettings.fromJson(data);
  }

  Future<Map<String, dynamic>> savePosterSettings(Map<String, dynamic> body) async {
    final res = await http.patch(
      Uri.parse('$_base/api/mobile/poster/settings'),
      headers: _headers,
      body: jsonEncode(body),
    );
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Future<String> uploadPosterBackground(List<int> bytes, String mimeType) =>
      _uploadImage('/api/mobile/poster/settings/background', bytes, mimeType, 'poster-bg');

  Future<List<int>> downloadPoster(String cardId, {required String format, required String orientation}) async {
    final uri = Uri.parse('$_base/api/mobile/poster/$cardId?format=$format&orientation=$orientation');
    final res = await http.get(uri, headers: _headers);
    if (res.statusCode != 200) {
      final err = jsonDecode(res.body) as Map<String, dynamic>;
      throw Exception(err['error'] ?? 'Error al generar el cartel');
    }
    return res.bodyBytes;
  }

  Future<List<StoreListingModel>> getNearbyStores({
    double? lat,
    double? lng,
    double? radiusKm,
    String? city,
    String? category,
  }) async {
    final params = <String, String>{
      if (lat != null) 'lat': lat.toString(),
      if (lng != null) 'lng': lng.toString(),
      if (radiusKm != null) 'radius_km': radiusKm.toString(),
      if (city != null && city.isNotEmpty) 'city': city,
      if (category != null && category.isNotEmpty) 'category': category,
    };
    final uri = Uri.parse('$_base/api/mobile/directory/businesses').replace(queryParameters: params.isEmpty ? null : params);
    final res = await http.get(uri, headers: _headers);
    final json = jsonDecode(res.body) as Map<String, dynamic>;
    if (json.containsKey('error')) throw Exception(json['error']);
    final stores = json['stores'] as List<dynamic>;
    return stores.map((e) => StoreListingModel.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<CampaignsData> getCampaigns() async {
    final j = await get('/api/mobile/campaigns') as Map<String, dynamic>;
    if (j.containsKey('error')) throw Exception(j['error']);
    return CampaignsData(
      eligible: j['eligible'] as bool? ?? false,
      cards: ((j['cards'] as List<dynamic>?) ?? [])
          .map((e) => (id: (e as Map<String, dynamic>)['id'] as String, name: e['name'] as String))
          .toList(),
      campaigns: ((j['campaigns'] as List<dynamic>?) ?? [])
          .map((e) => CampaignModel.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  Future<Map<String, dynamic>> createCampaign(Map<String, dynamic> body) =>
      post('/api/mobile/campaigns', body);

  Future<Map<String, dynamic>> cancelCampaign(String id) =>
      post('/api/mobile/campaigns/$id/cancel', {});
}


/// Error al subir una imagen, con un mensaje para mostrarle al dueño.
class UploadException implements Exception {
  UploadException(this.message);
  final String message;
  @override
  String toString() => message;
}
