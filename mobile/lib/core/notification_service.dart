import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

final _plugin = FlutterLocalNotificationsPlugin();

// flutter_local_notifications has no web implementation — calling it there
// throws before first paint instead of a catchable MissingPluginException.
Future<void> initNotifications() async {
  if (kIsWeb) return;
  const android = AndroidInitializationSettings('@mipmap/ic_launcher');
  const iOS = DarwinInitializationSettings(
    requestAlertPermission: true,
    requestBadgePermission: true,
    requestSoundPermission: true,
  );
  await _plugin.initialize(
    const InitializationSettings(android: android, iOS: iOS),
  );
  // Canal de los avisos push de los negocios (campañas, sellos, premios). El servidor
  // manda channelId 'fidelitap_push' (src/lib/push/firebase.ts): mantener el mismo id.
  await _plugin
      .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
      ?.createNotificationChannel(_pushChannel);
}

const _pushChannel = AndroidNotificationChannel(
  'fidelitap_push',
  'Avisos de tus negocios',
  description: 'Promociones, sellos y premios de las tiendas donde tienes tarjeta',
  importance: Importance.high,
);

/// Muestra un push que llegó con la app abierta. Android no lo pinta solo en
/// primer plano; en iOS lo pinta el sistema (ver main.dart), así que aquí no se usa.
Future<void> showPushNotification({required String title, required String body}) async {
  if (kIsWeb) return;
  await _plugin.show(
    DateTime.now().millisecondsSinceEpoch ~/ 1000,
    title,
    body,
    NotificationDetails(
      android: AndroidNotificationDetails(
        _pushChannel.id,
        _pushChannel.name,
        channelDescription: _pushChannel.description,
        importance: Importance.high,
        priority: Priority.high,
        icon: '@mipmap/ic_launcher',
      ),
    ),
  );
}

Future<void> showWalletAddedNotification({required String cardName}) async {
  if (kIsWeb) return;
  const androidDetails = AndroidNotificationDetails(
    'wallet_channel',
    'Wallet',
    channelDescription: 'Notificaciones de tarjetas en Wallet',
    importance: Importance.high,
    priority: Priority.high,
    icon: '@mipmap/ic_launcher',
  );
  const iOSDetails = DarwinNotificationDetails(
    presentAlert: true,
    presentBadge: false,
    presentSound: true,
  );
  const details = NotificationDetails(android: androidDetails, iOS: iOSDetails);

  await _plugin.show(
    DateTime.now().millisecondsSinceEpoch ~/ 1000,
    '¡Tarjeta agregada al Wallet! 🎉',
    'Tu tarjeta "$cardName" ya está guardada en tu Wallet.',
    details,
  );
}
