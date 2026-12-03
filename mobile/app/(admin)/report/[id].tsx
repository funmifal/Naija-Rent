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
import { reportService } from '../../../src/services/api/reportService';
import { AdminReportDetailsResponse, ReportStatus } from '../../../src/types/report.types';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';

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

export default function AdminReportDetailScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();

  const [report, setReport] = useState<AdminReportDetailsResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Resolution modal state
  const [resolutionModalVisible, setResolutionModalVisible] = useState(false);
  const [targetStatus, setTargetStatus] = useState<'RESOLVED' | 'DISMISSED'>('RESOLVED');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);

  const fetchReport = useCallback(async () => {
    if (!id) return;
    setIsLoading(true);
    setError(null);

    try {
      const res = await reportService.getAdminReportDetails(id);
      if (res.success && res.data) {
        setReport(res.data);
      } else {
        setError(res.error?.message || 'Failed to load report details');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error loading report details';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <LoadingIndicator size="large" />
          <Text style={styles.loadingText}>Loading report details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !report) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <Icon name="alert-circle" size={40} color={colors.error} />
          <Text style={styles.errorTitle}>Report Not Found</Text>
          <Text style={styles.errorSubtitle}>{error || 'The requested abuse report could not be found.'}</Text>
          <Button title="Back to Queue" onPress={() => router.back()} style={{ marginTop: spacing.md }} />
        </View>
      </SafeAreaView>
    );
  }

  const isTerminal = report.status === 'RESOLVED' || report.status === 'DISMISSED';

  const handleMoveToReview = async () => {
    setIsSubmittingAction(true);
    try {
      const res = await reportService.updateAdminReportStatus(report.id, {
        status: 'UNDER_REVIEW',
      });

      if (res.success) {
        Alert.alert('Status Updated', 'Report moved to Under Review.');
        fetchReport();
      } else {
        Alert.alert('Update Failed', res.error?.message || 'Could not update report status.');
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unexpected error');
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const openResolutionModal = (status: 'RESOLVED' | 'DISMISSED') => {
    setTargetStatus(status);
    setResolutionNotes('');
    setResolutionModalVisible(true);
  };

  const handleResolutionSubmit = async () => {
    setIsSubmittingAction(true);
    try {
      const res = await reportService.updateAdminReportStatus(report.id, {
        status: targetStatus,
        resolutionNotes: resolutionNotes.trim() || undefined,
      });

      if (res.success) {
        setResolutionModalVisible(false);
        Alert.alert(
          'Report Updated',
          `Report marked as ${targetStatus}. The reporting user has been notified.`
        );
        fetchReport();
      } else {
        Alert.alert('Update Failed', res.error?.message || 'Could not finalize report.');
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unexpected error');
    } finally {
      setIsSubmittingAction(false);
    }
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
        <Text style={styles.topBarTitle}>Report Details</Text>
        <View style={styles.backButtonPlaceholder} />
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Overview Header Card */}
        <View style={styles.overviewCard}>
          <View style={styles.cardHeader}>
            <View style={styles.targetTypeBadge}>
              <Icon
                name={report.targetType === 'PROPERTY' ? 'home' : 'user'}
                size={12}
                color={colors.primary}
              />
              <Text style={styles.targetTypeText}>{report.targetType} REPORT</Text>
            </View>
            <StatusBadge
              status={getReportStatusVariant(report.status)}
              label={report.status.replace('_', ' ')}
            />
          </View>

          <View style={styles.reasonTagRow}>
            <View style={styles.reasonTag}>
              <Text style={styles.reasonTagText}>{report.reason.replace(/_/g, ' ')}</Text>
            </View>
            <Text style={styles.timestampText}>
              {new Date(report.createdAt).toLocaleString('en-NG', {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}
            </Text>
          </View>

          <View style={styles.descriptionBox}>
            <Text style={styles.descriptionLabel}>Reporter Statement:</Text>
            <Text style={styles.descriptionBody}>
              {report.description ? `"${report.description}"` : 'No additional details provided.'}
            </Text>
          </View>
        </View>

        {/* Target Details Card */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Reported Target: {report.targetType === 'PROPERTY' ? 'Property Listing' : 'User Account'}
          </Text>

          {report.targetType === 'PROPERTY' && report.property ? (
            <View style={styles.targetCard}>
              <View style={styles.propTopRow}>
                {report.property.images?.[0]?.imageUrl ? (
                  <Image
                    source={{ uri: report.property.images[0].imageUrl }}
                    style={styles.propImage}
                  />
                ) : (
                  <View style={[styles.propImage, styles.propImageEmpty]}>
                    <Icon name="home" size={24} color={colors.textMuted} />
                  </View>
                )}
                <View style={styles.propMain}>
                  <Text style={styles.propTitle} numberOfLines={2}>
                    {report.property.title}
                  </Text>
                  <Text style={styles.propLocation} numberOfLines={1}>
                    {report.property.neighborhood}, {report.property.city}
                  </Text>
                  <Text style={styles.propPrice}>
                    ₦{report.property.price.toLocaleString()} / {report.property.rentalPeriod.toLowerCase()}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.ownerRow}>
                <Text style={styles.ownerLabel}>Listing Owner:</Text>
                <Text style={styles.ownerValue}>
                  {report.property.owner.name} ({report.property.owner.email})
                </Text>
              </View>

              <Button
                title="View Live Listing Details"
                variant="outline"
                size="sm"
                onPress={() =>
                  router.push({
                    pathname: '/property/[id]',
                    params: { id: report.property!.id },
                  })
                }
                style={{ marginTop: spacing.sm }}
              />
            </View>
          ) : report.targetType === 'USER' && report.reportedUser ? (
            <View style={styles.targetCard}>
              <View style={styles.userRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {report.reportedUser.name
                      .split(' ')
                      .map((p) => p[0])
                      .join('')
                      .substring(0, 2)
                      .toUpperCase()}
                  </Text>
                </View>
                <View style={styles.userMain}>
                  <Text style={styles.userName}>{report.reportedUser.name}</Text>
                  <Text style={styles.userEmail}>{report.reportedUser.email}</Text>
                  <View style={styles.badgeRow}>
                    <View style={styles.roleTag}>
                      <Text style={styles.roleTagText}>{report.reportedUser.role}</Text>
                    </View>
                    {report.reportedUser.isSuspended ? (
                      <StatusBadge status="rejected" label="Suspended" />
                    ) : (
                      <StatusBadge status="available" label="Active" />
                    )}
                  </View>
                </View>
              </View>

              <Button
                title="Inspect User in Directory"
                variant="outline"
                size="sm"
                onPress={() =>
                  router.push({
                    pathname: '/(admin)/user/[id]',
                    params: { id: report.reportedUser!.id },
                  })
                }
                style={{ marginTop: spacing.md }}
              />
            </View>
          ) : (
            <View style={styles.targetCard}>
              <Text style={styles.metaLabel}>Target information unavailable or purged.</Text>
            </View>
          )}
        </View>

        {/* Reporter Card */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Reporter Details</Text>
          <View style={styles.reporterCard}>
            <View style={styles.reporterRow}>
              <Icon name="user-check" size={18} color={colors.primary} />
              <View style={{ flex: 1, marginLeft: spacing.sm }}>
                <Text style={styles.reporterName}>{report.reporter.name}</Text>
                <Text style={styles.reporterEmail}>{report.reporter.email}</Text>
              </View>
              <View style={styles.roleTag}>
                <Text style={styles.roleTagText}>{report.reporter.role}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Moderation Actions Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Moderation Actions</Text>

          {isTerminal ? (
            <View style={styles.terminalNotice}>
              <Icon name="check-circle" size={18} color={colors.primary} />
              <Text style={styles.terminalNoticeText}>
                This report is marked as {report.status}. Terminal reports cannot undergo further
                status transitions.
              </Text>
            </View>
          ) : (
            <View style={styles.actionButtonGroup}>
              {report.status === 'PENDING' && (
                <Button
                  title="Move to Under Review"
                  variant="outline"
                  size="lg"
                  onPress={handleMoveToReview}
                  isLoading={isSubmittingAction}
                  disabled={isSubmittingAction}
                  style={styles.actionBtn}
                />
              )}

              <Button
                title="Resolve Report"
                variant="primary"
                size="lg"
                onPress={() => openResolutionModal('RESOLVED')}
                isLoading={isSubmittingAction}
                disabled={isSubmittingAction}
                style={styles.actionBtnSuccess}
              />

              <Button
                title="Dismiss Report"
                variant="outline"
                size="lg"
                onPress={() => openResolutionModal('DISMISSED')}
                isLoading={isSubmittingAction}
                disabled={isSubmittingAction}
                style={styles.actionBtnDismiss}
              />
            </View>
          )}
        </View>
      </ScrollView>

      {/* Resolution Notes Modal */}
      <BottomSheet
        visible={resolutionModalVisible}
        onClose={() => setResolutionModalVisible(false)}
        title={targetStatus === 'RESOLVED' ? 'Resolve Report' : 'Dismiss Report'}
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalWarning}>
            {targetStatus === 'RESOLVED'
              ? 'Marking this report as RESOLVED confirms appropriate corrective or moderation actions were completed. The reporter will be notified.'
              : 'Marking this report as DISMISSED closes the report without taking punitive action. The reporter will be notified.'}
          </Text>

          <Input
            label="Resolution Notes (Optional)"
            placeholder="Document moderation reasoning for audit logs..."
            value={resolutionNotes}
            onChangeText={setResolutionNotes}
            multiline
            numberOfLines={3}
            maxLength={1000}
            style={{ marginBottom: spacing.lg }}
          />

          <View style={styles.modalButtonRow}>
            <Button
              title="Cancel"
              variant="outline"
              size="lg"
              onPress={() => setResolutionModalVisible(false)}
              style={styles.modalCancelBtn}
            />
            <Button
              title={targetStatus === 'RESOLVED' ? 'Confirm Resolve' : 'Confirm Dismiss'}
              variant="primary"
              size="lg"
              onPress={handleResolutionSubmit}
              isLoading={isSubmittingAction}
              disabled={isSubmittingAction}
              style={targetStatus === 'RESOLVED' ? styles.modalConfirmResolveBtn : styles.modalConfirmDismissBtn}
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
    overviewCard: {
      backgroundColor: colors.surface,
      padding: spacing.lg,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.xl,
      ...shadows.card,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    targetTypeBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: colors.primarySurface,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.sm,
    },
    targetTypeText: {
      ...typography.caption,
      fontSize: 10,
      fontWeight: '700',
      color: colors.primary,
    },
    reasonTagRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
    },
    reasonTag: {
      backgroundColor: colors.errorSurface,
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: radius.sm,
    },
    reasonTagText: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.error,
    },
    timestampText: {
      ...typography.caption,
      color: colors.textMuted,
      fontSize: 11,
    },
    descriptionBox: {
      backgroundColor: colors.surfaceMuted,
      padding: spacing.md,
      borderRadius: radius.md,
    },
    descriptionLabel: {
      ...typography.caption,
      color: colors.textMuted,
      fontWeight: '600',
      marginBottom: 4,
    },
    descriptionBody: {
      ...typography.body,
      color: colors.textPrimary,
      lineHeight: 20,
      fontStyle: 'italic',
    },
    section: {
      marginBottom: spacing.xl,
    },
    sectionTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    targetCard: {
      backgroundColor: colors.surface,
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
      ...shadows.card,
    },
    propTopRow: {
      flexDirection: 'row',
    },
    propImage: {
      width: 80,
      height: 80,
      borderRadius: radius.md,
      marginRight: spacing.md,
    },
    propImageEmpty: {
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    propMain: {
      flex: 1,
    },
    propTitle: {
      ...typography.body,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 2,
    },
    propLocation: {
      ...typography.caption,
      color: colors.textMuted,
      marginBottom: 4,
    },
    propPrice: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primary,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: spacing.md,
    },
    ownerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    ownerLabel: {
      ...typography.caption,
      color: colors.textMuted,
    },
    ownerValue: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    userRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    avatar: {
      width: 48,
      height: 48,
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
    },
    userName: {
      ...typography.body,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    userEmail: {
      ...typography.caption,
      color: colors.textMuted,
      marginBottom: 4,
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
    metaLabel: {
      ...typography.caption,
      color: colors.textMuted,
    },
    reporterCard: {
      backgroundColor: colors.surface,
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    reporterRow: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    reporterName: {
      ...typography.body,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    reporterEmail: {
      ...typography.caption,
      color: colors.textMuted,
    },
    terminalNotice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: colors.surfaceMuted,
      padding: spacing.md,
      borderRadius: radius.card,
      gap: spacing.sm,
    },
    terminalNoticeText: {
      ...typography.caption,
      color: colors.textMuted,
      flex: 1,
      lineHeight: 16,
    },
    actionButtonGroup: {
      gap: spacing.sm,
    },
    actionBtn: {
      width: '100%',
    },
    actionBtnSuccess: {
      width: '100%',
      backgroundColor: colors.successSolid,
    },
    actionBtnDismiss: {
      width: '100%',
      borderColor: colors.border,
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
    modalConfirmResolveBtn: {
      flex: 1.5,
      backgroundColor: colors.successSolid,
    },
    modalConfirmDismissBtn: {
      flex: 1.5,
      backgroundColor: colors.primarySolid,
    },
  });
