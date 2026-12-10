import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { Icon } from '../../src/components/ui/Icon';
import { Button } from '../../src/components/ui/Button';
import { Input } from '../../src/components/ui/Input';
import { useAuth } from '../../src/context/AuthContext';
import { useViewingRequests } from '../../src/context/ViewingRequestsContext';
import { createViewingRequestSchema } from '../../src/utils/validation/viewing-request.schemas';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { safeBack } from '../../src/utils/navigation';

// Time slot options
const TIME_SLOTS = [
  { label: '09:00 AM', hour: 9, minute: 0 },
  { label: '11:00 AM', hour: 11, minute: 0 },
  { label: '01:00 PM', hour: 13, minute: 0 },
  { label: '03:00 PM', hour: 15, minute: 0 },
  { label: '05:00 PM', hour: 17, minute: 0 },
];

export default function RequestViewingModal() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { propertyId, propertyTitle, displayAddress } = useLocalSearchParams<{
    propertyId: string;
    propertyTitle?: string;
    displayAddress?: string;
  }>();
  const { user } = useAuth();
  const { createRequest } = useViewingRequests();

  // Generate the next 14 upcoming selectable days (strictly in the future)
  const selectableDates = useMemo(() => {
    const dates = [];
    const now = new Date();
    // Start tomorrow to avoid past time conflicts today
    for (let i = 1; i <= 14; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      dates.push(d);
    }
    return dates;
  }, []);

  const [selectedDateIndex, setSelectedDateIndex] = useState<number>(0);
  const [selectedTimeSlotIndex, setSelectedTimeSlotIndex] = useState<number>(0);
  const [message, setMessage] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  const selectedDate = selectableDates[selectedDateIndex];
  const selectedSlot = TIME_SLOTS[selectedTimeSlotIndex];

  // Calculate formatted date/time strings
  const formattedSelectedDate = useMemo(() => {
    if (!selectedDate) return '';
    return selectedDate.toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
  }, [selectedDate]);

  const handleSubmit = async () => {
    if (!propertyId || isSubmitting) return;

    setErrorMessage(null);

    if (!user) {
      setErrorMessage('Please sign in to schedule a property viewing.');
      return;
    }

    if (user.role !== 'TENANT') {
      setErrorMessage('Only tenant accounts can request property viewings.');
      return;
    }

    // Build UTC ISO 8601 string
    const targetDate = new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate(),
      selectedSlot.hour,
      selectedSlot.minute,
      0
    );

    const isoString = targetDate.toISOString();

    // Validate with Zod schema
    const validation = createViewingRequestSchema.safeParse({
      propertyId,
      requestedAt: isoString,
      message: message.trim() ? message.trim() : undefined,
    });

    if (!validation.success) {
      setErrorMessage(validation.error.issues[0]?.message || 'Invalid booking details');
      return;
    }

    setIsSubmitting(true);

    const result = await createRequest({
      propertyId,
      requestedAt: isoString,
      message: message.trim() ? message.trim() : undefined,
    });

    setIsSubmitting(false);

    if (result.success) {
      setIsSuccess(true);
    } else {
      setErrorMessage(result.error || 'Failed to submit viewing request');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Schedule a Tour</Text>
          <TouchableOpacity
            testID="close-request-viewing-modal"
            style={styles.closeButton}
            onPress={() => safeBack(router, '/')}
            accessibilityRole="button"
            accessibilityLabel="Close scheduling modal"
          >
            <Icon name="x" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        {/* 1. Success State */}
        {isSuccess ? (
          <View style={styles.successContainer}>
            <View style={styles.successIconCircle}>
              <Icon name="check" size={36} color={colors.onPrimarySolid} />
            </View>
            <Text style={styles.successTitle}>Viewing Requested! 🎉</Text>
            <Text style={styles.successSubtitle}>
              Your viewing request for{' '}
              <Text style={styles.boldText}>{propertyTitle || 'this property'}</Text> on{' '}
              <Text style={styles.boldText}>
                {formattedSelectedDate} at {selectedSlot.label}
              </Text>{' '}
              has been submitted. The host will review and confirm your inspection.
            </Text>

            <View style={styles.privacyNoticeCard}>
              <Icon name="shield" size={16} color={colors.primary} />
              <Text style={styles.privacyNoticeText}>
                The exact street address and host direct phone will unlock in your Requests tab
                once the host accepts.
              </Text>
            </View>

            <Button
              title="View My Requests"
              variant="primary"
              size="lg"
              fullWidth
              onPress={() => {
                safeBack(router, '/');
                router.push('/(tenant)/(tabs)/requests');
              }}
              style={styles.actionBtnSpacing}
            />

            <Button
              title="Done"
              variant="outline"
              size="lg"
              fullWidth
              onPress={() => safeBack(router, '/')}
            />
          </View>
        ) : (
          /* 2. Form State */
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Property Summary Pill */}
            <View style={styles.propertySummaryCard}>
              <Icon name="home" size={18} color={colors.primary} />
              <View style={styles.propertyTextWrap}>
                <Text style={styles.propertyTitleText} numberOfLines={1}>
                  {propertyTitle || 'Selected Property'}
                </Text>
                <Text style={styles.propertyLocationText} numberOfLines={1}>
                  {displayAddress || 'Lagos, Nigeria'}
                </Text>
              </View>
            </View>

            {/* Date Selection */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Select Date</Text>
              <Text style={styles.sectionSubtitle}>Choose an upcoming day for your inspection tour</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.dateChipsScroll}
              >
                {selectableDates.map((date, index) => {
                  const isSelected = selectedDateIndex === index;
                  const dayName = date.toLocaleDateString('en-GB', { weekday: 'short' });
                  const dayNum = date.getDate();
                  const monthName = date.toLocaleDateString('en-GB', { month: 'short' });

                  return (
                    <TouchableOpacity
                      key={date.toISOString()}
                      testID={`date-chip-${index}`}
                      style={[styles.dateChip, isSelected && styles.dateChipSelected]}
                      onPress={() => setSelectedDateIndex(index)}
                      accessibilityRole="button"
                      accessibilityLabel={`${dayName}, ${dayNum} ${monthName}`}
                    >
                      <Text
                        style={[
                          styles.dateChipDayName,
                          isSelected && styles.dateChipTextSelected,
                        ]}
                      >
                        {dayName}
                      </Text>
                      <Text
                        style={[
                          styles.dateChipDayNum,
                          isSelected && styles.dateChipTextSelected,
                        ]}
                      >
                        {dayNum}
                      </Text>
                      <Text
                        style={[
                          styles.dateChipMonth,
                          isSelected && styles.dateChipTextSelected,
                        ]}
                      >
                        {monthName}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {/* Time Slot Selection */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Select Time Slot</Text>
              <Text style={styles.sectionSubtitle}>Standard inspection windows</Text>
              <View style={styles.timeSlotsGrid}>
                {TIME_SLOTS.map((slot, index) => {
                  const isSelected = selectedTimeSlotIndex === index;
                  return (
                    <TouchableOpacity
                      key={slot.label}
                      testID={`time-slot-${index}`}
                      style={[styles.timeSlotPill, isSelected && styles.timeSlotPillSelected]}
                      onPress={() => setSelectedTimeSlotIndex(index)}
                      accessibilityRole="button"
                      accessibilityLabel={slot.label}
                    >
                      <Icon
                        name="clock"
                        size={14}
                        color={isSelected ? colors.onPrimarySolid : colors.textPrimary}
                      />
                      <Text
                        style={[
                          styles.timeSlotText,
                          isSelected && styles.timeSlotTextSelected,
                        ]}
                      >
                        {slot.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Optional Tenant Message */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Message to Host (Optional)</Text>
              <Input
                placeholder="Let the host know if you have specific questions or requirements..."
                value={message}
                onChangeText={(t) => {
                  setMessage(t);
                  if (errorMessage) setErrorMessage(null);
                }}
                multiline
                numberOfLines={3}
                maxLength={1000}
                containerStyle={styles.messageInputWrapper}
                testID="booking-message-input"
              />
              <Text style={styles.charCount}>{message.length} / 1000</Text>
            </View>

            {/* Error Banner */}
            {errorMessage && (
              <View style={styles.errorBanner}>
                <Icon name="alert-circle" size={16} color={colors.error} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            )}

            {/* Submit Action */}
            <Button
              title="Confirm & Request Tour"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isSubmitting}
              disabled={isSubmitting}
              onPress={handleSubmit}
              style={styles.submitBtn}
              testID="submit-viewing-request-btn"
            />
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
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
    padding: spacing.xs,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing['4xl'],
  },
  propertySummaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.lg,
  },
  propertyTextWrap: {
    flex: 1,
  },
  propertyTitleText: {
    ...typography.bodySemiBold,
    color: colors.textPrimary,
  },
  propertyLocationText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    ...typography.h3,
    fontSize: 16,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  sectionSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  dateChipsScroll: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  dateChip: {
    width: 68,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateChipSelected: {
    backgroundColor: colors.primarySolid,
    borderColor: colors.primarySolid,
  },
  dateChipDayName: {
    ...typography.caption,
    color: colors.textMuted,
    textTransform: 'uppercase',
  },
  dateChipDayNum: {
    ...typography.h2,
    fontSize: 20,
    color: colors.textPrimary,
    marginVertical: 2,
  },
  dateChipMonth: {
    ...typography.caption,
    color: colors.textMuted,
  },
  dateChipTextSelected: {
    color: colors.onPrimarySolid,
  },
  timeSlotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  timeSlotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  timeSlotPillSelected: {
    backgroundColor: colors.primarySolid,
    borderColor: colors.primarySolid,
  },
  timeSlotText: {
    ...typography.body,
    fontSize: 13,
    color: colors.textPrimary,
  },
  timeSlotTextSelected: {
    color: colors.onPrimarySolid,
    fontFamily: typography.bodySemiBold.fontFamily,
  },
  messageInputWrapper: {
    marginTop: spacing.xs,
  },
  charCount: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'right',
    marginTop: 4,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.errorSurface,
    padding: spacing.md,
    borderRadius: radius.sm,
    marginBottom: spacing.lg,
  },
  errorText: {
    ...typography.body,
    fontSize: 13,
    color: colors.error,
    flex: 1,
  },
  submitBtn: {
    marginTop: spacing.md,
  },
  successContainer: {
    flex: 1,
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.successSolid,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  successTitle: {
    ...typography.h1,
    fontSize: 24,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  successSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.xl,
    lineHeight: 22,
  },
  boldText: {
    fontFamily: typography.bodySemiBold.fontFamily,
    color: colors.textPrimary,
  },
  privacyNoticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing['2xl'],
  },
  privacyNoticeText: {
    ...typography.caption,
    color: colors.textPrimary,
    flex: 1,
    lineHeight: 18,
  },
  actionBtnSpacing: {
    marginBottom: spacing.md,
  },
});
