// Детали склада: статус остатка, выбор продукта, карточка продукта, приход товара.
import React, { useEffect, useMemo, useState } from 'react';
import { View, TextInput } from 'react-native';
import { colors, fonts } from '@/theme/tokens';
import { useApp } from '@/state/app';
import type { Product, Unit } from '@/data/demo';
import { fmtQty, unitLabel } from '@/lib/units';
import { haptic } from '@/lib/haptics';
import { Txt } from './Txt';
import { Icon } from './Icon';
import { Button } from './Button';
import { PressableScale } from './PressableScale';
import { Segmented } from './Segmented';
import { Sheet } from './Sheet';
import { QtyInput } from './QtyInput';
import { Field } from './form';

export type StockStatus = 'out' | 'low' | 'ok';
export const statusOf = (p: Product): StockStatus => (p.qty <= 0 ? 'out' : p.qty <= p.min ? 'low' : 'ok');

export function statusLook(st: StockStatus) {
  return st === 'out'
    ? { dot: colors.red, ink: colors.redInk, bg: colors.redSoft, key: 'st.out' as const }
    : st === 'low'
      ? { dot: colors.gold, ink: colors.goldInk, bg: colors.goldSoft, key: 'st.low' as const }
      : { dot: colors.green, ink: colors.greenInk, bg: colors.greenSoft, key: 'st.ok' as const };
}

// Список продуктов с поиском: нажали — выбрали
export function ProductPicker({ onPick, exclude = [], onNew }: { onPick: (p: Product) => void; exclude?: number[]; onNew?: () => void }) {
  const { t, name, products } = useApp();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return products.filter((p) => !exclude.includes(p.id) && (!qq || name(p).toLowerCase().includes(qq)));
  }, [products, q, name, exclude]);
  return (
    <View style={{ gap: 10 }}>
      <View style={{ height: 46, borderRadius: 14, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 }}>
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t('st.search')}
          placeholderTextColor={colors.muted}
          accessibilityLabel={t('st.search')}
          style={{ flex: 1, minWidth: 0, fontFamily: fonts.regular, fontSize: 15, color: colors.ink, padding: 0 }}
        />
      </View>
      <View style={{ backgroundColor: colors.card, borderRadius: 16, borderWidth: 1, borderColor: colors.line }}>
        {list.map((p, i) => {
          const look = statusLook(statusOf(p));
          return (
            <PressableScale
              key={p.id}
              onPress={() => onPick(p)}
              scaleTo={0.98}
              dim={false}
              accessibilityRole="button"
              style={{ minHeight: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: i === list.length - 1 ? 0 : 1, borderBottomColor: colors.divider }}
            >
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: look.dot }} />
              <Txt v="bold" size={15} style={{ flex: 1 }} numberOfLines={2}>
                {name(p)}
              </Txt>
              <Txt size={13} color={colors.muted}>
                {fmtQty(p.qty, p.unit, t)}
              </Txt>
            </PressableScale>
          );
        })}
        {list.length === 0 ? (
          <Txt size={14} color={colors.muted} style={{ padding: 14, textAlign: 'center' }}>
            {t('pos.nothing')}
          </Txt>
        ) : null}
      </View>
      {onNew ? <Button kind="outline" icon="plus" title={t('st.newProduct')} height={46} size={15} onPress={onNew} /> : null}
    </View>
  );
}

// Карточка продукта (админ): название, единица, минимум; у нового — сколько есть сейчас
export function ProductSheet({ open, product, onClose, onSaved }: { open: boolean; product: Product | null; onClose: () => void; onSaved?: (p: Product) => void }) {
  const { t } = useApp();
  return (
    <Sheet open={open} onClose={onClose} title={product ? t('st.editProduct') : t('st.newProduct')} closeLabel={t('pin.cancel')}>
      {() => <ProductForm product={product} onClose={onClose} onSaved={onSaved} />}
    </Sheet>
  );
}

function ProductForm({ product, onClose, onSaved }: { product: Product | null; onClose: () => void; onSaved?: (p: Product) => void }) {
  const { t, name, menu, saveProduct, deleteProduct } = useApp();
  const [uz, setUz] = useState(product?.name.uz ?? '');
  const [ru, setRu] = useState(product?.name.ru ?? '');
  const [unit, setUnit] = useState<Unit>(product?.unit ?? 'kg');
  const [min, setMin] = useState<number | null>(product?.min ?? null);
  const [qty, setQty] = useState<number | null>(product ? product.qty : null);
  const [tried, setTried] = useState(false);
  const [armed, setArmed] = useState(false);
  const noName = !uz.trim() && !ru.trim();
  const usedIn = product ? menu.filter((m) => m.recipe?.some((r) => r.productId === product.id)) : [];

  useEffect(() => {
    if (!armed) return;
    const tm = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(tm);
  }, [armed]);

  const save = () => {
    setTried(true);
    if (noName) return haptic.error();
    const p = saveProduct({ id: product?.id, name: { uz: uz.trim() || ru.trim(), ru: ru.trim() || uz.trim() }, unit, min: min ?? 0, qty: product ? product.qty : (qty ?? 0) });
    haptic.success();
    onSaved?.(p);
    onClose();
  };
  const del = () => {
    if (!product) return;
    if (!armed) {
      setArmed(true);
      haptic.warning();
      return;
    }
    deleteProduct(product.id);
    onClose();
  };
  const u = unitLabel(unit, t);

  return (
    <>
      <Field label={t('dish.nameUz')} value={uz} onChange={setUz} placeholder={t('st.namePhUz')} error={tried && noName} />
      <Field label={t('dish.nameRu')} value={ru} onChange={setRu} placeholder={t('st.namePhRu')} error={tried && noName} />
      {tried && noName ? (
        <Txt v="bold" size={13} color={colors.redInk}>
          {t('dish.needName')}
        </Txt>
      ) : null}
      <View style={{ gap: 6 }}>
        <Txt v="bold" size={14}>
          {t('st.unit')}
        </Txt>
        {product ? (
          // единицу у существующего продукта не меняем — иначе запутаются остатки и техкарты
          <Txt size={15} color={colors.muted}>
            {t(unit === 'pcs' ? 'st.unitPcs' : unit === 'kg' ? 'st.unitKg' : 'st.unitL')}
          </Txt>
        ) : (
          <Segmented
            height={42}
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'kg', label: t('st.unitKg') },
              { value: 'l', label: t('st.unitL') },
              { value: 'pcs', label: t('st.unitPcs') },
            ]}
          />
        )}
      </View>
      <View style={{ gap: 6 }}>
        <Txt v="bold" size={14}>
          {t('st.minLabel')}
        </Txt>
        <QtyInput value={min} onChange={setMin} unit={u} label={t('st.minLabel')} decimals={unit !== 'pcs'} />
        <Txt size={12} color={colors.muted}>
          {t('st.minHint')}
        </Txt>
      </View>
      {product ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
          <Txt v="semibold" size={14} color={colors.muted}>
            {t('st.qtyNow')}
          </Txt>
          <Txt v="heavy" size={14}>
            {fmtQty(product.qty, product.unit, t)}
          </Txt>
        </View>
      ) : (
        <View style={{ gap: 6 }}>
          <Txt v="bold" size={14}>
            {t('st.qtyNow')}
          </Txt>
          <QtyInput value={qty} onChange={setQty} unit={u} label={t('st.qtyNow')} decimals={unit !== 'pcs'} />
          <Txt size={12} color={colors.muted}>
            {t('st.qtyNowHint')}
          </Txt>
        </View>
      )}
      {usedIn.length ? (
        <Txt size={13} color={colors.muted}>
          {t('st.usedIn', { list: usedIn.map((m) => name(m)).join(', ') })}
        </Txt>
      ) : null}
      <Button title={t('dish.save')} icon="check" onPress={save} />
      {product ? (
        <Button kind="ghost" icon="trash" title={armed ? t('dish.confirmDelete') : t('st.deleteProduct')} onPress={del} height={46} size={15} style={armed ? { backgroundColor: colors.redSoft } : undefined} />
      ) : null}
    </>
  );
}

// Приход товара: выбрать продукт, ввести количество — видно, сколько станет
export function ReceiveSheet({ open, onClose, onNewProduct }: { open: boolean; onClose: () => void; onNewProduct?: () => void }) {
  const { t } = useApp();
  return (
    <Sheet open={open} onClose={onClose} title={t('st.receive')} closeLabel={t('pin.cancel')}>
      {() => <ReceiveForm onClose={onClose} onNewProduct={onNewProduct} />}
    </Sheet>
  );
}

function ReceiveForm({ onClose, onNewProduct }: { onClose: () => void; onNewProduct?: () => void }) {
  const { t, name, products, receive } = useApp();
  const [pid, setPid] = useState<number | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [tried, setTried] = useState(false);
  const p = products.find((x) => x.id === pid);

  if (!p) {
    return (
      <>
        <Txt size={14} color={colors.muted}>
          {t('st.receiveHint')}
        </Txt>
        <Txt v="heavy" size={15}>
          {t('st.choose')}
        </Txt>
        <ProductPicker onPick={(x) => setPid(x.id)} onNew={onNewProduct} />
      </>
    );
  }

  const add = () => {
    setTried(true);
    if (!amount) return haptic.error();
    receive(p.id, amount, note.trim() || undefined);
    haptic.success();
    onClose();
  };

  return (
    <>
      <PressableScale
        onPress={() => setPid(null)}
        scaleTo={0.98}
        accessibilityRole="button"
        style={{ minHeight: 56, borderRadius: 16, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={12} color={colors.muted}>
            {t('st.product')}
          </Txt>
          <Txt v="heavy" size={16} numberOfLines={2}>
            {name(p)}
          </Txt>
        </View>
        <Icon name="edit" size={18} color={colors.muted} stroke={2.2} />
      </PressableScale>
      <View style={{ gap: 6 }}>
        <Txt v="bold" size={14}>
          {t('st.amount')}
        </Txt>
        <QtyInput value={amount} onChange={setAmount} unit={unitLabel(p.unit, t)} label={t('st.amount')} decimals={p.unit !== 'pcs'} size={22} height={58} error={tried && !amount} autoFocus />
        {tried && !amount ? (
          <Txt v="bold" size={13} color={colors.redInk}>
            {t('st.needAmount')}
          </Txt>
        ) : null}
      </View>
      <Field label={t('st.note')} value={note} onChange={setNote} placeholder={t('st.notePh')} />
      <View style={{ borderRadius: 14, backgroundColor: colors.greenSoft, padding: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <Txt v="bold" size={14} color={colors.greenInk}>
          {t('st.willBe')}
        </Txt>
        <Txt v="heavy" size={16} color={colors.greenInk}>
          {fmtQty(p.qty + (amount ?? 0), p.unit, t)}
        </Txt>
      </View>
      <Button title={t('st.add')} icon="plus" onPress={add} />
    </>
  );
}
