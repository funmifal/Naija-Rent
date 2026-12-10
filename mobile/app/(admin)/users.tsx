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
import { StatusBadge } from '../../src/components/ui/StatusBadge';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { ErrorState } from '../../src/components/ui/ErrorState';
import { SkeletonText } from '../../src/components/ui/LoadingSkeleton';
import { adminService } from '../../src/services/api/adminService';
import { AdminUserListItem } from '../../src/types/admin.types';
import { UserRole } from '../../src/types/auth.types';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { safeBack } from '../../src/utils/navigation';

type RoleFilter = 'ALL' | UserRole;
type StatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED';

const ROLE_OPTIONS: { label: string; value: RoleFilter }[] = [
  { label: 'All Roles', value: 'ALL' },
  { label: 'Tenants', value: 'TENANT' },
  { label: 'Landlords', value: 'LANDLORD' },
  { label: 'Agents', value: 'AGENT' },
  { label: 'Admins', value: 'ADMIN' },
];

const STATUS_OPTIONS: { label: string; value: StatusFilter }[] = [
  { label: 'All Status', value: 'ALL' },
  { label: 'Active', value: 'ACTIVE' },
  { label: 'Suspended', value: 'SUSPENDED' },
];

export default function AdminUsersScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<RoleFilter>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('ALL');

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const isSuspendedParam =
        selectedStatus === 'ACTIVE' ? false : selectedStatus === 'SUSPENDED' ? true : undefined;

      const roleParam = selectedRole === 'ALL' ? undefined : selectedRole;

      const res = await adminService.listUsers({
        page: 1,
        limit: 50,
        search: search.trim() || undefined,
        role: roleParam,
        isSuspended: isSuspendedParam,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      });

      if (res.success && res.data) {
        setUsers(res.data);
        if (res.meta) {
          setTotalCount(res.meta.total);
        }
      } else {
        setError(res.error?.message || 'Failed to load user directory');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error loading users';
      setError(msg);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [search, selectedRole, selectedStatus]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchUsers();
  };

  const renderItem = ({ item }: { item: AdminUserListItem }) => {
    const initials = item.name
      .split(' ')
      .map((p) => p[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();

    return (
      <TouchableOpacity
        style={styles.userCard}
        onPress={() =>
          router.push({
            pathname: '/(admin)/user/[id]',
            params: { id: item.id },
          })
        }
        activeOpacity={0.7}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials}</Text>
        </View>

        <View style={styles.userMain}>
          <View style={styles.nameRow}>
            <Text style={styles.userName} numberOfLines={1}>
              {item.name}
            </Text>
            {item.isSuspended ? (
              <StatusBadge status="rejected" label="Suspended" />
            ) : (
              <StatusBadge status="available" label="Active" />
            )}
          </View>

          <Text style={styles.userEmail} numberOfLines={1}>
            {item.email}
          </Text>

          <View style={styles.badgeRow}>
            <View style={styles.roleTag}>
              <Text style={styles.roleTagText}>{item.role}</Text>
            </View>

            {item.propertiesCount > 0 && (
              <View style={styles.propertiesTag}>
                <Icon name="home" size={12} color={colors.textMuted} />
                <Text style={styles.propertiesTagText}>
                  {item.propertiesCount} {item.propertiesCount === 1 ? 'listing' : 'listings'}
                </Text>
              </View>
            )}
          </View>
        </View>

        <Icon name="chevron-right" size={18} color={colors.textMuted} />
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
          <Text style={styles.topBarTitle}>User Directory</Text>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>{totalCount}</Text>
          </View>
        </View>

        <View style={styles.backButtonPlaceholder} />
      </View>

      {/* Search Input */}
      <View style={styles.searchSection}>
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search users by name or email..."
        />
      </View>

      {/* Filter Chips ScrollRow */}
      <View style={styles.filterSection}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterScroll}
        >
          {ROLE_OPTIONS.map((opt) => (
            <FilterChip
              key={opt.value}
              label={opt.label}
              selected={selectedRole === opt.value}
              onPress={() => setSelectedRole(opt.value)}
            />
          ))}
          <View style={styles.filterDivider} />
          {STATUS_OPTIONS.map((opt) => (
            <FilterChip
              key={opt.value}
              label={opt.label}
              selected={selectedStatus === opt.value}
              onPress={() => setSelectedStatus(opt.value)}
            />
          ))}
        </ScrollView>
      </View>

      {/* List / Loading / Error / Empty States */}
      {isLoading && users.length === 0 ? (
        <View style={styles.skeletonContainer}>
          {[1, 2, 3, 4, 5].map((key) => (
            <View key={key} style={styles.skeletonCard}>
              <SkeletonText width={44} height={44} style={{ borderRadius: radius.pill }} />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <SkeletonText width="50%" height={16} style={{ marginBottom: spacing.xs }} />
                <SkeletonText width="70%" height={14} />
              </View>
            </View>
          ))}
        </View>
      ) : error && users.length === 0 ? (
        <ErrorState
          title="Could not load user directory"
          message={error}
          onRetry={fetchUsers}
        />
      ) : users.length === 0 ? (
        <EmptyState
          icon="users"
          title="No users found"
          description="No registered users matched the selected search query and filter criteria."
        />
      ) : (
        <FlatList
          data={users}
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
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    ...typography.body,
    fontWeight: '700',
    color: colors.primary,
  },
  userMain: {
    flex: 1,
    marginRight: spacing.sm,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  userName: {
    ...typography.body,
    fontWeight: '700',
    color: colors.textPrimary,
    flex: 1,
    marginRight: spacing.xs,
  },
  userEmail: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  roleTag: {
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  roleTagText: {
    ...typography.caption,
    fontSize: 10,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  propertiesTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  propertiesTagText: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textMuted,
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
