// Корень приложения: шрифты, заставка, общее состояние и навигация между экранами.
import React, { useEffect } from 'react';
import { Stack, router, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Unbounded_500Medium, Unbounded_600SemiBold, Unbounded_700Bold } from '@expo-google-fonts/unbounded';
import { Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { AppProvider, useApp } from '@/state/app';
import { colors } from '@/theme/tokens';
import { onNotificationTap } from '@/lib/push';
import { ActivityIndicator, Modal, View } from 'react-native';
import { Txt } from '@/ui/Txt';

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions?.({ duration: 300, fade: true });

function Navigator() {
  const { hydrated, theme, t, disconnecting } = useApp();
  const [fontsLoaded, fontError] = useFonts({
    Unbounded_500Medium,
    Unbounded_600SemiBold,
    Unbounded_700Bold,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const ready = hydrated && (fontsLoaded || !!fontError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Нажали на уведомление владельцу — открываем отчёт
  useEffect(() => {
    if (!ready) return;
    return onNotificationTap((url) => router.push(url as Href));
  }, [ready]);

  if (!ready) return null;

  return (
    <>
    <StatusBar style={theme === 'dark' ? 'light' : 'dark'} />
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
        animation: 'fade',
        animationDuration: 220,
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="welcome" />
      <Stack.Screen name="connect" options={{ animation: 'fade' }} />
      <Stack.Screen name="device" options={{ animation: 'fade' }} />
      <Stack.Screen name="start" options={{ animation: 'fade' }} />
      <Stack.Screen name="report" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="printer" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="pay-qr" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="shift-view" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="login" options={{ animation: 'fade' }} />
      <Stack.Screen name="shift-open" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="pos" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="pay" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="paid" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="shift-close" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="receipts" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="receipt-edit" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="menu" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="dish" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="stock" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="stock-count" options={{ animation: 'slide_from_right' }} />
    </Stack>
    {/* Касса отключается: пока уходят последние чеки, ничего нажать нельзя */}
    <Modal visible={disconnecting} transparent animationType="fade" statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: colors.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <View style={{ backgroundColor: colors.card, borderRadius: 22, padding: 24, gap: 14, alignItems: 'center', maxWidth: 340 }}>
          <ActivityIndicator size="large" color={colors.coral} />
          <Txt v="bold" size={15} style={{ textAlign: 'center' }}>
            {t('acc.disconnecting')}
          </Txt>
        </View>
      </View>
    </Modal>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AppProvider>
          <Navigator />
        </AppProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
