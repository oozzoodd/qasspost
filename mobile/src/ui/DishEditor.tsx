// Редактор блюда (для админа). На телефоне — отдельный экран, на планшете — правая часть экрана «Меню».
// Иконка по умолчанию берётся из категории; владелец может выбрать другую или поставить фото.
import React, { useEffect, useRef, useState } from 'react';
import { View, TextInput, Image, ActivityIndicator, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { colors, fonts, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import { dropPhoto, pickPhoto } from '@/lib/photos';
import { haptic } from '@/lib/haptics';
import { Txt } from './Txt';
import { Icon, foodIcons, type IconName } from './Icon';
import { Button } from './Button';
import { MoneyInput } from './MoneyInput';
import { PressableScale } from './PressableScale';
import { Switch } from './Switch';
import { tint } from './parts';

export function Field({ label, value, onChange, placeholder, error }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; error?: boolean }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Txt v="bold" size={14}>
        {label}
      </Txt>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.pinEmpty}
        accessibilityLabel={label}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        maxLength={40}
        style={{
          height: 50,
          borderRadius: 14,
          borderWidth: focus || error ? 2 : 1,
          borderColor: error ? colors.red : focus ? colors.ink : colors.field,
          backgroundColor: colors.card,
          paddingHorizontal: 14,
          fontFamily: fonts.semibold,
          fontSize: 16,
          color: colors.ink,
        }}
      />
    </View>
  );
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View style={[{ backgroundColor: colors.card, borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 12 }, shadow.card()]}>
      <View style={{ gap: 2 }}>
        <Txt v="heavy" size={15}>
          {title}
        </Txt>
        {hint ? (
          <Txt size={12} color={colors.muted}>
            {hint}
          </Txt>
        ) : null}
      </View>
      {children}
    </View>
  );
}

// Сетка иконок для выбора
export function IconGrid({ value, onChange, tintName }: { value: IconName; onChange: (i: IconName) => void; tintName: Parameters<typeof tint>[0] }) {
  const c = tint(tintName);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {foodIcons.map((i) => {
        const on = i === value;
        return (
          <PressableScale
            key={i}
            onPress={() => onChange(i)}
            scaleTo={0.9}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={i}
            style={{ width: 46, height: 46, borderRadius: 14, borderWidth: 2, borderColor: on ? colors.coral : 'transparent', backgroundColor: on ? c.bg : colors.well, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={i} size={22} color={on ? c.fg : colors.muted} stroke={1.9} />
          </PressableScale>
        );
      })}
    </View>
  );
}

export function DishEditor({ id, defaultCat, onDone }: { id?: number; defaultCat?: string; onDone: () => void }) {
  const { t, name, menu, categories, saveDish, deleteDish } = useApp();
  const { width } = useWindowDimensions();
  const photoBasis = width < 400 ? '100%' : '40%'; // на узком телефоне кнопки фото друг под другом
  const old = id != null ? menu.find((m) => m.id === id) : undefined;
  const firstCat = old?.cat ?? defaultCat ?? categories[0]?.id ?? '';

  const [nameUz, setNameUz] = useState(old?.name.uz ?? '');
  const [nameRu, setNameRu] = useState(old?.name.ru ?? '');
  const [cat, setCat] = useState(firstCat);
  const [price, setPrice] = useState<number | null>(old?.price ?? null);
  const [icon, setIcon] = useState<IconName>(old?.icon ?? categories.find((c) => c.id === firstCat)?.icon ?? 'dish');
  const [iconChosen, setIconChosen] = useState(!!old); // пока не выбрали сами — иконка следует за категорией
  const [photo, setPhoto] = useState<string | undefined>(old?.photo);
  const [inSale, setInSale] = useState(!old?.hidden);
  const [tried, setTried] = useState(false); // нажимали «Сохранить» — показываем ошибки
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  const picked = useRef<string[]>([]); // фото, выбранные здесь: несохранённые удалим при выходе
  const saved = useRef(false);

  useEffect(() => {
    const list = picked.current; // один и тот же массив, в него только добавляем
    return () => {
      if (saved.current) return;
      for (const p of list) dropPhoto(p);
    };
  }, []);
  useEffect(() => {
    if (!armed) return;
    const tm = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(tm);
  }, [armed]);

  const category = categories.find((c) => c.id === cat);
  const tn = category?.tint ?? 'snack';
  const c = tint(tn);
  const noName = !nameUz.trim() && !nameRu.trim();
  const noPrice = !price;

  const chooseCat = (id: string) => {
    setCat(id);
    if (!iconChosen) setIcon(categories.find((x) => x.id === id)?.icon ?? icon);
  };

  const getPhoto = async (from: 'library' | 'camera') => {
    setBusy(true);
    setDenied(false);
    const res = await pickPhoto(id ?? Date.now(), from);
    setBusy(false);
    if (res === 'denied') return setDenied(true);
    if (!res) return;
    picked.current.push(res);
    setPhoto(res);
  };

  const save = () => {
    setTried(true);
    if (noName || noPrice || !cat) {
      haptic.error();
      return;
    }
    const uz = nameUz.trim() || nameRu.trim();
    const ru = nameRu.trim() || nameUz.trim();
    saved.current = true;
    // выбранные, но не оставленные фото удаляем
    for (const p of picked.current) if (p !== photo) dropPhoto(p);
    saveDish({ id, cat, name: { uz, ru }, price: price ?? 0, icon, tint: tn, photo, hidden: !inSale });
    haptic.success();
    onDone();
  };

  const del = () => {
    if (id == null) return;
    if (!armed) {
      setArmed(true);
      haptic.warning();
      return;
    }
    saved.current = true;
    for (const p of picked.current) dropPhoto(p);
    deleteDish(id);
    onDone();
  };

  const previewName = (nameUz.trim() || nameRu.trim() || t('dish.new')).slice(0, 40);

  return (
    <View style={{ gap: 12 }}>
      {/* Превью: как плитка будет выглядеть на кассе */}
      <Animated.View entering={motion.enter(20)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={[{ width: 150, height: 122, borderRadius: 20, backgroundColor: colors.card, padding: 12, borderWidth: 2, borderColor: colors.card, opacity: inSale ? 1 : 0.55 }, shadow.card()]}>
          {photo ? (
            <Image source={{ uri: photo }} style={{ height: 50, borderRadius: 12, backgroundColor: c.bg }} resizeMode="cover" />
          ) : (
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={icon} size={22} color={c.fg} stroke={1.9} />
            </View>
          )}
          <Txt v="bold" size={14} numberOfLines={photo ? 1 : 2} style={{ marginTop: 'auto' }}>
            {previewName}
          </Txt>
          <Txt v="displayMedium" size={14} style={{ marginTop: 2 }}>
            {money(price ?? 0)}
          </Txt>
        </View>
        <Txt size={13} color={colors.muted} style={{ flex: 1 }}>
          {t('dish.preview')}
        </Txt>
      </Animated.View>

      <Section title={t('dish.photo')} hint={t('dish.photoHint')}>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Button kind="secondary" icon="image" title={t('dish.gallery')} height={46} size={14} onPress={() => getPhoto('library')} style={{ flexGrow: 1, flexBasis: photoBasis }} />
          <Button kind="secondary" icon="camera" title={t('dish.camera')} height={46} size={14} onPress={() => getPhoto('camera')} style={{ flexGrow: 1, flexBasis: photoBasis }} />
          {photo ? <Button kind="ghost" icon="trash" title={t('dish.removePhoto')} height={42} size={14} onPress={() => setPhoto(undefined)} style={{ flexBasis: '100%' }} /> : null}
        </View>
        {busy ? <ActivityIndicator color={colors.coral} /> : null}
        {denied ? (
          <Txt v="bold" size={13} color={colors.redInk}>
            {t('dish.denied')}
          </Txt>
        ) : null}
      </Section>

      <Section title={t('dish.icon')} hint={t('dish.iconHint')}>
        <IconGrid
          value={icon}
          tintName={tn}
          onChange={(i) => {
            setIcon(i);
            setIconChosen(true);
          }}
        />
      </Section>

      <Section title={t('dish.name')}>
        <Field label={t('dish.nameUz')} value={nameUz} onChange={setNameUz} placeholder={t('dish.namePhUz')} error={tried && noName} />
        <Field label={t('dish.nameRu')} value={nameRu} onChange={setNameRu} placeholder={t('dish.namePhRu')} error={tried && noName} />
        {tried && noName ? (
          <Txt v="bold" size={13} color={colors.redInk}>
            {t('dish.needName')}
          </Txt>
        ) : null}
      </Section>

      <Section title={t('dish.category')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {categories.map((x) => {
            const on = x.id === cat;
            const xc = tint(x.tint);
            return (
              <PressableScale
                key={x.id}
                onPress={() => chooseCat(x.id)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={{ height: 42, paddingHorizontal: 12, borderRadius: 999, borderWidth: on ? 2 : 1, borderColor: on ? colors.coral : colors.lineStrong, backgroundColor: on ? colors.coralSoft : colors.card, flexDirection: 'row', alignItems: 'center', gap: 6 }}
              >
                <View style={{ width: 24, height: 24, borderRadius: 8, backgroundColor: xc.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={x.icon} size={14} color={xc.fg} stroke={2} />
                </View>
                <Txt v="bold" size={14} numberOfLines={1}>
                  {name(x)}
                </Txt>
              </PressableScale>
            );
          })}
        </View>
      </Section>

      <Section title={t('dish.price')}>
        <MoneyInput value={price} onChange={setPrice} size={22} height={56} unit={t('sum')} label={t('dish.price')} error={tried && noPrice} />
        {tried && noPrice ? (
          <Txt v="bold" size={13} color={colors.redInk}>
            {t('dish.needPrice')}
          </Txt>
        ) : null}
      </Section>

      <View style={[{ backgroundColor: inSale ? colors.greenSoft : colors.card, borderRadius: 18, borderWidth: inSale ? 0 : 1, borderColor: colors.line, paddingHorizontal: 14, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
        <Txt v="bold" size={15} color={inSale ? colors.greenInk : colors.ink} style={{ flex: 1 }}>
          {t('dish.inSale')}
        </Txt>
        <Switch value={inSale} onChange={setInSale} label={t('dish.inSale')} />
      </View>

      <Button title={t('dish.save')} icon="check" onPress={save} style={{ marginTop: 6 }} />
      {id != null ? (
        <Button kind="ghost" icon="trash" title={armed ? t('dish.confirmDelete') : t('dish.delete')} onPress={del} height={48} size={15} style={armed ? { backgroundColor: colors.redSoft } : undefined} />
      ) : null}
    </View>
  );
}
