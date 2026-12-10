import React, { useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  AppLanguage,
  DEFAULT_CATEGORIES_BY_LANG,
  getDefaultCategoriesForLanguage,
  getStopAlphabetForLanguage,
} from '@stopmind/shared';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AvatarPickerModal } from '../components/AvatarPickerModal';
import { BlurredWordsBackdrop } from '../components/BlurredWordsBackdrop';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { useGame } from '../context/GameContext';
import { useI18n } from '../context/I18nContext';
import { useTheme } from '../context/ThemeContext';
import {
  AppColors,
  FONT_SIZES,
  FONT_WEIGHTS,
  LETTER_SPACING,
  RADII,
  SHADOWS,
  SIZES,
  SPACING,
} from '../theme/tokens';
import { notifyRoundStart } from '../utils/gameFeedback';
import { promptStoreReviewManually } from '../utils/storeReview';

const LANG_OPTIONS: { code: AppLanguage; label: string; flag: string }[] = [
  { code: 'es', label: 'ES', flag: '🇪🇸' },
  { code: 'en', label: 'EN', flag: '🇺🇸' },
  { code: 'pt', label: 'PT', flag: '🇧🇷' },
];

export default function HomeScreen() {
  const {
    playerName,
    setPlayerName,
    playerAvatar,
    setPlayerAvatar,
    playerAvatarBg,
    setPlayerAvatarBg,
    soundEnabled,
    setSoundEnabled,
    vibrationEnabled,
    setVibrationEnabled,
    config,
    updateConfig,
  } = useGame();
  const { colors, isDark, themePreference, cycleThemePreference } = useTheme();
  const { language, setLanguage, t } = useI18n();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const { height } = useWindowDimensions();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [playScale] = useState(() => new Animated.Value(1));

  const isCompactScreen = height < 740;

  // Keep default game config language aligned with the user's selected language
  useEffect(() => {
    if (config.language !== language) {
      const prevDefaults = Object.values(DEFAULT_CATEGORIES_BY_LANG).map((arr) =>
        arr.join('|')
      );
      const isUsingDefaultCats = prevDefaults.includes(
        config.categories.join('|')
      );
      updateConfig({
        language,
        ...(isUsingDefaultCats
          ? {
              categories: getDefaultCategoriesForLanguage(language),
              allowedLetters: getStopAlphabetForLanguage(language),
            }
          : {}),
      });
    }
  }, [config.categories, config.language, language, updateConfig]);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => {
      setKeyboardVisible(true);
      Animated.spring(playScale, {
        toValue: 0.56,
        friction: 8,
        tension: 90,
        useNativeDriver: true,
      }).start();
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardVisible(false);
      Animated.spring(playScale, {
        toValue: 1,
        friction: 7,
        tension: 85,
        useNativeDriver: true,
      }).start();
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [playScale]);

  const playDims = isCompactScreen
    ? SIZES.homePlayButton.compact
    : SIZES.homePlayButton.regular;
  const baseOuterSize = playDims.outer;
  const baseMiddleSize = playDims.middle;
  const baseCircleSize = playDims.inner;
  const stageHeight = keyboardVisible ? 132 : baseOuterSize;

  const themeIcon =
    themePreference === 'dark'
      ? 'moon'
      : themePreference === 'light'
        ? 'sunny'
        : 'contrast';
  const themeLabel =
    themePreference === 'dark'
      ? t('home.themeDark')
      : themePreference === 'light'
        ? t('home.themeLight')
        : t('home.themeAuto');

  return (
    <View style={styles.root}>
      <BlurredWordsBackdrop />

      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <Pressable
            style={[
              styles.container,
              keyboardVisible && styles.containerKeyboard,
            ]}
            onPress={Keyboard.dismiss}
            accessible={false}
          >
            {/* Top brand & editable player name */}
            <View
              style={[
                styles.topSection,
                keyboardVisible && styles.topSectionCompact,
              ]}
            >
              {/* Compact Language + Theme top bar */}
              {!keyboardVisible && (
                <View style={styles.topPrefsRow}>
                  <View style={styles.langGroup}>
                    {LANG_OPTIONS.map((opt) => {
                      const active = language === opt.code;
                      return (
                        <Pressable
                          key={opt.code}
                          onPress={() => setLanguage(opt.code)}
                          style={[
                            styles.langPill,
                            active && styles.langPillActive,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`${t('home.langLabel')} ${opt.label}`}
                        >
                          <Text style={styles.langFlag}>{opt.flag}</Text>
                          <Text
                            style={[
                              styles.langText,
                              active && styles.langTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Pressable
                    onPress={cycleThemePreference}
                    style={[
                      styles.themeChip,
                      isDark && styles.themeChipDark,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={`Tema ${themeLabel}`}
                  >
                    <Ionicons
                      name={themeIcon}
                      size={14}
                      color={isDark ? colors.amber : colors.indigo}
                    />
                    <Text style={styles.themeChipText}>{themeLabel}</Text>
                  </Pressable>
                </View>
              )}

              <View style={styles.logoBadge}>
                <Text
                  style={[
                    styles.logoText,
                    keyboardVisible && styles.logoTextCompact,
                  ]}
                >
                  STOPMind!
                </Text>
              </View>
              {!keyboardVisible && (
                <Text style={styles.tagline}>{t('home.tagline')}</Text>
              )}

              <View style={styles.nameCard}>
                <PlayerAvatar
                  avatarId={playerAvatar}
                  bgId={playerAvatarBg}
                  fallbackName={playerName}
                  size={40}
                  ringWidth={2}
                  showEditBadge
                  onPress={() => {
                    Keyboard.dismiss();
                    setAvatarPickerOpen(true);
                  }}
                />
                <TextInput
                  style={styles.nameInput}
                  value={playerName}
                  onChangeText={setPlayerName}
                  placeholder={t('home.namePlaceholder')}
                  placeholderTextColor={colors.slate}
                  maxLength={22}
                  returnKeyType="done"
                  onSubmitEditing={Keyboard.dismiss}
                />
                {playerName.length > 0 && (
                  <Pressable onPress={() => setPlayerName('')} hitSlop={8}>
                    <Ionicons
                      name="close-circle"
                      size={18}
                      color={colors.slate}
                    />
                  </Pressable>
                )}
              </View>
            </View>

            {/* Centerpiece: Large Circular PLAY Button */}
            <View
              style={[
                styles.centerStage,
                {
                  minHeight: stageHeight,
                  maxHeight: keyboardVisible ? 148 : undefined,
                },
              ]}
            >
              <Animated.View
                style={[
                  styles.outerRing,
                  {
                    width: baseOuterSize,
                    height: baseOuterSize,
                    borderRadius: baseOuterSize / 2,
                    transform: [{ scale: playScale }],
                  },
                ]}
              >
                <View
                  style={[
                    styles.middleRing,
                    {
                      width: baseMiddleSize,
                      height: baseMiddleSize,
                      borderRadius: baseMiddleSize / 2,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      Keyboard.dismiss();
                      router.push('/setup');
                    }}
                    style={({ pressed }) => [
                      styles.playCircle,
                      {
                        width: baseCircleSize,
                        height: baseCircleSize,
                        borderRadius: baseCircleSize / 2,
                      },
                      pressed && styles.playCirclePressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t('home.playBtn')}
                  >
                    <Ionicons
                      name="play"
                      size={isCompactScreen ? 30 : 34}
                      color="#FFFFFF"
                      style={styles.playIcon}
                    />
                    <Text
                      style={[
                        styles.playLabel,
                        isCompactScreen && styles.playLabelCompact,
                      ]}
                    >
                      {t('home.playBtn')}
                    </Text>
                  </Pressable>
                </View>
              </Animated.View>
            </View>

            {/* Secondary Join CTA & quick preferences */}
            <View
              style={[
                styles.bottomSection,
                keyboardVisible && styles.bottomSectionCompact,
              ]}
            >
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  router.push('/join');
                }}
                style={({ pressed }) => [
                  styles.joinButton,
                  keyboardVisible && styles.joinButtonCompact,
                  pressed && styles.joinButtonPressed,
                ]}
              >
                <View style={styles.joinIconWrap}>
                  <Ionicons
                    name="qr-code-outline"
                    size={20}
                    color={colors.indigo}
                  />
                </View>
                <View style={styles.joinTextWrap}>
                  <Text style={styles.joinTitle}>{t('home.joinBtn')}</Text>
                  <Text style={styles.joinSub}>
                    {t('join.scanQr')} · {t('join.tabOnline')} / {t('join.tabLan')}
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={colors.inkMuted}
                />
              </Pressable>

              {!keyboardVisible && (
                <>
                  {Platform.OS !== 'web' && (
                    <View style={styles.feedbackRow}>
                      <Pressable
                        onPress={() => {
                          const next = !soundEnabled;
                          setSoundEnabled(next);
                          if (next) {
                            notifyRoundStart({ sound: true, vibration: false });
                          }
                        }}
                        style={[
                          styles.feedbackChip,
                          soundEnabled && styles.feedbackChipOn,
                        ]}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: soundEnabled }}
                        accessibilityLabel={t('home.sound')}
                      >
                        <Ionicons
                          name={soundEnabled ? 'volume-high' : 'volume-mute'}
                          size={14}
                          color={soundEnabled ? colors.indigo : colors.inkMuted}
                        />
                        <Text
                          style={[
                            styles.feedbackChipText,
                            soundEnabled && styles.feedbackChipTextOn,
                          ]}
                        >
                          {t('home.sound')} {soundEnabled ? 'ON' : 'OFF'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          const next = !vibrationEnabled;
                          setVibrationEnabled(next);
                          if (next) {
                            notifyRoundStart({ sound: false, vibration: true });
                          }
                        }}
                        style={[
                          styles.feedbackChip,
                          vibrationEnabled && styles.feedbackChipOn,
                        ]}
                        accessibilityRole="switch"
                        accessibilityState={{ checked: vibrationEnabled }}
                        accessibilityLabel={t('home.vibration')}
                      >
                        <Ionicons
                          name={
                            vibrationEnabled
                              ? 'pulse'
                              : 'notifications-off-outline'
                          }
                          size={14}
                          color={
                            vibrationEnabled ? colors.indigo : colors.inkMuted
                          }
                        />
                        <Text
                          style={[
                            styles.feedbackChipText,
                            vibrationEnabled && styles.feedbackChipTextOn,
                          ]}
                        >
                          {t('home.vibration')} {vibrationEnabled ? 'ON' : 'OFF'}
                        </Text>
                      </Pressable>
                    </View>
                  )}

                  <View style={styles.footerLinksRow}>
                    <Pressable
                      onPress={() =>
                        void Linking.openURL(
                          'https://stopmind.cxvone.com/app-privacy'
                        )
                      }
                      hitSlop={8}
                      style={styles.privacyLinkBtn}
                    >
                      <Text style={styles.privacyLinkText}>
                        {t('home.privacy')}
                      </Text>
                    </Pressable>

                    {Platform.OS !== 'web' && (
                      <>
                        <Text style={styles.footerLinksDot}>·</Text>
                        <Pressable
                          onPress={() => void promptStoreReviewManually()}
                          hitSlop={8}
                          style={styles.rateLinkBtn}
                        >
                          <Ionicons
                            name="star"
                            size={12}
                            color={colors.amber}
                          />
                          <Text style={styles.privacyLinkText}>
                            {t('home.rateApp')}
                          </Text>
                        </Pressable>
                      </>
                    )}
                  </View>
                </>
              )}
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </SafeAreaView>

      <AvatarPickerModal
        visible={avatarPickerOpen}
        selectedAvatarId={playerAvatar}
        selectedBgId={playerAvatarBg}
        playerName={playerName}
        onSelectAvatar={setPlayerAvatar}
        onSelectBg={setPlayerAvatarBg}
        onClose={() => setAvatarPickerOpen(false)}
      />
    </View>
  );
}

const createStyles = (colors: AppColors, isDark: boolean) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    safe: {
      flex: 1,
    },
    flex: {
      flex: 1,
    },
    container: {
      flex: 1,
      paddingHorizontal: SPACING.xxxl,
      paddingVertical: SPACING.lg,
      justifyContent: 'space-between',
    },
    containerKeyboard: {
      paddingVertical: SPACING.sm,
    },
    topSection: {
      alignItems: 'center',
      gap: SPACING.md,
      marginTop: SPACING.xxs,
    },
    topSectionCompact: {
      gap: SPACING.sm,
      marginTop: SPACING.xxs,
    },
    topPrefsRow: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SPACING.xxs,
    },
    langGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surfaceTranslucent,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADII.pill,
      padding: 3,
      gap: 2,
    },
    langPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: SPACING.sm,
      paddingVertical: 4,
      borderRadius: RADII.pill,
    },
    langPillActive: {
      backgroundColor: colors.indigoSoft,
    },
    langFlag: {
      fontSize: 12,
    },
    langText: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.inkMuted,
    },
    langTextActive: {
      color: colors.indigo,
    },
    themeChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: colors.surfaceTranslucent,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADII.pill,
      paddingHorizontal: SPACING.md,
      paddingVertical: 6,
    },
    themeChipDark: {
      borderColor: colors.indigoBorder,
    },
    themeChipText: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.ink,
    },
    logoBadge: {
      backgroundColor: isDark ? colors.surface : colors.ink,
      borderWidth: isDark ? 1.5 : 0,
      borderColor: colors.indigoBorder,
      paddingHorizontal: SPACING.xxl,
      paddingVertical: SPACING.sm,
      borderRadius: RADII.xl,
      transform: [{ rotate: '-2deg' }],
      ...SHADOWS.md,
    },
    logoText: {
      color: colors.white,
      fontSize: FONT_SIZES.display,
      fontWeight: FONT_WEIGHTS.black,
      letterSpacing: LETTER_SPACING.logo,
    },
    logoTextCompact: {
      fontSize: FONT_SIZES.h2,
      letterSpacing: LETTER_SPACING.brand,
    },
    tagline: {
      fontSize: FONT_SIZES.base,
      color: colors.ink,
      opacity: 0.82,
      textAlign: 'center',
      fontWeight: FONT_WEIGHTS.semibold,
    },
    nameCard: {
      marginTop: SPACING.xxs,
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      backgroundColor: colors.surfaceTranslucent,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADII.pill,
      paddingLeft: SPACING.sm,
      paddingRight: SPACING.lg,
      paddingVertical: SPACING.xs,
      width: '86%',
      maxWidth: 310,
      ...SHADOWS.sm,
    },
    nameInput: {
      flex: 1,
      fontSize: FONT_SIZES.body,
      fontWeight: FONT_WEIGHTS.bold,
      color: colors.ink,
      padding: 0,
    },
    centerStage: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    outerRing: {
      backgroundColor: colors.stopRedRingOuter,
      alignItems: 'center',
      justifyContent: 'center',
    },
    middleRing: {
      backgroundColor: colors.stopRedRingMiddle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    playCircle: {
      backgroundColor: colors.stopRed,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 5,
      borderColor: colors.white,
      ...SHADOWS.stopButton,
    },
    playCirclePressed: {
      transform: [{ scale: 0.94 }],
      backgroundColor: '#C81E1E',
    },
    playIcon: {
      marginLeft: SPACING.xxs,
      marginBottom: 2,
    },
    playLabel: {
      color: colors.white,
      fontSize: FONT_SIZES.title,
      fontWeight: FONT_WEIGHTS.black,
      letterSpacing: LETTER_SPACING.play,
    },
    playLabelCompact: {
      fontSize: FONT_SIZES.h2,
    },
    bottomSection: {
      gap: SPACING.md,
      marginBottom: SPACING.xs,
    },
    bottomSectionCompact: {
      gap: 0,
      marginBottom: SPACING.xxs,
    },
    joinButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.base,
      backgroundColor: colors.surfaceTranslucent,
      borderRadius: RADII.xxl,
      padding: SPACING.lg,
      borderWidth: 1,
      borderColor: colors.border,
      ...SHADOWS.sm,
    },
    joinButtonCompact: {
      paddingVertical: SPACING.base - 1,
      paddingHorizontal: SPACING.lg,
    },
    joinButtonPressed: {
      backgroundColor: colors.surfaceAlt,
    },
    joinIconWrap: {
      width: 42,
      height: 42,
      borderRadius: RADII.lg,
      backgroundColor: colors.indigoSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    joinTextWrap: {
      flex: 1,
    },
    joinTitle: {
      fontSize: FONT_SIZES.body,
      fontWeight: FONT_WEIGHTS.extrabold,
      color: colors.ink,
    },
    joinSub: {
      fontSize: FONT_SIZES.sm,
      color: colors.inkMuted,
      marginTop: 1,
    },
    feedbackRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
    },
    feedbackChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.xs,
      borderRadius: RADII.pill,
      backgroundColor: colors.surfaceTranslucent,
      borderWidth: 1,
      borderColor: colors.border,
    },
    feedbackChipOn: {
      backgroundColor: colors.indigoSoft,
      borderColor: colors.indigoBorder,
    },
    feedbackChipText: {
      fontSize: FONT_SIZES.xs,
      fontWeight: FONT_WEIGHTS.bold,
      color: colors.inkMuted,
    },
    feedbackChipTextOn: {
      color: colors.indigo,
    },
    footerLinksRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: SPACING.sm,
    },
    footerLinksDot: {
      fontSize: FONT_SIZES.sm,
      color: colors.inkMuted,
      fontWeight: FONT_WEIGHTS.bold,
    },
    privacyLinkBtn: {
      alignItems: 'center',
      paddingVertical: 2,
    },
    rateLinkBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.xxs,
      paddingVertical: 2,
    },
    privacyLinkText: {
      fontSize: FONT_SIZES.sm,
      color: colors.indigo,
      fontWeight: FONT_WEIGHTS.bold,
      textDecorationLine: 'underline',
    },
  });
