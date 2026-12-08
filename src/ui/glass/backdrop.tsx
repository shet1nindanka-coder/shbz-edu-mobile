import { BlurTargetView } from 'expo-blur';
import { createContext, useContext, useMemo, useRef, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { Platform, View } from 'react-native';

type Backdrop = {
  /** The view whose pixels Android's blur reads (expo-blur `BlurTargetView`). */
  target: RefObject<ComponentRef<typeof View> | null>;
  /** True for glass drawn INSIDE the target: a blur cannot read the view it is part of. */
  inside: boolean;
};

const BackdropContext = createContext<Backdrop | null>(null);

/** The backdrop Android's glass may blur, or null where there is none (then the glass is a near-opaque fill). */
export function useGlassBackdrop(): Backdrop | null {
  return useContext(BackdropContext);
}

/**
 * Android blurs a view only through a `BlurTargetView` that holds what is behind the glass. The app's
 * screens are wrapped in one, and the glass floating over them (the dock) blurs it. Glass inside the
 * screens cannot blur its own container and keeps the opaque fill; iOS and web blur everywhere.
 */
export function GlassBackdropHost({ children, overlay }: { children: ReactNode; overlay?: ReactNode }) {
  const target = useRef<ComponentRef<typeof View>>(null);
  const outside = useMemo<Backdrop>(() => ({ target, inside: false }), []);
  const inside = useMemo<Backdrop>(() => ({ target, inside: true }), []);
  if (Platform.OS !== 'android') {
    return (
      <>
        {children}
        {overlay}
      </>
    );
  }
  return (
    <BackdropContext.Provider value={outside}>
      <BlurTargetView ref={target} style={{ flex: 1 }}>
        <BackdropContext.Provider value={inside}>{children}</BackdropContext.Provider>
      </BlurTargetView>
      {overlay}
    </BackdropContext.Provider>
  );
}
