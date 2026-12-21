// Окно категории (для админа): название на двух языках, цвет и иконка для новых блюд.
// Удалить можно только пустую категорию.
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, View, useWindowDimensions, KeyboardAvoidingView } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import type { Category, Tint } from '@/data/demo';
import { haptic } from '@/lib/haptics';
import { Txt } from './Txt';
import { Icon } from './Icon';
import { Button } from './Button';
import { PressableScale } from './PressableScale';
import { Field, IconGrid } from './form';
import { tint } from './parts';
import { KeyboardScroll } from '@/ui/KeyboardScroll';

const TINTS: Tint[] = ['wrap', 'burger', 'snack', 'drink'];

type Props = { open: boolean; cat: Category | null; onClose: () => void };

export function CategorySheet({ open, cat, onClose }: Props) {
  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {open ? (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <Sheet cat={cat} onClose={onClose} />
        </KeyboardAvoidingView>
      ) : null}
    </Modal>
  );
}

function Sheet({ cat, onClose }: { cat: Category | null; onClose: () => void }) {
  const { t, menu, saveCategory, deleteCategory } = useApp();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [uz, setUz] = useState(cat?.name.uz ?? '');
  const [ru, setRu] = useState(cat?.name.ru ?? '');
  const [tn, setTn] = useState<Tint>(cat?.tint ?? 'wrap');
  const [icon, setIcon] = useState(cat?.icon ?? 'dish');
  const [tried, setTried] = useState(false);
  const [armed, setArmed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const count = cat ? menu.filter((m) => m.cat === cat.id).length : 0;
  const noName = !uz.trim() && !ru.trim();

  useEffect(() => {
    if (!armed) return;
    const tm = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(tm);
  }, [armed]);

  const save = () => {
    setTried(true);
    if (noName) return haptic.error();
    saveCategory({ id: cat?.id, name: { uz: uz.trim() || ru.trim(), ru: ru.trim() || uz.trim() }, tint: tn, icon });
    haptic.success();
    onClose();
  };
  const del = () => {
    if (!cat) return;
    if (count > 0) {
      setBlocked(true);
      haptic.error();
      return;
    }
    if (!armed) {
      setArmed(true);
      haptic.warning();
      return;
    }
    deleteCategory(cat.id);
    onClose();
  };

  return (
    <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
      <Animated.View entering={motion.fade()} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.scrim }}>
        <Pressable accessibilityLabel={t('pin.cancel')} onPress={onClose} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.View
        entering={motion.sheetIn()}
        accessibilityViewIsModal
        style={[{ width: '100%', maxWidth: 520, maxHeight: height * 0.92, backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10 }, shadow.raised()]}
      >
        <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, marginBottom: 8 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, paddingBottom: 8 }}>
          <Txt v="display" size={18} style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
            {cat ? t('cat.edit') : t('cat.new')}
          </Txt>
          <PressableScale onPress={onClose} accessibilityLabel={t('pin.cancel')} style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="close" size={18} stroke={2.4} />
          </PressableScale>
        </View>
        <KeyboardScroll pad={false} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: 18 + insets.bottom, gap: 14 }} keyboardShouldPersistTaps="handled">
          <Field label={t('dish.nameUz')} value={uz} onChange={setUz} placeholder={t('cat.namePhUz')} error={tried && noName} />
          <Field label={t('dish.nameRu')} value={ru} onChange={setRu} placeholder={t('cat.namePhRu')} error={tried && noName} />
          {tried && noName ? (
            <Txt v="bold" size={13} color={colors.redInk}>
              {t('dish.needName')}
            </Txt>
          ) : null}

          <View style={{ gap: 8 }}>
            <Txt v="bold" size={14}>
              {t('cat.color')}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {TINTS.map((x) => {
                const c = tint(x);
                const on = x === tn;
                return (
                  <PressableScale
                    key={x}
                    onPress={() => setTn(x)}
                    scaleTo={0.9}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={x}
                    style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: c.bg, borderWidth: 3, borderColor: on ? colors.coral : 'transparent', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name={icon} size={22} color={c.fg} stroke={2} />
                  </PressableScale>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 8 }}>
            <Txt v="bold" size={14}>
              {t('cat.icon')}
            </Txt>
            <IconGrid value={icon} onChange={setIcon} tintName={tn} />
          </View>

          <Button title={t('dish.save')} icon="check" onPress={save} style={{ marginTop: 4 }} />
          {cat ? (
            <Button kind="ghost" icon="trash" title={armed ? t('dish.confirmDelete') : t('cat.delete')} onPress={del} height={46} size={15} style={armed ? { backgroundColor: colors.redSoft } : undefined} />
          ) : null}
          {blocked ? (
            <Txt v="bold" size={13} color={colors.redInk} style={{ textAlign: 'center' }}>
              {t('cat.notEmpty')}
            </Txt>
          ) : null}
        </KeyboardScroll>
      </Animated.View>
    </View>
  );
}
