export interface DuoRailInput {
  platformOS: string;
  isPad?: boolean;
  width: number;
  height: number;
  insets: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  deviceModelHint?: string | null;
}

export interface DuoRailState {
  /** True strictly on iOS iPhone Duo when the asymmetric vertical chrome rail is present. */
  isDuoRailActive: boolean;
  /** Edge hosting the iOS 27 vertical status/control strip. */
  side: 'right' | 'left' | null;
  /** Width of the system lateral strip in logical points. */
  railWidth: number;
  /** Vertical offset from top so rail buttons sit cleanly below the clock & Wi-Fi cluster. */
  topClearance: number;
  /** Bottom clearance respecting home indicator / rounded corners. */
  bottomClearance: number;
}

const DUO_MODEL_REGEX = /iphone\s*duo|iphone19,4/i;
const MIN_RAIL_INSET = 52;
const MAX_OPPOSITE_INSET = 28;
const MIN_ASYMMETRY_DELTA = 40;

/**
 * Pure detector for the iPhone Duo's iOS 27 asymmetric vertical rail.
 * Strictly returns inactive for Android, Web, iPad, standard iPhones (portrait or
 * symmetric landscape), and folded iPhone Duo in portrait (where no lateral rail exists).
 */
export function computeIphoneDuoRail(input: DuoRailInput): DuoRailState {
  const inactive: DuoRailState = {
    isDuoRailActive: false,
    side: null,
    railWidth: 0,
    topClearance: 0,
    bottomClearance: 0,
  };

  if (input.platformOS !== 'ios' || input.isPad) {
    return inactive;
  }

  const { top, right, bottom, left } = input.insets;
  const asymmetry = Math.abs(right - left);

  const hasRightRail =
    right >= MIN_RAIL_INSET &&
    left <= MAX_OPPOSITE_INSET &&
    asymmetry >= MIN_ASYMMETRY_DELTA;
  const hasLeftRail =
    left >= MIN_RAIL_INSET &&
    right <= MAX_OPPOSITE_INSET &&
    asymmetry >= MIN_ASYMMETRY_DELTA;

  if (!hasRightRail && !hasLeftRail) {
    return inactive;
  }

  const longSide = Math.max(input.width, input.height);
  const shortSide = Math.min(input.width, input.height);
  const isKnownDuoModel =
    typeof input.deviceModelHint === 'string' &&
    DUO_MODEL_REGEX.test(input.deviceModelHint);

  // iPhone Duo dimensions: outer ~678x466 pt, inner ~951x669 pt.
  // Require either an explicit iPhone Duo model hint or the Duo's wide foldable geometry.
  const isDuoGeometry = longSide >= 640 && shortSide >= 440;
  if (!isKnownDuoModel && !isDuoGeometry) {
    return inactive;
  }

  const side = hasRightRail ? 'right' : 'left';
  const railWidth = Math.round(hasRightRail ? right : left);

  return {
    isDuoRailActive: true,
    side,
    railWidth,
    // Leaves clean clearance below the iOS 27 clock (8:35) + circular Wi-Fi/signal cluster
    topClearance: Math.max(Math.round(top), 18) + 176,
    bottomClearance: Math.max(Math.round(bottom), 18),
  };
}
