import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ScrollView,
  RefreshControl,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { FilterChip } from '../../../src/components/ui/FilterChip';
import { EmptyState } from '../../../src/components/ui/EmptyState';
import { ErrorState } from '../../../src/components/ui/ErrorState';
import { SkeletonPropertyCard } from '../../../src/components/ui/LoadingSkeleton';
import { ViewingRequestCard } from '../../../src/components/property/ViewingRequestCard';
import { useViewingRequests } from '../../../src/context/ViewingRequestsContext';
import { ViewingRequestResponse } from '../../../src/types/viewing-request.types';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';

type FilterTab = 'all' | 'pending' | 'accepted' | 'completed' | 'declined' | 'cancelled';

export default function TenantRequestsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { tenantRequests, isLoading, error, refresh, cancelRequest, isMutating } =
    useViewingRequests();

  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refresh();
    setIsRefreshing(false);
  }, [refresh]);

  const handleCancelRequest = (requestId: string) => {
    Alert.alert(
      'Cancel Viewing Appointment',
      'Are you sure you want to cancel this scheduled tour?',
      [
        { text: 'Keep Appointment', style: 'cancel' },
        {
          text: 'Cancel Tour',
          style: 'destructive',
          onPress: async () => {
            const res = await cancelRequest(requestId);
            if (!res.success) {
              Alert.alert('Unable to Cancel', res.error || 'Failed to cancel viewing request');
            }
          },
        },
      ]
    );
  };

  const filteredRequests = tenantRequests.filter((req) => {
    const s = req.status.toUpperCase();
    if (activeTab === 'all') return true;
    if (activeTab === 'pending') return s === 'PENDING';
    if (activeTab === 'accepted') return s === 'ACCEPTED';
    if (activeTab === 'completed') return s === 'COMPLETED';
    if (activeTab === 'declined') return s === 'REJECTED';
    if (activeTab === 'cancelled') return s === 'CANCELLED';
    return true;
  });

  const tabs: Array<{ key: FilterTab; label: string }> = [
    { key: 'all', label: `All (${tenantRequests.length})` },
    {
      key: 'pending',
      label: `Pending (${tenantRequests.filter((r) => r.status === 'PENDING').length})`,
    },
    {
      key: 'accepted',
      label: `Confirmed (${tenantRequests.filter((r) => r.status === 'ACCEPTED').length})`,
    },
    {
      key: 'completed',
      label: `Completed (${tenantRequests.filter((r) => r.status === 'COMPLETED').length})`,
    },
    {
      key: 'declined',
      label: `Declined (${tenantRequests.filter((r) => r.status === 'REJECTED').length})`,
    },
    {
      key: 'cancelled',
      label: `Cancelled (${tenantRequests.filter((r) => r.status === 'CANCELLED').length})`,
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>My Viewing Tours</Text>
        <Text style={styles.subtitle}>
          Track your scheduled property inspections and confirmations
        </Text>
      </View>

      {/* Status Filter Tabs */}
      <View style={styles.tabContainer}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabScroll}
        >
          {tabs.map((tab) => (
            <FilterChip
              key={tab.key}
              label={tab.label}
              selected={activeTab === tab.key}
              onPress={() => setActiveTab(tab.key)}
            />
          ))}
        </ScrollView>
      </View>

      {/* Main Body: 4 Mandatory UI States */}
      {isLoading && tenantRequests.length === 0 ? (
        <View style={styles.skeletonContainer}>
          <SkeletonPropertyCard style={styles.skeletonSpacing} />
          <SkeletonPropertyCard style={styles.skeletonSpacing} />
        </View>
      ) : error && tenantRequests.length === 0 ? (
        <View style={styles.stateWrapper}>
          <ErrorState
            title="Unable to Load Viewings"
            message={error}
            onRetry={refresh}
          />
        </View>
      ) : filteredRequests.length === 0 ? (
        <View style={styles.stateWrapper}>
          <EmptyState
            icon="calendar"
            title="No Viewing Requests"
            description={
              activeTab === 'all'
                ? 'You have not scheduled any property inspections yet. Find a home you like and book a tour.'
                : `No viewing tours currently marked as "${activeTab}".`
            }
            actionTitle="Discover Properties"
            onActionPress={() => router.push('/explore')}
          />
        </View>
      ) : (
        <FlatList
          data={filteredRequests}
          keyExtractor={(item: ViewingRequestResponse) => item.id}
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
          renderItem={({ item }) => (
            <ViewingRequestCard
              request={item}
              onCancel={handleCancelRequest}
              isMutating={isMutating(item.id)}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
    },
    screenTitle: {
      ...typography.h1,
      fontSize: 26,
      color: colors.textPrimary,
    },
    subtitle: {
      ...typography.body,
      color: colors.textMuted,
      marginTop: 2,
    },
    tabContainer: {
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    tabScroll: {
      paddingHorizontal: spacing.lg,
      gap: spacing.xs,
    },
    skeletonContainer: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
    },
    skeletonSpacing: {
      marginBottom: spacing.md,
    },
    stateWrapper: {
      flex: 1,
      paddingHorizontal: spacing.xl,
      justifyContent: 'center',
      alignItems: 'center',
    },
    listContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing['4xl'],
    },
  });
