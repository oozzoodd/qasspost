// Экран 8: меню.
// Блюда по категориям с переключателем «в продаже» (стоп-лист) — его может нажать и кассир.
// Добавлять, менять и удалять блюда и категории — только админ (PIN админа).
// На планшете справа сразу открывается редактор выбранного блюда.
import React, { useEffect, useMemo, useState } from 'react';
import { View, SectionList, TextInput, Image, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, fonts, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import type { Category, MenuItem } from '@/data/demo';
import { Txt } from '@/ui/Txt';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { Switch } from '@/ui/Switch';
import { PressableScale } from '@/ui/PressableScale';
import { AdminPin } from '@/ui/AdminPin';
import { CategorySheet } from '@/ui/CategorySheet';
import { DishEditor } from '@/ui/DishEditor';
import { tint } from '@/ui/parts';
import { KeyboardScroll } from '@/ui/KeyboardScroll';
import { finder } from '@/lib/search';
import { confirmAsk } from '@/lib/confirm';
import { useLeaveGuard } from '@/lib/useLeaveGuard';

type Tab = 'dishes' | 'cats';

function Thumb({ item, size = 40 }: { item: MenuItem; size?: number }) {
  const c = tint(item.tint);
  if (item.photo) return <Image source={{ uri: item.photo }} style={{ width: size, height: size, borderRadius: 12, backgroundColor: c.bg }} resizeMode="cover" />;
  return (
    <View style={{ width: size, height: size, borderRadius: 12, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={item.icon} size={size * 0.55} color={c.fg} stroke={1.9} />
    </View>
  );
}

export default function MenuScreen() {
  const { t, name, user, menu, categories, toggleDish, admin, adminLogout } = useApp();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= 900;
  const narrow = width < 400; // на узком телефоне цена под названием, чтобы название не ломалось
  const [tab, setTab] = useState<Tab>('dishes');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [pinFor, setPinFor] = useState<null | (() => void)>(null);
  const [catSheet, setCatSheet] = useState<{ open: boolean; cat: Category | null }>({ open: false, cat: null });
  const [selected, setSelected] = useState<number | 'new' | null>(null); // планшет: что открыто справа
  const [dirty, setDirty] = useState(false); // планшет: в открытом блюде есть несохранённое
  useLeaveGuard(wide && !!admin && selected != null && dirty);

  useEffect(() => {
    if (!user) router.replace('/');
  }, [user]);

  const groups = useMemo(() => {
    const found = finder(q);
    const known = new Set(categories.map((c) => c.id));
    const loose = menu.filter((m) => !known.has(m.cat) && found(m)); // блюда без категории тоже видно
    return [
      ...categories.map((c) => ({ key: c.id, cat: c as Category | null, data: menu.filter((m) => m.cat === c.id && found(m)) })).filter((g) => !q.trim() || g.data.length > 0),
      ...(loose.length ? [{ key: 'none', cat: null as Category | null, data: loose }] : []),
    ];
  }, [categories, menu, q]);

  if (!user) return null;

  const asAdmin = (fn: () => void) => {
    if (admin) fn();
    else setPinFor(() => fn);
  };
  const openDish = (id: number | 'new', cat?: string) =>
    asAdmin(() => {
      if (wide && selected === id) return; // уже открыто
      const show = () => {
        setDirty(false);
        setSelected(id);
      };
      // на планшете открыто другое блюдо с несохранёнными изменениями — сначала спрашиваем
      if (wide && selected != null && dirty) confirmAsk(t('leave.ask'), t('leave.ok'), t('leave.stay'), show);
      else if (wide) show();
      else router.push({ pathname: '/dish', params: id === 'new' ? (cat ? { cat } : {}) : { id: String(id) } });
    });
  const openCat = (cat: Category | null) => asAdmin(() => setCatSheet({ open: true, cat }));

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <PressableScale onPress={() => router.back()} accessibilityLabel={t('back')} style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="back" size={22} stroke={2.4} />
      </PressableScale>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="display" size={22} numberOfLines={1} accessibilityRole="header">
          {t('mn.title')}
        </Txt>
        <Txt size={13} color={colors.muted} numberOfLines={1}>
          {t('mn.sub', { n: menu.length, c: categories.length })}
        </Txt>
      </View>
      {tab === 'dishes' ? (
        <PressableScale
          onPress={() => {
            setSearching((v) => !v);
            setQ('');
          }}
          accessibilityLabel={t('pos.search')}
          style={{ width: 46, height: 46, borderRadius: 15, borderWidth: 1, borderColor: searching ? colors.ink : colors.lineStrong, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name={searching ? 'close' : 'search'} size={20} stroke={2.2} />
        </PressableScale>
      ) : null}
    </View>
  );

  const adminBar =
    admin && admin.id !== user.id ? (
      <Animated.View entering={motion.fade()} style={{ marginTop: 12, borderRadius: 14, backgroundColor: colors.greenSoft, paddingVertical: 8, paddingLeft: 12, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="shield" size={16} color={colors.greenInk} stroke={2.2} />
        <Txt v="bold" size={13} color={colors.greenInk} style={{ flex: 1 }} numberOfLines={1}>
          {t('rc.adminOn', { name: name(admin) })}
        </Txt>
        <PressableScale onPress={adminLogout} style={{ height: 32, paddingHorizontal: 10, borderRadius: 10, backgroundColor: colors.card, justifyContent: 'center' }}>
          <Txt v="heavy" size={12} color={colors.greenInk}>
            {t('rc.exit')}
          </Txt>
        </PressableScale>
      </Animated.View>
    ) : null;

  const search = searching ? (
    <Animated.View entering={motion.fade()} style={{ marginTop: 12, height: 48, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
      <Icon name="search" size={20} color={colors.muted} />
      <TextInput
        value={q}
        onChangeText={setQ}
        autoFocus
        placeholder={t('pos.search')}
        placeholderTextColor={colors.muted}
        accessibilityLabel={t('pos.search')}
        style={{ flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 15, color: colors.ink, padding: 0 }}
      />
    </Animated.View>
  ) : null;

  const dishRow = (m: MenuItem, i: number, n: number) => {
    const sel = wide && selected === m.id;
    return (
      <View
        style={{
          backgroundColor: sel ? colors.coralSoft : colors.card,
          borderTopLeftRadius: i === 0 ? 18 : 0,
          borderTopRightRadius: i === 0 ? 18 : 0,
          borderBottomLeftRadius: i === n - 1 ? 18 : 0,
          borderBottomRightRadius: i === n - 1 ? 18 : 0,
          borderWidth: 1,
          borderTopWidth: i === 0 ? 1 : 0,
          borderColor: colors.line,
          borderBottomColor: i === n - 1 ? colors.line : colors.divider,
        }}
      >
        <View style={{ minHeight: 66, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <PressableScale
            onPress={() => openDish(m.id)}
            scaleTo={0.98}
            dim={false}
            accessibilityRole="button"
            accessibilityLabel={`${name(m)}, ${money(m.price)}`}
            style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12, opacity: m.hidden ? 0.6 : 1 }}
          >
            <Thumb item={m} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt v="bold" size={15} numberOfLines={2}>
                {name(m)}
              </Txt>
              {narrow ? (
                <Txt v="displayMedium" size={12} color={colors.muted}>
                  {money(m.price)}
                </Txt>
              ) : null}
              {m.hidden ? (
                <Txt v="semibold" size={12} color={colors.goldInk}>
                  {t('mn.hidden')}
                </Txt>
              ) : null}
            </View>
            {narrow ? null : (
              <Txt v="displayMedium" size={13}>
                {money(m.price)}
              </Txt>
            )}
          </PressableScale>
          <Switch value={!m.hidden} onChange={() => toggleDish(m.id)} label={`${t('dish.inSale')}: ${name(m)}`} />
        </View>
      </View>
    );
  };

  const groupHeader = (g: (typeof groups)[number]) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 16, paddingBottom: 8, paddingHorizontal: 4, gap: 8 }}>
      <Txt v="heavy" size={12} color={colors.muted} style={{ letterSpacing: 0.8, textTransform: 'uppercase', flexShrink: 1 }} numberOfLines={1}>
        {g.cat ? name(g.cat) : t('mn.noCat')}
      </Txt>
      <Txt size={12} color={colors.muted}>
        {t('mn.count', { n: g.data.length })}
      </Txt>
    </View>
  );
  // пустая категория — сразу предлагаем добавить блюдо
  const groupEmpty = (g: (typeof groups)[number]) =>
    g.data.length || !g.cat ? null : (
      <PressableScale
        onPress={() => openDish('new', g.cat?.id)}
        scaleTo={0.98}
        style={{ height: 56, borderRadius: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.field, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
      >
        <Icon name="plus" size={18} color={colors.muted} stroke={2.4} />
        <Txt v="bold" size={14} color={colors.muted}>
          {t('mn.empty')}
        </Txt>
      </PressableScale>
    );
  const dishesFooter = (
    <View>
      {groups.length === 0 ? (
        <Txt color={colors.muted} style={{ textAlign: 'center', paddingTop: 40 }}>
          {t('pos.nothing')}
        </Txt>
      ) : null}
      <Txt size={12} color={colors.muted} style={{ marginTop: 14, marginHorizontal: 4, lineHeight: 18 }}>
        {t('mn.toggleHint')}
      </Txt>
    </View>
  );

  const catsList = (
    <View style={[{ marginTop: 14, backgroundColor: colors.card, borderRadius: 18 }, shadow.card()]}>
      {categories.map((c, i) => {
        const ct = tint(c.tint);
        const count = menu.filter((m) => m.cat === c.id).length;
        return (
          <PressableScale
            key={c.id}
            onPress={() => openCat(c)}
            scaleTo={0.98}
            dim={false}
            accessibilityRole="button"
            style={{ minHeight: 62, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: i === categories.length - 1 ? 0 : 1, borderBottomColor: colors.divider }}
          >
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: ct.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={c.icon} size={22} color={ct.fg} stroke={1.9} />
            </View>
            <Txt v="bold" size={15} style={{ flex: 1 }} numberOfLines={1}>
              {name(c)}
            </Txt>
            <Txt size={13} color={colors.muted}>
              {t('mn.count', { n: count })}
            </Txt>
            <Icon name="chevron" size={16} color={colors.muted} stroke={2.4} />
          </PressableScale>
        );
      })}
    </View>
  );

  const addBtn = (
    <Button
      title={tab === 'dishes' ? t('mn.add') : t('mn.addCat')}
      icon="plus"
      height={wide ? 46 : 54}
      size={wide ? 15 : 16}
      onPress={() => (tab === 'dishes' ? openDish('new') : openCat(null))}
      style={wide ? { paddingHorizontal: 16 } : { paddingHorizontal: 20 }}
    />
  );

  // Список создаёт только строки, которые видно: длинное меню открывается и листается без задержки
  const list = (pad: { padding: number; paddingBottom: number }) => (
    <SectionList
      sections={tab === 'dishes' ? groups : []}
      keyExtractor={(m) => String(m.id)}
      extraData={[selected, admin, narrow]}
      renderItem={({ item, index, section }) => dishRow(item, index, section.data.length)}
      renderSectionHeader={({ section }) => groupHeader(section)}
      renderSectionFooter={({ section }) => groupEmpty(section)}
      stickySectionHeadersEnabled={false}
      initialNumToRender={14}
      maxToRenderPerBatch={12}
      windowSize={9}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={pad}
      ListHeaderComponent={
        <>
          {header}
          {adminBar}
          <View style={{ marginTop: 14 }}>
            <Segmented
              height={40}
              value={tab}
              onChange={(v) => {
                setTab(v);
                setSearching(false);
                setQ('');
              }}
              options={[
                { value: 'dishes', label: t('mn.dishes') },
                { value: 'cats', label: t('mn.cats') },
              ]}
            />
          </View>
          {tab === 'dishes' ? search : null}
        </>
      }
      ListFooterComponent={tab === 'dishes' ? dishesFooter : catsList}
    />
  );

  const overlays = (
    <>
      <AdminPin
        visible={pinFor != null}
        onClose={() => setPinFor(null)}
        onSuccess={() => {
          const fn = pinFor;
          setTimeout(() => fn?.(), 0);
        }}
      />
      <CategorySheet open={catSheet.open} cat={catSheet.cat} onClose={() => setCatSheet({ open: false, cat: null })} />
    </>
  );

  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        <SafeAreaView edges={['top', 'left', 'bottom']} style={{ width: 420, borderRightWidth: 1, borderRightColor: colors.line }}>
          {list({ padding: 20, paddingBottom: 32 })}
        </SafeAreaView>
        <SafeAreaView edges={['top', 'right', 'bottom']} style={{ flex: 1 }}>
          <KeyboardScroll contentContainerStyle={{ padding: 24, paddingBottom: 40, width: '100%', maxWidth: 640, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 }}>
              <Txt v="display" size={20} style={{ flex: 1 }} numberOfLines={1}>
                {selected == null ? '' : selected === 'new' ? t('dish.new') : t('dish.edit')}
              </Txt>
              {addBtn}
            </View>
            {selected == null || !admin ? (
              <View style={{ alignItems: 'center', paddingTop: 80, gap: 12 }}>
                <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="menu" size={30} color={colors.muted} />
                </View>
                <Txt color={colors.muted} style={{ textAlign: 'center', maxWidth: 320 }}>
                  {t('mn.pick')}
                </Txt>
              </View>
            ) : (
              <DishEditor key={String(selected)} id={selected === 'new' ? undefined : selected} onDirty={setDirty} onDone={() => setSelected(null)} />
            )}
          </KeyboardScroll>
        </SafeAreaView>
        {overlays}
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      {list({ padding: 16, paddingBottom: 110 + insets.bottom })}
      <Animated.View entering={motion.barIn()} style={{ position: 'absolute', right: 16, bottom: 16 + insets.bottom }}>
        {addBtn}
      </Animated.View>
      {overlays}
    </SafeAreaView>
  );
}
