// Экран 13: блюдо — добавление или изменение (на телефоне). Только для админа.
import React, { useEffect } from 'react';
import { View, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '@/theme/tokens';
import { useApp } from '@/state/app';
import { Txt } from '@/ui/Txt';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { DishEditor } from '@/ui/DishEditor';

export default function DishScreen() {
  const { t, name, admin } = useApp();
  const params = useLocalSearchParams<{ id?: string; cat?: string }>();
  const id = params.id ? Number(params.id) : undefined;

  useEffect(() => {
    if (!admin) router.back();
  }, [admin]);
  if (!admin) return null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28, width: '100%', maxWidth: 560, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 }}>
            <PressableScale onPress={() => router.back()} accessibilityLabel={t('back')} style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="back" size={22} stroke={2.4} />
            </PressableScale>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="display" size={20} numberOfLines={2} accessibilityRole="header">
                {id != null ? t('dish.edit') : t('dish.new')}
              </Txt>
              <Txt size={13} color={colors.muted} numberOfLines={1}>
                {t('rc.adminOn', { name: name(admin) })}
              </Txt>
            </View>
          </View>
          <DishEditor id={id} defaultCat={params.cat} onDone={() => router.back()} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
