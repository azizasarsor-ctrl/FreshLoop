import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';

import { useStore } from '@/data/store';
import { parseReceipt } from '@/domain/receiptParser';
import { t } from '@/i18n';
import { isOcrConfigured, recognizeReceipt } from '@/services/ocr';
import { Button, Card, Notice, Row, Screen, T } from '@/ui/components';
import { decorative } from '@/ui/a11y';
import { Steps } from '@/ui/Steps';
import { font, radius, space, useColors } from '@/ui/theme';

export default function Scan() {
  const c = useColors();
  const { setDraft } = useStore();
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset>();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const pick = async (camera: boolean) => {
    setError(undefined);
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, base64: isOcrConfigured() };
    if (camera) {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
    }
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    setPhoto(asset);
    if (isOcrConfigured() && asset.base64) {
      setBusy(true);
      try { setText(await recognizeReceipt(asset.base64)); } catch (e) { setError(String(e)); } finally { setBusy(false); }
    }
  };

  const analyze = () => {
    const lines = parseReceipt(text);
    if (!lines.length) { setError(t.noLinesFound); return; }
    setDraft(lines);
    router.push('/review');
  };

  return (
    <Screen edges={['bottom']} footer={
      <Button size="lg" icon="sparkles" label={t.analyze} onPress={analyze} disabled={!text.trim()} loading={busy} />
    }>
      <Steps current={1} />

      {photo ? (
        <Card style={{ padding: space.sm }}>
          <Image accessible accessibilityLabel={t.a11yReceiptPhoto} source={{ uri: photo.uri }} style={{ width: '100%', height: 260, borderRadius: radius.md }} contentFit="contain" />
          <Row>
            <Button kind="ghost" icon="camera-reverse-outline" label={t.takePhoto} onPress={() => pick(true)} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : (
        <Card style={{ alignItems: 'center', paddingVertical: space.xl, borderStyle: 'dashed', borderWidth: 2 }}>
          <View style={{ width: 88, height: 88, borderRadius: 44, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons {...decorative} name="receipt-outline" size={44} color={c.primary} />
          </View>
          <T color="textMuted" style={{ textAlign: 'center' }}>{t.scanTips}</T>
          <View style={{ alignSelf: 'stretch', gap: space.sm }}>
            <Button size="lg" icon="camera" label={t.takePhoto} onPress={() => pick(true)} />
            <Button kind="secondary" icon="images-outline" label={t.fromGallery} onPress={() => pick(false)} />
          </View>
        </Card>
      )}

      {!isOcrConfigured() ? <Notice tone="warning" text={t.ocrPending} /> : null}

      <View style={{ gap: space.xs }}>
        <T v="label" color="textMuted">{t.pasteLabel}</T>
        <TextInput
          accessibilityLabel={t.pasteLabel}
          accessibilityHint={error}
          multiline value={text} onChangeText={(v) => { setText(v); setError(undefined); }}
          placeholder={t.pastePlaceholder} placeholderTextColor={c.textFaint}
          style={[font.body, {
            minHeight: 160, textAlignVertical: 'top', padding: space.md, borderRadius: radius.md,
            borderWidth: 1, borderColor: error ? c.danger : c.inputBorder, backgroundColor: c.surface, color: c.text,
          }]}
        />
        {error ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[font.caption, { color: c.danger }]}>{error}</Text> : null}
      </View>
    </Screen>
  );
}
