// Чек на экране — такой же, как на ленте принтера. В собранном приложении показываем
// настоящую картинку для печати, а там, где модуля печати нет, рисуем похожую.
import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { dotsOf, previewPng, type PaperWidth } from '@/lib/printer';
import type { Row, Size } from '@/lib/receipt';

const PT: Record<Size, number> = { s: 20, m: 24, l: 30, xl: 60 }; // размеры в точках принтера

export function ReceiptPaper({ rows, paper, width }: { rows: Row[]; paper: PaperWidth; width: number }) {
  const [png, setPng] = useState<{ uri: string; ratio: number } | null>(null);
  const key = JSON.stringify(rows);

  useEffect(() => {
    let alive = true;
    previewPng(JSON.parse(key) as Row[], paper).then((uri) => {
      if (!uri || !alive) return;
      Image.getSize(uri, (w, h) => alive && setPng({ uri, ratio: w / h }));
    });
    return () => {
      alive = false;
    };
  }, [key, paper]);

  const pad = 14;
  const inner = width - pad * 2;
  const k = inner / dotsOf(paper);
  const ink = '#111111';
  const st = (r: { size?: Size; bold?: boolean }) => ({ fontSize: PT[r.size ?? 'm'] * k, lineHeight: PT[r.size ?? 'm'] * k * 1.25, color: ink, fontWeight: r.bold ? ('700' as const) : ('400' as const) });

  return (
    <View style={{ width, backgroundColor: '#FFFFFF', borderRadius: 6, padding: pad }}>
      {png ? (
        <Image source={{ uri: png.uri }} style={{ width: inner, aspectRatio: png.ratio }} resizeMode="stretch" />
      ) : (
        rows.map((r, i) => {
          if (r.t === 'gap') return <View key={i} style={{ height: r.h * k }} />;
          if (r.t === 'line') return <View key={i} style={{ marginVertical: 8 * k, borderTopWidth: 1, borderStyle: 'dashed', borderColor: ink }} />;
          if (r.t === 'pair')
            return (
              <View key={i} style={{ flexDirection: 'row', gap: 14 * k, marginBottom: 6 * k }}>
                <Text style={[st(r), { flex: 1 }]}>{r.l}</Text>
                <Text style={st(r)}>{r.r}</Text>
              </View>
            );
          return (
            <Text key={i} style={[st(r), { marginBottom: 6 * k, textAlign: r.align === 'c' ? 'center' : r.align === 'r' ? 'right' : 'left' }]}>
              {r.s}
            </Text>
          );
        })
      )}
    </View>
  );
}
