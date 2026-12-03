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

type HostFilterTab = 'all' | 'pending' | 'accepted' | 'completed' | 'declined';

export default function LandlordRequestsScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const {
    inboundRequests,
    isLoading,
    error,
    refresh,
    acceptRequest,
    rejectRequest,
    completeRequest,
    isMutating,
  } = useViewingRequests();

  const [activeTab, setActiveTab] = useState<HostFilterTab>('all');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refresh();
    setIsRefreshing(false);
  }, [refresh]);

  const handleAccept = async (requestId: string) => {
    const res = await acceptRequest(requestId);
    if (!res.success) {
      Alert.alert('Unable to Confirm', res.error || 'Failed to accept viewing request');
    }
  };

  const handleReject = (requestId: string) => {
    Alert.alert(
      'Decline Request',
      'Are you sure you want to decline this tenant tour request?',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Decline',
          style: 'destructive',
          onPress: async () => {
            const res = await rejectRequest(requestId);
            if (!res.success) {
              Alert.alert('Unable to Decline', res.error || 'Failed to decline request');
            }
          },
        },
      ]
    );
  };

  const handleComplete = async (requestId: string) => {
    const res = await completeRequest(requestId);
    if (!res.success) {
      Alert.alert('Unable to Complete', res.error || 'Failed to mark inspection completed');
    }
  };

  const filteredRequests = inboundRequests.filter((req) => {
    const s = req.status.toUpperCase();
    if (activeTab === 'all') return true;
    if (activeTab === 'pending') return s === 'PENDING';
    if (activeTab === 'accepted') return s === 'ACCEPTED';
    if (activeTab === 'completed') return s === 'COMPLETED';
    if (activeTab === 'declined') return s === 'REJECTED' || s === 'CANCELLED';
    return true;
  });

  const tabs: Array<{ key: HostFilterTab; label: string }> = [
    { key: 'all', label: `All (${inboundRequests.length})` },
    {
      key: 'pending',
      label: `Needs Review (${inboundRequests.filter((r) => r.status === 'PENDING').length})`,
    },
    {
      key: 'accepted',
      label: `Confirmed (${inboundRequests.filter((r) => r.status === 'ACCEPTED').length})`,
    },
    {
      key: 'completed',
      label: `Completed (${inboundRequests.filter((r) => r.status === 'COMPLETED').length})`,
    },
    {
      key: 'declined',
      label: `Declined (${inboundRequests.filter((r) => r.status === 'REJECTED' || r.status === 'CANCELLED').length})`,
    },
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Inbound Viewings</Text>
        <Text style={styles.subtitle}>
          Manage tenant tour requests for your listed properties
        </Text>
      </View>

      {/* Filter Tabs */}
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
      {isLoading && inboundRequests.length === 0 ? (
        <View style={styles.skeletonContainer}>
          <SkeletonPropertyCard style={styles.skeletonSpacing} />
          <SkeletonPropertyCard style={styles.skeletonSpacing} />
        </View>
      ) : error && inboundRequests.length === 0 ? (
        <View style={styles.stateWrapper}>
          <ErrorState
            title="Unable to Load Inbound Requests"
            message={error}
            onRetry={refresh}
          />
        </View>
      ) : filteredRequests.length === 0 ? (
        <View style={styles.stateWrapper}>
          <EmptyState
            icon="calendar"
            title="No Inbound Requests"
            description={
              activeTab === 'all'
                ? 'You do not have any incoming viewing requests from tenants yet.'
                : `No incoming requests currently marked as "${activeTab}".`
            }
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
              isHostView={true}
              onAccept={handleAccept}
              onReject={handleReject}
              onComplete={handleComplete}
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
