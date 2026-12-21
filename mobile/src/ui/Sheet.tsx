// Окно, которое выезжает снизу: заголовок, крестик, прокручиваемое содержимое.
// Содержимое создаётся заново при каждом открытии, поэтому поля всегда начинаются с чистого листа.
import React from 'react';
import { KeyboardAvoidingView, Modal, Pressable, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { Txt } from './Txt';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { KeyboardScroll } from '@/ui/KeyboardScroll';

export function Sheet({ open, onClose, title, closeLabel, children }: { open: boolean; onClose: () => void; title: string; closeLabel: string; children: () => React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {open ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
            <Animated.View entering={motion.fade()} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.scrim }}>
              <Pressable accessibilityLabel={closeLabel} onPress={onClose} style={{ flex: 1 }} />
            </Animated.View>
            <Animated.View
              entering={motion.sheetIn()}
              accessibilityViewIsModal
              style={[{ width: '100%', maxWidth: 520, maxHeight: height * 0.92, backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10 }, shadow.raised()]}
            >
              <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, marginBottom: 8 }} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingBottom: 8 }}>
                <Txt v="display" size={18} style={{ flex: 1 }} numberOfLines={2} accessibilityRole="header">
                  {title}
                </Txt>
                <PressableScale onPress={onClose} accessibilityLabel={closeLabel} style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="close" size={18} stroke={2.4} />
                </PressableScale>
              </View>
              <KeyboardScroll pad={false} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18 + insets.bottom, gap: 14 }} keyboardShouldPersistTaps="handled">
                {children()}
              </KeyboardScroll>
            </Animated.View>
          </View>
        </KeyboardAvoidingView>
      ) : null}
    </Modal>
  );
}
