import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { radius } from '../../../src/theme/radius';
import { ThemeShadows } from '../../../src/theme/shadows';
import { Icon } from '../../../src/components/ui/Icon';
import { Button } from '../../../src/components/ui/Button';
import { Input } from '../../../src/components/ui/Input';
import { StatusBadge, StatusVariant } from '../../../src/components/ui/StatusBadge';
import { LoadingIndicator } from '../../../src/components/ui/LoadingIndicator';
import { BottomSheet } from '../../../src/components/ui/BottomSheet';
import { useAuth } from '../../../src/context/AuthContext';
import { adminService } from '../../../src/services/api/adminService';
import { AdminUserDetailsResponse } from '../../../src/types/admin.types';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';

export default function AdminUserDetailScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user: currentAdmin } = useAuth();

  const [details, setDetails] = useState<AdminUserDetailsResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Suspend modal state
  const [suspendModalVisible, setSuspendModalVisible] = useState(false);
  const [suspendReason, setSuspendReason] = useState('');
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  const fetchUserDetails = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await adminService.getUserDetails(id);
      if (res.success && res.data) {
        setDetails(res.data);
      } else {
        setError(res.error?.message || 'Failed to load user details');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error loading user details';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchUserDetails();
  }, [fetchUserDetails]);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <LoadingIndicator size="large" />
          <Text style={styles.loadingText}>Loading user details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !details) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <Icon name="alert-circle" size={40} color={colors.error} />
          <Text style={styles.errorTitle}>User Not Found</Text>
          <Text style={styles.errorSubtitle}>{error || 'The requested user could not be found.'}</Text>
          <Button title="Back to Directory" onPress={() => router.back()} style={{ marginTop: spacing.md }} />
        </View>
      </SafeAreaView>
    );
  }

  const { user, propertySummary, properties } = details;
  const isSelf = currentAdmin?.id === user.id;

  const handleSuspendSubmit = async () => {
    if (isSelf) {
      Alert.alert('Action Prohibited', 'Administrators cannot suspend their own account.');
      return;
    }

    setIsSubmittingAction(true);
    try {
      const res = await adminService.suspendUser(user.id, {
        reason: suspendReason.trim() || undefined,
      });

      if (res.success) {
        setSuspendModalVisible(false);
        setSuspendReason('');
        Alert.alert(
          'User Suspended',
          `${user.name} has been suspended. All active sessions have been revoked.`
        );
        fetchUserDetails();
      } else {
        Alert.alert('Suspension Failed', res.error?.message || 'Could not suspend user.');
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unexpected error');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleUnsuspend = () => {
    Alert.alert(
      'Unsuspend User',
      `Are you sure you want to restore access for ${user.name}? They will be able to log in immediately.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Unsuspend',
          onPress: async () => {
            setIsSubmittingAction(true);
            try {
              const res = await adminService.unsuspendUser(user.id);
              if (res.success) {
                Alert.alert('Account Restored', `${user.name} is now active.`);
                fetchUserDetails();
              } else {
                Alert.alert('Unsuspend Failed', res.error?.message || 'Could not restore user account.');
              }
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Unexpected error');
            } finally {
              setIsSubmittingAction(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Header Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-left" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>User Details</Text>
        <View style={styles.backButtonPlaceholder} />
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* User Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.profileTopRow}>
            <View style={styles.profileAvatar}>
              <Text style={styles.profileAvatarText}>
                {user.name
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .substring(0, 2)
                  .toUpperCase()}
              </Text>
            </View>

            <View style={styles.profileInfo}>
              <Text style={styles.userNameText}>{user.name}</Text>
              <Text style={styles.userEmailText}>{user.email}</Text>
              <View style={styles.profileBadges}>
                <View style={styles.roleTag}>
                  <Text style={styles.roleTagText}>{user.role}</Text>
                </View>
                {user.isSuspended ? (
                  <StatusBadge status="rejected" label="Suspended" />
                ) : (
                  <StatusBadge status="available" label="Active" />
                )}
              </View>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Phone</Text>
              <Text style={styles.metaValue}>{user.phone || 'Not provided'}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Joined</Text>
              <Text style={styles.metaValue}>
                {new Date(user.createdAt).toLocaleDateString('en-NG', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </Text>
            </View>
          </View>
        </View>

        {/* Administrative Safeguard Warning if Self */}
        {isSelf && (
          <View style={styles.selfNotice}>
            <Icon name="shield" size={16} color={colors.primary} />
            <Text style={styles.selfNoticeText}>
              This is your administrator account. Self-suspension is strictly prohibited by platform
              security safeguards.
            </Text>
          </View>
        )}

        {/* Administrative Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Account Actions</Text>
          {user.isSuspended ? (
            <Button
              title="Unsuspend User Account"
              variant="primary"
              size="lg"
              onPress={handleUnsuspend}
              isLoading={isSubmittingAction}
              disabled={isSubmittingAction}
            />
          ) : (
            <Button
              title="Suspend User Account"
              variant="outline"
              size="lg"
              onPress={() => setSuspendModalVisible(true)}
              isLoading={isSubmittingAction}
              disabled={isSubmittingAction || isSelf}
              style={isSelf ? styles.suspendButtonDisabled : styles.suspendButton}
            />
          )}
        </View>

        {/* Property Portfolio Summary (if applicable) */}
        {propertySummary.total > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Property Portfolio ({propertySummary.total})</Text>

            <View style={styles.propertySummaryPills}>
              <View style={styles.summaryPill}>
                <Text style={styles.summaryPillNum}>{propertySummary.statusCounts.PUBLISHED}</Text>
                <Text style={styles.summaryPillLabel}>Published</Text>
              </View>
              <View style={styles.summaryPill}>
                <Text style={styles.summaryPillNum}>{propertySummary.statusCounts.PENDING_REVIEW}</Text>
                <Text style={styles.summaryPillLabel}>In Review</Text>
              </View>
              <View style={styles.summaryPill}>
                <Text style={styles.summaryPillNum}>{propertySummary.statusCounts.RENTED}</Text>
                <Text style={styles.summaryPillLabel}>Rented</Text>
              </View>
              <View style={styles.summaryPill}>
                <Text style={styles.summaryPillNum}>{propertySummary.statusCounts.DRAFT}</Text>
                <Text style={styles.summaryPillLabel}>Drafts</Text>
              </View>
            </View>

            <View style={styles.propertiesList}>
              {properties.map((prop) => {
                const cover = prop.images.find((img) => img.isCover)?.imageUrl || prop.images[0]?.imageUrl;

                return (
                  <View key={prop.id} style={styles.propertyCard}>
                    {cover ? (
                      <Image source={{ uri: cover }} style={styles.propertyThumb} />
                    ) : (
                      <View style={[styles.propertyThumb, styles.propertyThumbEmpty]}>
                        <Icon name="image" size={18} color={colors.textMuted} />
                      </View>
                    )}
                    <View style={styles.propertyDetails}>
                      <Text style={styles.propTitle} numberOfLines={1}>
                        {prop.title}
                      </Text>
                      <Text style={styles.propLocation} numberOfLines={1}>
                        {prop.neighborhood}, {prop.city}
                      </Text>
                      <View style={styles.propBottomRow}>
                        <Text style={styles.propPrice}>₦{prop.price.toLocaleString()}</Text>
                        <StatusBadge
                          status={prop.status.toLowerCase() as StatusVariant}
                          label={prop.status.replace('_', ' ')}
                        />
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Suspend Confirmation Modal */}
      <BottomSheet
        visible={suspendModalVisible}
        onClose={() => setSuspendModalVisible(false)}
        title="Suspend User Account"
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalWarning}>
            Are you sure you want to suspend {user.name}? This will instantly revoke all their
            authenticated sessions and block them from logging in.
          </Text>

          <Input
            label="Suspension Reason (Optional)"
            placeholder="e.g. Terms violation, multiple fraud complaints..."
            value={suspendReason}
            onChangeText={setSuspendReason}
            multiline
            numberOfLines={3}
            maxLength={500}
            style={{ marginBottom: spacing.lg }}
          />

          <View style={styles.modalButtonRow}>
            <Button
              title="Cancel"
              variant="outline"
              size="lg"
              onPress={() => setSuspendModalVisible(false)}
              style={styles.modalCancelBtn}
            />
            <Button
              title="Confirm Suspension"
              variant="primary"
              size="lg"
              onPress={handleSuspendSubmit}
              isLoading={isSubmittingAction}
              disabled={isSubmittingAction}
              style={styles.modalConfirmBtn}
            />
          </View>
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    centerContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
    },
    loadingText: {
      ...typography.body,
      color: colors.textMuted,
      marginTop: spacing.md,
    },
    errorTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      marginTop: spacing.md,
    },
    errorSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: spacing.xs,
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
    topBarTitle: {
      ...typography.h3,
      color: colors.textPrimary,
    },
    container: {
      flex: 1,
    },
    contentContainer: {
      padding: spacing.lg,
      paddingBottom: spacing['4xl'],
    },
    profileCard: {
      backgroundColor: colors.surface,
      padding: spacing.lg,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.xl,
      ...shadows.card,
    },
    profileTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    profileAvatar: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.md,
    },
    profileAvatarText: {
      ...typography.h2,
      color: colors.primary,
    },
    profileInfo: {
      flex: 1,
    },
    userNameText: {
      ...typography.h3,
      color: colors.textPrimary,
    },
    userEmailText: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 2,
      marginBottom: spacing.xs,
    },
    profileBadges: {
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
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: spacing.md,
    },
    metaGrid: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    metaItem: {
      flex: 1,
    },
    metaLabel: {
      ...typography.caption,
      color: colors.textMuted,
      marginBottom: 2,
    },
    metaValue: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    selfNotice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: colors.primarySurface,
      padding: spacing.md,
      borderRadius: radius.card,
      marginBottom: spacing.xl,
      gap: spacing.sm,
    },
    selfNoticeText: {
      ...typography.caption,
      color: colors.primary,
      flex: 1,
      lineHeight: 16,
      fontWeight: '500',
    },
    section: {
      marginBottom: spacing.xl,
    },
    sectionTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    suspendButton: {
      borderColor: colors.error,
    },
    suspendButtonDisabled: {
      borderColor: colors.error,
      opacity: 0.5,
    },
    propertySummaryPills: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    summaryPill: {
      flex: 1,
      backgroundColor: colors.surface,
      padding: spacing.sm,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    summaryPillNum: {
      ...typography.body,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    summaryPillLabel: {
      ...typography.caption,
      color: colors.textMuted,
      fontSize: 10,
      marginTop: 2,
    },
    propertiesList: {
      gap: spacing.sm,
    },
    propertyCard: {
      flexDirection: 'row',
      backgroundColor: colors.surface,
      padding: spacing.sm,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
    },
    propertyThumb: {
      width: 60,
      height: 60,
      borderRadius: radius.sm,
      marginRight: spacing.sm,
    },
    propertyThumbEmpty: {
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    propertyDetails: {
      flex: 1,
    },
    propTitle: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    propLocation: {
      ...typography.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    propBottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4,
    },
    propPrice: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primary,
    },
    modalContent: {
      paddingBottom: spacing['2xl'],
    },
    modalWarning: {
      ...typography.caption,
      color: colors.textMuted,
      marginBottom: spacing.md,
      lineHeight: 18,
    },
    modalButtonRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginTop: spacing.sm,
    },
    modalCancelBtn: {
      flex: 1,
      marginRight: spacing.sm,
    },
    modalConfirmBtn: {
      flex: 1.5,
      backgroundColor: colors.errorSolid,
    },
  });
