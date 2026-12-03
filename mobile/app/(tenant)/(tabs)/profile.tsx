import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { radius } from '../../../src/theme/radius';
import { ThemeShadows } from '../../../src/theme/shadows';
import { Icon, IconName } from '../../../src/components/ui/Icon';
import { StatusBadge } from '../../../src/components/ui/StatusBadge';
import { Button } from '../../../src/components/ui/Button';
import { useSavedProperties } from '../../../src/context/SavedPropertiesContext';
import { useViewingRequests } from '../../../src/context/ViewingRequestsContext';
import { useTheme, useThemedStyles, ThemePreference } from '../../../src/context/ThemeContext';

export default function ProfileScreen() {
  const router = useRouter();
  const { colors, preference, setPreference, colorScheme } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { savedIds } = useSavedProperties();
  const { requests } = useViewingRequests();

  const cycleAppearance = () => {
    const order: ThemePreference[] = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(preference) + 1) % order.length];
    setPreference(next);
  };

  const appearanceBadge =
    preference === 'system'
      ? `Auto (${colorScheme === 'dark' ? 'Dark' : 'Light'})`
      : preference === 'dark'
        ? 'Dark'
        : 'Light';

  const [loggedOutFeedback, setLoggedOutFeedback] = useState(false);

  const handleLogout = () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out of your House Rental account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: () => {
            setLoggedOutFeedback(true);
            setTimeout(() => setLoggedOutFeedback(false), 3000);
          },
        },
      ]
    );
  };

  const renderSettingItem = (
    icon: IconName,
    title: string,
    subtitle?: string,
    badgeText?: string,
    onPress?: () => void
  ) => {
    return (
      <TouchableOpacity
        style={styles.settingItem}
        activeOpacity={0.7}
        onPress={onPress}
      >
        <View style={styles.settingIconContainer}>
          <Icon name={icon} size={18} color={colors.primary} />
        </View>

        <View style={styles.settingTextContainer}>
          <Text style={styles.settingTitle}>{title}</Text>
          {subtitle && <Text style={styles.settingSubtitle}>{subtitle}</Text>}
        </View>

        {badgeText && (
          <View style={styles.badgePill}>
            <Text style={styles.badgePillText}>{badgeText}</Text>
          </View>
        )}

        <Icon name="chevron-right" size={16} color={colors.textMuted} />
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Profile Header */}
        <View style={styles.headerCard}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarLargeText}>CO</Text>
            <View style={styles.verifiedCheck}>
              <Icon name="check" size={12} color={colors.onPrimarySolid} />
            </View>
          </View>

          <Text style={styles.userName}>Chidi Okafor</Text>
          <Text style={styles.userEmail}>chidi.okafor@example.com</Text>

          <View style={styles.roleBadgeRow}>
            <StatusBadge status="verified" label="Verified Tenant" />
            <Text style={styles.phoneText}>+234 802 345 6789</Text>
          </View>

          {/* Quick Stats Grid */}
          <View style={styles.statsGrid}>
            <TouchableOpacity
              style={styles.statBox}
              onPress={() => router.push('/saved')}
            >
              <Text style={styles.statNumber}>{savedIds.length}</Text>
              <Text style={styles.statLabel}>Saved Homes</Text>
            </TouchableOpacity>

            <View style={styles.statDivider} />

            <TouchableOpacity
              style={styles.statBox}
              onPress={() => router.push('/requests')}
            >
              <Text style={styles.statNumber}>{requests.length}</Text>
              <Text style={styles.statLabel}>Tour Requests</Text>
            </TouchableOpacity>

            <View style={styles.statDivider} />

            <View style={styles.statBox}>
              <Text style={styles.statNumber}>Lagos</Text>
              <Text style={styles.statLabel}>Primary City</Text>
            </View>
          </View>
        </View>

        {/* Feedback alert if logout clicked */}
        {loggedOutFeedback && (
          <View style={styles.feedbackBanner}>
            <Icon name="check" size={16} color={colors.success} />
            <Text style={styles.feedbackText}>
              Logged out interface triggered (Authentication slice to follow in future phase).
            </Text>
          </View>
        )}

        {/* Landlord Mode Promo Banner */}
        <View style={styles.landlordBanner}>
          <View style={styles.landlordBannerText}>
            <View style={styles.landlordTag}>
              <Icon name="sparkles" size={12} color={colors.primary} />
              <Text style={styles.landlordTagText}>Landlord & Agent Portal</Text>
            </View>
            <Text style={styles.landlordTitle}>Have a house to lease?</Text>
            <Text style={styles.landlordSubtitle}>
              List your properties to reach thousands of verified tenants across Nigeria.
            </Text>
          </View>
          <Button
            title="List Property"
            variant="primary"
            size="sm"
            onPress={() =>
              Alert.alert(
                'Landlord Listing',
                'Landlord listing management features will be active in the Landlord Portal phase.'
              )
            }
          />
        </View>

        {/* Account Settings Section */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>Account & Preferences</Text>
          <View style={styles.settingsGroup}>
            {renderSettingItem(
              'user',
              'Personal Information',
              'Manage your profile details and contact information'
            )}
            {renderSettingItem(
              'heart',
              'Saved Searches & Alerts',
              'Instant notifications for new properties in your target area'
            )}
            {renderSettingItem(
              'settings',
              'Appearance',
              'Tap to cycle System, Light, or Dark theme',
              appearanceBadge,
              cycleAppearance
            )}
          </View>
        </View>

        {/* Support & Legal Section */}
        <View style={styles.section}>
          <Text style={styles.sectionHeader}>Support & Safety</Text>
          <View style={styles.settingsGroup}>
            {renderSettingItem(
              'shield',
              'Tenant Protection & Safety',
              'Verified inspections, scam prevention tips'
            )}
            {renderSettingItem(
              'mail',
              'Help Center & Support',
              'Chat with House Rental concierge team'
            )}
            {renderSettingItem(
              'sparkles',
              'Privacy Policy & Terms of Service',
              'How your tenancy data is handled'
            )}
          </View>
        </View>

        {/* Logout Action */}
        <View style={styles.logoutContainer}>
          <Button
            title="Log Out"
            variant="outline"
            size="lg"
            leftIcon={<Icon name="log-out" size={18} color={colors.error} />}
            onPress={handleLogout}
            style={styles.logoutButton}
            textStyle={{ color: colors.error }}
          />
          <Text style={styles.versionText}>House Rental v1.0.0 (Phase 2 Frontend)</Text>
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
  scrollContent: {
    paddingBottom: spacing['4xl'],
  },
  headerCard: {
    backgroundColor: colors.surface,
    alignItems: 'center',
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    ...shadows.subtle,
  },
  avatarLarge: {
    position: 'relative',
    width: 80,
    height: 80,
    borderRadius: radius.pill,
    backgroundColor: colors.accentWarm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.primary,
    marginBottom: spacing.md,
  },
  avatarLargeText: {
    ...typography.h1,
    fontSize: 26,
    color: colors.onAccentWarm,
  },
  verifiedCheck: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySolid,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  userName: {
    ...typography.h2,
    color: colors.textPrimary,
  },
  userEmail: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: 2,
  },
  roleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  phoneText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  statsGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    marginTop: spacing.lg,
    paddingVertical: spacing.md,
    width: '100%',
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    ...typography.h3,
    color: colors.primary,
    fontWeight: '700',
  },
  statLabel: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
    fontSize: 11,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.border,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.successSurface,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.success,
  },
  feedbackText: {
    ...typography.caption,
    color: colors.success,
    flex: 1,
  },
  landlordBanner: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    backgroundColor: colors.primarySurface,
    borderRadius: radius.card,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.primaryLight,
    gap: spacing.sm,
  },
  landlordBannerText: {
    gap: 4,
  },
  landlordTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  landlordTagText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
    fontSize: 11,
    textTransform: 'uppercase',
  },
  landlordTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    fontSize: 16,
  },
  landlordSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  section: {
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  sectionHeader: {
    ...typography.label,
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.xs,
    fontSize: 12,
  },
  settingsGroup: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.card,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  settingIconContainer: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  settingTextContainer: {
    flex: 1,
  },
  settingTitle: {
    ...typography.bodySemiBold,
    color: colors.textPrimary,
  },
  settingSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
    fontSize: 12,
  },
  badgePill: {
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.pill,
    marginRight: spacing.xs,
  },
  badgePillText: {
    ...typography.caption,
    color: colors.textMuted,
    fontSize: 11,
  },
  logoutContainer: {
    marginTop: spacing['2xl'],
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.sm,
  },
  logoutButton: {
    borderColor: colors.error,
  },
  versionText: {
    ...typography.caption,
    color: colors.textMuted,
    fontSize: 11,
  },
});
