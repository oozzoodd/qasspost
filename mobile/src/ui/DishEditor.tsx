// Редактор блюда (для админа). На телефоне — отдельный экран, на планшете — правая часть экрана «Меню».
// Иконка по умолчанию берётся из категории; владелец может выбрать другую или поставить фото.
import React, { useEffect, useRef, useState } from 'react';
import { View, Image, ActivityIndicator, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { colors, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import { dropPhoto, pickPhoto } from '@/lib/photos';
import { haptic } from '@/lib/haptics';
import { Txt } from './Txt';
import { Icon, type IconName } from './Icon';
import { Button } from './Button';
import { MoneyInput } from './MoneyInput';
import { PressableScale } from './PressableScale';
import { Switch } from './Switch';
import { tint } from './parts';
import { Field, IconGrid, Section } from './form';
import { Sheet } from './Sheet';
import { QtyInput } from './QtyInput';
import { ProductPicker } from './stock';
import type { RecipeLine } from '@/data/demo';
import { fmtQty, recipeFactor, recipeUnit } from '@/lib/units';

// onDirty — есть ли несохранённые изменения: экран спросит, прежде чем уйти
export function DishEditor({ id, defaultCat, onDone, onDirty }: { id?: number; defaultCat?: string; onDone: () => void; onDirty?: (dirty: boolean) => void }) {
  const { t, name, menu, categories, products, saveDish, deleteDish } = useApp();
  const { width } = useWindowDimensions();
  const narrow = width < 400; // на узком телефоне кнопки фото и поля техкарты — в столбик
  const photoBasis = narrow ? '100%' : '40%';
  const old = id != null ? menu.find((m) => m.id === id) : undefined;
  const known = (c?: string) => (c && categories.some((x) => x.id === c) ? c : undefined);
  // у блюда без категории её надо выбрать самому, новому блюду подставляем первую
  const firstCat = old ? (known(old.cat) ?? '') : (known(defaultCat) ?? categories[0]?.id ?? '');

  const [nameUz, setNameUz] = useState(old?.name.uz ?? '');
  const [nameRu, setNameRu] = useState(old?.name.ru ?? '');
  const [cat, setCat] = useState(firstCat);
  const [price, setPrice] = useState<number | null>(old?.price ?? null);
  const [icon, setIcon] = useState<IconName>(old?.icon ?? categories.find((c) => c.id === firstCat)?.icon ?? 'dish');
  const [iconChosen, setIconChosen] = useState(!!old); // пока не выбрали сами — иконка следует за категорией
  const [photo, setPhoto] = useState<string | undefined>(old?.photo);
  const [inSale, setInSale] = useState(!old?.hidden);
  const [recipe, setRecipe] = useState<RecipeLine[]>(old?.recipe ?? []);
  const [picking, setPicking] = useState(false); // выбор продукта для техкарты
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

  // Изменилось ли что-то с открытия. Сравниваем с тем, что было в полях сначала.
  const now = JSON.stringify([nameUz, nameRu, cat, price, iconChosen ? icon : null, photo ?? null, inSale, recipe]);
  const [first] = useState(now);
  const dirty = now !== first;
  useEffect(() => {
    onDirty?.(dirty);
  }, [dirty, onDirty]);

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
    const rec = recipe.filter((r) => r.amount > 0 && products.some((p) => p.id === r.productId));
    saveDish({ id, cat, name: { uz, ru }, price: price ?? 0, icon, tint: tn, photo, hidden: !inSale, recipe: rec.length ? rec : undefined });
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
        {categories.length === 0 || (tried && !cat) ? (
          <Txt v="bold" size={13} color={colors.redInk}>
            {t(categories.length === 0 ? 'dish.noCats' : 'dish.needCat')}
          </Txt>
        ) : null}
      </Section>

      <Section title={t('dish.price')}>
        <MoneyInput value={price} onChange={setPrice} size={22} height={56} unit={t('sum')} label={t('dish.price')} error={tried && noPrice} />
        {tried && noPrice ? (
          <Txt v="bold" size={13} color={colors.redInk}>
            {t('dish.needPrice')}
          </Txt>
        ) : null}
      </Section>

      <Section title={t('rec.title')} hint={t('rec.hint')}>
        {recipe.length === 0 ? (
          <Txt size={13} color={colors.muted}>
            {t('rec.empty')}
          </Txt>
        ) : (
          recipe.map((r) => {
            const p = products.find((x) => x.id === r.productId);
            if (!p) return null;
            const f = recipeFactor(p.unit);
            const input = (
              <QtyInput
                value={r.amount ? Math.round(r.amount * f * 10) / 10 : null}
                onChange={(v) => setRecipe((list) => list.map((x) => (x.productId === r.productId ? { ...x, amount: (v ?? 0) / f } : x)))}
                unit={recipeUnit(p.unit, t)}
                label={name(p)}
                decimals={p.unit !== 'pcs'}
                height={46}
                size={16}
              />
            );
            return (
              <View key={r.productId} style={{ gap: 6, paddingBottom: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt v="bold" size={15} numberOfLines={2}>
                      {name(p)}
                    </Txt>
                    <Txt size={12} color={colors.muted}>
                      {t('rec.inStock', { v: fmtQty(p.qty, p.unit, t) })}
                    </Txt>
                  </View>
                  {narrow ? null : <View style={{ width: 128 }}>{input}</View>}
                  <PressableScale
                    onPress={() => setRecipe((list) => list.filter((x) => x.productId !== r.productId))}
                    accessibilityLabel={`${t('pos.removeOne')}: ${name(p)}`}
                    style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="close" size={18} color={colors.muted} stroke={2.4} />
                  </PressableScale>
                </View>
                {narrow ? input : null}
              </View>
            );
          })
        )}
        <PressableScale
          onPress={() => setPicking(true)}
          scaleTo={0.98}
          style={{ height: 46, borderRadius: 14, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.field, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
        >
          <Icon name="plus" size={18} stroke={2.4} />
          <Txt v="bold" size={15}>
            {t('rec.add')}
          </Txt>
        </PressableScale>
      </Section>

      <Sheet open={picking} onClose={() => setPicking(false)} title={t('st.choose')} closeLabel={t('pin.cancel')}>
        {() => (
          <ProductPicker
            exclude={recipe.map((r) => r.productId)}
            onPick={(p) => {
              setRecipe((list) => [...list, { productId: p.id, amount: p.unit === 'pcs' ? 1 : 0 }]);
              setPicking(false);
            }}
          />
        )}
      </Sheet>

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
