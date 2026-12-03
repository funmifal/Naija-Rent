import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { Icon } from '../ui/Icon';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';

export interface PropertyLocationMapProps {
  displayAddress: string;
  neighborhood: string;
  city: string;
  state: string;
  approxLatitude?: number | null;
  approxLongitude?: number | null;
}

/**
 * PropertyLocationMap — Privacy-preserving location preview
 * Adheres strictly to Section 9.2 (Abstracted Map Component) and Section 9.3 (Host Contact & Address Privacy):
 * - Renders public displayAddress, neighborhood, city, and state
 * - Stylized fuzzed approximate radius representation
 * - Strictly NEVER renders exact street addresses or unmasked coordinates
 * - Operates out-of-the-box without requiring live Google Maps API keys during development & testing
 */
export const PropertyLocationMap: React.FC<PropertyLocationMapProps> = ({
  displayAddress,
  neighborhood,
  city,
  state,
  approxLatitude,
  approxLongitude,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const hasApproxCoords =
    approxLatitude !== undefined &&
    approxLatitude !== null &&
    approxLongitude !== undefined &&
    approxLongitude !== null;

  return (
    <View style={styles.container}>
      {/* Location text details */}
      <View style={styles.header}>
        <View style={styles.locationPill}>
          <Icon name="map-pin" size={14} color={colors.primary} />
          <Text style={styles.neighborhoodText}>
            {neighborhood}, {city}
          </Text>
        </View>
        <Text style={styles.stateText}>{state}</Text>
      </View>

      <Text style={styles.displayAddress}>{displayAddress}</Text>

      {/* Stylized Abstracted Map Card */}
      <View style={styles.mapCard} testID="property-location-map">
        {/* Concentric fuzzed neighborhood rings */}
        <View style={styles.outerRadiusCircle}>
          <View style={styles.middleRadiusCircle}>
            <View style={styles.innerRadiusCircle}>
              <View style={styles.pinCenter}>
                <Icon name="map-pin" size={16} color={colors.onPrimarySolid} />
              </View>
            </View>
          </View>
        </View>

        {/* Floating Approximate Zone Badge */}
        <View style={styles.approxBadge}>
          <Icon name="shield" size={12} color={colors.primary} />
          <Text style={styles.approxBadgeText}>Approximate Neighborhood Radius</Text>
        </View>

        {/* Coordinates indicator if available */}
        {hasApproxCoords && (
          <View style={styles.coordsTag}>
            <Text style={styles.coordsText}>
              Zone: {approxLatitude?.toFixed(2)}°N, {approxLongitude?.toFixed(2)}°E
            </Text>
          </View>
        )}
      </View>

      {/* Security Privacy Notice */}
      <View style={styles.privacyNotice}>
        <Icon name="alert-circle" size={14} color={colors.textMuted} />
        <Text style={styles.privacyNoticeText}>
          Exact address and directions are kept private and shared only after your viewing request is accepted by the host.
        </Text>
      </View>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  container: {
    marginVertical: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  locationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  neighborhoodText: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  stateText: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  displayAddress: {
    ...typography.body,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  mapCard: {
    height: 180,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.xl,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  outerRadiusCircle: {
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: colors.mapRingSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  middleRadiusCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.mapRingMedium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerRadiusCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: colors.mapRingStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinCenter: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primarySolid,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primarySolid,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  approxBadge: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.floatingSurface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  approxBadgeText: {
    ...typography.caption,
    fontSize: 10,
    fontWeight: '600',
    color: colors.primary,
  },
  coordsTag: {
    position: 'absolute',
    bottom: spacing.sm,
    right: spacing.sm,
    backgroundColor: colors.floatingSurface,
    borderWidth: 1,
    borderColor: colors.floatingBorder,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  coordsText: {
    ...typography.caption,
    fontSize: 9,
    color: colors.textMuted,
  },
  privacyNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  privacyNoticeText: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
    lineHeight: 16,
  },
});
