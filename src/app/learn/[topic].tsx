/**
 * Topic Articles Screen — app/learn/[topic].tsx
 *
 * Displays all articles under a selected topic, indicating read status,
 * bookmark status, reading time, and descriptive previews.
 */

import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSQLiteContext } from 'expo-sqlite';
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  Bookmark,
  Sparkles,
} from 'lucide-react-native';

import { ScreenWrapper } from '@/components/ScreenWrapper';
import { useTopicDetail } from '@/db/hooks/useTopics';
import { Colors, Typography, Spacing, Radii, Shadows, Layout } from '@/constants/theme';
import { Article } from '@/db/schema';
import {
  getArticlesByTopicSlug,
  getReadArticleIds,
  getBookmarkedArticleIds,
} from '@/db/repositories/articlesRepository';
import { triggerKeyHaptic } from '@/utils/haptics';

export default function TopicDetailScreen() {
  const { topic: slug } = useLocalSearchParams<{ topic: string }>();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const db = useSQLiteContext();

  const { topic, loading: topicLoading } = useTopicDetail(slug || '');
  const [articles, setArticles] = useState<Article[]>([]);
  const [readIds, setReadIds] = useState<Set<number>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<number>>(new Set());
  const [loadingArticles, setLoadingArticles] = useState(true);

  const currentLang = i18n.language || 'en';

  // Refresh articles, read statuses, and bookmarks when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      let isMounted = true;
      if (!slug) return;

      async function load() {
        try {
          setLoadingArticles(true);
          const [data, reads, bookmarks] = await Promise.all([
            getArticlesByTopicSlug(db, slug, currentLang),
            getReadArticleIds(db),
            getBookmarkedArticleIds(db),
          ]);
          if (isMounted) {
            setArticles(data);
            setReadIds(reads);
            setBookmarkedIds(bookmarks);
          }
        } catch (err) {
          console.error('Failed to load topic articles:', err);
        } finally {
          if (isMounted) setLoadingArticles(false);
        }
      }

      load();

      return () => {
        isMounted = false;
      };
    }, [db, slug, currentLang])
  );

  const handleOpenArticle = (id: number) => {
    triggerKeyHaptic();
    router.push(`/learn/article/${id}` as any);
  };

  const getArticleSnippet = (body: string) => {
    if (!body) return '';
    const firstParagraph = body.split(/\n\n+/)[0] || '';
    const clean = firstParagraph.replace(/^[#>\[\]!].*$/gm, '').trim();
    return clean.length > 115 ? `${clean.slice(0, 112)}...` : clean;
  };

  const isLoading = topicLoading || loadingArticles;

  return (
    <ScreenWrapper scrollable contentContainerStyle={styles.scrollContent}>
      {/* Top Back Navigation */}
      <Pressable
        onPress={() => router.back()}
        style={styles.backButton}
        accessibilityRole="button"
        accessibilityLabel={t('learn.allLearning', '< All learning')}
        hitSlop={12}
      >
        <ArrowLeft size={20} color={Colors.primary} />
        <Text style={styles.backButtonText}>
          {t('learn.allLearning', '< All learning')}
        </Text>
      </Pressable>

      {/* Topic Header */}
      <View style={styles.headerSection}>
        <Text style={styles.topicTitle} accessibilityRole="header">
          {topic?.title || slug}
        </Text>
        {topic?.subtitle ? (
          <Text style={styles.topicSubtitle}>{topic.subtitle}</Text>
        ) : null}
      </View>

      {/* Special banner for Myths vs Facts to link to 3D interactive flip deck */}
      {slug === 'myths-vs-facts' && (
        <Pressable
          onPress={() => {
            triggerKeyHaptic();
            router.push('/learn/myths-vs-facts' as any);
          }}
          style={({ pressed }) => [
            styles.interactiveDeckBanner,
            pressed && { opacity: 0.9, transform: [{ scale: 0.99 }] },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('learn.exploreMythCards')}
        >
          <View style={styles.interactiveDeckIcon}>
            <Sparkles size={20} color={Colors.primary} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.interactiveDeckTitle}>
              {t('learn.interactiveDeck', 'Interactive Deck')}
            </Text>
            <Text style={styles.interactiveDeckSubtitle}>
              {t('learn.exploreMythCards')}
            </Text>
          </View>
          <ChevronRight size={18} color={Colors.primary} />
        </Pressable>
      )}

      {/* Articles Section Header */}
      <View style={styles.articlesHeaderRow}>
        <Text style={styles.sectionHeader}>{t('learn.articles', 'Articles')}</Text>
        {!isLoading && articles.length > 0 && (
          <Text style={styles.articlesCountText}>
            {articles.length} {articles.length === 1 ? 'guide' : 'guides'}
          </Text>
        )}
      </View>

      {isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      ) : articles.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            {t('learn.noArticlesYet', 'Articles coming soon.')}
          </Text>
        </View>
      ) : (
        <View style={styles.articlesList}>
          {articles.map((art) => {
            const isRead = readIds.has(art.id);
            const isBookmarked = bookmarkedIds.has(art.id);
            const snippet = getArticleSnippet(art.body);

            return (
              <Pressable
                key={art.id}
                onPress={() => handleOpenArticle(art.id)}
                style={({ pressed }) => [
                  styles.articleCard,
                  pressed && { opacity: 0.88, transform: [{ scale: 0.99 }] },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`${art.title}. ${art.read_minutes} minute read.${
                  isRead ? ' Read.' : ''
                }${isBookmarked ? ' Saved.' : ''}`}
              >
                <View style={styles.articleCardContent}>
                  <Text style={styles.articleItemTitle}>{art.title}</Text>
                  {snippet ? (
                    <Text style={styles.articleSnippet} numberOfLines={2}>
                      {snippet}
                    </Text>
                  ) : null}

                  <View style={styles.articleMetaRow}>
                    <View style={styles.readTimeTag}>
                      <Clock size={12} color={Colors.textSecondary} />
                      <Text style={styles.readTimeTagText}>
                        {t('learn.readMinutes', { minutes: art.read_minutes })}
                      </Text>
                    </View>

                    {isRead && (
                      <View style={styles.readTickBadge}>
                        <CheckCircle2 size={12} color={Colors.success} />
                        <Text style={styles.readTickText}>
                          {t('learn.readTick', 'Read')}
                        </Text>
                      </View>
                    )}

                    {isBookmarked && (
                      <View style={styles.bookmarkBadge}>
                        <Bookmark size={11} color={Colors.primary} fill={Colors.primary} />
                        <Text style={styles.bookmarkBadgeText}>
                          {t('learn.bookmarked', 'Saved')}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
                <ChevronRight size={18} color={Colors.textMuted} />
              </Pressable>
            );
          })}
        </View>
      )}
    </ScreenWrapper>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// Styles
// ────────────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: Layout.tabBarHeight + 36,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    marginBottom: Spacing.md,
    alignSelf: 'flex-start',
    minHeight: Layout.minTouchTarget,
  },
  backButtonText: {
    fontSize: 14,
    fontFamily: Typography.family.medium,
    color: Colors.primary,
  },
  headerSection: {
    marginBottom: Spacing.lg,
  },
  topicTitle: {
    fontSize: 24,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
    marginBottom: 4,
  },
  topicSubtitle: {
    fontSize: 14,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  interactiveDeckBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primaryLight,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.xl,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
    ...Shadows.soft,
  },
  interactiveDeckIcon: {
    width: 38,
    height: 38,
    borderRadius: Radii.full,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  interactiveDeckTitle: {
    fontSize: 14,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.primary,
    marginBottom: 2,
  },
  interactiveDeckSubtitle: {
    fontSize: 12,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
  },
  articlesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  sectionHeader: {
    fontSize: 16,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
  },
  articlesCountText: {
    fontSize: 12,
    fontFamily: Typography.family.medium,
    color: Colors.textSecondary,
  },
  loadingContainer: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyCard: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.xl,
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
    fontFamily: Typography.family.medium,
    color: Colors.textSecondary,
  },
  articlesList: {
    gap: Spacing.sm,
  },
  articleCard: {
    backgroundColor: Colors.surface,
    borderRadius: Radii.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Shadows.soft,
  },
  articleCardContent: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  articleItemTitle: {
    fontSize: 15,
    fontFamily: Typography.family.bold,
    fontWeight: '700',
    color: Colors.text,
    lineHeight: 21,
    marginBottom: 4,
  },
  articleSnippet: {
    fontSize: 12,
    fontFamily: Typography.family.regular,
    color: Colors.textSecondary,
    lineHeight: 17,
    marginBottom: 8,
  },
  articleMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    flexWrap: 'wrap',
  },
  readTimeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surfaceTint,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.full,
  },
  readTimeTagText: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    color: Colors.textSecondary,
  },
  readTickBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.successLight,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radii.full,
  },
  readTickText: {
    fontSize: 10,
    fontFamily: Typography.family.semiBold,
    color: Colors.success,
  },
  bookmarkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radii.full,
  },
  bookmarkBadgeText: {
    fontSize: 10,
    fontFamily: Typography.family.semiBold,
    color: Colors.primary,
  },
});
