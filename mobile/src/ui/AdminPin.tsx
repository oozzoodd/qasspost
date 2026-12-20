// Окно «PIN администратора»: выезжает снизу поверх экрана.
// Верный PIN админа — окно закрывается и включаются права админа. Неверный — точки трясутся.
import React, { useRef, useState } from "react";
import { Modal, Pressable, View, useWindowDimensions } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, shadow } from "@/theme/tokens";
import { motion } from "@/theme/motion";
import { useApp } from "@/state/app";
import { haptic } from "@/lib/haptics";
import { Txt } from "./Txt";
import { Icon } from "./Icon";
import { Keypad } from "./parts";
import { PinDots } from "./PinDots";
import { PressableScale } from "./PressableScale";

type Props = { visible: boolean; onClose: () => void; onSuccess?: () => void };

export function AdminPin({ visible, onClose, onSuccess }: Props) {
  // Содержимое создаётся заново при каждом открытии — PIN всегда начинается с пустых точек
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      {visible ? <PinSheet onClose={onClose} onSuccess={onSuccess} /> : null}
    </Modal>
  );
}

function PinSheet({ onClose, onSuccess }: Omit<Props, "visible">) {
  const { t, adminLogin } = useApp();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [pin, setPin] = useState("");
  const [state, setState] = useState<"idle" | "error" | "ok">("idle");
  const busy = useRef(false);

  const submit = async (code: string) => {
    if (await adminLogin(code)) {
      setState("ok");
      haptic.success();
      setTimeout(() => {
        onClose();
        onSuccess?.();
      }, 250);
    } else {
      setState("error");
      haptic.error();
      setTimeout(() => {
        setPin("");
        setState("idle");
        busy.current = false;
      }, 600);
    }
  };

  const onKey = (k: string) => {
    if (busy.current || state !== "idle") return;
    if (k === "back") return setPin((p) => p.slice(0, -1));
    if (pin.length >= 4) return;
    const next = pin + k;
    setPin(next);
    if (next.length === 4) {
      busy.current = true;
      setTimeout(() => submit(next), 100);
    }
  };

  return (
    <View style={{ flex: 1, justifyContent: "flex-end", alignItems: "center" }}>
      <Animated.View
        entering={motion.fade()}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          bottom: 0,
          backgroundColor: colors.scrim,
        }}
      >
        <Pressable
          accessibilityLabel={t("pin.cancel")}
          onPress={onClose}
          style={{ flex: 1 }}
        />
      </Animated.View>
      <Animated.View
        entering={motion.sheetIn()}
        accessibilityViewIsModal
        style={[
          {
            width: "100%",
            maxWidth: 480,
            backgroundColor: colors.card,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            paddingHorizontal: 20,
            paddingTop: 10,
            paddingBottom: 18 + insets.bottom,
          },
          shadow.raised(),
        ]}
      >
        <View
          style={{
            alignSelf: "center",
            width: 44,
            height: 5,
            borderRadius: 3,
            backgroundColor: colors.lineStrong,
            marginBottom: 12,
          }}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              backgroundColor: colors.well,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="lock" size={20} stroke={2.2} />
          </View>
          <Txt
            v="display"
            size={width < 360 ? 15 : 17}
            style={{ flex: 1 }}
            numberOfLines={2}
            accessibilityRole="header"
          >
            {t("pin.title")}
          </Txt>
          <PressableScale
            onPress={onClose}
            accessibilityLabel={t("pin.cancel")}
            style={{
              width: 40,
              height: 40,
              borderRadius: 14,
              backgroundColor: colors.well,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="close" size={18} stroke={2.4} />
          </PressableScale>
        </View>
        <View
          style={{
            alignItems: "center",
            gap: 14,
            marginTop: 20,
            marginBottom: 20,
          }}
        >
          <Txt
            v="semibold"
            size={15}
            color={state === "error" ? colors.red : colors.muted}
            style={{ textAlign: "center" }}
          >
            {state === "error" ? t("pin.wrong") : t("pin.hint")}
          </Txt>
          <PinDots count={pin.length} state={state} />
        </View>
        <Keypad
          onKey={onKey}
          eraseLabel={t("login.erase")}
          keyHeight={width < 360 ? 54 : 60}
          gap={8}
        />
      </Animated.View>
    </View>
  );
}
