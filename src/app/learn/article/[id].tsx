/**
 * Article Reader Screen — app/learn/article/[id].tsx
 *
 * Premium Editorial Reading Interface:
 *  - Sticky reading progress indicator
 *  - Top bar with Back button and Bookmark toggle
 *  - Reading time badge and completed read status
 *  - Editorial lead paragraph with larger typography
 *  - Headings and subheadings
 *  - Highlight callout cards: "Did you know?", "Remember", "Practical Tips", "When to consult a doctor", "Key Takeaways"
 *  - Previous / Next article navigation
 *  - Verified medical source citation badge
 *  - Automatic recording into `article_reads` table
 */

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSQLiteContext } from 'expo-sqlite';
import {
  ArrowLeft,
  Clock,
  CheckCircle2,
  ShieldCheck,
  Bookmark,
  Lightbulb,
  Heart,
  AlertCircle,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react-native';

import { ScreenWrapper } from '@/components/ScreenWrapper';
import { Colors, Typography, Spacing, Radii, Shadows, Layout } from '@/constants/theme';
import { Article } from '@/db/schema';
import {
  getArticleById,
  markArticleAsRead,
  isArticleRead,
  isArticleBookmarked,
  toggleArticleBookmark,
  getAdjacentArticles,
} from '@/db/repositories/articlesRepository';
import { triggerKeyHaptic, triggerSuccessHaptic } from '@/utils/haptics';

export default function ArticleReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const db = useSQLiteContext();

  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);
  const [hasBeenRead, setHasBeenRead] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [adjacent, setAdjacent] = useState<{ prev: Article | null; next: Article | null }>({
    prev: null,
    next: null,
  });
  const [readingProgress, setReadingProgress] = useState(0);

  const articleId = id ? parseInt(id, 10) : 0;
  const currentLang = i18n.language || 'en';

  useEffect(() => {
    let isMounted = true;
    if (!articleId) return;

    async function load() {
      try {
        setLoading(true);
        const data = await getArticleById(db, articleId, currentLang);
        if (isMounted && data) {
          setArticle(data);
          const [wasRead, wasBookmarked, adj] = await Promise.all([
            isArticleRead(db, articleId),
            isArticleBookmarked(db, articleId),
            getAdjacentArticles(db, articleId, data.topic_id, currentLang),
          ]);

          if (isMounted) {
            setHasBeenRead(wasRead);
            setIsBookmarked(wasBookmarked);
            setAdjacent(adj);
          }

          // Automatically record as read
          await markArticleAsRead(db, articleId);
          if (isMounted) setHasBeenRead(true);
        }
      } catch (err) {
        console.error('Failed to load article:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    load();

    return () => {
      isMounted = false;
    };
  }, [db, articleId, currentLang]);

  const handleToggleBookmark = useCallback(async () => {
    if (!article) return;
    triggerSuccessHaptic();
    try {
      const nextState = await toggleArticleBookmark(db, article.id);
      setIsBookmarked(nextState);
    } catch (err) {
      console.error('Failed to toggle bookmark:', err);
    }
  }, [db, article]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const scrollableDistance = contentSize.height - layoutMeasurement.height;
    if (scrollableDistance > 0) {
      const current = Math.min(1, Math.max(0, contentOffset.y / scrollableDistance));
      setReadingProgress(current);
    }
  };

  const handleOpenAdjacent = (adjacentId: number) => {
    triggerKeyHaptic();
    router.replace(`/learn/article/${adjacentId}` as any);
  };

  const articleBody = article?.body;
  // Structured Blocks Parser
  const blocks = useMemo(() => {
    if (!articleBody) return [];
    return articleBody.split(/\n\n+/).filter(Boolean);
  }, [articleBody]);

  if (loading) {
    return (
      <ScreenWrapper>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      </ScreenWrapper>
    );
  }

  if (!article) {
    return (
      <ScreenWrapper>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <ArrowLeft size={20} color={Colors.primary} />
          <Text style={styles.backButtonText}>{t('common.back', 'Back')}</Text>
        </Pressable>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>{t('learn.searchEmptyTitle', 'Nothing found.')}</Text>
        </View>
      </ScreenWrapper>
    );
  }

  return (
    <View style={styles.screenRoot}>
      {/* ── Top Reading Progress Bar ──────────────────────────────── */}
      <View style={styles.progressBarTrack}>
        <View
          style={[
            styles.progressBarFill,
            { width: `${Math.round(readingProgress * 100)}%` },
          ]}
        />
      </View>

      <ScreenWrapper
        scrollable
        onScroll={handleScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ── Top Navigation Bar: Back & Bookmark Toggle ───────────── */}
        <View style={styles.navBar}>
          <Pressable
            onPress={() => router.back()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel={t('common.back', 'Back')}
            hitSlop={12}
          >
            <ArrowLeft size={20} color={Colors.primary} />
            <Text style={styles.backButtonText}>{t('common.back', 'Back')}</Text>
          </Pressable>

          <Pressable
            onPress={handleToggleBookmark}
            style={({ pressed }) => [
              styles.bookmarkButton,
              isBookmarked && styles.bookmarkButtonActive,
              pressed && { opacity: 0.8 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={
              isBookmarked ? t('learn.removeBookmark') : t('learn.bookmark')
            }
            hitSlop={10}
          >
            <Bookmark
              size={18}
              color={isBookmarked ? Colors.primary : Colors.textSecondary}
              fill={isBookmarked ? Colors.primary : 'transparent'}
            />
            <Text
              style={[
                styles.bookmarkButtonText,
                isBookmarked && styles.bookmarkButtonTextActive,
              ]}
            >
              {isBookmarked ? t('learn.bookmarked') : t('learn.bookmark')}
            </Text>
          </Pressable>
        </View>

        {/* ── Meta Badges Row ─────────────────────────────────────── */}
        <View style={styles.metaRow}>
          <View style={styles.readTimeBadge}>
            <Clock size={13} color={Colors.textSecondary} />
            <Text style={styles.readTimeText}>
              {t('learn.readMinutes', { minutes: article.read_minutes })}
            </Text>
          </View>
          {hasBeenRead && (
            <View style={styles.readStatusBadge}>
              <CheckCircle2 size={13} color={Colors.success} />
              <Text style={styles.readStatusText}>{t('learn.readTick')}</Text>
            </View>
          )}
        </View>

        {/* ── Article Title ────────────────────────────────────────── */}
        <Text style={styles.articleTitle} accessibilityRole="header">
          {article.title}
        </Text>

        {/* ── Structured Editorial Body Content ───────────────────── */}
        <View style={styles.bodyContainer}>
          {blocks.map((block, index) => {
            const trimmed = block.trim();

            // 1. Heading ##
            if (trimmed.startsWith('## ')) {
              const headingText = trimmed.replace(/^##\s*/, '');
              return (
                <Text key={index} style={styles.headingText} accessibilityRole="header">
                  {headingText}
                </Text>
              );
            }

            // 2. Subheading ###
            if (trimmed.startsWith('### ')) {
              const subheadText = trimmed.replace(/^###\s*/, '');
              return (
                <Text key={index} style={styles.subheadingText}>
                  {subheadText}
                </Text>
              );
            }

            // 3. Callout: Did you know?
            if (trimmed.startsWith('> [!DID_YOU_KNOW]')) {
              const text = trimmed.replace(/^>\s*\[!DID_YOU_KNOW\]\s*\n?/i, '').replace(/^>\s?/gm, '');
              return (
                <View key={index} style={styles.calloutDidYouKnow}>
                  <View style={styles.calloutHeaderRow}>
                    <Lightbulb size={18} color="#D97706" />
                    <Text style={styles.calloutTitleDidYouKnow}>
                      {t('learn.didYouKnow', 'Did you know?')}
                    </Text>
                  </View>
                  <Text style={styles.calloutText}>{text}</Text>
                </View>
              );
            }

            // 4. Callout: Remember
            if (trimmed.startsWith('> [!REMEMBER]')) {
              const text = trimmed.replace(/^>\s*\[!REMEMBER\]\s*\n?/i, '').replace(/^>\s?/gm, '');
              return (
                <View key={index} style={styles.calloutRemember}>
                  <View style={styles.calloutHeaderRow}>
                    <Heart size={18} color={Colors.primary} />
                    <Text style={styles.calloutTitleRemember}>
                      {t('learn.remember', 'Remember')}
                    </Text>
                  </View>
                  <Text style={styles.calloutText}>{text}</Text>
                </View>
              );
            }

            // 5. Callout: Practical Tips
            if (trimmed.startsWith('> [!TIPS]')) {
              const lines = trimmed
                .replace(/^>\s*\[!TIPS\]\s*\n?/i, '')
                .replace(/^>\s?/gm, '')
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);

              return (
                <View key={index} style={styles.calloutTips}>
                  <View style={styles.calloutHeaderRow}>
                    <CheckCircle2 size={18} color="#059669" />
                    <Text style={styles.calloutTitleTips}>
                      {t('learn.practicalTips', 'Practical Tips')}
                    </Text>
                  </View>
                  {lines.map((line, li) => {
                    const cleanLine = line.replace(/^-\s*/, '');
                    return (
                      <View key={li} style={styles.bulletRow}>
                        <View style={styles.bulletDot} />
                        <Text style={styles.bulletText}>{cleanLine}</Text>
                      </View>
                    );
                  })}
                </View>
              );
            }

            // 6. Callout: Warning / When to consult doctor
            if (trimmed.startsWith('> [!WARNING]')) {
              const text = trimmed.replace(/^>\s*\[!WARNING\]\s*\n?/i, '').replace(/^>\s?/gm, '');
              return (
                <View key={index} style={styles.calloutWarning}>
                  <View style={styles.calloutHeaderRow}>
                    <AlertCircle size={18} color="#DC2626" />
                    <Text style={styles.calloutTitleWarning}>
                      {t('learn.whenToSeeDoctor', 'When to consult a healthcare professional')}
                    </Text>
                  </View>
                  <Text style={styles.calloutText}>{text}</Text>
                </View>
              );
            }

            // 7. Callout: Key Takeaways
            if (trimmed.startsWith('> [!TAKEAWAY]')) {
              const text = trimmed.replace(/^>\s*\[!TAKEAWAY\]\s*\n?/i, '').replace(/^>\s?/gm, '');
              return (
                <View key={index} style={styles.calloutTakeaway}>
                  <View style={styles.calloutHeaderRow}>
                    <Sparkles size={18} color={Colors.primary} />
                    <Text style={styles.calloutTitleTakeaway}>
                      {t('learn.keyTakeaways', 'Key Takeaways')}
                    </Text>
                  </View>
                  <Text style={styles.calloutText}>{text}</Text>
                </View>
              );
            }

            // 8. Lead Paragraph (First paragraph)
            if (index === 0) {
              return (
                <Text key={index} style={styles.leadParagraph}>
                  {trimmed}
                </Text>
              );
            }

            // 9. Standard Paragraph
            return (
              <Text key={index} style={styles.paragraphText}>
                {trimmed}
              </Text>
            );
          })}
        </View>

        {/* ── Verified Medical Source Citation Box ──────────────────── */}
        <View style={styles.citationCard}>
          <View style={styles.citationHeader}>
            <ShieldCheck size={18} color={Colors.primary} />
            <Text style={styles.citationBadge}>
              {t('learn.verifiedMedicalInfo', 'Evidence-based health education')}
            </Text>
          </View>
          <Text style={styles.citationText}>
            {t('learn.source', { source: article.source })}
          </Text>
        </View>

        {/* ── Previous / Next Article Navigation ────────────────────── */}
        {(adjacent.prev || adjacent.next) && (
          <View style={styles.navigationSection}>
            <View style={styles.navRow}>
              {adjacent.prev ? (
                <Pressable
                  onPress={() => handleOpenAdjacent(adjacent.prev!.id)}
                  style={({ pressed }) => [
                    styles.adjacentCard,
                    pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('learn.prevArticle')}: ${adjacent.prev.title}`}
                >
                  <View style={styles.navDirectionRow}>
                    <ChevronLeft size={16} color={Colors.primary} />
                    <Text style={styles.navDirectionLabel}>{t('learn.prevArticle')}</Text>
                  </View>
                  <Text style={styles.adjacentTitle} numberOfLines={2}>
                    {adjacent.prev.title}
                  </Text>
                </Pressable>
              ) : (
                <View style={{ flex: 1 }} />
              )}

              {adjacent.next ? (
                <Pressable
                  onPress={() => handleOpenAdjacent(adjacent.next!.id)}
                  style={({ pressed }) => [
                    styles.adjacentCard,
                    styles.adjacentCardNext,
                    pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('learn.nextArticle')}: ${adjacent.next.title}`}
                >
                  <View style={[styles.navDirectionRow, { justifyContent: 'flex-end' }]}>
                    <Text style={styles.navDirectionLabel}>{t('learn.nextArticle')}</Text>
                    <ChevronRight size={16} color={Colors.primary} />
                  </View>
                  <Text style={[styles.adjacentTitle, { textAlign: 'right' }]} numberOfLines={2}>
                    {adjacent.next.title}
                  </Text>
                </Pressable>
              ) : (
                <View style={{ flex: 1 }} />
              )}
            </View>
          </View>
        )}
      </ScreenWrapper>
    </View>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Styles
// ────────────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  progressBarTrack: {
    height: 3,
    backgroundColor: Colors.borderLight,
    width: '100%',
    zIndex: 99,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.primary,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: Layout.tabBarHeight + 40,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    minHeight: Layout.minTouchTarget,
  },
  backButtonText: {
    fontSize: 14,
    fontFamily: Typography.family.medium,
    color: Colors.primary,
  },
  bookmarkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radii.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bookmarkButtonActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },
  bookmarkButtonText: {
    fontSize: 12,
    fontFamily: Typography.family.medium,
    color: Colors.textSecondary,
  },
  bookmarkButtonTextActive: {
    color: Colors.primary,
    fontFamily: Typography.family.semiBold,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  readTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.surfaceTint,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.full,
  },
  readTimeText: {
    fontSize: 12,
    fontFamily: Typography.family.medium,
    color: Colors.textSecondary,
  },
  readStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.successLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radii.full,
  },
  readStatusText: {
    fontSize: 11,
    fontFamily: Typography.family.semiBold,
    color: Colors.success,
  },
  articleTitle: {
    fontSize: 24,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
    lineHeight: 32,
    marginBottom: Spacing.lg,
  },
  bodyContainer: {
    marginBottom: Spacing.lg,
  },
  leadParagraph: {
    fontSize: 17,
    fontFamily: Typography.family.medium,
    color: Colors.text,
    lineHeight: 28,
    marginBottom: Spacing.lg,
  },
  paragraphText: {
    fontSize: 15,
    fontFamily: Typography.family.regular,
    color: Colors.text,
    lineHeight: 25,
    marginBottom: Spacing.md,
  },
  headingText: {
    fontSize: 19,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
    lineHeight: 26,
  },
  subheadingText: {
    fontSize: 16,
    fontFamily: Typography.family.semiBold,
    fontWeight: '600',
    color: Colors.text,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
    lineHeight: 22,
  },

  // ── Callouts
  calloutHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  calloutText: {
    fontSize: 14,
    fontFamily: Typography.family.regular,
    color: Colors.text,
    lineHeight: 22,
  },

  // Did You Know
  calloutDidYouKnow: {
    backgroundColor: '#FFFBEB',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: Spacing.md,
    marginVertical: Spacing.md,
    ...Shadows.soft,
  },
  calloutTitleDidYouKnow: {
    fontSize: 14,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: '#B45309',
  },

  // Remember
  calloutRemember: {
    backgroundColor: Colors.primaryLight,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginVertical: Spacing.md,
    ...Shadows.soft,
  },
  calloutTitleRemember: {
    fontSize: 14,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.primary,
  },

  // Practical Tips
  calloutTips: {
    backgroundColor: '#F0FDF4',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    padding: Spacing.md,
    marginVertical: Spacing.md,
    ...Shadows.soft,
  },
  calloutTitleTips: {
    fontSize: 14,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: '#047857',
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 6,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#047857',
    marginTop: 8,
  },
  bulletText: {
    flex: 1,
    fontSize: 14,
    fontFamily: Typography.family.regular,
    color: Colors.text,
    lineHeight: 22,
  },

  // Warning
  calloutWarning: {
    backgroundColor: '#FEF2F2',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: Spacing.md,
    marginVertical: Spacing.md,
    ...Shadows.soft,
  },
  calloutTitleWarning: {
    fontSize: 14,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: '#B91C1C',
  },

  // Key Takeaways
  calloutTakeaway: {
    backgroundColor: '#FAF5FF',
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: '#E9D5FF',
    padding: Spacing.md,
    marginVertical: Spacing.md,
    ...Shadows.soft,
  },
  calloutTitleTakeaway: {
    fontSize: 14,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: '#7E22CE',
  },

  // Citation
  citationCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
    ...Shadows.soft,
  },
  citationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  citationBadge: {
    fontSize: 12,
    fontFamily: Typography.family.semiBold,
    color: Colors.primary,
  },
  citationText: {
    fontSize: 13,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    lineHeight: 18,
  },

  // Previous / Next Navigation
  navigationSection: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  navRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  adjacentCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    ...Shadows.soft,
  },
  adjacentCardNext: {
    alignItems: 'flex-end',
  },
  navDirectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  navDirectionLabel: {
    fontSize: 11,
    fontFamily: Typography.family.semiBold,
    color: Colors.primary,
  },
  adjacentTitle: {
    fontSize: 13,
    fontFamily: Typography.family.medium,
    color: Colors.text,
    lineHeight: 18,
  },

  emptyContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 16,
    fontFamily: Typography.family.medium,
    color: Colors.textSecondary,
  },
});
