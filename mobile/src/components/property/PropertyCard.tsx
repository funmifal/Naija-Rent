import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Property, BillingPeriod } from '../../types';
import { PublicPropertyDto } from '../../types/property.types';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { ThemeShadows } from '../../theme/shadows';
import { PropertyImage } from './PropertyImage';
import { PriceDisplay } from '../ui/PriceDisplay';
import { PropertyFact } from '../ui/PropertyFact';
import { Icon } from '../ui/Icon';
import { useSavedProperties } from '../../context/SavedPropertiesContext';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';

export interface PropertyCardProps {
  property: Property | PublicPropertyDto;
  variant?: 'vertical' | 'horizontal';
  style?: ViewStyle;
  onPress?: () => void;
  testID?: string;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  variant = 'vertical',
  style,
  onPress,
  testID = 'property-card',
}) => {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { isSaved, toggleSave, isMutating } = useSavedProperties();
  const saved = isSaved(property.id);
  const mutating = isMutating(property.id);

  const handleCardPress = () => {
    if (onPress) {
      onPress();
    } else {
      router.push(`/property/${property.id}`);
    }
  };

  const handleHeartPress = (e: { stopPropagation?: () => void }) => {
    e.stopPropagation?.();
    if (!mutating) {
      toggleSave(property);
    }
  };

  const isHorizontal = variant === 'horizontal';

  // Extract cover image safely from DTO or mock model
  const rawImages = property.images || [];
  const firstImage = rawImages.length > 0 ? rawImages[0] : null;
  const coverUri = typeof firstImage === 'string' ? firstImage : firstImage?.imageUrl || '';

  // Extract period safely
  const billingPeriod: BillingPeriod =
    (property as PublicPropertyDto).rentalPeriod ||
    (property as Property).period ||
    'YEARLY';

  const neighborhood = property.neighborhood || property.city || 'Nigeria';
  const city = property.city || '';

  return (
    <TouchableOpacity
      testID={testID}
      activeOpacity={0.92}
      onPress={handleCardPress}
      style={[
        styles.card,
        isHorizontal ? styles.cardHorizontal : styles.cardVertical,
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${property.title}, located in ${neighborhood}`}
    >
      {/* Image Container with Badges */}
      <View style={[styles.imageContainer, isHorizontal && styles.imageContainerHorizontal]}>
        <PropertyImage
          uri={coverUri}
          style={styles.image}
          borderRadius={0}
        />

        {/* Top Badges Row */}
        <View style={styles.badgeRow}>
          {property.featured && (
            <View style={styles.featuredBadge}>
              <Icon name="sparkles" size={12} color={colors.onPrimarySolid} />
              <Text style={styles.featuredText}>Featured</Text>
            </View>
          )}
          {property.verified && (
            <View style={styles.verifiedBadge}>
              <Icon name="check" size={12} color={colors.primary} />
              <Text style={styles.verifiedText}>Verified</Text>
            </View>
          )}
        </View>

        {/* Floating Heart Button */}
        <TouchableOpacity
          testID={`property-card-heart-${property.id}`}
          style={[styles.heartButton, saved && styles.heartButtonActive]}
          onPress={handleHeartPress}
          activeOpacity={0.8}
          disabled={mutating}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityState={{ selected: saved, busy: mutating }}
          accessibilityLabel={saved ? 'Remove from saved' : 'Save property'}
        >
          <Icon
            name="heart"
            size={18}
            color={saved ? colors.onPrimarySolid : colors.textPrimary}
            fill={saved ? colors.onPrimarySolid : 'none'}
          />
        </TouchableOpacity>
      </View>

      {/* Content Container */}
      <View style={styles.content}>
        {/* Price Row */}
        <PriceDisplay
          amount={property.price}
          period={billingPeriod}
          size={isHorizontal ? 'sm' : 'md'}
          style={styles.priceRow}
        />

        {/* Title */}
        <Text
          style={[styles.title, isHorizontal && styles.titleHorizontal]}
          numberOfLines={isHorizontal ? 1 : 2}
        >
          {property.title}
        </Text>

        {/* Location Row (Privacy Safe: only neighborhood & city) */}
        <View style={styles.locationRow}>
          <Icon name="map-pin" size={14} color={colors.textMuted} />
          <Text style={styles.locationText} numberOfLines={1}>
            {neighborhood}{city ? `, ${city}` : ''}
          </Text>
        </View>

        {/* Property Specs Divider */}
        <View style={styles.divider} />

        {/* Property Facts / Specs */}
        <View style={styles.factsRow}>
          <PropertyFact icon="bed" value={property.bedrooms} label="Beds" />
          <PropertyFact icon="bath" value={property.bathrooms} label="Baths" />
          {property.isServiced && (
            <PropertyFact icon="shield" value="Yes" label="Serviced" />
          )}
          {property.isFurnished && (
            <PropertyFact icon="check" value="Yes" label="Furnished" />
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.card, // Strictly 20px per PRD
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.card,
  },
  cardVertical: {
    width: '100%',
    marginBottom: spacing.lg,
  },
  cardHorizontal: {
    width: 280,
    marginRight: spacing.md,
  },
  imageContainer: {
    position: 'relative',
    width: '100%',
    height: 190,
    backgroundColor: colors.surfaceMuted,
  },
  imageContainerHorizontal: {
    height: 160,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  badgeRow: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    flexDirection: 'row',
    gap: spacing.xs,
    zIndex: 2,
  },
  featuredBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySolid,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  featuredText: {
    ...typography.caption,
    color: colors.onPrimarySolid,
    fontWeight: '600',
    fontSize: 11,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySurface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.primaryLight,
  },
  verifiedText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
    fontSize: 11,
  },
  sampleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.warningSurface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.warning,
  },
  sampleText: {
    ...typography.caption,
    color: colors.warning,
    fontWeight: '700',
    fontSize: 11,
  },
  heartButton: {
    position: 'absolute',
    top: spacing.md,
    right: spacing.md,
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.floatingSurface,
    borderWidth: 1,
    borderColor: colors.floatingBorder,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    ...shadows.subtle,
  },
  heartButtonActive: {
    backgroundColor: colors.accentTerracottaSolid,
    borderColor: colors.accentTerracottaSolid,
  },
  content: {
    padding: spacing.md,
  },
  priceRow: {
    marginBottom: 4,
  },
  title: {
    ...typography.h3,
    color: colors.textPrimary,
    fontSize: 16,
    lineHeight: 22,
    marginBottom: spacing.xs,
  },
  titleHorizontal: {
    fontSize: 15,
    lineHeight: 20,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: spacing.sm,
  },
  locationText: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginBottom: spacing.sm,
  },
  factsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
});
