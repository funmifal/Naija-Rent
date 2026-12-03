import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../src/theme/colors';
import { typography } from '../src/theme/typography';
import { spacing } from '../src/theme/spacing';
import { radius } from '../src/theme/radius';
import { Icon, IconName } from '../src/components/ui/Icon';
import { FilterChip } from '../src/components/ui/FilterChip';
import { EmptyState } from '../src/components/ui/EmptyState';
import { ErrorState } from '../src/components/ui/ErrorState';
import { SkeletonText } from '../src/components/ui/LoadingSkeleton';
import { useNotifications } from '../src/context/NotificationContext';
import { NotificationResponse, NotificationType } from '../src/types/notification.types';
import { useTheme, useThemedStyles } from '../src/context/ThemeContext';

type FilterTab = 'ALL' | 'UNREAD';

function getNotificationVisuals(
  type: NotificationType | string,
  colors: ThemeColors
): {
  icon: IconName;
  color: string;
  bgColor: string;
} {
  switch (type) {
    case 'LISTING_APPROVED':
      return { icon: 'check-circle', color: colors.success, bgColor: colors.successSurface };
    case 'LISTING_REJECTED':
      return { icon: 'alert-circle', color: colors.error, bgColor: colors.errorSurface };
    case 'VIEWING_REQUESTED':
      return { icon: 'calendar', color: colors.primary, bgColor: colors.primarySurface };
    case 'VIEWING_ACCEPTED':
      return { icon: 'check', color: colors.success, bgColor: colors.successSurface };
    case 'VIEWING_REJECTED':
      return { icon: 'x', color: colors.error, bgColor: colors.errorSurface };
    case 'VIEWING_CANCELLED':
      return { icon: 'alert-triangle', color: colors.warning, bgColor: colors.warningSurface };
    case 'ACCOUNT_SUSPENDED':
      return { icon: 'alert-octagon', color: colors.error, bgColor: colors.errorSurface };
    case 'ACCOUNT_RESTORED':
      return { icon: 'check-circle', color: colors.success, bgColor: colors.successSurface };
    case 'REPORT_RESOLVED':
      return { icon: 'shield', color: colors.success, bgColor: colors.successSurface };
    case 'REPORT_DISMISSED':
      return { icon: 'info', color: colors.textMuted, bgColor: colors.surfaceMuted };
    case 'SYSTEM':
    default:
      return { icon: 'bell', color: colors.primary, bgColor: colors.primarySurface };
  }
}

function formatRelativeTime(dateString: string): string {
  try {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export default function NotificationsCenterScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    refresh,
    markAsRead,
    markAllAsRead,
    deleteNotification,
  } = useNotifications();

  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refresh();
    setIsRefreshing(false);
  }, [refresh]);

  const filteredNotifications = useMemo(() => {
    if (activeTab === 'UNREAD') {
      return notifications.filter((n) => !n.isRead);
    }
    return notifications;
  }, [notifications, activeTab]);

  const handleNotificationPress = async (item: NotificationResponse) => {
    if (!item.isRead) {
      markAsRead(item.id);
    }

    // Safely resolve navigation targets
    if (item.data) {
      const data = item.data;
      if (typeof data.propertyId === 'string') {
        router.push({
          pathname: '/property/[id]',
          params: { id: data.propertyId },
        });
        return;
      }
      if (typeof data.viewingRequestId === 'string') {
        router.push({
          pathname: '/viewing-request/[id]',
          params: { id: data.viewingRequestId },
        });
        return;
      }
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setIsMarkingAll(true);
    const res = await markAllAsRead();
    setIsMarkingAll(false);
    if (!res.success) {
      Alert.alert('Action Failed', res.error || 'Could not mark notifications as read.');
    }
  };

  const handleDeleteNotification = (id: string, title: string) => {
    Alert.alert(
      'Delete Notification',
      `Delete "${title}"? This action cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const res = await deleteNotification(id);
            if (!res.success) {
              Alert.alert('Delete Failed', res.error || 'Could not delete notification.');
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: NotificationResponse }) => {
    const visuals = getNotificationVisuals(item.type, colors);
    const timeAgo = formatRelativeTime(item.createdAt);

    return (
      <TouchableOpacity
        style={[styles.itemContainer, !item.isRead && styles.itemUnread]}
        onPress={() => handleNotificationPress(item)}
        activeOpacity={0.7}
      >
        <View style={[styles.iconWrapper, { backgroundColor: visuals.bgColor }]}>
          <Icon name={visuals.icon} size={20} color={visuals.color} />
        </View>

        <View style={styles.itemContent}>
          <View style={styles.itemHeaderRow}>
            <Text style={[styles.itemTitle, !item.isRead && styles.itemTitleBold]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={styles.timeText}>{timeAgo}</Text>
          </View>

          <Text style={styles.itemMessage} numberOfLines={3}>
            {item.message}
          </Text>

          {!item.isRead && <View style={styles.unreadDot} />}
        </View>

        <TouchableOpacity
          style={styles.deleteButton}
          onPress={() => handleDeleteNotification(item.id, item.title)}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="trash" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top App Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-left" size={20} color={colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.titleGroup}>
          <Text style={styles.topBarTitle}>Notifications</Text>
          {unreadCount > 0 && (
            <View style={styles.badgePill}>
              <Text style={styles.badgeText}>{unreadCount}</Text>
            </View>
          )}
        </View>

        {unreadCount > 0 ? (
          <TouchableOpacity
            style={styles.markAllButton}
            onPress={handleMarkAllRead}
            disabled={isMarkingAll}
          >
            <Text style={styles.markAllText}>Mark all read</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.backButtonPlaceholder} />
        )}
      </View>

      {/* Filter Tabs */}
      <View style={styles.tabsRow}>
        <FilterChip
          label="All"
          selected={activeTab === 'ALL'}
          count={notifications.length}
          onPress={() => setActiveTab('ALL')}
        />
        <FilterChip
          label="Unread"
          selected={activeTab === 'UNREAD'}
          count={unreadCount}
          onPress={() => setActiveTab('UNREAD')}
        />
      </View>

      {/* Body States */}
      {isLoading && notifications.length === 0 ? (
        <View style={styles.skeletonContainer}>
          {[1, 2, 3, 4, 5].map((key) => (
            <View key={key} style={styles.skeletonCard}>
              <SkeletonText width={40} height={40} style={{ borderRadius: radius.pill }} />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <SkeletonText width="60%" height={16} style={{ marginBottom: spacing.xs }} />
                <SkeletonText width="90%" height={14} />
              </View>
            </View>
          ))}
        </View>
      ) : error && notifications.length === 0 ? (
        <ErrorState
          title="Could not load notifications"
          message={error}
          onRetry={refresh}
        />
      ) : filteredNotifications.length === 0 ? (
        <EmptyState
          icon="bell"
          title={activeTab === 'UNREAD' ? 'No unread notifications' : 'No notifications yet'}
          description={
            activeTab === 'UNREAD'
              ? "You're all caught up! There are no unread updates."
              : 'Updates regarding your viewing tours, listings, and messages will appear here.'
          }
        />
      ) : (
        <FlatList
          data={filteredNotifications}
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

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    backButton: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    backButtonPlaceholder: {
      width: 36,
    },
    titleGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    topBarTitle: {
      ...typography.h3,
      color: colors.textPrimary,
    },
    badgePill: {
      backgroundColor: colors.primarySolid,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: radius.pill,
    },
    badgeText: {
      ...typography.caption,
      color: colors.onPrimarySolid,
      fontWeight: '700',
      fontSize: 11,
    },
    markAllButton: {
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.sm,
    },
    markAllText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '600',
    },
    tabsRow: {
      flexDirection: 'row',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      gap: spacing.sm,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    listContent: {
      paddingVertical: spacing.sm,
    },
    itemContainer: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.surface,
    },
    itemUnread: {
      backgroundColor: colors.primarySurface,
    },
    iconWrapper: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 2,
    },
    itemContent: {
      flex: 1,
      marginLeft: spacing.md,
      marginRight: spacing.sm,
    },
    itemHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    itemTitle: {
      ...typography.body,
      color: colors.textPrimary,
      flex: 1,
      marginRight: spacing.xs,
    },
    itemTitleBold: {
      fontWeight: '700',
    },
    timeText: {
      ...typography.caption,
      color: colors.textMuted,
      fontSize: 11,
    },
    itemMessage: {
      ...typography.caption,
      color: colors.textMuted,
      lineHeight: 18,
    },
    unreadDot: {
      position: 'absolute',
      left: -spacing.sm,
      top: 6,
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.primary,
    },
    deleteButton: {
      padding: spacing.xs,
      marginTop: 2,
    },
    skeletonContainer: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    skeletonCard: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
  });
