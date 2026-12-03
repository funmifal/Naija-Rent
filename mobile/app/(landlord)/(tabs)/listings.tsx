import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Image,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { radius } from '../../../src/theme/radius';
import { ThemeShadows } from '../../../src/theme/shadows';
import { Icon } from '../../../src/components/ui/Icon';
import { FilterChip } from '../../../src/components/ui/FilterChip';
import { StatusBadge, StatusVariant } from '../../../src/components/ui/StatusBadge';
import { SkeletonPropertyCard } from '../../../src/components/ui/LoadingSkeleton';
import { EmptyState } from '../../../src/components/ui/EmptyState';
import { ErrorState } from '../../../src/components/ui/ErrorState';
import { useHostProperties } from '../../../src/context/HostPropertiesContext';
import { PrivatePropertyDto, BackendPropertyStatus } from '../../../src/types/property.types';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';

type FilterTabKey =
  | 'ALL'
  | 'PUBLISHED'
  | 'PENDING_REVIEW'
  | 'DRAFT'
  | 'RENTED'
  | 'UNAVAILABLE'
  | 'REJECTED';

interface TabConfig {
  key: FilterTabKey;
  label: string;
}

const TABS: TabConfig[] = [
  { key: 'ALL', label: 'All' },
  { key: 'PUBLISHED', label: 'Published' },
  { key: 'PENDING_REVIEW', label: 'In Review' },
  { key: 'DRAFT', label: 'Drafts' },
  { key: 'RENTED', label: 'Rented' },
  { key: 'UNAVAILABLE', label: 'Unavailable' },
  { key: 'REJECTED', label: 'Rejected' },
];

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

export default function LandlordListingsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const {
    properties,
    isLoading,
    error,
    refresh,
    isMutating,
    updateStatus,
    submitForReview,
    withdrawSubmission,
    archiveProperty,
  } = useHostProperties();

  const [activeTab, setActiveTab] = useState<FilterTabKey>('ALL');
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refresh();
    setIsRefreshing(false);
  }, [refresh]);

  const filteredProperties = useMemo(() => {
    if (activeTab === 'ALL') {
      return properties.filter((p) => p.status !== 'ARCHIVED');
    }
    return properties.filter((p) => p.status === activeTab);
  }, [properties, activeTab]);

  const handleStatusChange = async (property: PrivatePropertyDto, newStatus: BackendPropertyStatus) => {
    if (property.status === newStatus) return;

    if (newStatus === 'PUBLISHED' && property.pendingChanges) {
      Alert.alert(
        'Action Prohibited',
        'Cannot re-publish this listing while staged edits are pending review. Please withdraw pending edits or wait for admin approval.'
      );
      return;
    }

    const res = await updateStatus(property.id, newStatus);
    if (!res.success) {
      Alert.alert('Status Update Failed', res.error || 'Could not update listing availability.');
    }
  };

  const handleSubmitForReview = async (property: PrivatePropertyDto) => {
    if (!property.images || property.images.length === 0) {
      Alert.alert(
        'Photos Required',
        'A listing must include at least one photo before submitting for review.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Add Photos',
            onPress: () =>
              router.push({
                pathname: '/(landlord)/property/[id]/photos',
                params: { id: property.id },
              }),
          },
        ]
      );
      return;
    }

    Alert.alert(
      'Submit for Review',
      'Are you sure you want to submit this listing for admin review? Edits will be locked while in review.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit',
          onPress: async () => {
            const res = await submitForReview(property.id);
            if (!res.success) {
              Alert.alert('Submission Failed', res.error || 'Could not submit listing for review.');
            }
          },
        },
      ]
    );
  };

  const handleWithdrawSubmission = async (property: PrivatePropertyDto) => {
    Alert.alert(
      'Withdraw Submission',
      'Withdraw this listing back to draft? It will be removed from the admin review queue.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Withdraw',
          style: 'destructive',
          onPress: async () => {
            const res = await withdrawSubmission(property.id);
            if (!res.success) {
              Alert.alert('Withdrawal Failed', res.error || 'Could not withdraw listing.');
            }
          },
        },
      ]
    );
  };

  const handleArchiveProperty = (property: PrivatePropertyDto) => {
    Alert.alert(
      'Archive Listing',
      `Are you sure you want to archive "${property.title}"? It will be permanently removed from public search.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: async () => {
            const res = await archiveProperty(property.id);
            if (!res.success) {
              Alert.alert('Archive Failed', res.error || 'Could not archive property.');
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: PrivatePropertyDto }) => {
    const coverImage = item.images?.find((img) => img.isCover)?.imageUrl || item.images?.[0]?.imageUrl;
    const mutating = isMutating(item.id);
    const photoCount = item.images?.length || 0;
    const isOperational =
      item.status === 'PUBLISHED' || item.status === 'RENTED' || item.status === 'UNAVAILABLE';

    return (
      <View style={styles.card}>
        {/* Top Image + Badges */}
        <View style={styles.imageContainer}>
          {coverImage ? (
            <Image source={{ uri: coverImage }} style={styles.coverImage} resizeMode="cover" />
          ) : (
            <View style={[styles.coverImage, styles.placeholderImage]}>
              <Icon name="image" size={32} color={colors.textMuted} />
              <Text style={styles.placeholderText}>No Photos Uploaded</Text>
            </View>
          )}

          <View style={styles.badgeOverlay}>
            <StatusBadge
              status={getStatusVariant(item.status)}
              label={item.status.replace('_', ' ')}
            />
          </View>

          <View style={styles.photoCountBadge}>
            <Icon name="camera" size={12} color={colors.surface} />
            <Text style={styles.photoCountText}>{photoCount} photos</Text>
          </View>
        </View>

        {/* Content Body */}
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {item.title}
          </Text>

          <Text style={styles.cardLocation} numberOfLines={1}>
            <Icon name="map-pin" size={12} color={colors.textMuted} /> {item.neighborhood},{' '}
            {item.city}
          </Text>

          <View style={styles.specsRow}>
            <Text style={styles.specsText}>
              {item.bedrooms} {item.bedrooms === 1 ? 'Bed' : 'Beds'} • {item.bathrooms}{' '}
              {item.bathrooms === 1 ? 'Bath' : 'Baths'}
            </Text>
            <Text style={styles.priceText}>
              ₦{item.price.toLocaleString()}
              <Text style={styles.periodText}> / {item.rentalPeriod.toLowerCase()}</Text>
            </Text>
          </View>

          {/* Staged Changes Banner */}
          {item.pendingChanges && (
            <View style={styles.pendingChangesBanner}>
              <Icon name="info" size={14} color={colors.warning} />
              <Text style={styles.pendingChangesText}>
                Staged edits pending admin approval
              </Text>
            </View>
          )}

          {/* Rejection Banner */}
          {item.status === 'REJECTED' && (
            <View style={styles.rejectionBanner}>
              <Icon name="alert-circle" size={14} color={colors.error} />
              <Text style={styles.rejectionText}>
                Rejected by Admin. Edit details and re-submit for review.
              </Text>
            </View>
          )}

          {/* Operational Availability Controls (PUBLISHED <-> RENTED <-> UNAVAILABLE) */}
          {isOperational && (
            <View style={styles.availabilitySection}>
              <Text style={styles.availabilityLabel}>Marketplace Availability:</Text>
              <View style={styles.availabilityPills}>
                <TouchableOpacity
                  style={[
                    styles.availabilityPill,
                    item.status === 'PUBLISHED' && styles.availabilityPillActivePublished,
                  ]}
                  onPress={() => handleStatusChange(item, 'PUBLISHED')}
                  disabled={mutating || item.status === 'PUBLISHED'}
                >
                  <Text
                    style={[
                      styles.availabilityPillText,
                      item.status === 'PUBLISHED' && styles.availabilityPillTextActive,
                    ]}
                  >
                    Published
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.availabilityPill,
                    item.status === 'RENTED' && styles.availabilityPillActiveRented,
                  ]}
                  onPress={() => handleStatusChange(item, 'RENTED')}
                  disabled={mutating || item.status === 'RENTED'}
                >
                  <Text
                    style={[
                      styles.availabilityPillText,
                      item.status === 'RENTED' && styles.availabilityPillTextActive,
                    ]}
                  >
                    Rented
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.availabilityPill,
                    item.status === 'UNAVAILABLE' && styles.availabilityPillActiveUnavailable,
                  ]}
                  onPress={() => handleStatusChange(item, 'UNAVAILABLE')}
                  disabled={mutating || item.status === 'UNAVAILABLE'}
                >
                  <Text
                    style={[
                      styles.availabilityPillText,
                      item.status === 'UNAVAILABLE' && styles.availabilityPillTextActive,
                    ]}
                  >
                    Off-Market
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Action Row */}
          <View style={styles.actionsRow}>
            {/* Photos Button */}
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() =>
                router.push({
                  pathname: '/(landlord)/property/[id]/photos',
                  params: { id: item.id },
                })
              }
              disabled={mutating}
            >
              <Icon name="camera" size={16} color={colors.primary} />
              <Text style={styles.actionBtnText}>Photos</Text>
            </TouchableOpacity>

            {/* Edit Button */}
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() =>
                router.push({
                  pathname: '/(landlord)/property/[id]/edit',
                  params: { id: item.id },
                })
              }
              disabled={mutating}
            >
              <Icon name="edit" size={16} color={colors.charcoal} />
              <Text style={[styles.actionBtnText, { color: colors.charcoal }]}>Edit</Text>
            </TouchableOpacity>

            {/* Submit for Review (Draft or Rejected) */}
            {(item.status === 'DRAFT' || item.status === 'REJECTED') && (
              <TouchableOpacity
                style={[styles.actionBtn, styles.submitBtn]}
                onPress={() => handleSubmitForReview(item)}
                disabled={mutating}
              >
                <Icon name="check" size={16} color={colors.onPrimarySolid} />
                <Text style={[styles.actionBtnText, styles.submitBtnText]}>Submit</Text>
              </TouchableOpacity>
            )}

            {/* Withdraw Submission (Pending Review) */}
            {item.status === 'PENDING_REVIEW' && (
              <TouchableOpacity
                style={[styles.actionBtn, styles.withdrawBtn]}
                onPress={() => handleWithdrawSubmission(item)}
                disabled={mutating}
              >
                <Icon name="x" size={16} color={colors.warning} />
                <Text style={[styles.actionBtnText, { color: colors.warning }]}>Withdraw</Text>
              </TouchableOpacity>
            )}

            {/* Archive / Delete Button */}
            <TouchableOpacity
              style={[styles.actionBtn, styles.archiveBtn]}
              onPress={() => handleArchiveProperty(item)}
              disabled={mutating}
            >
              <Icon name="trash" size={16} color={colors.error} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={styles.headerTitleGroup}>
          <Text style={styles.headerTitle}>My Listings</Text>
          <Text style={styles.headerSubtitle}>
            {properties.length} {properties.length === 1 ? 'property' : 'properties'} in portfolio
          </Text>
        </View>
        <TouchableOpacity
          style={styles.newListingButton}
          onPress={() => router.push('/(landlord)/property/create')}
          activeOpacity={0.8}
        >
          <Icon name="plus" size={18} color={colors.onPrimarySolid} />
          <Text style={styles.newListingButtonText}>New</Text>
        </TouchableOpacity>
      </View>

      {/* Filter Tabs Horizontal Scroll */}
      <View style={styles.tabsContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsScrollContent}
        >
          {TABS.map((tab) => (
            <FilterChip
              key={tab.key}
              label={tab.label}
              selected={activeTab === tab.key}
              onPress={() => setActiveTab(tab.key)}
            />
          ))}
        </ScrollView>
      </View>

      {/* Main Content: 4 UI States */}
      {isLoading && properties.length === 0 ? (
        <View style={styles.loadingContainer}>
          <SkeletonPropertyCard />
          <SkeletonPropertyCard />
        </View>
      ) : error ? (
        <ErrorState message={error} onRetry={refresh} style={styles.stateContainer} />
      ) : filteredProperties.length === 0 ? (
        <EmptyState
          title={activeTab === 'ALL' ? 'No Listings Found' : `No ${activeTab.replace('_', ' ')} Listings`}
          description={
            activeTab === 'ALL'
              ? 'You have not created any property listings yet. Create a draft to get started.'
              : `You have no properties currently marked as ${activeTab.replace('_', ' ').toLowerCase()}.`
          }
          actionTitle="Create a Listing"
          onActionPress={() => router.push('/(landlord)/property/create')}
          style={styles.stateContainer}
        />
      ) : (
        <FlatList
          data={filteredProperties}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
    },
    headerTitleGroup: {
      flex: 1,
    },
    headerTitle: {
      ...typography.h2,
      color: colors.textPrimary,
    },
    headerSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
    },
    newListingButton: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primarySolid,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.pill,
      gap: spacing.xs,
    },
    newListingButtonText: {
      ...typography.caption,
      color: colors.onPrimarySolid,
      fontWeight: '700',
    },
    tabsContainer: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingVertical: spacing.xs,
    },
    tabsScrollContent: {
      paddingHorizontal: spacing.md,
      gap: spacing.xs,
    },
    listContent: {
      padding: spacing.md,
      paddingBottom: spacing['4xl'],
      gap: spacing.lg,
    },
    loadingContainer: {
      padding: spacing.md,
      gap: spacing.lg,
    },
    stateContainer: {
      marginTop: spacing['2xl'],
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      ...shadows.card,
    },
    imageContainer: {
      height: 180,
      width: '100%',
      position: 'relative',
      backgroundColor: colors.surfaceMuted,
    },
    coverImage: {
      width: '100%',
      height: '100%',
    },
    placeholderImage: {
      alignItems: 'center',
      justifyContent: 'center',
    },
    placeholderText: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    badgeOverlay: {
      position: 'absolute',
      top: spacing.sm,
      left: spacing.sm,
    },
    photoCountBadge: {
      position: 'absolute',
      bottom: spacing.sm,
      right: spacing.sm,
      backgroundColor: colors.imageOverlay,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.pill,
      gap: 4,
    },
    photoCountText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.onImageOverlay,
    },
    cardBody: {
      padding: spacing.md,
    },
    cardTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      marginBottom: spacing.xs,
    },
    cardLocation: {
      ...typography.caption,
      color: colors.textMuted,
      marginBottom: spacing.sm,
    },
    specsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      marginBottom: spacing.sm,
    },
    specsText: {
      ...typography.caption,
      color: colors.textMuted,
      fontWeight: '600',
    },
    priceText: {
      ...typography.bodySemiBold,
      color: colors.primary,
    },
    periodText: {
      fontWeight: '400',
      color: colors.textMuted,
    },
    pendingChangesBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.warningSurface,
      padding: spacing.xs + 2,
      borderRadius: radius.sm,
      marginBottom: spacing.sm,
      gap: spacing.xs,
    },
    pendingChangesText: {
      ...typography.caption,
      color: colors.warning,
      fontWeight: '600',
      flex: 1,
    },
    rejectionBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.errorSurface,
      padding: spacing.xs + 2,
      borderRadius: radius.sm,
      marginBottom: spacing.sm,
      gap: spacing.xs,
    },
    rejectionText: {
      ...typography.caption,
      color: colors.error,
      fontWeight: '600',
      flex: 1,
    },
    availabilitySection: {
      marginBottom: spacing.sm,
      paddingBottom: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    availabilityLabel: {
      ...typography.caption,
      color: colors.textMuted,
      marginBottom: spacing.xs,
      fontWeight: '600',
    },
    availabilityPills: {
      flexDirection: 'row',
      gap: spacing.xs,
    },
    availabilityPill: {
      flex: 1,
      paddingVertical: 6,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    availabilityPillActivePublished: {
      backgroundColor: colors.successSurface,
      borderColor: colors.success,
    },
    availabilityPillActiveRented: {
      backgroundColor: colors.surfaceMuted,
      borderColor: colors.textMuted,
    },
    availabilityPillActiveUnavailable: {
      backgroundColor: colors.warningSurface,
      borderColor: colors.warning,
    },
    availabilityPillText: {
      ...typography.caption,
      color: colors.textMuted,
      fontWeight: '600',
    },
    availabilityPillTextActive: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.xs,
    },
    actionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xs + 2,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 4,
      backgroundColor: colors.surface,
    },
    actionBtnText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
    },
    submitBtn: {
      backgroundColor: colors.primarySolid,
      borderColor: colors.primarySolid,
    },
    submitBtnText: {
      color: colors.onPrimarySolid,
    },
    withdrawBtn: {
      borderColor: colors.warning,
      backgroundColor: colors.warningSurface,
    },
    archiveBtn: {
      flex: 0,
      width: 38,
      borderColor: colors.errorSurface,
      backgroundColor: colors.errorSurface,
    },
  });
