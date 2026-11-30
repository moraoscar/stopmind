import { Platform, useWindowDimensions } from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { computeIphoneDuoRail, DuoRailState } from '../utils/iphoneDuo';

function getIosDeviceModelHint(): string | null {
  const iosPlatform = Constants.platform?.ios as
    | { model?: string }
    | undefined;
  const parts = [iosPlatform?.model, Constants.deviceName].filter(
    (v): v is string => typeof v === 'string' && v.trim().length > 0
  );
  return parts.length > 0 ? parts.join(' ') : null;
}

/**
 * Reactive hook that activates ONLY on iPhone Duo when iOS 27 displays the lateral
 * vertical status/controls bar (e.g., unfolded landscape posture).
 */
export function useIphoneDuoRail(): DuoRailState {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isPad =
    Platform.OS === 'ios' &&
    Boolean((Platform as { isPad?: boolean }).isPad);

  return computeIphoneDuoRail({
    platformOS: Platform.OS,
    isPad,
    width,
    height,
    insets,
    deviceModelHint: getIosDeviceModelHint(),
  });
}
