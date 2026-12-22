// Экран 4: касса. Плитки блюд, категории, поиск и текущий заказ.
// На телефоне заказ — плашка снизу (по нажатию открывается окно заказа), на планшете — панель справа.
import React, { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { BackHandler, FlatList, View, ScrollView, TextInput, Pressable, Image, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, fonts, money, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import type { MenuItem } from '@/data/demo';
import { Txt } from '@/ui/Txt';
import { resetTo } from '@/lib/nav';
import { Icon } from '@/ui/Icon';
import { Money } from '@/ui/Money';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { NetPill, tint } from '@/ui/parts';
import { PressableScale } from '@/ui/PressableScale';
import { OrderLines, ClearButton } from '@/ui/order';
import { UserMenu } from '@/ui/UserMenu';
import { DisconnectSheet } from '@/ui/DisconnectSheet';
import { RejectedNotice } from '@/ui/RejectedNotice';
import { finder } from '@/lib/search';

const pad = (n: number) => String(n).padStart(2, '0');

const TILE_H = 122;
const GRID_TOP = 14;

// Плитка блюда. memo — перерисовывается только когда меняется её количество или само блюдо.
const Tile = React.memo(function Tile({ item, qty, width, onAdd, onRemove, label, removeLabel, addLabel }: { item: MenuItem; qty: number; width: number; onAdd: (id: number) => void; onRemove: (id: number) => void; label: string; removeLabel: string; addLabel: string }) {
  const c = tint(item.tint);
  const on = qty > 0;
  // кнопка «−» «выпрыгивает» только от нажатия на эту плитку; при смене категории всё появляется сразу
  const [touched, setTouched] = useState(false);
  const b = width < 150 ? 28 : 32; // на узком телефоне «−» и количество чуть меньше, чтобы не наезжали на иконку блюда
  return (
    <View style={{ width }}>
      <PressableScale
        scaleTo={0.95}
        feedback="tap"
        onPress={() => {
          setTouched(true);
          onAdd(item.id);
        }}
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${money(item.price)}${qty ? `, ×${qty}` : ''}`}
        style={[{ height: TILE_H, borderRadius: 20, backgroundColor: colors.card, borderWidth: 2, borderColor: on ? colors.coral : colors.card, padding: 12 }, shadow.card()]}
      >
        {item.photo ? (
          // Фото блюда — крупнее иконки, чтобы кассир находил блюдо с первого взгляда
          <Image source={{ uri: item.photo }} accessibilityIgnoresInvertColors style={{ height: 50, borderRadius: 12, backgroundColor: c.bg }} resizeMode="cover" />
        ) : (
          <View style={{ height: 40, flexDirection: 'row', alignItems: 'flex-start' }}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={item.icon} size={22} color={c.fg} stroke={1.9} />
            </View>
          </View>
        )}
        <Txt v="bold" size={14} numberOfLines={item.photo ? 1 : 2} style={{ marginTop: 'auto' }}>
          {label}
        </Txt>
        <Txt v="displayMedium" size={14} style={{ marginTop: 2 }}>
          {money(item.price)}
        </Txt>
      </PressableScale>

      {/* Количество и кнопка «−» — в правом верхнем углу, не наезжают на название */}
      {on ? (
        <Animated.View entering={touched ? motion.pop() : undefined} style={{ position: 'absolute', top: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: b === 32 ? 6 : 4 }}>
          <PressableScale
            onPress={() => onRemove(item.id)}
            scaleTo={0.85}
            feedback="tap"
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${removeLabel}: ${label}`}
            style={{ width: b, height: b, borderRadius: 11, backgroundColor: colors.strong, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="minus" size={b === 32 ? 18 : 16} color={colors.onStrong} stroke={2.8} />
          </PressableScale>
          {/* кружок с количеством тоже прибавляет: на него нажимают интуитивно */}
          <PressableScale
            onPress={() => onAdd(item.id)}
            scaleTo={0.85}
            feedback="tap"
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${addLabel}: ${label}, ×${qty}`}
            style={{ minWidth: b, height: b, paddingHorizontal: 7, borderRadius: b / 2, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' }}
          >
            <Animated.Text key={qty} entering={touched ? motion.digits() : undefined} style={{ fontFamily: fonts.heavy, fontSize: 15, color: colors.onCoral }}>
              {qty}
            </Animated.Text>
          </PressableScale>
        </Animated.View>
      ) : null}
    </View>
  );
});

// Сетка блюд. Создаются только плитки, которые видно на экране, поэтому категория переключается сразу,
// сколько бы блюд ни было в меню. memo — сетку не трогаем, пока меняется что-то другое (чипы, шапка).
const Grid = React.memo(function Grid({ items, cart, cat, cols, gap, tileW, sidePad, bottom, screenH }: { items: MenuItem[]; cart: Record<number, number>; cat: string; cols: number; gap: number; tileW: number; sidePad: number; bottom: number; screenH: number }) {
  const { t, name, add, dec, theme } = useApp();
  const rowH = TILE_H + gap;
  return (
    <FlatList
      key={`${cols}:${cat}:${theme}`} // другая категория — список с начала, другая тема — плитки в новых цветах
      data={items}
      numColumns={cols}
      extraData={cart}
      keyExtractor={(m) => String(m.id)}
      renderItem={({ item: m }) => <Tile item={m} qty={cart[m.id] ?? 0} width={tileW} label={name(m)} removeLabel={t('pos.removeOne')} addLabel={t('pos.addOne')} onAdd={add} onRemove={dec} />}
      getItemLayout={(_, i) => ({ length: rowH, offset: GRID_TOP + rowH * i, index: i })}
      initialNumToRender={Math.max(2, Math.ceil(screenH / rowH))}
      maxToRenderPerBatch={4}
      windowSize={7}
      keyboardShouldPersistTaps="handled"
      columnWrapperStyle={{ gap }}
      contentContainerStyle={{ paddingHorizontal: sidePad, paddingTop: GRID_TOP, paddingBottom: bottom, gap }}
      ListEmptyComponent={
        <View style={{ alignItems: 'center', paddingTop: 40 }}>
          <Txt color={colors.muted}>{t('pos.nothing')}</Txt>
        </View>
      }
    />
  );
});

export default function PosScreen() {
  const { t, lang, name, menu, categories, lowProducts, user, shift, summary, cart, add, dec, cartCount, cartTotal, cartLines, orderNo, clearCart, orderType, setOrderType, logout, mode, disconnect, online, netLabel, adminLogout } = useApp();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [cat, setCat] = useState<string>('all');
  const [q, setQ] = useState('');
  const [sheet, setSheet] = useState(false); // окно заказа на телефоне
  const [userMenu, setUserMenu] = useState(false); // меню кассира: чеки, закрытие смены, смена кассира
  const [askOff, setAskOff] = useState(false); // окно «Отключить кассу?»

  const wide = width >= 900;
  const panelW = 372;
  const mainW = wide ? width - panelW : width;
  const cols = wide ? 4 : width >= 600 ? 3 : 2;
  const gap = wide ? 12 : 10;
  const sidePad = wide ? 24 : 16;
  const tileW = Math.floor((mainW - sidePad * 2 - gap * (cols - 1)) / cols);

  // В чипах — только категории, где есть блюда в продаже
  const cats = useMemo(() => categories.filter((c) => menu.some((m) => m.cat === c.id && !m.hidden)), [categories, menu]);
  const activeCat = cat === 'all' || cats.some((c) => c.id === cat) ? cat : 'all'; // категория опустела — показываем все
  const onSale = useMemo(() => menu.filter((m) => !m.hidden), [menu]);
  // Чип категории загорается сразу, сетка блюд обновляется следом
  const gridCat = useDeferredValue(activeCat);
  const items = useMemo(() => {
    const found = finder(q);
    return onSale.filter((m) => (gridCat === 'all' || m.cat === gridCat) && found(m));
  }, [gridCat, q, onSale]);

  // Если кассир не вошёл или смена не открыта — назад
  useEffect(() => {
    if (!user) router.replace('/');
    else if (!shift) router.replace('/shift-open');
  }, [user, shift]);
  // Вернулись на кассу — права админа, взятые по PIN в чеках, меню или складе, заканчиваются
  useFocusEffect(useCallback(() => adminLogout(), [adminLogout]));

  const showSheet = sheet && cartCount > 0; // пустой заказ — окно закрывается само
  // «Назад» на Android: сначала закрывает окно заказа. С набранным заказом с кассы не уводит, без него сворачивает приложение.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (showSheet) setSheet(false);
        else if (cartCount === 0) BackHandler.exitApp();
        return true;
      });
      return () => sub.remove();
    }, [showSheet, cartCount])
  );
  if (!user || !shift) return null;

  const opened = new Date(shift.openedAt);
  const since = `${pad(opened.getHours())}:${pad(opened.getMinutes())}`;
  const goPay = () => {
    if (cartCount === 0) return;
    setSheet(false);
    router.push('/pay');
  };
  const c = tint(user.tint);

  const menuEl = (
    <UserMenu
      visible={userMenu}
      onClose={() => setUserMenu(false)}
      user={user}
      initials={user.initials[lang]}
      title={name(user)}
      subtitle={`${t(`role.${user.role}`)} · ${t('pos.since', { time: since, name: name(user) })}`}
      items={[
        { icon: 'menu', label: t('menu.menu'), value: String(menu.length), onPress: () => router.push('/menu') },
        { icon: 'box', label: t('menu.stock'), value: lowProducts.length ? String(lowProducts.length) : undefined, warn: lowProducts.length > 0, onPress: () => router.push('/stock') },
        { icon: 'receipt', label: t('menu.receipts'), value: String(summary?.orders.length ?? 0), onPress: () => router.push('/receipts') },
        // отчёт по всей точке — только владельцу на подключённой кассе
        ...(mode === 'cloud' && user.role === 'owner' ? [{ icon: 'chart' as const, label: t('menu.report'), onPress: () => router.push('/report') }] : []),
        { icon: 'settings', label: t('set.title'), onPress: () => router.push('/settings') },
        {
          icon: 'user',
          label: t('menu.switch'),
          onPress: () => {
            logout();
            router.replace('/login');
          },
        },
        // Демо → подключить настоящий аккаунт. Отключить кассу от аккаунта может только владелец.
        ...(mode === 'demo'
          ? [{ icon: 'link' as const, label: t('acc.connect'), onPress: () => router.push('/connect') }]
          : user.role === 'owner'
            ? [
                {
                  icon: 'logout' as const,
                  label: t('acc.disconnect'),
                  tone: 'danger' as const,
                  onPress: () => setAskOff(true),
                },
              ]
            : []),
        // закрыть смену — в самом низу, чтобы не нажать случайно
        { icon: 'lock', label: t('menu.close'), onPress: () => router.push('/shift-close'), tone: 'danger' },
      ]}
    />
  );

  const offEl = (
    <DisconnectSheet
      open={askOff}
      onClose={() => setAskOff(false)}
      onCloseShift={() => {
        setAskOff(false);
        router.push('/shift-close');
      }}
      onDisconnect={() => {
        setAskOff(false);
        disconnect().then(() => resetTo('/'));
      }}
    />
  );

  const lines = (
    <OrderLines lines={cartLines} label={name} onDec={dec} onInc={add} sum={t('sum')} emptyText={t('pos.empty')} decLabel={t('pos.removeOne')} incLabel={t('pos.addOne')} />
  );

  const searchBox = (
    <View style={{ height: 48, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, width: wide ? Math.min(300, Math.max(140, mainW - 470)) : undefined }}>
      <Icon name="search" size={20} color={colors.muted} />
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder={t('pos.search')}
        placeholderTextColor={colors.muted}
        accessibilityLabel={t('pos.search')}
        style={{ flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 15, color: colors.ink, padding: 0 }}
      />
      {q ? (
        <PressableScale onPress={() => setQ('')} accessibilityLabel={t('pos.close')} style={{ padding: 4 }}>
          <Icon name="close" size={18} color={colors.muted} />
        </PressableScale>
      ) : null}
    </View>
  );

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="display" size={wide ? 24 : 22} accessibilityRole="header">
          {t('pos.title')}
        </Txt>
        <Txt size={13} color={colors.muted} numberOfLines={1}>
          {t('pos.since', { time: since, name: name(user) })}
        </Txt>
      </View>
      <NetPill online={online !== false} label={netLabel} />
      {wide ? searchBox : null}
      <PressableScale
        onPress={() => setUserMenu(true)}
        accessibilityLabel={name(user)}
        style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}
      >
        <Txt v="heavy" size={14} color={c.fg}>
          {user.initials[lang]}
        </Txt>
      </PressableScale>
    </View>
  );

  const chips = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: sidePad }} style={{ flexGrow: 0, flexShrink: 0, height: 42, marginTop: 14 }}>
      {[{ id: 'all', label: t('pos.all') }, ...cats.map((x) => ({ id: x.id, label: name(x) }))].map((x) => {
        const on = x.id === activeCat;
        return (
          <PressableScale
            key={x.id}
            feedback="select"
            onPress={() => setCat(x.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            style={{ height: 42, paddingHorizontal: 16, borderRadius: 999, backgroundColor: on ? colors.strong : colors.card, borderWidth: 1, borderColor: on ? colors.strong : colors.lineStrong, justifyContent: 'center' }}
          >
            <Txt v="bold" size={14} color={on ? colors.onStrong : colors.ink} numberOfLines={1}>
              {x.label}
            </Txt>
          </PressableScale>
        );
      })}
    </ScrollView>
  );

  const grid = <Grid items={items} cart={cart} cat={gridCat} cols={cols} gap={gap} tileW={tileW} sidePad={sidePad} bottom={wide ? 24 : 116 + insets.bottom} screenH={height} />;

  const orderTypeSwitch = (
    <Segmented
      height={38}
      value={orderType}
      onChange={setOrderType}
      options={[
        { value: 'takeaway', label: t('pos.takeaway') },
        { value: 'inside', label: t('pos.inside') },
      ]}
    />
  );

  if (wide) {
    return (
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.bg }}>
        <SafeAreaView edges={['top', 'left', 'bottom']} style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: sidePad, paddingTop: 18, gap: 12 }}>
            {header}
            <RejectedNotice />
          </View>
          {chips}
          {grid}
        </SafeAreaView>
        <SafeAreaView edges={['top', 'right', 'bottom']} style={{ width: panelW, backgroundColor: colors.card, borderLeftWidth: 1, borderLeftColor: colors.line }}>
          <View style={{ flex: 1, padding: 22 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 38 }}>
              <Txt v="display" size={20} style={{ flex: 1 }} numberOfLines={1}>
                {t('pos.order', { no: orderNo })}
              </Txt>
              {cartCount > 0 ? <ClearButton onClear={clearCart} label={t('pos.clear')} confirmLabel={t('pos.confirmClear')} /> : null}
            </View>
            <View style={{ marginTop: 14 }}>{orderTypeSwitch}</View>
            <ScrollView style={{ flex: 1, marginTop: 8 }}>{lines}</ScrollView>
            <View style={{ borderTopWidth: 1, borderTopColor: colors.lineStrong, paddingTop: 14, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Txt size={14} color={colors.muted}>
                  {t('pos.items')}
                </Txt>
                <Txt v="bold" size={14}>
                  {cartCount}
                </Txt>
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Txt v="heavy" size={16}>
                  {t('pos.total')}
                </Txt>
                <Money value={cartTotal} size={28} unit={t('sum')} />
              </View>
            </View>
            <Button style={{ marginTop: 14 }} height={60} title={t('pos.pay', { sum: money(cartTotal) })} disabled={cartCount === 0} onPress={goPay} />
          </View>
        </SafeAreaView>
        {menuEl}
        {offEl}
      </View>
    );
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: sidePad, paddingTop: 12, gap: 14 }}>
        {header}
        <RejectedNotice />
        {searchBox}
      </View>
      {chips}
      {grid}

      {cartCount > 0 && !showSheet ? (
        <Animated.View
          entering={motion.barIn()}
          exiting={motion.barOut()}
          style={[{ position: 'absolute', left: 12, right: 12, bottom: 12 + insets.bottom, backgroundColor: colors.strong, borderRadius: 22, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }, shadow.raised()]}
        >
          <PressableScale
            onPress={() => setSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={t('pos.showOrder')}
            scaleTo={0.98}
            style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 6 }}
          >
            <View style={{ minWidth: 34, height: 34, paddingHorizontal: 6, borderRadius: 17, backgroundColor: colors.coral, alignItems: 'center', justifyContent: 'center' }}>
              <Animated.Text key={cartCount} entering={motion.digits()} style={{ fontFamily: fonts.heavy, fontSize: 15, color: colors.onCoral }}>
                {cartCount}
              </Animated.Text>
            </View>
            <View style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Txt size={12} color={colors.strongMuted} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {t('pos.order', { no: orderNo })}
                </Txt>
                <Icon name="edit" size={12} color={colors.strongMuted} stroke={2.4} />
              </View>
              <Money value={cartTotal} size={width < 360 ? 16 : 18} color={colors.onStrong} unit={t('sum')} unitColor={colors.strongMuted} />
            </View>
          </PressableScale>
          <Button title={t('pos.checkout')} icon={width < 360 ? undefined : 'arrow'} iconRight height={48} size={15} onPress={goPay} style={{ paddingHorizontal: width < 360 ? 12 : 14, flexShrink: 0 }} />
        </Animated.View>
      ) : null}

      {showSheet ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          <Animated.View entering={motion.fade()} exiting={motion.fadeOut()} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.scrim }}>
            <Pressable accessibilityLabel={t('pos.close')} onPress={() => setSheet(false)} style={{ flex: 1 }} />
          </Animated.View>
          <Animated.View
            entering={motion.sheetIn()}
            exiting={motion.sheetOut()}
            accessibilityViewIsModal
            style={[{ position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '86%', backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 16 + insets.bottom }, shadow.raised()]}
          >
            <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, marginBottom: 10 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt v="display" size={width < 360 ? 16 : 19} style={{ flex: 1 }} numberOfLines={1} accessibilityRole="header">
                {t('pos.order', { no: orderNo })}
              </Txt>
              <ClearButton compact={width < 420} onClear={clearCart} label={t('pos.clear')} confirmLabel={t('pos.confirmClear')} />
              <PressableScale onPress={() => setSheet(false)} accessibilityLabel={t('pos.close')} style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: colors.well, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="close" size={18} stroke={2.4} />
              </PressableScale>
            </View>
            <View style={{ marginTop: 12 }}>{orderTypeSwitch}</View>
            <ScrollView style={{ flexGrow: 0, marginTop: 4 }}>{lines}</ScrollView>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 14 }}>
              <Txt v="heavy" size={16}>
                {t('pos.total')}
              </Txt>
              <Money value={cartTotal} size={26} unit={t('sum')} />
            </View>
            <Button style={{ marginTop: 14 }} title={t('pos.pay', { sum: money(cartTotal) })} disabled={cartCount === 0} onPress={goPay} />
          </Animated.View>
        </View>
      ) : null}
      {menuEl}
      {offEl}
    </SafeAreaView>
  );
}
