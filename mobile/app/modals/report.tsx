import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { Icon } from '../../src/components/ui/Icon';
import { Input } from '../../src/components/ui/Input';
import { Button } from '../../src/components/ui/Button';
import { reportService } from '../../src/services/api/reportService';
import { createReportSchema } from '../../src/utils/validation/report.schemas';
import { ReportReason, REPORT_REASONS } from '../../src/types/report.types';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';

const REASON_LABELS: Record<ReportReason, { title: string; description: string }> = {
  FRAUD: {
    title: 'Fraud / Financial Scam',
    description: 'Suspicious payment demands, fake landlord, or monetary deception',
  },
  SPAM: {
    title: 'Spam or Misleading',
    description: 'Repeated unwanted messages, ads, or deceptive information',
  },
  HARASSMENT: {
    title: 'Harassment or Threat',
    description: 'Abusive language, intimidation, discrimination, or stalking',
  },
  INAPPROPRIATE_CONTENT: {
    title: 'Inappropriate Content',
    description: 'Offensive images, hate speech, or explicit material',
  },
  INACCURATE_INFORMATION: {
    title: 'Inaccurate Listing Details',
    description: 'Wrong price, incorrect location, fake photos, or misleading specs',
  },
  UNAVAILABLE_LISTING: {
    title: 'Unavailable / Already Rented',
    description: 'Property is no longer available on the rental market',
  },
  IMPERSONATION: {
    title: 'Impersonation',
    description: 'Pretending to be someone else or unauthorized property listing',
  },
  OTHER: {
    title: 'Other Violation',
    description: 'Any other violation of House Rental terms or community rules',
  },
};

export default function AbuseReportModal() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const params = useLocalSearchParams<{
    targetType: 'PROPERTY' | 'USER';
    targetId: string;
    targetTitle?: string;
  }>();

  const { targetType = 'PROPERTY', targetId, targetTitle } = params;

  const [selectedReason, setSelectedReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!selectedReason) {
      setFormError('Please select a reason for reporting.');
      return;
    }

    if (!targetId) {
      Alert.alert('Error', 'Invalid report target ID.');
      return;
    }

    setFormError(null);

    const payload = {
      ...(targetType === 'PROPERTY' ? { propertyId: targetId } : { reportedUserId: targetId }),
      reason: selectedReason,
      description: description.trim(),
    };

    // Client-side Zod validation
    const validation = createReportSchema.safeParse(payload);
    if (!validation.success) {
      const msg = validation.error.errors[0]?.message || 'Please check your report input.';
      setFormError(msg);
      Alert.alert('Validation Error', msg);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await reportService.createReport(validation.data);

      if (res.success) {
        Alert.alert(
          'Report Submitted',
          'Thank you for reporting this issue. Our trust & safety team will investigate and take appropriate action.',
          [
            {
              text: 'OK',
              onPress: () => router.back(),
            },
          ]
        );
      } else {
        const errorStatus = res.error?.status;
        const errorMsg = res.error?.message;

        if (errorStatus === 409) {
          Alert.alert(
            'Duplicate Report',
            'You already have an active report for this listing. Our team is actively reviewing it.'
          );
        } else if (errorStatus === 429) {
          Alert.alert(
            'Limit Exceeded',
            'You have submitted too many reports recently. Please try again later.'
          );
        } else {
          Alert.alert('Report Failed', errorMsg || 'Could not submit report. Please try again.');
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unexpected network error';
      Alert.alert('Submission Error', msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Top Header Bar */}
      <View style={styles.topBar}>
        <Text style={styles.topBarTitle}>
          Report {targetType === 'PROPERTY' ? 'Listing' : 'User'}
        </Text>
        <TouchableOpacity
          style={styles.closeButton}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="x" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardContainer}
      >
        <ScrollView
          style={styles.container}
          contentContainerStyle={styles.contentContainer}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Target Preview Banner */}
          <View style={styles.targetBanner}>
            <Icon
              name={targetType === 'PROPERTY' ? 'home' : 'user'}
              size={18}
              color={colors.primary}
            />
            <View style={styles.targetTextGroup}>
              <Text style={styles.targetTypeLabel}>
                Reporting {targetType === 'PROPERTY' ? 'Property' : 'User'}
              </Text>
              {targetTitle ? (
                <Text style={styles.targetTitle} numberOfLines={1}>
                  {targetTitle}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Section 1: Reason Selector */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Select a Reason *</Text>
            <Text style={styles.sectionSubtitle}>
              Help us understand what is wrong with this {targetType.toLowerCase()}.
            </Text>

            <View style={styles.reasonsList}>
              {REPORT_REASONS.map((reason) => {
                const isSelected = selectedReason === reason;
                const info = REASON_LABELS[reason];

                return (
                  <TouchableOpacity
                    key={reason}
                    style={[styles.reasonCard, isSelected && styles.reasonCardSelected]}
                    onPress={() => {
                      setSelectedReason(reason);
                      setFormError(null);
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={styles.radioOuter}>
                      {isSelected && <View style={styles.radioInner} />}
                    </View>
                    <View style={styles.reasonTextGroup}>
                      <Text
                        style={[styles.reasonTitle, isSelected && styles.reasonTitleSelected]}
                      >
                        {info.title}
                      </Text>
                      <Text style={styles.reasonDescription}>{info.description}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Section 2: Description */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Additional Details (Optional)</Text>
            <Text style={styles.sectionSubtitle}>
              Provide specific context, quotes, or details that will help our moderation team
              investigate (max 2,000 characters).
            </Text>

            <Input
              placeholder="Explain the issue in detail..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              maxLength={2000}
              style={styles.descriptionInput}
            />
            <Text style={styles.charCounter}>{description.length} / 2,000</Text>
          </View>

          {formError && (
            <View style={styles.errorNotice}>
              <Icon name="alert-circle" size={16} color={colors.error} />
              <Text style={styles.errorNoticeText}>{formError}</Text>
            </View>
          )}

          {/* Trust & Safety Assurance */}
          <View style={styles.safetyNotice}>
            <Icon name="shield" size={16} color={colors.primary} />
            <Text style={styles.safetyNoticeText}>
              Your report is confidential. The reported user will not be notified of who submitted
              this report.
            </Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionRow}>
            <Button
              title="Cancel"
              variant="outline"
              size="lg"
              onPress={() => router.back()}
              style={styles.cancelBtn}
            />
            <Button
              title="Submit Report"
              variant="primary"
              size="lg"
              onPress={handleSubmit}
              isLoading={isSubmitting}
              disabled={isSubmitting || !selectedReason}
              style={styles.submitBtn}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  topBarTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  keyboardContainer: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.lg,
    paddingBottom: spacing['4xl'],
  },
  targetBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primarySurface,
    padding: spacing.md,
    borderRadius: radius.card,
    marginBottom: spacing.xl,
  },
  targetTextGroup: {
    marginLeft: spacing.md,
    flex: 1,
  },
  targetTypeLabel: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  targetTitle: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
    marginTop: 2,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  sectionSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.md,
    lineHeight: 18,
  },
  reasonsList: {
    gap: spacing.sm,
  },
  reasonCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  reasonCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySurface,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    marginRight: spacing.md,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  reasonTextGroup: {
    flex: 1,
  },
  reasonTitle: {
    ...typography.body,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 2,
  },
  reasonTitleSelected: {
    color: colors.primary,
  },
  reasonDescription: {
    ...typography.caption,
    color: colors.textMuted,
    lineHeight: 16,
  },
  descriptionInput: {
    minHeight: 100,
    textAlignVertical: 'top',
  },
  charCounter: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'right',
    marginTop: 4,
  },
  errorNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.errorSurface,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.lg,
    gap: spacing.xs,
  },
  errorNoticeText: {
    ...typography.caption,
    color: colors.error,
    fontWeight: '600',
    flex: 1,
  },
  safetyNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    borderRadius: radius.card,
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  safetyNoticeText: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.md,
  },
  cancelBtn: {
    flex: 1,
    marginRight: spacing.sm,
  },
  submitBtn: {
    flex: 1.5,
  },
});
