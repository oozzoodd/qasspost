// Окно «Название заведения»: владелец меняет имя, оно сразу видно на кассе, в отчёте и на чеках.
import React, { useState } from 'react';
import { colors } from '@/theme/tokens';
import { useApp } from '@/state/app';
import { ApiError } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import type { StrKey } from '@/i18n/strings';
import { Button } from './Button';
import { Field } from './form';
import { Sheet } from './Sheet';
import { Txt } from './Txt';

export function VenueNameSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useApp();
  return (
    <Sheet open={open} onClose={onClose} title={t('venue.name')} closeLabel={t('pos.close')}>
      {() => <Form onDone={onClose} />}
    </Sheet>
  );
}

function Form({ onDone }: { onDone: () => void }) {
  const { t, venueName, renameVenue } = useApp();
  const [value, setValue] = useState(venueName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<StrKey | null>(null);

  const save = async () => {
    const next = value.trim();
    if (!next) {
      haptic.error();
      return setError('venue.empty');
    }
    if (next === venueName) return onDone();
    setBusy(true);
    setError(null);
    try {
      await renameVenue(next);
      haptic.success();
      onDone();
    } catch (e) {
      haptic.error();
      setError(e instanceof ApiError && e.offline ? 'venue.offline' : 'venue.error');
      setBusy(false);
    }
  };

  return (
    <>
      <Field label={t('venue.name')} value={value} onChange={setValue} error={error === 'venue.empty'} maxLength={60} />
      <Txt size={13} color={error ? colors.redInk : colors.muted}>
        {t(error ?? 'venue.hint')}
      </Txt>
      <Button title={t('venue.save')} icon="check" disabled={busy} onPress={save} />
    </>
  );
}
