import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { radius } from '../../../src/theme/radius';
import { ThemeShadows } from '../../../src/theme/shadows';
import { Button } from '../../../src/components/ui/Button';
import { Icon } from '../../../src/components/ui/Icon';
import { StatusBadge, StatusVariant } from '../../../src/components/ui/StatusBadge';
import { SkeletonText } from '../../../src/components/ui/LoadingSkeleton';
import { useAuth } from '../../../src/context/AuthContext';
import { useHostProperties } from '../../../src/context/HostPropertiesContext';
import { useNotifications } from '../../../src/context/NotificationContext';
import { BackendPropertyStatus } from '../../../src/types/property.types';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';
import { DashboardUpgradeCard } from '../../../src/components/billing/DashboardUpgradeCard';

function getStatusVariant(status: BackendPropertyStatus): StatusVariant {
  switch (status) {
    case 'PUBLISHED':
      return 'published';
    case 'PENDING_REVIEW':
      return 'in_review';
    case 'DRAFT':
      return 'draft';
    case 'RENTED':
      return 'rented';
    case 'UNAVAILABLE':
      return 'unavailable';
    case 'REJECTED':
      return 'rejected';
    case 'ARCHIVED':
      return 'archived';
    default:
      return 'draft';
  }
}

export default function LandlordDashboardScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { user, logout } = useAuth();
  const { properties, metrics, isLoading, refresh } = useHostProperties();
  const { unreadCount } = useNotifications();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refresh();
    setIsRefreshing(false);
  }, [refresh]);

  const recentListings = properties.slice(0, 4);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
        {/* Welcome Header */}
        <View style={styles.header}>
          <View style={styles.headerTextGroup}>
            <Text style={styles.welcomeSubtitle}>Host Portal</Text>
            <Text style={styles.welcomeTitle}>
              {user?.name ? `Hello, ${user.name}` : 'Welcome, Host'}
            </Text>
          </View>
          <View style={styles.headerRightGroup}>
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
            <View style={styles.roleBadge}>
              <Text style={styles.roleBadgeText}>{user?.role || 'HOST'}</Text>
            </View>
          </View>
        </View>

        {/* Primary CTA: Create Listing */}
        <TouchableOpacity
          style={styles.createCard}
          onPress={() => router.push('/(landlord)/property/create')}
          activeOpacity={0.88}
        >
          <View style={styles.createCardContent}>
            <View style={styles.createIconWrapper}>
              <Icon name="plus" size={24} color={colors.onPrimarySolid} />
            </View>
            <View style={styles.createTextGroup}>
              <Text style={styles.createTitle}>List a New Property</Text>
              <Text style={styles.createSubtitle}>
                Add property details, amenities & photos for review
              </Text>
            </View>
          </View>
          <Icon name="chevron-right" size={20} color={colors.onPrimarySolid} />
        </TouchableOpacity>

        {/* Subscription Upgrade CTA */}
        <DashboardUpgradeCard style={styles.upgradeCard} />

        {/* Portfolio Metrics Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Portfolio Overview</Text>

          {isLoading && properties.length === 0 ? (
            <View style={styles.metricsSkeletonGrid}>
              <SkeletonText width="48%" height={80} style={{ borderRadius: radius.md }} />
              <SkeletonText width="48%" height={80} style={{ borderRadius: radius.md }} />
              <SkeletonText width="48%" height={80} style={{ borderRadius: radius.md }} />
              <SkeletonText width="48%" height={80} style={{ borderRadius: radius.md }} />
            </View>
          ) : (
            <View style={styles.metricsGrid}>
              <TouchableOpacity
                style={styles.metricCard}
                onPress={() => router.push('/(landlord)/(tabs)/listings')}
                activeOpacity={0.7}
              >
                <Text style={styles.metricNumber}>{metrics.total}</Text>
                <Text style={styles.metricLabel}>Total Properties</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.metricCard}
                onPress={() => router.push('/(landlord)/(tabs)/listings')}
                activeOpacity={0.7}
              >
                <Text style={[styles.metricNumber, { color: colors.success }]}>
                  {metrics.published}
                </Text>
                <Text style={styles.metricLabel}>Published</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.metricCard}
                onPress={() => router.push('/(landlord)/(tabs)/listings')}
                activeOpacity={0.7}
              >
                <Text style={[styles.metricNumber, { color: colors.warning }]}>
                  {metrics.pendingReview}
                </Text>
                <Text style={styles.metricLabel}>In Review</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.metricCard}
                onPress={() => router.push('/(landlord)/(tabs)/listings')}
                activeOpacity={0.7}
              >
                <Text style={[styles.metricNumber, { color: colors.textMuted }]}>
                  {metrics.draft}
                </Text>
                <Text style={styles.metricLabel}>Drafts</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.metricCard}
                onPress={() => router.push('/(landlord)/(tabs)/listings')}
                activeOpacity={0.7}
              >
                <Text style={[styles.metricNumber, { color: colors.textMuted }]}>
                  {metrics.rented}
                </Text>
                <Text style={styles.metricLabel}>Rented</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.metricCard}
                onPress={() => router.push('/(landlord)/(tabs)/listings')}
                activeOpacity={0.7}
              >
                <Text style={[styles.metricNumber, { color: colors.warning }]}>
                  {metrics.unavailable}
                </Text>
                <Text style={styles.metricLabel}>Unavailable</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Quick Actions Navigation */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Quick Management</Text>
          <View style={styles.quickActionsRow}>
            <TouchableOpacity
              style={styles.quickActionTile}
              onPress={() => router.push('/(landlord)/(tabs)/listings')}
              activeOpacity={0.8}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: colors.primarySurface }]}>
                <Icon name="home" size={20} color={colors.primary} />
              </View>
              <Text style={styles.quickActionTitle}>My Listings</Text>
              <Text style={styles.quickActionSubtitle}>{properties.length} listings</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickActionTile}
              onPress={() => router.push('/(landlord)/(tabs)/requests')}
              activeOpacity={0.8}
            >
              <View style={[styles.quickActionIcon, { backgroundColor: colors.warningSurface }]}>
                <Icon name="calendar" size={20} color={colors.warning} />
              </View>
              <Text style={styles.quickActionTitle}>Viewing Tours</Text>
              <Text style={styles.quickActionSubtitle}>Inbound requests</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent Listings Preview */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Recent Listings</Text>
            {properties.length > 0 && (
              <TouchableOpacity
                onPress={() => router.push('/(landlord)/(tabs)/listings')}
                activeOpacity={0.7}
              >
                <Text style={styles.seeAllText}>View All</Text>
              </TouchableOpacity>
            )}
          </View>

          {recentListings.length === 0 ? (
            <View style={styles.emptyCard}>
              <Icon name="home" size={36} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No listings yet</Text>
              <Text style={styles.emptySubtitle}>
                Create your first listing to start reaching prospective tenants across Nigeria.
              </Text>
              <Button
                title="Create First Listing"
                onPress={() => router.push('/(landlord)/property/create')}
                variant="primary"
                size="sm"
                style={styles.emptyButton}
              />
            </View>
          ) : (
            <View style={styles.listingsList}>
              {recentListings.map((prop) => {
                const coverImage = prop.images?.find((img) => img.isCover)?.imageUrl || prop.images?.[0]?.imageUrl;
                return (
                  <TouchableOpacity
                    key={prop.id}
                    style={styles.listingCard}
                    onPress={() =>
                      router.push({
                        pathname: '/(landlord)/property/[id]/photos',
                        params: { id: prop.id },
                      })
                    }
                    activeOpacity={0.85}
                  >
                    {coverImage ? (
                      <Image source={{ uri: coverImage }} style={styles.listingThumb} />
                    ) : (
                      <View style={[styles.listingThumb, styles.placeholderThumb]}>
                        <Icon name="image" size={24} color={colors.textMuted} />
                      </View>
                    )}
                    <View style={styles.listingInfo}>
                      <View style={styles.listingHeaderRow}>
                        <StatusBadge
                          status={getStatusVariant(prop.status)}
                          label={prop.status.replace('_', ' ')}
                        />
                        {prop.pendingChanges && (
                          <View style={styles.pendingChip}>
                            <Text style={styles.pendingChipText}>Staged Edits</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.listingTitle} numberOfLines={1}>
                        {prop.title}
                      </Text>
                      <Text style={styles.listingLocation} numberOfLines={1}>
                        {prop.neighborhood}, {prop.city}
                      </Text>
                      <Text style={styles.listingPrice}>
                        ₦{prop.price.toLocaleString()}
                        <Text style={styles.listingPeriod}> / {prop.rentalPeriod.toLowerCase()}</Text>
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        {/* Host Account Footer */}
        <View style={styles.accountSection}>
          <Button
            title="Sign Out of Host Portal"
            onPress={logout}
            variant="outline"
            size="md"
            style={styles.signOutButton}
          />
        </View>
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
    container: {
      flex: 1,
    },
    contentContainer: {
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing['4xl'],
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.lg,
    },
    headerTextGroup: {
      flex: 1,
    },
    welcomeSubtitle: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 1,
      marginBottom: 2,
    },
    welcomeTitle: {
      ...typography.h2,
      color: colors.textPrimary,
    },
    headerRightGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    notificationButton: {
      width: 38,
      height: 38,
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
    roleBadge: {
      backgroundColor: colors.primarySurface,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.primaryLight,
    },
    roleBadgeText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
    },
    createCard: {
      backgroundColor: colors.primarySolid,
      borderRadius: radius.card,
      padding: spacing.lg,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.lg,
      ...shadows.card,
    },
    upgradeCard: {
      marginBottom: spacing.xl,
    },
    createCardContent: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    createIconWrapper: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      backgroundColor: 'rgba(255, 255, 255, 0.2)',
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.md,
    },
    createTextGroup: {
      flex: 1,
    },
    createTitle: {
      ...typography.h3,
      color: colors.onPrimarySolid,
      marginBottom: 2,
    },
    createSubtitle: {
      ...typography.caption,
      color: colors.onPrimarySolidMuted,
    },
    section: {
      marginBottom: spacing.xl,
    },
    sectionHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    sectionTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    seeAllText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '600',
    },
    metricsSkeletonGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    metricsGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    metricCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      padding: spacing.md,
      width: '48%',
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      ...shadows.subtle,
    },
    metricNumber: {
      ...typography.h2,
      color: colors.textPrimary,
      fontWeight: '800',
      marginBottom: 2,
    },
    metricLabel: {
      ...typography.caption,
      color: colors.textMuted,
      fontWeight: '600',
      textAlign: 'center',
    },
    quickActionsRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    quickActionTile: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: radius.md,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadows.subtle,
    },
    quickActionIcon: {
      width: 38,
      height: 38,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    quickActionTitle: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    quickActionSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
    },
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.xl,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
    },
    emptySubtitle: {
      ...typography.caption,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 18,
      marginBottom: spacing.md,
    },
    emptyButton: {
      marginTop: spacing.xs,
    },
    listingsList: {
      gap: spacing.md,
    },
    listingCard: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadows.subtle,
    },
    listingThumb: {
      width: 88,
      height: 88,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceMuted,
    },
    placeholderThumb: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    listingInfo: {
      flex: 1,
      marginLeft: spacing.md,
      justifyContent: 'center',
    },
    listingHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.xs,
    },
    pendingChip: {
      backgroundColor: colors.warningSurface,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: radius.pill,
    },
    pendingChipText: {
      fontSize: 9,
      fontWeight: '700',
      color: colors.warning,
    },
    listingTitle: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    listingLocation: {
      ...typography.caption,
      color: colors.textMuted,
      marginBottom: 4,
    },
    listingPrice: {
      ...typography.body,
      fontWeight: '700',
      color: colors.primary,
    },
    listingPeriod: {
      fontWeight: '400',
      color: colors.textMuted,
    },
    accountSection: {
      marginTop: spacing.lg,
      paddingTop: spacing.lg,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    signOutButton: {
      width: '100%',
    },
  });
