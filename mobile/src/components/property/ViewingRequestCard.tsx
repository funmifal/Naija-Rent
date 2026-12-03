import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { ViewingRequestResponse } from '../../types/viewing-request.types';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { ThemeShadows } from '../../theme/shadows';
import { PropertyImage } from './PropertyImage';
import { StatusBadge, StatusVariant } from '../ui/StatusBadge';
import { Icon } from '../ui/Icon';
import { formatNaira } from '../../utils/currency';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';

interface ViewingRequestCardProps {
  request: ViewingRequestResponse;
  onCancel?: (id: string) => void;
  onAccept?: (id: string) => void;
  onReject?: (id: string) => void;
  onComplete?: (id: string) => void;
  isHostView?: boolean;
  isMutating?: boolean;
}

export const ViewingRequestCard: React.FC<ViewingRequestCardProps> = ({
  request,
  onCancel,
  onAccept,
  onReject,
  onComplete,
  isHostView = false,
  isMutating = false,
}) => {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const status = (request.status || 'PENDING').toUpperCase();

  // Map viewing status to StatusBadge variant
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
        return isHostView ? 'Pending Action' : 'Awaiting Confirmation';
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

  // Safely extract property details from DTO
  const propertyTitle = request.property?.title || 'Rental Property';
  const displayAddress =
    request.property?.displayAddress ||
    `${request.property?.neighborhood || ''}, ${request.property?.city || 'Nigeria'}`;
  const exactAddress = request.property?.exactAddress;
  const isAddressUnlocked = status === 'ACCEPTED' && Boolean(exactAddress);

  const price = request.property?.price ?? 0;
  const rentalPeriod = request.property?.rentalPeriod?.toLowerCase() || 'year';

  const coverUri =
    request.property?.coverImage ||
    (request.property?.images && request.property.images[0]?.imageUrl) ||
    '';

  // Format date and time
  const dateObj = request.requestedAt ? new Date(request.requestedAt) : null;
  const dateStr = dateObj
    ? dateObj.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : 'Scheduled date';
  const timeStr = dateObj
    ? dateObj.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Time';

  const propertyId = request.propertyId || request.property?.id;

  const handleCardPress = () => {
    if (request.id) {
      router.push(`/viewing-request/${request.id}`);
    } else if (propertyId) {
      router.push(`/property/${propertyId}`);
    }
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.propertyRow}
        activeOpacity={0.8}
        onPress={handleCardPress}
        accessibilityRole="button"
        accessibilityLabel={`Viewing request for ${propertyTitle}`}
      >
        <PropertyImage
          uri={coverUri}
          containerStyle={styles.imageContainer}
          borderRadius={radius.md}
        />
        <View style={styles.propertyInfo}>
          <Text style={styles.title} numberOfLines={1}>
            {propertyTitle}
          </Text>
          <View style={styles.locationRow}>
            <Icon
              name={isAddressUnlocked ? 'shield' : 'map-pin'}
              size={13}
              color={isAddressUnlocked ? colors.primary : colors.textMuted}
            />
            <Text
              style={[styles.address, isAddressUnlocked && styles.unlockedAddress]}
              numberOfLines={1}
            >
              {isAddressUnlocked ? exactAddress : displayAddress}
            </Text>
          </View>
          <Text style={styles.price}>
            {formatNaira(price)}{' '}
            <Text style={styles.period}>/ {rentalPeriod}</Text>
          </Text>
        </View>
      </TouchableOpacity>

      <View style={styles.divider} />

      {/* Booking Details & Status */}
      <View style={styles.detailsRow}>
        <View style={styles.dateTimeGroup}>
          <View style={styles.metaItem}>
            <Icon name="calendar" size={14} color={colors.primary} />
            <Text style={styles.metaText}>{dateStr}</Text>
          </View>
          <View style={styles.metaItem}>
            <Icon name="clock" size={14} color={colors.primary} />
            <Text style={styles.metaText}>{timeStr}</Text>
          </View>
        </View>

        <StatusBadge status={getBadgeStatus()} label={getStatusLabel()} />
      </View>

      {/* Participant Info Banner */}
      {!isHostView && request.property?.owner && (
        <View style={styles.participantRow}>
          <Icon name="user" size={13} color={colors.textMuted} />
          <Text style={styles.participantText}>
            Host: {request.property.owner.name}
          </Text>
          {isAddressUnlocked && request.property.owner.phone && (
            <Text style={styles.contactBadge}>{request.property.owner.phone}</Text>
          )}
        </View>
      )}

      {isHostView && request.tenant && (
        <View style={styles.participantRow}>
          <Icon name="user" size={13} color={colors.textMuted} />
          <Text style={styles.participantText}>
            Tenant: {request.tenant.name}
          </Text>
          {request.tenant.phone && (
            <Text style={styles.contactBadge}>{request.tenant.phone}</Text>
          )}
        </View>
      )}

      {/* Optional Note / Message */}
      {request.message ? (
        <View style={styles.noteBox}>
          <Text style={styles.noteLabel}>Tenant Note:</Text>
          <Text style={styles.noteText} numberOfLines={2}>
            "{request.message}"
          </Text>
        </View>
      ) : null}

      {request.hostNotes ? (
        <View style={styles.hostNoteBox}>
          <Text style={styles.hostNoteLabel}>Host Note:</Text>
          <Text style={styles.hostNoteText} numberOfLines={2}>
            "{request.hostNotes}"
          </Text>
        </View>
      ) : null}

      {/* Action Row */}
      {/* 1. Tenant Actions: Cancel when PENDING or ACCEPTED */}
      {!isHostView && (status === 'PENDING' || status === 'ACCEPTED') && onCancel && (
        <View style={styles.actionRow}>
          <TouchableOpacity
            testID={`cancel-viewing-${request.id}`}
            style={[styles.outlineActionButton, isMutating && styles.buttonDisabled]}
            disabled={isMutating}
            onPress={() => onCancel(request.id)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Cancel viewing appointment"
          >
            {isMutating ? (
              <ActivityIndicator size="small" color={colors.error} />
            ) : (
              <Text style={styles.cancelText}>Cancel Viewing</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* 2. Host Actions: Accept/Reject when PENDING, Complete when ACCEPTED */}
      {isHostView && status === 'PENDING' && (
        <View style={styles.hostActionRow}>
          {onReject && (
            <TouchableOpacity
              testID={`reject-viewing-${request.id}`}
              style={[styles.declineButton, isMutating && styles.buttonDisabled]}
              disabled={isMutating}
              onPress={() => onReject(request.id)}
              accessibilityRole="button"
              accessibilityLabel="Decline viewing request"
            >
              <Text style={styles.declineText}>Decline</Text>
            </TouchableOpacity>
          )}
          {onAccept && (
            <TouchableOpacity
              testID={`accept-viewing-${request.id}`}
              style={[styles.acceptButton, isMutating && styles.buttonDisabled]}
              disabled={isMutating}
              onPress={() => onAccept(request.id)}
              accessibilityRole="button"
              accessibilityLabel="Accept viewing request"
            >
              {isMutating ? (
                <ActivityIndicator size="small" color={colors.onPrimarySolid} />
              ) : (
                <Text style={styles.acceptText}>Confirm Viewing</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      )}

      {isHostView && status === 'ACCEPTED' && onComplete && (
        <View style={styles.actionRow}>
          <TouchableOpacity
            testID={`complete-viewing-${request.id}`}
            style={[styles.completeButton, isMutating && styles.buttonDisabled]}
            disabled={isMutating}
            onPress={() => onComplete(request.id)}
            accessibilityRole="button"
            accessibilityLabel="Mark inspection as completed"
          >
            {isMutating ? (
              <ActivityIndicator size="small" color={colors.onPrimarySolid} />
            ) : (
              <Text style={styles.completeText}>Mark Inspection Completed</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    ...shadows.card,
  },
  propertyRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  imageContainer: {
    width: 80,
    height: 80,
  },
  propertyInfo: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 6,
  },
  address: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
  },
  unlockedAddress: {
    color: colors.primary,
    fontFamily: typography.bodySemiBold.fontFamily,
  },
  price: {
    ...typography.bodySemiBold,
    color: colors.primary,
  },
  period: {
    ...typography.caption,
    color: colors.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.md,
  },
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateTimeGroup: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    ...typography.body,
    fontSize: 13,
    color: colors.textPrimary,
  },
  participantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
  },
  participantText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  contactBadge: {
    ...typography.caption,
    color: colors.primary,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  noteBox: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
  },
  noteLabel: {
    ...typography.caption,
    fontFamily: typography.bodySemiBold.fontFamily,
    color: colors.textMuted,
    marginBottom: 2,
  },
  noteText: {
    ...typography.body,
    fontSize: 13,
    color: colors.textPrimary,
    fontStyle: 'italic',
  },
  hostNoteBox: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.accentWarm,
    borderRadius: radius.sm,
  },
  hostNoteLabel: {
    ...typography.caption,
    fontFamily: typography.bodySemiBold.fontFamily,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  hostNoteText: {
    ...typography.body,
    fontSize: 13,
    color: colors.textPrimary,
  },
  actionRow: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    alignItems: 'flex-end',
  },
  outlineActionButton: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.error,
  },
  cancelText: {
    ...typography.caption,
    fontFamily: typography.bodySemiBold.fontFamily,
    color: colors.error,
  },
  hostActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    justifyContent: 'flex-end',
  },
  declineButton: {
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  declineText: {
    ...typography.caption,
    fontFamily: typography.bodySemiBold.fontFamily,
    color: colors.textMuted,
  },
  acceptButton: {
    backgroundColor: colors.primarySolid,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    minWidth: 110,
    alignItems: 'center',
  },
  acceptText: {
    ...typography.caption,
    fontFamily: typography.bodySemiBold.fontFamily,
    color: colors.onPrimarySolid,
  },
  completeButton: {
    backgroundColor: colors.primarySolid,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    width: '100%',
    alignItems: 'center',
  },
  completeText: {
    ...typography.caption,
    fontFamily: typography.bodySemiBold.fontFamily,
    color: colors.onPrimarySolid,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
});
