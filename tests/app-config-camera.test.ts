// The camera of the app: one text for the solution photo and the lesson call wherever a phone may read it (the order of
// the plugins would otherwise decide which one the user sees), and no microphone until a call really sends sound
// (docs/spec/95-sync-lesson-call.md C10, §3.13).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

// tsx runs the tests as CommonJS; the project's types do not declare Node's module globals.
declare const __dirname: string;
const root = join(__dirname, '..');

type PluginEntry = string | [string, Record<string, unknown>];
type AppConfig = {
  expo: {
    ios: { infoPlist: Record<string, unknown> };
    android: { permissions: string[]; blockedPermissions: string[] };
    plugins: PluginEntry[];
  };
};

const readJson = <T>(path: string): T => JSON.parse(readFileSync(join(root, path), 'utf8')) as T;
const { expo } = readJson<AppConfig>('app.json');
const iosTexts = (locale: 'ru' | 'en') => readJson<{ ios: Record<string, string> }>(`locales/${locale}.json`).ios;

function pluginOptions(name: string): Record<string, unknown> {
  const entry = expo.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === name);
  assert.ok(Array.isArray(entry), `${name} is configured with options`);
  return entry[1];
}

const RU = 'Камера нужна, чтобы сфотографировать решение и показать тетрадь на видеозвонке занятия.';
const EN = "The camera is used to photograph a solution and to show your notebook on the lesson's video call.";

describe('the camera in the app config', () => {
  it('has one text everywhere, and it names both uses', () => {
    assert.equal(expo.ios.infoPlist.NSCameraUsageDescription, RU);
    assert.equal(pluginOptions('expo-camera').cameraPermission, RU);
    assert.equal(pluginOptions('expo-image-picker').cameraPermission, RU);
    assert.equal(iosTexts('ru').NSCameraUsageDescription, RU);
    assert.equal(iosTexts('en').NSCameraUsageDescription, EN);
  });

  it('never asks for the microphone', () => {
    assert.equal(pluginOptions('expo-camera').microphonePermission, false);
    assert.equal(pluginOptions('expo-camera').recordAudioAndroid, false);
    assert.equal(pluginOptions('expo-image-picker').microphonePermission, false);
    assert.ok(expo.android.blockedPermissions.includes('android.permission.RECORD_AUDIO'));
    assert.ok(!expo.android.permissions.includes('android.permission.RECORD_AUDIO'));
    for (const texts of [expo.ios.infoPlist, iosTexts('ru'), iosTexts('en')]) assert.ok(!('NSMicrophoneUsageDescription' in texts));
  });

  it('leaves the barcode scanner out of the build', () => {
    assert.equal(pluginOptions('expo-camera').barcodeScannerEnabled, false);
  });
});
