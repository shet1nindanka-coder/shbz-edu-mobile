// The demo engine put together (docs/spec/95-sync-lesson-call.md §3.4.4): the own camera of the phone, the scripted
// room of the mock, the pictures it shows. The composition root (`src/providers/services.ts`) is the only user.
import { Platform } from 'react-native';

import type { LessonCallsApi } from '@/api/client';
import type { DemoCallBackend } from '@/domain/lesson-call-demo';
import { isOnline, subscribeOnline } from '@/services/network';

import type { CallDeviceStore } from '../call-storage';
import { callClientName } from '../client-name';
import type { CallEngine, CreateCallEngine } from '../types';
import { createCameraPort } from './camera-port';
import { DemoCallEngine } from './demo-engine';
import { createOwnCameraView } from './own-camera-view';
import { createPosterView } from './poster-video';

export type DemoCallDeps = {
  api: Pick<LessonCallsApi, 'issueCallToken' | 'reportCallFailure'>;
  /** `mock.backend.lessonCalls`. */
  backend: DemoCallBackend;
  device: CallDeviceStore;
};

export function createDemoCallEngine({ lessonId, role, userId }: Parameters<CreateCallEngine>[0], { api, backend, device }: DemoCallDeps): CallEngine {
  return new DemoCallEngine({
    lessonId,
    role,
    prefs: device.prefs(userId, role),
    savePrefs: (prefs) => device.savePrefs(userId, prefs),
    issuePass: async (takeover) => api.issueCallToken(lessonId, { device: await device.tag(), takeover }),
    // A report that did not arrive must not make the call any worse.
    report: (reason, detail) => void api.reportCallFailure(lessonId, { reason, detail, client: callClientName() }).catch(() => undefined),
    connection: { isOnline, subscribe: subscribeOnline },
    backend,
    camera: createCameraPort(),
    views: { own: createOwnCameraView, poster: createPosterView },
    canFlip: Platform.OS !== 'web',
  });
}
