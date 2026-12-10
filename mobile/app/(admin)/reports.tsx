import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { ThemeShadows } from '../../src/theme/shadows';
import { Icon } from '../../src/components/ui/Icon';
import { SearchBar } from '../../src/components/ui/SearchBar';
import { FilterChip } from '../../src/components/ui/FilterChip';
import { StatusBadge, StatusVariant } from '../../src/components/ui/StatusBadge';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { ErrorState } from '../../src/components/ui/ErrorState';
import { SkeletonText } from '../../src/components/ui/LoadingSkeleton';
import { reportService } from '../../src/services/api/reportService';
import { AdminReportListItem, ReportStatus } from '../../src/types/report.types';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { safeBack } from '../../src/utils/navigation';

type StatusFilter = 'ALL' | ReportStatus;
type TargetFilter = 'ALL' | 'PROPERTY' | 'USER';

const STATUS_TABS: { label: string; value: StatusFilter }[] = [
  { label: 'All', value: 'ALL' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'In Review', value: 'UNDER_REVIEW' },
  { label: 'Resolved', value: 'RESOLVED' },
  { label: 'Dismissed', value: 'DISMISSED' },
];

const TARGET_TABS: { label: string; value: TargetFilter }[] = [
  { label: 'All Targets', value: 'ALL' },
  { label: 'Properties', value: 'PROPERTY' },
  { label: 'Users', value: 'USER' },
];

function getReportStatusVariant(status: ReportStatus): StatusVariant {
  switch (status) {
    case 'PENDING':
      return 'in_review';
    case 'UNDER_REVIEW':
      return 'in_review';
    case 'RESOLVED':
      return 'available';
    case 'DISMISSED':
      return 'rejected';
    default:
      return 'draft';
  }
}

export default function AdminReportsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [reports, setReports] = useState<AdminReportListItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState<string>('');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('ALL');
  const [selectedTarget, setSelectedTarget] = useState<TargetFilter>('ALL');

  const fetchReports = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const statusParam = selectedStatus === 'ALL' ? undefined : selectedStatus;
      const targetParam = selectedTarget === 'ALL' ? undefined : selectedTarget;

      const res = await reportService.listAdminReports({
        page: 1,
        limit: 50,
        status: statusParam,
        targetType: targetParam,
        search: search.trim() || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      if (res.success && res.data) {
        setReports(res.data);
        if (res.meta) {
          setTotalCount(res.meta.total);
        }
      } else {
        setError(res.error?.message || 'Failed to load abuse reports queue');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error loading reports';
      setError(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [search, selectedStatus, selectedTarget]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchReports();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchReports]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchReports();
  };

  const renderItem = ({ item }: { item: AdminReportListItem }) => {
    const targetTitle =
      item.targetType === 'PROPERTY'
        ? item.property?.title || 'Unknown Property'
        : item.reportedUser?.name || 'Unknown User';

    return (
      <TouchableOpacity
        style={styles.reportCard}
        onPress={() =>
          router.push({
            pathname: '/(admin)/report/[id]',
            params: { id: item.id },
          })
        }
        activeOpacity={0.7}
      >
        <View style={styles.cardHeader}>
          <View style={styles.targetTypeBadge}>
            <Icon
              name={item.targetType === 'PROPERTY' ? 'home' : 'user'}
              size={12}
              color={colors.primary}
            />
            <Text style={styles.targetTypeText}>{item.targetType}</Text>
          </View>
          <StatusBadge
            status={getReportStatusVariant(item.status)}
            label={item.status.replace('_', ' ')}
          />
        </View>

        <Text style={styles.targetTitle} numberOfLines={1}>
          {targetTitle}
        </Text>

        <View style={styles.reasonRow}>
          <View style={styles.reasonTag}>
            <Text style={styles.reasonTagText}>{item.reason.replace(/_/g, ' ')}</Text>
          </View>
        </View>

        {item.description ? (
          <Text style={styles.descriptionText} numberOfLines={2}>
            "{item.description}"
          </Text>
        ) : null}

        <View style={styles.cardFooter}>
          <Text style={styles.reporterText} numberOfLines={1}>
            By: {item.reporter.name} ({item.reporter.email})
          </Text>
          <Text style={styles.dateText}>
            {new Date(item.createdAt).toLocaleDateString('en-NG', {
              month: 'short',
              day: 'numeric',
            })}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => safeBack(router, '/')}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-left" size={20} color={colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.titleGroup}>
          <Text style={styles.topBarTitle}>Abuse Reports Queue</Text>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{totalCount}</Text>
          </View>
        </View>

        <View style={styles.backButtonPlaceholder} />
      </View>

      {/* Search Bar */}
      <View style={styles.searchSection}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search reports by target or reporter..."
        />
      </View>

      {/* Filter Chips ScrollRow */}
      <View style={styles.filterSection}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          {STATUS_TABS.map((tab) => (
            <FilterChip
              key={tab.value}
              label={tab.label}
              selected={selectedStatus === tab.value}
              onPress={() => setSelectedStatus(tab.value)}
            />
          ))}
          <View style={styles.filterDivider} />
          {TARGET_TABS.map((tab) => (
            <FilterChip
              key={tab.value}
              label={tab.label}
              selected={selectedTarget === tab.value}
              onPress={() => setSelectedTarget(tab.value)}
            />
          ))}
        </ScrollView>
      </View>

      {/* Body States */}
      {isLoading && reports.length === 0 ? (
        <View style={styles.skeletonContainer}>
          {[1, 2, 3, 4].map((key) => (
            <View key={key} style={styles.skeletonCard}>
              <SkeletonText width="40%" height={16} style={{ marginBottom: spacing.xs }} />
              <SkeletonText width="70%" height={18} style={{ marginBottom: spacing.xs }} />
              <SkeletonText width="90%" height={14} />
            </View>
          ))}
        </View>
      ) : error && reports.length === 0 ? (
        <ErrorState
          title="Could not load reports queue"
          message={error}
          onRetry={fetchReports}
        />
      ) : reports.length === 0 ? (
        <EmptyState
          icon="shield"
          title="No reports in queue"
          description="No abuse reports match the selected status and target filter criteria."
        />
      ) : (
        <FlatList
          data={reports}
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
  countBadge: {
    backgroundColor: colors.primarySurface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  countBadgeText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
    fontSize: 11,
  },
  searchSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
    backgroundColor: colors.surface,
  },
  filterSection: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: spacing.sm,
  },
  filterScroll: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
    alignItems: 'center',
  },
  filterDivider: {
    width: 1,
    height: 20,
    backgroundColor: colors.border,
    marginHorizontal: spacing.xs,
  },
  listContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  reportCard: {
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  targetTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySurface,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  targetTypeText: {
    ...typography.caption,
    fontSize: 10,
    fontWeight: '700',
    color: colors.primary,
  },
  targetTitle: {
    ...typography.body,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  reasonRow: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  reasonTag: {
    backgroundColor: colors.errorSurface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  reasonTagText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
    color: colors.error,
  },
  descriptionText: {
    ...typography.caption,
    color: colors.textMuted,
    fontStyle: 'italic',
    lineHeight: 16,
    marginBottom: spacing.sm,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
    marginTop: spacing.xs,
  },
  reporterText: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
    marginRight: spacing.sm,
    fontSize: 11,
  },
  dateText: {
    ...typography.caption,
    color: colors.textMuted,
    fontSize: 11,
  },
  skeletonContainer: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  skeletonCard: {
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
