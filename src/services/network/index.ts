// Connectivity: `isOnline()` for the API client, `useIsOnline()` for components, the offline strip.
export {
  isOnline,
  isSimulatedOffline,
  setSimulatedOffline,
  startNetworkMonitor,
  subscribeOnline,
  useIsOnline,
  useOfflineSince,
} from './network-state';
export { useDarkOfflineStrip } from './strip-tone';
export { OfflineBannerHost, type OfflineBannerHostProps } from './offline-banner';
