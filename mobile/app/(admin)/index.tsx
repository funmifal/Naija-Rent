import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { ThemeShadows } from '../../src/theme/shadows';
import { Icon } from '../../src/components/ui/Icon';
import { Button } from '../../src/components/ui/Button';
import { SkeletonText } from '../../src/components/ui/LoadingSkeleton';
import { useAuth } from '../../src/context/AuthContext';
import { adminService } from '../../src/services/api/adminService';
import { reportService } from '../../src/services/api/reportService';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';

export default function AdminDashboardScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { user, logout } = useAuth();

  const [usersCount, setUsersCount] = useState<number | null>(null);
  const [pendingReportsCount, setPendingReportsCount] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);

  const loadMetrics = useCallback(async () => {
    try {
      const [usersRes, reportsPendingRes] = await Promise.all([
        adminService.listUsers({ page: 1, limit: 1 }),
        reportService.listAdminReports({ page: 1, limit: 1, status: 'PENDING' }),
      ]);

      if (usersRes.success && usersRes.meta) {
        setUsersCount(usersRes.meta.total);
      }
      if (reportsPendingRes.success && reportsPendingRes.meta) {
        setPendingReportsCount(reportsPendingRes.meta.total);
      }
    } catch {
      // Non-critical metric load error
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadMetrics();
  };

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out of the Administrator Console?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: logout,
      },
    ]);
  };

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
            <Text style={styles.welcomeSubtitle}>Administrator Console</Text>
            <Text style={styles.welcomeTitle}>
              {user?.name ? user.name : 'System Administrator'}
            </Text>
            <Text style={styles.adminEmail}>{user?.email}</Text>
          </View>
          <View style={styles.roleBadge}>
            <Icon name="shield" size={14} color={colors.primary} />
            <Text style={styles.roleBadgeText}>ADMIN</Text>
          </View>
        </View>

        {/* Platform Overview Metrics Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Platform Overview</Text>

          {isLoading && usersCount === null ? (
            <View style={styles.metricsGrid}>
              <SkeletonText width="48%" height={88} style={{ borderRadius: radius.card }} />
              <SkeletonText width="48%" height={88} style={{ borderRadius: radius.card }} />
            </View>
          ) : (
            <View style={styles.metricsGrid}>
              <TouchableOpacity
                style={styles.metricCard}
                onPress={() => router.push('/(admin)/users')}
                activeOpacity={0.7}
              >
                <View style={styles.metricIconWrap}>
                  <Icon name="users" size={20} color={colors.primary} />
                </View>
                <Text style={styles.metricNumber}>{usersCount ?? 0}</Text>
                <Text style={styles.metricLabel}>Total Users</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.metricCard}
                onPress={() => router.push('/(admin)/reports')}
                activeOpacity={0.7}
              >
                <View
                  style={[
                    styles.metricIconWrap,
                    (pendingReportsCount || 0) > 0 && { backgroundColor: colors.errorSurface },
                  ]}
                >
                  <Icon
                    name="flag"
                    size={20}
                    color={(pendingReportsCount || 0) > 0 ? colors.error : colors.textMuted}
                  />
                </View>
                <Text
                  style={[
                    styles.metricNumber,
                    (pendingReportsCount || 0) > 0 && { color: colors.error },
                  ]}
                >
                  {pendingReportsCount ?? 0}
                </Text>
                <Text style={styles.metricLabel}>Pending Reports</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Primary Management Navigation Modules */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Moderation Modules</Text>

          <TouchableOpacity
            style={styles.moduleCard}
            onPress={() => router.push('/(admin)/users')}
            activeOpacity={0.8}
          >
            <View style={[styles.moduleIconWrap, { backgroundColor: colors.primarySurface }]}>
              <Icon name="users" size={24} color={colors.primary} />
            </View>
            <View style={styles.moduleTextGroup}>
              <Text style={styles.moduleTitle}>User Management</Text>
              <Text style={styles.moduleSubtitle}>
                View user directory, role assignments, property counts, and manage account
                suspensions.
              </Text>
            </View>
            <Icon name="chevron-right" size={20} color={colors.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.moduleCard}
            onPress={() => router.push('/(admin)/reports')}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.moduleIconWrap,
                {
                  backgroundColor:
                    (pendingReportsCount || 0) > 0 ? colors.errorSurface : colors.warningSurface,
                },
              ]}
            >
              <Icon
                name="alert-triangle"
                size={24}
                color={(pendingReportsCount || 0) > 0 ? colors.error : colors.warning}
              />
            </View>
            <View style={styles.moduleTextGroup}>
              <View style={styles.moduleTitleRow}>
                <Text style={styles.moduleTitle}>Abuse Reports Queue</Text>
                {(pendingReportsCount || 0) > 0 && (
                  <View style={styles.badgePill}>
                    <Text style={styles.badgePillText}>{pendingReportsCount} new</Text>
                  </View>
                )}
              </View>
              <Text style={styles.moduleSubtitle}>
                Review reported properties and users, investigate fraud/spam, and update moderation
                status.
              </Text>
            </View>
            <Icon name="chevron-right" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Security & Sign Out Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Session Security</Text>
          <View style={styles.securityBox}>
            <Icon name="lock" size={16} color={colors.textMuted} />
            <Text style={styles.securityText}>
              All administrative actions, suspensions, and moderation updates are cryptographically
              logged and audited on the backend.
            </Text>
          </View>

          <Button
            title="Sign Out of Admin Console"
            onPress={handleSignOut}
            variant="outline"
            size="lg"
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
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: spacing['4xl'],
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      marginBottom: spacing.xl,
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
    adminEmail: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    roleBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primarySurface,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.primaryLight,
    },
    roleBadgeText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '700',
      fontSize: 11,
    },
    section: {
      marginBottom: spacing.xl,
    },
    sectionTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    metricsGrid: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    metricCard: {
      flex: 1,
      backgroundColor: colors.surface,
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadows.card,
    },
    metricIconWrap: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    metricNumber: {
      ...typography.h2,
      color: colors.textPrimary,
    },
    metricLabel: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    moduleCard: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.md,
      ...shadows.card,
    },
    moduleIconWrap: {
      width: 48,
      height: 48,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.md,
    },
    moduleTextGroup: {
      flex: 1,
      marginRight: spacing.sm,
    },
    moduleTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: 4,
    },
    moduleTitle: {
      ...typography.body,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    badgePill: {
      backgroundColor: colors.errorSolid,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: radius.pill,
    },
    badgePillText: {
      ...typography.caption,
      color: colors.onPrimarySolid,
      fontWeight: '700',
      fontSize: 10,
    },
    moduleSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
      lineHeight: 16,
    },
    securityBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: colors.surfaceMuted,
      padding: spacing.md,
      borderRadius: radius.card,
      marginBottom: spacing.lg,
      gap: spacing.sm,
    },
    securityText: {
      ...typography.caption,
      color: colors.textMuted,
      flex: 1,
      lineHeight: 16,
    },
    signOutButton: {
      borderColor: colors.border,
    },
  });
