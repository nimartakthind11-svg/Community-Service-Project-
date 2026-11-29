/**
 * About Sakhi Screen
 *
 * Route: app/settings/about
 *
 * A full-screen dedicated about page featuring:
 *  - Sakhi logo and short introduction
 *  - Mission and purpose
 *  - Meet the Creators section with vertically stacked profile cards
 *    (full untruncated names, initials badge, Co-creator designation)
 *  - App version and "Made with care" footer
 *  - Back navigation to Settings
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, Heart, Sparkles } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { Colors, Typography, Radii, Shadows, Layout } from '@/constants/theme';
import { triggerKeyHaptic } from '@/utils/haptics';

const CREATORS = [
  { initials: 'NT', nameKey: 'about.creator1Name', nameDefault: 'Nimarta Kaur Thind' },
  { initials: 'KS', nameKey: 'about.creator2Name', nameDefault: 'Kirti Saini' },
] as const;

export default function AboutScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const handleBack = () => {
    triggerKeyHaptic();
    router.back();
  };

  return (
    <View
      style={[
        styles.root,
        { paddingTop: Math.max(insets.top, 16) },
      ]}
    >
      <StatusBar style="dark" />

      {/* ── Back Navigation Bar ─────────────────────────────── */}
      <View style={styles.navBar}>
        <Pressable
          onPress={handleBack}
          style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.65 }]}
          accessibilityRole="button"
          accessibilityLabel={t('about.back', 'Settings')}
          hitSlop={12}
        >
          <ChevronLeft size={20} color={Colors.primary} strokeWidth={2.4} />
          <Text style={styles.backText}>{t('about.back', 'Settings')}</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 20) + 48 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Logo & App Name ──────────────────────────────── */}
        <View style={styles.heroSection}>
          <View style={styles.logoBadge} accessibilityElementsHidden>
            <Text style={styles.logoLetter}>s</Text>
          </View>
          <Text style={styles.appName}>{t('brand.name', 'Sakhi')}</Text>
          <Text style={styles.appTagline}>
            {t('about.tagline', 'Your private companion for menstrual health.')}
          </Text>
        </View>

        {/* ── Divider ──────────────────────────────────────── */}
        <View style={styles.divider} />

        {/* ── Mission Section ──────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionLabelRow}>
            <Sparkles size={13} color={Colors.primary} strokeWidth={2} />
            <Text style={styles.sectionLabel}>
              {t('about.missionLabel', 'Our mission')}
            </Text>
          </View>
          <Text style={styles.missionText}>
            {t(
              'about.missionText',
              'Sakhi was built with one heartfelt goal: to make trustworthy, medically grounded menstrual health education private, dignified, and freely accessible to every young girl and woman — without accounts, ads, or internet required.'
            )}
          </Text>
        </View>

        {/* ── Divider ──────────────────────────────────────── */}
        <View style={styles.divider} />

        {/* ── Meet the Creators ────────────────────────────── */}
        <View style={styles.section}>
          <View style={styles.sectionLabelRow}>
            <Heart size={13} color={Colors.primary} fill={Colors.primary} strokeWidth={0} />
            <Text style={styles.sectionLabel}>
              {t('about.creatorsLabel', 'Meet the creators')}
            </Text>
          </View>

          <Text style={styles.creatorsIntro}>
            {t(
              'about.creatorsIntro',
              'Sakhi was designed and built by two creators who believe every girl deserves access to clear, honest health information in a safe, private space.'
            )}
          </Text>

          {/* Vertically stacked profile cards */}
          <View style={styles.creatorCardsStack}>
            {CREATORS.map(({ initials, nameKey, nameDefault }) => (
              <View key={initials} style={styles.creatorCard}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarInitials}>{initials}</Text>
                </View>
                <View style={styles.creatorTextBlock}>
                  <Text style={styles.creatorName}>
                    {t(nameKey, nameDefault)}
                  </Text>
                  <Text style={styles.creatorDesignation}>
                    {t('about.creatorDesignation', 'Co-creator')}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* ── Divider ──────────────────────────────────────── */}
        <View style={styles.divider} />

        {/* ── Footer ───────────────────────────────────────── */}
        <View style={styles.footer}>
          <Text style={styles.footerVersion}>
            {t('about.version', 'Sakhi v1.0.0')}
          </Text>
          <Text style={styles.footerDisclaimer}>
            {t('about.disclaimer', 'An awareness and education tool, not medical advice.')}
          </Text>
          <View style={styles.madeWithRow}>
            <Text style={styles.madeWithText}>
              {t('about.madeWith', 'Made with')}
            </Text>
            <Heart size={12} color={Colors.primary} fill={Colors.primary} strokeWidth={0} />
            <Text style={styles.madeWithText}>
              {t('about.madeWithSuffix', 'care')}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  navBar: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    maxWidth: Layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: Layout.minTouchTarget,
    paddingRight: 12,
  },
  backText: {
    fontSize: 15,
    fontFamily: Typography.family.medium,
    color: Colors.primary,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
    maxWidth: Layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },

  /* Hero */
  heroSection: {
    alignItems: 'center',
    paddingVertical: 28,
  },
  logoBadge: {
    width: 64,
    height: 64,
    borderRadius: Radii.lg,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    ...Shadows.card,
  },
  logoLetter: {
    color: Colors.textInverse,
    fontSize: 36,
    fontWeight: '700',
    fontFamily: Typography.family.bold,
    lineHeight: 40,
    marginTop: -2,
  },
  appName: {
    fontSize: 28,
    fontFamily: Typography.family.extraBold,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  appTagline: {
    fontSize: 14,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },

  /* Divider */
  divider: {
    height: 1,
    backgroundColor: Colors.borderLight,
    marginVertical: 20,
  },

  /* Section */
  section: {
    gap: 12,
  },
  sectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionLabel: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.primary,
    letterSpacing: 1.0,
    textTransform: 'uppercase',
  },
  missionText: {
    fontSize: 15,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    lineHeight: 23,
  },

  /* Creators */
  creatorsIntro: {
    fontSize: 14,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    lineHeight: 21,
  },
  creatorCardsStack: {
    gap: 12,
    marginTop: 4,
  },
  creatorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderRadius: Radii.xl,
    paddingVertical: 16,
    paddingHorizontal: 18,
    gap: 16,
    ...Shadows.soft,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.chipBackground,
    borderWidth: 1.5,
    borderColor: Colors.chipBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarInitials: {
    fontSize: 17,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.primary,
    letterSpacing: 0.5,
  },
  creatorTextBlock: {
    flex: 1,
    justifyContent: 'center',
  },
  creatorName: {
    fontSize: 16,
    fontFamily: Typography.family.semiBold,
    fontWeight: '600',
    color: Colors.text,
    marginBottom: 3,
  },
  creatorDesignation: {
    fontSize: 13,
    fontFamily: Typography.family.regular,
    color: Colors.textMuted,
  },

  /* Footer */
  footer: {
    alignItems: 'center',
    paddingTop: 8,
    gap: 6,
  },
  footerVersion: {
    fontSize: 12,
    fontFamily: Typography.family.semiBold,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  footerDisclaimer: {
    fontSize: 11.5,
    fontFamily: Typography.family.regular,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 16,
  },
  madeWithRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  madeWithText: {
    fontSize: 11.5,
    fontFamily: Typography.family.regular,
    color: Colors.textMuted,
  },
});
