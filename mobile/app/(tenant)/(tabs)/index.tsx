import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { radius } from '../../../src/theme/radius';
import { ThemeShadows } from '../../../src/theme/shadows';
import { SearchBar } from '../../../src/components/ui/SearchBar';
import { FilterChip } from '../../../src/components/ui/FilterChip';
import { SectionHeader } from '../../../src/components/ui/SectionHeader';
import { PropertyCard } from '../../../src/components/property/PropertyCard';
import { Icon } from '../../../src/components/ui/Icon';
import { SkeletonPropertyCard } from '../../../src/components/ui/LoadingSkeleton';
import { ErrorState } from '../../../src/components/ui/ErrorState';
import { EmptyState } from '../../../src/components/ui/EmptyState';
import { propertyService } from '../../../src/services/api/propertyService';
import { PublicPropertyDto, BackendPropertyType } from '../../../src/types/property.types';
import { useAuth } from '../../../src/context/AuthContext';
import { useNotifications } from '../../../src/context/NotificationContext';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';
import { DashboardUpgradeCard } from '../../../src/components/billing/DashboardUpgradeCard';

const CATEGORY_ITEMS: { label: string; value?: BackendPropertyType }[] = [
  { label: 'All' },
  { label: 'Apartments', value: 'APARTMENT' },
  { label: 'Houses', value: 'HOUSE' },
  { label: 'Duplexes', value: 'DUPLEX' },
  { label: 'Terraces', value: 'TERRACE' },
  { label: 'Studios', value: 'STUDIO' },
];

export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { user } = useAuth();
  const { unreadCount } = useNotifications();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<BackendPropertyType | undefined>(undefined);

  const [properties, setProperties] = useState<PublicPropertyDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadProperties = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setError(null);

    try {
      const response = await propertyService.listPublicProperties({
        limit: 20,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      if (response.success && response.data) {
        setProperties(response.data);
      } else {
        setError(response.error?.message || 'Failed to load property listings.');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network connection error';
      setError(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProperties();
  }, [loadProperties]);

  const handleSearchSubmit = () => {
    router.push({
      pathname: '/(tenant)/(tabs)/explore',
      params: { q: searchQuery },
    });
  };

  const featuredProperties = properties.filter((p) => p.featured);
  const displayFeatured = featuredProperties.length > 0 ? featuredProperties : properties.slice(0, 5);

  const filteredRecent = properties.filter((p) => {
    if (selectedCategory && p.propertyType !== selectedCategory) {
      return false;
    }
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.neighborhood.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const userInitial = user?.name ? user.name.charAt(0).toUpperCase() : 'U';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadProperties(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Top Header Bar */}
        <View style={styles.header}>
          <View>
            <View style={styles.locationPill}>
              <Icon name="map-pin" size={14} color={colors.primary} />
              <Text style={styles.locationText}>Nigeria</Text>
            </View>
            <Text style={styles.greetingTitle}>
              {user ? `Hello, ${user.name.split(' ')[0]}` : 'Find your sanctuary'}
            </Text>
          </View>

          <View style={styles.headerRight}>
            <TouchableOpacity
              style={styles.notificationButton}
              onPress={() => router.push('/notifications')}
              accessibilityRole="button"
              accessibilityLabel="Notifications"
            >
              <Icon name="bell" size={20} color={colors.textPrimary} />
              {unreadCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.avatarButton}
              onPress={() => router.push('/(tenant)/(tabs)/profile')}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
            >
              <Text style={styles.avatarInitial}>{userInitial}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Search Bar */}
        <View style={styles.searchSection}>
          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFilterPress={handleSearchSubmit}
            placeholder="Search Lekki, Ikoyi, Maitama..."
          />
        </View>

        {/* Category Pills Horizontal Scroll */}
        <View style={styles.categorySection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScroll}
          >
            {CATEGORY_ITEMS.map((category) => (
              <FilterChip
                key={category.label}
                label={category.label}
                selected={selectedCategory === category.value}
                onPress={() => setSelectedCategory(category.value)}
              />
            ))}
          </ScrollView>
        </View>

        {/* Subscription Upgrade CTA */}
        <DashboardUpgradeCard style={styles.upgradeBanner} />

        {/* 4 UI States */}
        {isLoading ? (
          <View style={styles.loadingContainer}>
            <SkeletonPropertyCard style={styles.skeletonSpacing} />
            <SkeletonPropertyCard />
          </View>
        ) : error ? (
          <View style={styles.errorContainer}>
            <ErrorState
              title="Unable to load properties"
              message={error}
              onRetry={() => loadProperties(false)}
            />
          </View>
        ) : properties.length === 0 ? (
          <View style={styles.emptyContainer}>
            <EmptyState
              title="No Available Properties"
              description="There are currently no published rental listings in the system."
              actionTitle="Refresh"
              onActionPress={() => loadProperties(false)}
            />
          </View>
        ) : (
          <>
            {/* Featured Properties Section */}
            {displayFeatured.length > 0 && (
              <View style={styles.section}>
                <SectionHeader
                  title="Featured Homes"
                  subtitle="Curated residences in prime locations"
                  actionText="See All"
                  onActionPress={() => router.push('/(tenant)/(tabs)/explore')}
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.featuredScroll}
                >
                  {displayFeatured.map((property) => (
                    <PropertyCard
                      key={property.id}
                      property={property}
                      variant="horizontal"
                      onPress={() => router.push(`/property/${property.id}`)}
                    />
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Recently Added Properties */}
            <View style={styles.section}>
              <SectionHeader
                title="Recently Listed"
                subtitle="Fresh homes on the market"
                actionText="Browse All"
                onActionPress={() => router.push('/(tenant)/(tabs)/explore')}
              />
              <View style={styles.verticalList}>
                {filteredRecent.slice(0, 6).map((property) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    variant="vertical"
                    onPress={() => router.push(`/property/${property.id}`)}
                  />
                ))}
              </View>
            </View>

            {/* Explore CTA Banner */}
            <TouchableOpacity
              style={styles.ctaBanner}
              activeOpacity={0.9}
              onPress={() => router.push('/(tenant)/(tabs)/explore')}
            >
              <View style={styles.ctaTextContainer}>
                <Text style={styles.ctaTitle}>Explore All Available Properties</Text>
                <Text style={styles.ctaSubtitle}>
                  Filter by price, neighborhood, and amenities.
                </Text>
              </View>
              <View style={styles.ctaArrowCircle}>
                <Icon name="chevron-right" size={20} color={colors.onPrimarySolid} />
              </View>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: spacing['4xl'],
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  locationText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  greetingTitle: {
    ...typography.h1,
    fontSize: 26,
    color: colors.textPrimary,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  notificationButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  notificationBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: colors.errorSolid,
    borderRadius: radius.pill,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  notificationBadgeText: {
    ...typography.caption,
    color: colors.onPrimarySolid,
    fontSize: 10,
    fontWeight: '700',
  },
  avatarButton: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.accentWarm,
    borderWidth: 1.5,
    borderColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    ...typography.label,
    color: colors.onAccentWarm,
    fontWeight: '700',
    fontSize: 16,
  },
  searchSection: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  categorySection: {
    marginBottom: spacing.lg,
  },
  categoryScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  upgradeBanner: {
    marginHorizontal: spacing.lg,
    marginBottom: spacing.xl,
  },
  loadingContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  skeletonSpacing: {
    marginBottom: spacing.lg,
  },
  errorContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  emptyContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  section: {
    marginBottom: spacing.xl,
  },
  featuredScroll: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xs,
  },
  verticalList: {
    paddingHorizontal: spacing.lg,
  },
  ctaBanner: {
    marginHorizontal: spacing.lg,
    backgroundColor: colors.primarySolid,
    borderRadius: radius.card,
    padding: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...shadows.card,
  },
  ctaTextContainer: {
    flex: 1,
    marginRight: spacing.md,
  },
  ctaTitle: {
    ...typography.h3,
    color: colors.onPrimarySolid,
    fontSize: 16,
    marginBottom: 4,
  },
  ctaSubtitle: {
    ...typography.caption,
    color: colors.onPrimarySolidMuted,
    fontSize: 12,
  },
  ctaArrowCircle: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
