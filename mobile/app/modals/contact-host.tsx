import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { ThemeShadows } from '../../src/theme/shadows';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { Icon } from '../../src/components/ui/Icon';
import { Button } from '../../src/components/ui/Button';
import { Input } from '../../src/components/ui/Input';
import { ErrorState } from '../../src/components/ui/ErrorState';
import { propertyService } from '../../src/services/api/propertyService';
import { HostContactInfo } from '../../src/types/contact.types';
import { useAuth } from '../../src/context/AuthContext';
import { contactInquirySchema } from '../../src/utils/validation/contact.schemas';
import { safeBack } from '../../src/utils/navigation';

export default function ContactHostModal() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { propertyId } = useLocalSearchParams<{ propertyId: string }>();
  const { user } = useAuth();

  const [contactInfo, setContactInfo] = useState<HostContactInfo | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Form State
  const [message, setMessage] = useState<string>('');
  const [phone, setPhone] = useState<string>(user?.phone || '');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  // Fetch permitted contact information
  const loadContactInfo = useCallback(async () => {
    if (!propertyId) {
      setFetchError('Property ID is required');
      setIsLoading(false);
      return;
    }

    if (!user) {
      setFetchError('Please sign in to contact property hosts');
      setIsLoading(false);
      return;
    }

    if (user.role !== 'TENANT' && user.role !== 'ADMIN') {
      setFetchError('Only tenants can submit property inquiries');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setFetchError(null);

    const res = await propertyService.getPropertyContactInfo(propertyId);

    if (res.success && res.data) {
      setContactInfo(res.data);
    } else {
      setFetchError(res.error?.message || 'Unable to retrieve host contact information');
    }

    setIsLoading(false);
  }, [propertyId, user]);

  useEffect(() => {
    loadContactInfo();
  }, [loadContactInfo]);

  // Handle Form Submission
  const handleSubmit = async () => {
    if (isSubmitting || !propertyId) return;

    setValidationError(null);
    setSubmitError(null);

    // Validate using Zod schema
    const validationResult = contactInquirySchema.safeParse({
      message,
      phone: phone.trim() ? phone.trim() : undefined,
    });

    if (!validationResult.success) {
      const firstIssue = validationResult.error.issues[0];
      setValidationError(firstIssue.message);
      return;
    }

    setIsSubmitting(true);

    const res = await propertyService.contactHost(propertyId, {
      message: message.trim(),
      phone: phone.trim() ? phone.trim() : undefined,
    });

    setIsSubmitting(false);

    if (res.success) {
      setIsSuccess(true);
    } else {
      setSubmitError(res.error?.message || 'Failed to submit inquiry. Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Header Bar */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Contact Host</Text>
          <TouchableOpacity
            testID="contact-modal-close"
            style={styles.closeButton}
            onPress={() => safeBack(router, '/')}
            accessibilityRole="button"
            accessibilityLabel="Close contact modal"
          >
            <Icon name="x" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* 1. Loading State */}
        {isLoading && (
          <View style={styles.centerContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Retrieving host information...</Text>
          </View>
        )}

        {/* 2. Fetch Error State */}
        {!isLoading && fetchError && (
          <View style={styles.centerContainer}>
            <ErrorState
              title="Unable to Contact Host"
              message={fetchError}
              onRetry={loadContactInfo}
            />
          </View>
        )}

        {/* 3. Success Confirmation State */}
        {!isLoading && isSuccess && (
          <View style={styles.successContainer}>
            <View style={styles.successIconCircle}>
              <Icon name="check" size={36} color={colors.onPrimarySolid} />
            </View>
            <Text style={styles.successTitle}>Inquiry Sent! 🎉</Text>
            <Text style={styles.successMessage}>
              Your message regarding "{contactInfo?.propertyTitle || 'this property'}" has been
              delivered to {contactInfo?.host.name || 'the host'}. They will receive an in-app
              notification and can respond directly to you.
            </Text>
            <Button
              title="Done"
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => safeBack(router, '/')}
              style={styles.successDoneButton}
            />
          </View>
        )}

        {/* 4. Form View (Permitted Host Contact Info & Inquiry Form) */}
        {!isLoading && !fetchError && !isSuccess && contactInfo && (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Host Identity Card */}
            <View style={styles.hostCard}>
              <View style={styles.hostAvatar}>
                <Icon name="user" size={24} color={colors.primary} />
              </View>
              <View style={styles.hostInfo}>
                <View style={styles.hostNameRow}>
                  <Text style={styles.hostName}>{contactInfo.host.name}</Text>
                  <View style={styles.roleBadge}>
                    <Text style={styles.roleBadgeText}>
                      {contactInfo.host.role === 'LANDLORD' ? 'Property Owner' : 'Agent'}
                    </Text>
                  </View>
                </View>

                {/* Property Context */}
                <Text style={styles.propertyTitle} numberOfLines={1}>
                  {contactInfo.propertyTitle}
                </Text>

                {/* Address Privacy: Display Address Only (Never exactAddress or coordinates) */}
                <View style={styles.locationRow}>
                  <Icon name="map-pin" size={14} color={colors.textMuted} />
                  <Text style={styles.locationText} numberOfLines={1}>
                    {contactInfo.displayAddress}
                  </Text>
                </View>
              </View>
            </View>

            {/* Permitted Contact Channels Notice */}
            <View style={styles.channelNotice}>
              <Icon name="shield" size={16} color={colors.primary} />
              <Text style={styles.channelNoticeText}>
                In-app messaging protects your privacy. Inquiries are routed securely through
                House Rental verified notifications.
              </Text>
            </View>

            {/* Form Fields */}
            <View style={styles.formGroup}>
              <Text style={styles.inputLabel}>
                Your Inquiry <Text style={styles.requiredStar}>*</Text>
              </Text>
              <Input
                placeholder="Ask about availability, inspection dates, or terms..."
                value={message}
                onChangeText={(text) => {
                  setMessage(text);
                  if (validationError) setValidationError(null);
                  if (submitError) setSubmitError(null);
                }}
                multiline
                numberOfLines={4}
                maxLength={1000}
                containerStyle={styles.messageInputWrapper}
                inputStyle={styles.messageInput}
                testID="contact-message-input"
              />
              <View style={styles.counterRow}>
                {validationError ? (
                  <Text style={styles.errorText}>{validationError}</Text>
                ) : (
                  <View />
                )}
                <Text style={styles.counterText}>{message.length} / 1000</Text>
              </View>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.inputLabel}>Callback Phone Number (Optional)</Text>
              <Input
                placeholder="e.g. +234 801 234 5678"
                value={phone}
                onChangeText={(text) => {
                  setPhone(text);
                  if (submitError) setSubmitError(null);
                }}
                keyboardType="phone-pad"
                leftIcon={<Icon name="phone" size={16} color={colors.textMuted} />}
                testID="contact-phone-input"
              />
            </View>

            {submitError && (
              <View style={styles.submitErrorCard}>
                <Icon name="alert-circle" size={16} color={colors.error} />
                <Text style={styles.submitErrorText}>{submitError}</Text>
              </View>
            )}

            {/* Action Button */}
            <Button
              title="Send Inquiry"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isSubmitting}
              disabled={isSubmitting || message.trim().length === 0}
              onPress={handleSubmit}
              style={styles.submitButton}
              testID="contact-submit-button"
            />
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  keyboardView: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    ...typography.h2,
    fontSize: 20,
    color: colors.textPrimary,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.accentWarm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
  },
  loadingText: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
  scrollContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing['4xl'],
  },
  hostCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    backgroundColor: colors.background,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  hostAvatar: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.accentWarm,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  hostInfo: {
    flex: 1,
  },
  hostNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  hostName: {
    ...typography.bodySemiBold,
    fontWeight: '700',
    color: colors.textPrimary,
    marginRight: spacing.sm,
  },
  roleBadge: {
    backgroundColor: colors.primarySurface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  roleBadgeText: {
    ...typography.caption,
    fontSize: 10,
    fontWeight: '600',
    color: colors.primary,
  },
  propertyTitle: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  locationText: {
    ...typography.caption,
    color: colors.textMuted,
    marginLeft: 4,
  },
  channelNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accentWarm,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.xl,
  },
  channelNoticeText: {
    ...typography.caption,
    color: colors.textPrimary,
    marginLeft: spacing.sm,
    flex: 1,
    lineHeight: 18,
  },
  formGroup: {
    marginBottom: spacing.lg,
  },
  inputLabel: {
    ...typography.bodySemiBold,
    fontSize: 14,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  requiredStar: {
    color: colors.error,
  },
  messageInputWrapper: {
    marginBottom: 0,
  },
  messageInput: {
    minHeight: 100,
    textAlignVertical: 'top',
    paddingTop: spacing.sm,
  },
  counterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
  },
  counterText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  submitErrorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.errorSurface,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.error,
    marginBottom: spacing.lg,
  },
  submitErrorText: {
    ...typography.caption,
    color: colors.error,
    marginLeft: spacing.sm,
    flex: 1,
  },
  submitButton: {
    marginTop: spacing.sm,
  },
  successContainer: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    justifyContent: 'center',
    alignItems: 'center',
  },
  successIconCircle: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    backgroundColor: colors.successSolid,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.lg,
    ...shadows.subtle,
  },
  successTitle: {
    ...typography.h1,
    fontSize: 24,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
    textAlign: 'center',
  },
  successMessage: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing['2xl'],
  },
  successDoneButton: {
    width: '100%',
  },
});
