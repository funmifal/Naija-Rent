import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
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
import { StatusBadge, StatusVariant } from '../../src/components/ui/StatusBadge';
import { ErrorState } from '../../src/components/ui/ErrorState';
import { PropertyImage } from '../../src/components/property/PropertyImage';
import { viewingRequestService } from '../../src/services/api/viewingRequest.service';
import { ViewingRequestResponse } from '../../src/types/viewing-request.types';
import { useAuth } from '../../src/context/AuthContext';
import { useViewingRequests } from '../../src/context/ViewingRequestsContext';
import { formatNaira } from '../../src/utils/currency';

export default function ViewingRequestDetailScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { cancelRequest, acceptRequest, rejectRequest, completeRequest } = useViewingRequests();

  const [request, setRequest] = useState<ViewingRequestResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isActionLoading, setIsActionLoading] = useState<boolean>(false);

  const isHost = user?.role === 'LANDLORD' || user?.role === 'AGENT';

  const fetchRequestDetails = useCallback(async () => {
    if (!id) return;

    setIsLoading(true);
    setErrorMessage(null);

    const res = await viewingRequestService.getRequestById(id);

    if (res.success && res.data) {
      setRequest(res.data);
    } else {
      setErrorMessage(res.error?.message || 'Unable to load viewing request details');
    }

    setIsLoading(false);
  }, [id]);

  useEffect(() => {
    fetchRequestDetails();
  }, [fetchRequestDetails]);

  // Actions
  const handleCancel = () => {
    if (!id || isActionLoading) return;
    Alert.alert(
      'Cancel Viewing',
      'Are you sure you want to cancel this scheduled property tour?',
      [
        { text: 'Keep Appointment', style: 'cancel' },
        {
          text: 'Cancel Tour',
          style: 'destructive',
          onPress: async () => {
            setIsActionLoading(true);
            const res = await cancelRequest(id);
            setIsActionLoading(false);
            if (res.success) {
              fetchRequestDetails();
            } else {
              Alert.alert('Unable to Cancel', res.error || 'Failed to cancel viewing request');
            }
          },
        },
      ]
    );
  };

  const handleAccept = async () => {
    if (!id || isActionLoading) return;
    setIsActionLoading(true);
    const res = await acceptRequest(id);
    setIsActionLoading(false);
    if (res.success) {
      fetchRequestDetails();
    } else {
      Alert.alert('Unable to Confirm', res.error || 'Failed to confirm viewing request');
    }
  };

  const handleReject = () => {
    if (!id || isActionLoading) return;
    Alert.alert(
      'Decline Request',
      'Are you sure you want to decline this tenant viewing request?',
      [
        { text: 'Back', style: 'cancel' },
        {
          text: 'Decline',
          style: 'destructive',
          onPress: async () => {
            setIsActionLoading(true);
            const res = await rejectRequest(id);
            setIsActionLoading(false);
            if (res.success) {
              fetchRequestDetails();
            } else {
              Alert.alert('Unable to Decline', res.error || 'Failed to decline viewing request');
            }
          },
        },
      ]
    );
  };

  const handleComplete = async () => {
    if (!id || isActionLoading) return;
    setIsActionLoading(true);
    const res = await completeRequest(id);
    setIsActionLoading(false);
    if (res.success) {
      fetchRequestDetails();
    } else {
      Alert.alert('Unable to Complete', res.error || 'Failed to complete viewing inspection');
    }
  };

  // Badge mapping
  const status = (request?.status || 'PENDING').toUpperCase();
  const getBadgeStatus = (): StatusVariant => {
    switch (status) {
      case 'ACCEPTED':
        return 'available';
      case 'PENDING':
        return 'pending';
      case 'REJECTED':
      case 'CANCELLED':
        return 'rejected';
      case 'COMPLETED':
      default:
        return 'verified';
    }
  };

  const getStatusLabel = () => {
    switch (status) {
      case 'ACCEPTED':
        return 'Confirmed';
      case 'PENDING':
        return isHost ? 'Pending Review' : 'Awaiting Landlord';
      case 'REJECTED':
        return 'Declined';
      case 'CANCELLED':
        return 'Cancelled';
      case 'COMPLETED':
        return 'Completed';
      default:
        return status;
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading inspection details...</Text>
      </SafeAreaView>
    );
  }

  if (errorMessage || !request) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ErrorState
          title="Viewing Request Not Found"
          message={errorMessage || 'This request does not exist or you do not have permission to view it.'}
          onRetry={fetchRequestDetails}
        />
      </SafeAreaView>
    );
  }

  // Address Privacy: Unlock exactAddress only when status === 'ACCEPTED' and authorized
  const isAddressUnlocked = status === 'ACCEPTED' && Boolean(request.property?.exactAddress);
  const coverUri = request.property?.coverImage || '';

  const dateObj = new Date(request.requestedAt);
  const formattedDate = dateObj.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const formattedTime = dateObj.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity
          testID="viewing-detail-back"
          style={styles.backButton}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back to previous screen"
        >
          <Icon name="arrow-left" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Tour Details</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Status Hero Card */}
        <View style={styles.statusHeroCard}>
          <View style={styles.statusRow}>
            <Text style={styles.statusHeroTitle}>Inspection Status</Text>
            <StatusBadge status={getBadgeStatus()} label={getStatusLabel()} />
          </View>
          <View style={styles.appointmentScheduleRow}>
            <View style={styles.scheduleItem}>
              <Icon name="calendar" size={16} color={colors.primary} />
              <Text style={styles.scheduleText}>{formattedDate}</Text>
            </View>
            <View style={styles.scheduleItem}>
              <Icon name="clock" size={16} color={colors.primary} />
              <Text style={styles.scheduleText}>{formattedTime}</Text>
            </View>
          </View>
        </View>

        {/* Property Card */}
        {request.property && (
          <TouchableOpacity
            style={styles.propertyCard}
            activeOpacity={0.88}
            onPress={() => router.push(`/property/${request.property?.id}`)}
          >
            <PropertyImage
              uri={coverUri}
              containerStyle={styles.propertyImgContainer}
              borderRadius={radius.md}
            />
            <View style={styles.propertyMeta}>
              <Text style={styles.propertyTitle} numberOfLines={2}>
                {request.property.title}
              </Text>
              <Text style={styles.propertyPrice}>
                {formatNaira(request.property.price)}{' '}
                <Text style={styles.periodText}>/ {request.property.rentalPeriod?.toLowerCase()}</Text>
              </Text>
              <View style={styles.viewPropertyRow}>
                <Text style={styles.viewPropertyLink}>View Listing Details</Text>
                <Icon name="chevron-right" size={12} color={colors.primary} />
              </View>
            </View>
          </TouchableOpacity>
        )}

        {/* Address & Privacy Section */}
        <View style={styles.cardSection}>
          <Text style={styles.cardSectionTitle}>Inspection Location</Text>
          {isAddressUnlocked ? (
            <View style={styles.unlockedAddressCard}>
              <View style={styles.unlockedBadgeRow}>
                <Icon name="shield" size={16} color={colors.primary} />
                <Text style={styles.unlockedBadgeText}>Verified Address Disclosed</Text>
              </View>
              <Text style={styles.exactAddressText}>
                {request.property?.exactAddress}
              </Text>
              <Text style={styles.cityText}>
                {request.property?.neighborhood}, {request.property?.city}, {request.property?.state}
              </Text>
            </View>
          ) : (
            <View style={styles.lockedAddressCard}>
              <View style={styles.lockedAddressRow}>
                <Icon name="map-pin" size={16} color={colors.textMuted} />
                <Text style={styles.displayAddressText}>
                  {request.property?.displayAddress || `${request.property?.neighborhood}, ${request.property?.city}`}
                </Text>
              </View>
              <Text style={styles.lockedNoticeText}>
                Exact street address and driving directions unlock once the appointment is confirmed by the host.
              </Text>
            </View>
          )}
        </View>

        {/* Host / Tenant Contact Info Section */}
        <View style={styles.cardSection}>
          <Text style={styles.cardSectionTitle}>
            {isHost ? 'Tenant Information' : 'Property Host'}
          </Text>
          {isHost && request.tenant ? (
            <View style={styles.contactCard}>
              <View style={styles.contactAvatar}>
                <Icon name="user" size={20} color={colors.primary} />
              </View>
              <View style={styles.contactDetails}>
                <Text style={styles.contactName}>{request.tenant.name}</Text>
                {request.tenant.phone && (
                  <Text style={styles.contactChannel}>Phone: {request.tenant.phone}</Text>
                )}
                {request.tenant.email && (
                  <Text style={styles.contactChannel}>Email: {request.tenant.email}</Text>
                )}
              </View>
            </View>
          ) : !isHost && request.property?.owner ? (
            <View style={styles.contactCard}>
              <View style={styles.contactAvatar}>
                <Icon name="user" size={20} color={colors.primary} />
              </View>
              <View style={styles.contactDetails}>
                <Text style={styles.contactName}>{request.property.owner.name}</Text>
                {isAddressUnlocked && request.property.owner.phone ? (
                  <Text style={styles.contactChannel}>Phone: {request.property.owner.phone}</Text>
                ) : (
                  <Text style={styles.contactLockedNote}>
                    Direct host contact unlocks upon tour confirmation.
                  </Text>
                )}
              </View>
            </View>
          ) : null}
        </View>

        {/* Notes Section */}
        {request.message ? (
          <View style={styles.cardSection}>
            <Text style={styles.cardSectionTitle}>Tenant Inquiry Note</Text>
            <View style={styles.noteBox}>
              <Text style={styles.noteContent}>"{request.message}"</Text>
            </View>
          </View>
        ) : null}

        {request.hostNotes ? (
          <View style={styles.cardSection}>
            <Text style={styles.cardSectionTitle}>Host Instructions</Text>
            <View style={styles.hostNoteBox}>
              <Text style={styles.hostNoteContent}>"{request.hostNotes}"</Text>
            </View>
          </View>
        ) : null}

        {/* Action Controls */}
        <View style={styles.actionContainer}>
          {/* Tenant Cancel Button */}
          {!isHost && (status === 'PENDING' || status === 'ACCEPTED') && (
            <Button
              title="Cancel Viewing Appointment"
              variant="outline"
              size="lg"
              fullWidth
              isLoading={isActionLoading}
              disabled={isActionLoading}
              onPress={handleCancel}
              testID="detail-cancel-btn"
            />
          )}

          {/* Host Accept / Reject Buttons */}
          {isHost && status === 'PENDING' && (
            <View style={styles.hostBtnGroup}>
              <Button
                title="Decline"
                variant="outline"
                size="lg"
                isLoading={isActionLoading}
                disabled={isActionLoading}
                onPress={handleReject}
                style={styles.halfBtn}
                testID="detail-reject-btn"
              />
              <Button
                title="Confirm Tour"
                variant="primary"
                size="lg"
                isLoading={isActionLoading}
                disabled={isActionLoading}
                onPress={handleAccept}
                style={styles.halfBtn}
                testID="detail-accept-btn"
              />
            </View>
          )}

          {/* Host Complete Button */}
          {isHost && status === 'ACCEPTED' && (
            <Button
              title="Mark Inspection Completed"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isActionLoading}
              disabled={isActionLoading}
              onPress={handleComplete}
              testID="detail-complete-btn"
            />
          )}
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
  centerContainer: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  loadingText: {
    ...typography.body,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
  header: {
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
    padding: spacing.xs,
  },
  headerTitle: {
    ...typography.h2,
    fontSize: 18,
    color: colors.textPrimary,
  },
  headerSpacer: {
    width: 32,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing['4xl'],
  },
  statusHeroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
    ...shadows.card,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  statusHeroTitle: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  appointmentScheduleRow: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingTop: spacing.xs,
  },
  scheduleItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  scheduleText: {
    ...typography.bodySemiBold,
    color: colors.textPrimary,
  },
  propertyCard: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
    gap: spacing.md,
    ...shadows.card,
  },
  propertyImgContainer: {
    width: 90,
    height: 90,
  },
  propertyMeta: {
    flex: 1,
    justifyContent: 'center',
  },
  propertyTitle: {
    ...typography.h3,
    fontSize: 15,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  propertyPrice: {
    ...typography.bodySemiBold,
    color: colors.primary,
    marginBottom: 6,
  },
  periodText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  viewPropertyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewPropertyLink: {
    ...typography.caption,
    fontFamily: typography.bodySemiBold.fontFamily,
    color: colors.primary,
  },
  cardSection: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
    ...shadows.card,
  },
  cardSectionTitle: {
    ...typography.h3,
    fontSize: 15,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  unlockedAddressCard: {
    backgroundColor: colors.successSurface,
    padding: spacing.md,
    borderRadius: radius.md,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  unlockedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  unlockedBadgeText: {
    ...typography.caption,
    fontFamily: typography.bodySemiBold.fontFamily,
    color: colors.primary,
  },
  exactAddressText: {
    ...typography.bodySemiBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  cityText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  lockedAddressCard: {
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  lockedAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  displayAddressText: {
    ...typography.bodySemiBold,
    color: colors.textPrimary,
  },
  lockedNoticeText: {
    ...typography.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  contactAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactDetails: {
    flex: 1,
  },
  contactName: {
    ...typography.bodySemiBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  contactChannel: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 1,
  },
  contactLockedNote: {
    ...typography.caption,
    color: colors.textMuted,
  },
  noteBox: {
    backgroundColor: colors.surfaceMuted,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  noteContent: {
    ...typography.body,
    fontSize: 13,
    color: colors.textPrimary,
    fontStyle: 'italic',
  },
  hostNoteBox: {
    backgroundColor: colors.accentWarm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  hostNoteContent: {
    ...typography.body,
    fontSize: 13,
    color: colors.textPrimary,
  },
  actionContainer: {
    marginTop: spacing.sm,
  },
  hostBtnGroup: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  halfBtn: {
    flex: 1,
  },
});
