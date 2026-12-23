// What the demo participants show (built by scripts/build-mock-files.mjs): a blackboard, a shared plot and the notebook
// photos the homeworks use. `low` is what a small tile gets, `high` the large one.
import type { DemoCallVideoKey } from '@/domain/lesson-call-demo';
import { MOCK_SAMPLE_MODULES as SAMPLES } from '@/services/files/mock-sample-assets';

type Poster = { low: number; high: number };

export const POSTER_ASSETS: Record<DemoCallVideoKey, Poster> = {
  room: { low: require('../../../../assets/mock-files/call-room-thumb.jpg'), high: require('../../../../assets/mock-files/call-room.jpg') },
  screen: { low: require('../../../../assets/mock-files/call-screen-thumb.jpg'), high: require('../../../../assets/mock-files/call-screen.jpg') },
  photo1: { low: SAMPLES.photo1Thumb, high: SAMPLES.photo1 },
  photo2: { low: SAMPLES.photo2Thumb, high: SAMPLES.photo2 },
  photo3: { low: SAMPLES.photo3Thumb, high: SAMPLES.photo3 },
  photo4: { low: SAMPLES.photo4Thumb, high: SAMPLES.photo4 },
  photo5: { low: SAMPLES.photo5Thumb, high: SAMPLES.photo5 },
  photo6: { low: SAMPLES.photo6Thumb, high: SAMPLES.photo6 },
  photo7: { low: SAMPLES.photo7Thumb, high: SAMPLES.photo7 },
  photo8: { low: SAMPLES.photo8Thumb, high: SAMPLES.photo8 },
};
