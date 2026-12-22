// Меню кассира: открывается по нажатию на аватар в кассе.
// Чеки смены, закрытие смены и смена кассира (выход к экрану PIN).
import React from 'react';
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { Txt } from './Txt';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { tint } from './parts';
import type { Staff } from '@/data/demo';

type Item = { icon: IconName; label: string; value?: string; warn?: boolean; onPress: () => void; tone?: 'danger' };

export function UserMenu({
  visible,
  onClose,
  user,
  title,
  subtitle,
  initials,
  items,
}: {
  visible: boolean;
  onClose: () => void;
  user: Staff;
  title: string;
  subtitle: string;
  initials: string;
  items: Item[];
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const top = insets.top + 66;
  const c = tint(user.tint);
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {visible ? (
        <View style={{ flex: 1 }}>
          <Animated.View entering={motion.fade()} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(28,43,69,0.18)' }}>
            <Pressable accessibilityLabel={title} onPress={onClose} style={{ flex: 1 }} />
          </Animated.View>
          <Animated.View
            entering={motion.pop()}
            exiting={FadeOut.duration(120)}
            accessibilityViewIsModal
            style={[
              {
                position: 'absolute',
                top,
                maxHeight: height - top - insets.bottom - 12, // на низком экране список прокручивается
                right: 12,
                width: 272,
                maxWidth: '92%',
                backgroundColor: colors.card,
                borderRadius: 22,
                padding: 8,
                transformOrigin: 'top right',
              },
              shadow.raised(),
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.divider, marginBottom: 4 }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
                <Txt v="heavy" size={14} color={c.fg}>
                  {initials}
                </Txt>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="heavy" size={15} numberOfLines={1}>
                  {title}
                </Txt>
                <Txt size={12} color={colors.muted} numberOfLines={1}>
                  {subtitle}
                </Txt>
              </View>
            </View>
            <ScrollView style={{ flexGrow: 0 }} bounces={false}>
            {items.map((it) => (
              <PressableScale
                key={it.label}
                onPress={() => {
                  onClose();
                  it.onPress();
                }}
                scaleTo={0.98}
                accessibilityRole="menuitem"
                style={{ minHeight: 48, borderRadius: 14, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <View style={{ width: 34, height: 34, borderRadius: 11, backgroundColor: it.tone === 'danger' ? colors.coralSoft : colors.well, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={it.icon} size={18} stroke={2.1} color={it.tone === 'danger' ? colors.coralInk : colors.ink} />
                </View>
                <Txt v="bold" size={15} style={{ flex: 1 }} numberOfLines={2}>
                  {it.label}
                </Txt>
                {it.value ? (
                  <View style={{ minWidth: 26, height: 24, paddingHorizontal: 8, borderRadius: 12, backgroundColor: it.warn ? colors.goldSoft : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                    <Txt v="bold" size={13} color={it.warn ? colors.goldInk : colors.muted}>
                      {it.value}
                    </Txt>
                  </View>
                ) : null}
              </PressableScale>
            ))}
            </ScrollView>
          </Animated.View>
        </View>
      ) : null}
    </Modal>
  );
}
