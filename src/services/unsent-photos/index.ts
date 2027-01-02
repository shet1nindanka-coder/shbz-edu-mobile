// The shots a student has taken and the server has not got yet. Read the header of `store.ts`; pages use the hooks of `@/providers`
// (`useUnsentPhotos`, `useUnsentHomeworks`, `unsentPhotos`).
export { unsentPhotoFiles } from './files';
export { createUnsentPhotoSender, isHomeworkGone, isOpenInSchedule, type UnsentHold, type UnsentPhotoSender, type UnsentPhotoTexts } from './sender';
export { UNSENT_PHOTOS_STORAGE_KEY, createUnsentPhotosStore, parseUnsentIndex, type UnsentPhotosStore } from './store';
export { NOTHING_UNSENT, type UnsentPhoto, type UnsentPhotoFiles, type UnsentPlace, type UnsentSnapshot, type UnsentStatus } from './types';
