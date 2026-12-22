// Смена целиком для владельца: кто и когда открыл и закрыл, выручка и оплата по способам,
// как посчитались наличные при закрытии, и все чеки смены по порядку.
// Удалённые чеки зачёркнуты, изменённые помечены; по нажатию на чек видно, что в нём и кто что менял.
import React, { useEffect, useState } from "react";
import {
  View,
  ScrollView,
  RefreshControl,
  useWindowDimensions,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Animated from "react-native-reanimated";
import { colors, money, shadow } from "@/theme/tokens";
import { motion } from "@/theme/motion";
import { useApp } from "@/state/app";
import { ApiError } from "@/lib/api";
import {
  cachedShift,
  fetchShift,
  type ShiftDetail,
  type ShiftOrder,
} from "@/state/report";
import { Txt } from "@/ui/Txt";
import { Icon, type IconName } from "@/ui/Icon";
import { Money } from "@/ui/Money";
import { PressableScale } from "@/ui/PressableScale";
import { Button } from "@/ui/Button";

const pad = (n: number) => String(n).padStart(2, "0");
const hm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const dm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
};
const METHODS = ["cash", "card", "click", "payme"] as const;

export default function ShiftViewScreen() {
  const { t, lang, session } = useApp();
  const { id: rawId } = useLocalSearchParams<{ id: string }>();
  const id = Number(rawId);
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const compact = width < 360;
  const token = session?.token;
  const venueId = session?.venue.id ?? 0;
  const [data, setData] = useState<ShiftDetail | null>(null);
  const [problem, setProblem] = useState<"offline" | "error" | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [open, setOpen] = useState<number | null>(null); // раскрытый чек
  const [limit, setLimit] = useState(40); // длинную смену показываем частями, чтобы страница открывалась сразу
  const [now, setNow] = useState(() => Date.now()); // для длительности идущей смены
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => clearInterval(t);
  }, []);

  const load = (tk: string) =>
    fetchShift(tk, venueId, id).then(
      (d) => {
        setData(d);
        setProblem(null);
      },
      (e) =>
        setProblem(e instanceof ApiError && e.offline ? "offline" : "error"),
    );

  useEffect(() => {
    if (!token || !Number.isInteger(id)) return;
    let alive = true;
    cachedShift(venueId, id).then((c) => {
      if (alive && c) setData((d) => d ?? c);
    });
    fetchShift(token, venueId, id).then(
      (d) => {
        if (!alive) return;
        setData(d);
        setProblem(null);
      },
      (e) =>
        alive &&
        setProblem(e instanceof ApiError && e.offline ? "offline" : "error"),
    );
    return () => {
      alive = false;
    };
  }, [token, venueId, id]);

  const card = [
    {
      backgroundColor: colors.card,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.line,
      padding: 16,
    },
    shadow.card(),
  ];
  const methodColor: Record<(typeof METHODS)[number], string> = {
    cash: colors.strong,
    card: colors.coral,
    click: colors.gold,
    payme: "#8FA0C2",
  };
  const payLabel = (m: string) =>
    (METHODS as readonly string[]).includes(m)
      ? t(`pay.${m as (typeof METHODS)[number]}`)
      : m;
  const itemName = (i: ShiftOrder["items"][number]) =>
    lang === "uz" ? i.nameUz : i.name;

  const header = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <PressableScale
        onPress={() => router.back()}
        accessibilityLabel={t("back")}
        style={{
          width: 46,
          height: 46,
          borderRadius: 15,
          borderWidth: 1,
          borderColor: colors.lineStrong,
          backgroundColor: colors.card,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name="back" size={22} stroke={2.4} />
      </PressableScale>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt
          v="display"
          size={compact ? 19 : 22}
          numberOfLines={1}
          accessibilityRole="header"
        >
          {t("sh.title")}
          {data?.staffName ? ` · ${data.staffName}` : ""}
        </Txt>
        <Txt size={13} color={colors.muted} numberOfLines={1}>
          {data
            ? `${dm(data.openedAt)} · ${hm(data.openedAt)} – ${data.closedAt ? hm(data.closedAt) : t("sh.now")}`
            : ""}
        </Txt>
      </View>
    </View>
  );

  if (!data) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View
          style={{
            padding: 16,
            gap: 16,
            width: "100%",
            maxWidth: 600,
            alignSelf: "center",
          }}
        >
          {header}
          <Txt
            v="semibold"
            size={14}
            color={problem ? colors.redInk : colors.muted}
            style={{ textAlign: "center", paddingTop: 40 }}
          >
            {problem === "offline"
              ? t("rep.offlineNone")
              : problem
                ? t("rep.error")
                : t("rep.loading")}
          </Txt>
        </View>
      </SafeAreaView>
    );
  }

  // ── Время смены ──
  const mins = Math.max(
    0,
    Math.round(((data.closedAt ?? now) - data.openedAt) / 60000),
  );
  const times = (
    <Animated.View
      key="times"
      entering={motion.enter(0)}
      style={[card, { flexDirection: "row", gap: 12 }]}
    >
      {[
        {
          label: t("sh.opened"),
          value: hm(data.openedAt),
          sub: dm(data.openedAt),
        },
        {
          label: t("sh.closed"),
          value: data.closedAt ? hm(data.closedAt) : "—",
          sub: data.closedAt ? dm(data.closedAt) : t("sh.now"),
        },
      ].map((x) => (
        <View key={x.label} style={{ flex: 1, gap: 2 }}>
          <Txt size={12} color={colors.muted}>
            {x.label}
          </Txt>
          <Txt v="display" size={20}>
            {x.value}
          </Txt>
          <Txt size={12} color={colors.muted}>
            {x.sub}
          </Txt>
        </View>
      ))}
      <View style={{ flex: 1, gap: 2 }}>
        <Txt size={12} color={colors.muted}>
          {t("sh.length")}
        </Txt>
        <Txt v="display" size={20}>
          {Math.floor(mins / 60)}:{pad(mins % 60)}
        </Txt>
        <Txt size={12} color={colors.muted}>
          {t("sh.duration", { h: Math.floor(mins / 60), m: mins % 60 })}
        </Txt>
      </View>
    </Animated.View>
  );

  // ── Выручка ──
  const hero = (
    <Animated.View
      key="hero"
      entering={motion.enter(30)}
      style={{
        backgroundColor: colors.hero,
        borderRadius: 24,
        padding: 20,
        overflow: "hidden",
      }}
    >
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          right: -50,
          top: -70,
          width: 170,
          height: 170,
          borderRadius: 85,
          borderWidth: 28,
          borderColor: "rgba(255,106,69,0.16)",
        }}
      />
      <Txt v="semibold" size={14} color={colors.heroMuted}>
        {t("close.revenue")}
      </Txt>
      <View style={{ marginTop: 6 }}>
        <Money
          value={data.revenue}
          size={compact ? 28 : 34}
          color={colors.onHero}
          unit={t("sum")}
          unitColor={colors.heroMuted}
          animate={false}
        />
      </View>
      <View style={{ marginTop: 16, flexDirection: "row", gap: 10 }}>
        {[
          { label: t("rep.orders"), value: String(data.count) },
          { label: t("close.avg"), value: money(data.avg) },
        ].map((x) => (
          <View
            key={x.label}
            style={{
              flex: 1,
              backgroundColor: "rgba(255,255,255,0.08)",
              borderRadius: 14,
              paddingVertical: 10,
              paddingHorizontal: 12,
            }}
          >
            <Txt size={12} color={colors.heroMuted} numberOfLines={1}>
              {x.label}
            </Txt>
            <Txt v="display" size={18} color={colors.onHero} numberOfLines={1}>
              {x.value}
            </Txt>
          </View>
        ))}
      </View>
      {data.cancelled || data.edited ? (
        <View style={{ marginTop: 12, gap: 4 }}>
          {data.cancelled ? (
            <HeroNote
              icon="trash"
              text={t("sh.removed", { n: data.cancelled })}
            />
          ) : null}
          {data.edited ? (
            <HeroNote icon="edit" text={t("sh.editedN", { n: data.edited })} />
          ) : null}
        </View>
      ) : null}
    </Animated.View>
  );

  // ── Оплата по способам ──
  const methods = (
    <Animated.View key="methods" entering={motion.enter(60)} style={card}>
      <Txt v="heavy" size={15}>
        {t("close.byMethod")}
      </Txt>
      {data.revenue > 0 ? (
        <View
          style={{
            marginTop: 12,
            height: 12,
            borderRadius: 999,
            overflow: "hidden",
            flexDirection: "row",
            gap: 3,
          }}
        >
          {METHODS.filter((m) => data.byMethod[m] > 0).map((m) => (
            <View
              key={m}
              style={{
                flex: data.byMethod[m],
                backgroundColor: methodColor[m],
              }}
            />
          ))}
        </View>
      ) : null}
      <View style={{ marginTop: 8 }}>
        {METHODS.map((m) => (
          <View
            key={m}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              height: 32,
            }}
          >
            <View
              style={{
                width: 10,
                height: 10,
                borderRadius: 3,
                backgroundColor: methodColor[m],
              }}
            />
            <Txt v="semibold" size={14} style={{ flex: 1 }}>
              {t(`pay.${m}`)}
            </Txt>
            <Txt
              v="heavy"
              size={14}
              color={data.byMethod[m] ? colors.ink : colors.muted}
            >
              {money(data.byMethod[m])}
            </Txt>
          </View>
        ))}
      </View>
    </Animated.View>
  );

  // ── Наличные: как посчиталось при закрытии ──
  const diff =
    data.cash.actual != null && data.cash.expected != null
      ? data.cash.actual - data.cash.expected
      : null;
  const nonCash = data.revenue - data.cash.sales;
  const wholeRevenue =
    diff != null && diff > 0 && nonCash > 0 && diff === nonCash; // ввели всю выручку вместо наличных
  const money0 = (v: number | null) =>
    v == null ? t("sh.noStart") : `${money(v)} ${t("sum")}`;
  const cash = (
    <Animated.View
      key="cash"
      entering={motion.enter(90)}
      style={[card, { gap: 10 }]}
    >
      <Txt v="heavy" size={15}>
        {t("sh.cash")}
      </Txt>
      {[
        { label: t("close.cashStart"), value: money0(data.cash.start) },
        { label: t("close.cashSales"), value: money0(data.cash.sales) },
      ].map((r) => (
        <Row key={r.label} label={r.label} value={r.value} />
      ))}
      <View
        style={{
          paddingTop: 10,
          borderTopWidth: 1,
          borderTopColor: colors.divider,
          gap: 10,
        }}
      >
        <Row
          label={t("close.expected")}
          value={money0(data.cash.expected)}
          strong
        />
        <Row
          label={t("close.actual")}
          value={
            data.cash.actual == null
              ? data.closedAt
                ? "—"
                : t("sh.now")
              : money0(data.cash.actual)
          }
          strong
        />
      </View>
      {wholeRevenue ? (
        <View
          style={{
            paddingHorizontal: 12,
            paddingVertical: 10,
            borderRadius: 12,
            flexDirection: "row",
            gap: 8,
            backgroundColor: colors.blueSoft,
          }}
        >
          <Icon name="check" size={16} stroke={2.4} color={colors.blueInk} />
          <Txt v="bold" size={13} color={colors.blueInk} style={{ flex: 1 }}>
            {t("rep.wholeRevenue")}
          </Txt>
        </View>
      ) : diff != null ? (
        <View style={{ gap: 6 }}>
          <View
            style={{
              minHeight: 38,
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 12,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
              backgroundColor:
                diff === 0
                  ? colors.greenSoft
                  : diff < 0
                    ? colors.redSoft
                    : colors.goldSoft,
            }}
          >
            <Icon
              name={diff === 0 ? "check" : "alert"}
              size={16}
              stroke={2.4}
              color={
                diff === 0
                  ? colors.greenInk
                  : diff < 0
                    ? colors.redInk
                    : colors.goldInk
              }
            />
            <Txt
              v="heavy"
              size={14}
              color={
                diff === 0
                  ? colors.greenInk
                  : diff < 0
                    ? colors.redInk
                    : colors.goldInk
              }
              style={{ flexShrink: 1 }}
            >
              {diff === 0
                ? t("close.ok")
                : diff < 0
                  ? t("close.short", { sum: money(-diff) })
                  : t("close.over", { sum: money(diff) })}
            </Txt>
          </View>
          {/* что значит недостача или излишек — простыми словами */}
          {diff !== 0 ? (
            <Txt size={12} color={colors.muted}>
              {diff < 0 ? t("sh.shortHint") : t("sh.overHint")}
            </Txt>
          ) : null}
        </View>
      ) : data.closedAt && data.cash.actual == null ? (
        <Txt size={13} color={colors.muted}>
          {t("sh.noCount")}
        </Txt>
      ) : null}
    </Animated.View>
  );

  // ── Все чеки смены ──
  const receipts = (
    <Animated.View key="receipts" entering={motion.enter(120)} style={card}>
      <Txt v="heavy" size={15}>
        {t("menu.receipts")} · {data.orders.length}
      </Txt>
      {data.orders.length === 0 ? (
        <Txt size={14} color={colors.muted} style={{ marginTop: 8 }}>
          {t("sh.noReceipts")}
        </Txt>
      ) : (
        data.orders.slice(0, limit).map((o, i) => {
          const isOpen = open === o.id;
          const del = !!o.cancelled;
          const edited = o.changes.some((c) => c.action === "edit");
          const cashPart =
            o.parts.find((p) => p.method === "cash")?.amount ?? 0;
          return (
            <PressableScale
              key={o.id}
              onPress={() => setOpen(isOpen ? null : o.id)}
              scaleTo={0.99}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              style={{
                paddingVertical: 12,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: colors.divider,
                gap: 6,
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <View style={{ minWidth: 52 }}>
                  <Txt
                    v="heavy"
                    size={14}
                    color={del ? colors.muted : colors.ink}
                  >
                    №{o.no ?? "—"}
                  </Txt>
                  <Txt size={12} color={colors.muted}>
                    {hm(o.at)}
                  </Txt>
                </View>
                <Txt
                  size={13}
                  color={colors.muted}
                  style={{ flex: 1 }}
                  numberOfLines={isOpen ? undefined : 1}
                >
                  {o.items.map((x) => `${itemName(x)} ×${x.qty}`).join(", ")}
                </Txt>
                <View style={{ alignItems: "flex-end" }}>
                  <Txt
                    v="heavy"
                    size={15}
                    color={del ? colors.muted : colors.ink}
                    style={
                      del ? { textDecorationLine: "line-through" } : undefined
                    }
                  >
                    {money(o.total)}
                  </Txt>
                  <Txt size={11} color={colors.muted} numberOfLines={1}>
                    {o.parts.map((p) => payLabel(p.method)).join(" + ")}
                  </Txt>
                </View>
                <View
                  style={{ transform: [{ rotate: isOpen ? "90deg" : "0deg" }] }}
                >
                  <Icon
                    name="chevron"
                    size={14}
                    color={colors.muted}
                    stroke={2.4}
                  />
                </View>
              </View>
              {del || edited ? (
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  {del ? (
                    <Tag tone="red" icon="trash">
                      {t("sh.deleted")}
                      {o.cancelled?.byName ? ` · ${o.cancelled.byName}` : ""}
                      {o.cancelled?.at ? ` · ${hm(o.cancelled.at)}` : ""}
                    </Tag>
                  ) : null}
                  {edited ? (
                    <Tag tone="gold" icon="edit">
                      {t("sh.edited")}
                    </Tag>
                  ) : null}
                </View>
              ) : null}
              {isOpen ? (
                <View
                  style={{
                    marginTop: 4,
                    padding: 12,
                    borderRadius: 14,
                    backgroundColor: colors.well,
                    gap: 6,
                  }}
                >
                  {o.items.map((x, k) => (
                    <View key={k} style={{ flexDirection: "row", gap: 8 }}>
                      <Txt v="semibold" size={13} style={{ flex: 1 }}>
                        {itemName(x)}
                      </Txt>
                      <Txt size={13} color={colors.muted}>
                        {x.qty} × {money(x.price)}
                      </Txt>
                      <Txt
                        v="bold"
                        size={13}
                        style={{ minWidth: 70, textAlign: "right" }}
                      >
                        {money(x.qty * x.price)}
                      </Txt>
                    </View>
                  ))}
                  <View
                    style={{
                      height: 1,
                      backgroundColor: colors.divider,
                      marginVertical: 2,
                    }}
                  />
                  {o.parts.map((p, k) => (
                    <Row
                      key={k}
                      label={payLabel(p.method)}
                      value={`${money(p.amount)} ${t("sum")}`}
                      small
                    />
                  ))}
                  {o.cashReceived && cashPart > 0 ? (
                    <Txt size={12} color={colors.muted}>
                      {t("sh.received", {
                        sum: money(o.cashReceived),
                        change: money(Math.max(0, o.cashReceived - cashPart)),
                      })}
                    </Txt>
                  ) : null}
                  {o.staffName ? (
                    <Txt size={12} color={colors.muted}>
                      {o.staffName}
                    </Txt>
                  ) : null}
                  {o.type ? (
                    <Txt size={12} color={colors.muted}>
                      {t(`pos.${o.type}`)}
                    </Txt>
                  ) : null}
                  {o.changes.length ? (
                    <View style={{ marginTop: 4, gap: 4 }}>
                      <Txt v="heavy" size={12} color={colors.muted}>
                        {t("sh.history")}
                      </Txt>
                      {o.changes.map((c, k) => (
                        <Txt
                          key={k}
                          size={12}
                          color={
                            c.action === "cancel"
                              ? colors.redInk
                              : colors.goldInk
                          }
                        >
                          {hm(c.at)} · {c.byName ?? "—"} ·{" "}
                          {c.action === "cancel"
                            ? `${t("sh.deleted")} (${money(c.before.total)})`
                            : `${money(c.before.total)} → ${money(c.after?.total ?? 0)}`}
                        </Txt>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </PressableScale>
          );
        })
      )}
      {data.orders.length > limit ? (
        <Button
          kind="secondary"
          title={t("sh.more", { n: Math.min(40, data.orders.length - limit) })}
          height={46}
          size={14}
          style={{ marginTop: 8 }}
          onPress={() => setLimit((n) => n + 40)}
        />
      ) : null}
    </Animated.View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 28,
          gap: 12,
          width: "100%",
          maxWidth: wide ? 1180 : 600,
          alignSelf: "center",
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              if (!token) return;
              setRefreshing(true);
              load(token).finally(() => setRefreshing(false));
            }}
            tintColor={colors.muted}
          />
        }
      >
        {header}
        {problem === "offline" ? (
          <Txt v="semibold" size={13} color={colors.goldInk}>
            {t("rep.offlineNone")}
          </Txt>
        ) : null}
        {wide ? (
          <View
            style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}
          >
            <View style={{ flex: 1, gap: 12 }}>
              {times}
              {hero}
              {methods}
              {cash}
            </View>
            <View style={{ flex: 1.2, gap: 12 }}>{receipts}</View>
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            {times}
            {hero}
            {cash}
            {methods}
            {receipts}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({
  label,
  value,
  strong,
  small,
}: {
  label: string;
  value: string;
  strong?: boolean;
  small?: boolean;
}) {
  return (
    <View
      style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}
    >
      <Txt
        v={strong ? "bold" : "semibold"}
        size={small ? 13 : 14}
        color={strong ? colors.ink : colors.muted}
        style={{ flexShrink: 1 }}
      >
        {label}
      </Txt>
      <Txt v={strong ? "heavy" : "bold"} size={small ? 13 : 14}>
        {value}
      </Txt>
    </View>
  );
}

function HeroNote({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name={icon} size={15} color={colors.gold} />
      <Txt
        v="semibold"
        size={13}
        color={colors.heroMuted}
        style={{ flexShrink: 1 }}
      >
        {text}
      </Txt>
    </View>
  );
}

function Tag({
  tone,
  icon,
  children,
}: {
  tone: "red" | "gold";
  icon: IconName;
  children: React.ReactNode;
}) {
  const bg = tone === "red" ? colors.redSoft : colors.goldSoft;
  const fg = tone === "red" ? colors.redInk : colors.goldInk;
  return (
    <View
      style={{
        minHeight: 26,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 8,
        backgroundColor: bg,
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
      }}
    >
      <Icon name={icon} size={13} color={fg} stroke={2.2} />
      <Txt v="bold" size={12} color={fg}>
        {children}
      </Txt>
    </View>
  );
}
