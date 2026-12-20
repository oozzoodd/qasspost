// Подключение кассы к аккаунту владельца: вход по номеру и паролю или создание нового аккаунта.
// Нужно один раз на устройство. Можно и просто посмотреть демо без регистрации.
import React, { useState } from 'react';
import { View, TextInput, ScrollView, KeyboardAvoidingView, Platform, Pressable, type KeyboardTypeOptions } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated from 'react-native-reanimated';
import { colors, fonts, shadow } from '@/theme/tokens';
import { motion } from '@/theme/motion';
import { useApp } from '@/state/app';
import { ApiError } from '@/lib/api';
import { Txt } from '@/ui/Txt';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Segmented } from '@/ui/Segmented';
import { haptic } from '@/lib/haptics';

const icon = require('../../assets/splash-icon.png');

type InputProps = {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  prefix?: string;
  keyboardType?: KeyboardTypeOptions;
  secure?: boolean;
  maxLength?: number;
  autoComplete?: 'tel' | 'email' | 'password' | 'new-password' | 'name' | 'off';
  right?: React.ReactNode;
  onSubmit?: () => void;
};

function Input({ label, value, onChange, placeholder, prefix, keyboardType, secure, maxLength = 60, autoComplete, right, onSubmit }: InputProps) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Txt v="bold" size={14}>
        {label}
      </Txt>
      <View
        style={{
          height: 52,
          borderRadius: 14,
          borderWidth: focus ? 2 : 1,
          borderColor: focus ? colors.ink : colors.field,
          backgroundColor: colors.card,
          flexDirection: 'row',
          alignItems: 'center',
          paddingLeft: 14,
          paddingRight: right ? 4 : 14,
          gap: 6,
        }}
      >
        {prefix ? (
          <Txt v="semibold" size={16} color={colors.muted}>
            {prefix}
          </Txt>
        ) : null}
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.pinEmpty}
          accessibilityLabel={label}
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          keyboardType={keyboardType}
          secureTextEntry={secure}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          maxLength={maxLength}
          onSubmitEditing={onSubmit}
          returnKeyType={onSubmit ? 'go' : 'next'}
          style={{ flex: 1, minWidth: 0, height: '100%', fontFamily: fonts.semibold, fontSize: 16, color: colors.ink }}
        />
        {right}
      </View>
    </View>
  );
}

// «901234567» → «90 123 45 67»
function formatPhone(digits: string) {
  const d = digits.slice(0, 9);
  return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
}

export default function ConnectScreen() {
  const { t, lang, connect, register, startDemo, session } = useApp();
  const [tab, setTab] = useState<'login' | 'new'>('login');
  const [byEmail, setByEmail] = useState(false);
  const [phone, setPhone] = useState(''); // только 9 цифр после +998
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [ownerName, setOwnerName] = useState('');
  const [venueName, setVenueName] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const errorText = (e: unknown) => {
    if (e instanceof ApiError) {
      if (e.offline) return t('connect.offline');
      if (e.status === 401) return t('connect.wrong');
      if (e.code === 'ALREADY_REGISTERED') return t('connect.exists');
      if (e.status === 402) return t('acc.expired');
      if (e.status === 403) return t('acc.blocked');
      // остальные ответы сервера написаны по-русски — на узбекском показываем общий текст
      if ((e.status === 400 || e.status === 429) && lang === 'ru') return e.message;
    }
    return t('connect.error');
  };

  const fail = (msg: string) => {
    setError(msg);
    haptic.error();
  };

  const submit = async () => {
    if (busy) return;
    setError('');
    const login = byEmail && tab === 'login' ? email.trim() : '+998' + phone;
    if (tab === 'login') {
      if (!password || (byEmail ? !email.trim() : !phone)) return fail(t('connect.fill'));
    } else {
      if (!ownerName.trim() || !venueName.trim() || !phone || !password || !pin) return fail(t('connect.fill'));
      if (!/^\d{4}$/.test(pin)) return fail(t('connect.badPin'));
      if (password.length < 6) return fail(t('connect.shortPass'));
    }
    if (!(byEmail && tab === 'login') && phone.length !== 9) return fail(t('connect.badPhone'));
    setBusy(true);
    try {
      if (tab === 'login') await connect(login, password);
      else await register({ name: ownerName.trim(), venueName: venueName.trim(), phone: login, password, pin });
      haptic.success();
      router.replace('/');
    } catch (e) {
      fail(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const eye = (
    <Pressable
      onPress={() => setShowPass((v) => !v)}
      accessibilityRole="button"
      accessibilityLabel={t(showPass ? 'connect.hide' : 'connect.show')}
      hitSlop={6}
      style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={showPass ? 'eyeOff' : 'eye'} size={20} color={colors.muted} />
    </Pressable>
  );

  const phoneField = (
    <Input
      label={t('connect.phone')}
      value={formatPhone(phone)}
      onChange={(v) => setPhone(v.replace(/\D/g, '').slice(0, 9))}
      prefix="+998"
      placeholder="90 123 45 67"
      keyboardType="phone-pad"
      autoComplete="tel"
      maxLength={12}
    />
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 22, width: '100%', maxWidth: 480, alignSelf: 'center' }}
        >
          <Animated.View entering={motion.fade()} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Animated.Image source={icon} style={{ width: 48, height: 48 }} accessibilityLabel="Qasso" />
            <View style={{ flexDirection: 'row' }}>
              <Txt v="displayBold" size={24} color={colors.coral}>
                Q
              </Txt>
              <Txt v="displayBold" size={24}>
                asso
              </Txt>
            </View>
          </Animated.View>

          <Animated.View entering={motion.enter(60)} style={{ marginTop: 26, gap: 6 }}>
            <Txt v="display" size={24} accessibilityRole="header">
              {t('connect.title')}
            </Txt>
            <Txt v="semibold" size={15} color={colors.muted}>
              {t(tab === 'login' ? 'connect.sub' : 'connect.subNew')}
            </Txt>
          </Animated.View>

          <Animated.View entering={motion.enter(120)} style={{ marginTop: 20 }}>
            <Segmented
              options={[
                { value: 'login', label: t('connect.tabLogin') },
                { value: 'new', label: t('connect.tabNew') },
              ]}
              value={tab}
              onChange={(v) => {
                setTab(v);
                setError('');
              }}
            />
          </Animated.View>

          <Animated.View entering={motion.enter(160)} style={[{ marginTop: 16, backgroundColor: colors.card, borderRadius: 22, borderWidth: 1, borderColor: colors.line, padding: 16, gap: 14 }, shadow.card()]}>
            {tab === 'new' ? (
              <>
                <Input label={t('connect.name')} value={ownerName} onChange={setOwnerName} autoComplete="name" />
                <Input label={t('connect.venue')} value={venueName} onChange={setVenueName} placeholder="Burger Point" autoComplete="off" />
              </>
            ) : null}

            {tab === 'login' && byEmail ? (
              <Input label={t('connect.email')} value={email} onChange={setEmail} keyboardType="email-address" autoComplete="email" placeholder="name@mail.uz" />
            ) : (
              phoneField
            )}

            <Input
              label={t('connect.password')}
              value={password}
              onChange={setPassword}
              secure={!showPass}
              autoComplete={tab === 'new' ? 'new-password' : 'password'}
              right={eye}
              onSubmit={tab === 'login' ? submit : undefined}
            />

            {tab === 'new' ? (
              <Input label={t('connect.pin')} value={pin} onChange={(v) => setPin(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} placeholder="••••" autoComplete="off" />
            ) : null}

            {error ? (
              <Animated.View entering={motion.fade()} style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', backgroundColor: colors.redSoft, borderRadius: 12, padding: 10 }}>
                <Icon name="alert" size={18} color={colors.red} />
                <Txt v="semibold" size={14} color={colors.red} style={{ flex: 1 }} accessibilityLiveRegion="polite">
                  {error}
                </Txt>
              </Animated.View>
            ) : null}

            <Button title={busy ? '…' : t(tab === 'login' ? 'connect.login' : 'connect.create')} icon="arrow" iconRight onPress={submit} disabled={busy} />

            {tab === 'login' ? (
              <Pressable onPress={() => setByEmail((v) => !v)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center', paddingVertical: 4 }}>
                <Txt v="bold" size={14} color={colors.muted} style={{ textDecorationLine: 'underline' }}>
                  {t(byEmail ? 'connect.byPhone' : 'connect.byEmail')}
                </Txt>
              </Pressable>
            ) : null}
          </Animated.View>

          {/* Демо — только для кассы, которая ещё не подключена к аккаунту */}
          {!session ? (
            <Animated.View entering={motion.enter(220)} style={{ marginTop: 'auto', paddingTop: 22, gap: 8, alignItems: 'center' }}>
              <Button
                title={t('connect.demo')}
                kind="outline"
                height={50}
                size={16}
                style={{ alignSelf: 'stretch' }}
                onPress={() => {
                  startDemo();
                  router.replace('/');
                }}
              />
              <Txt size={13} color={colors.muted} style={{ textAlign: 'center' }}>
                {t('connect.demoHint')}
              </Txt>
            </Animated.View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
