import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { ThemeShadows } from '../../src/theme/shadows';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';
import { ImageGallery } from '../../src/components/property/ImageGallery';
import { PriceDisplay } from '../../src/components/ui/PriceDisplay';
import { StatusBadge } from '../../src/components/ui/StatusBadge';
import { Button } from '../../src/components/ui/Button';
import { Icon } from '../../src/components/ui/Icon';
import { BottomSheet } from '../../src/components/ui/BottomSheet';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { ErrorState } from '../../src/components/ui/ErrorState';
import { AppSplashScreen } from '../../src/components/ui/AppSplashScreen';
import { PropertyLocationMap } from '../../src/components/property/PropertyLocationMap';
import { usePropertyDetails } from '../../src/hooks/usePropertyDetails';
import { useAuth } from '../../src/context/AuthContext';
import { safeBack } from '../../src/utils/navigation';

export default function PropertyDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { user } = useAuth();

  const { property, isLoading, error, isNotFound, refetch } = usePropertyDetails(id);

  // Modals
  const [guestAuthModalVisible, setGuestAuthModalVisible] = useState(false);

  // Handle Action Trigger (Gates guest vs authenticated user)
  const handleViewingButtonPress = () => {
    if (!user) {
      setGuestAuthModalVisible(true);
      return;
    }
    router.push({
      pathname: '/modals/request-viewing',
      params: {
        propertyId: property?.id || id,
        propertyTitle: property?.title || '',
        displayAddress: property?.displayAddress || '',
      },
    });
  };

  const handleContactButtonPress = () => {
    if (!user) {
      setGuestAuthModalVisible(true);
      return;
    }
    router.push({
      pathname: '/modals/contact-host',
      params: { propertyId: property?.id || id },
    });
  };

  const handleReportPress = () => {
    if (!user) {
      setGuestAuthModalVisible(true);
      return;
    }
    router.push({
      pathname: '/modals/report',
      params: {
        targetType: 'PROPERTY',
        targetId: property?.id || id,
        targetTitle: property?.title || '',
      },
    });
  };

  // 1. Loading State
  if (isLoading) {
    return <AppSplashScreen message="Loading property details..." />;
  }

  // 2. Not Found State
  if (isNotFound || !property) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.stateWrapper}>
          <EmptyState
            title="Property Not Found"
            description={error || 'This listing does not exist or has been removed from the platform.'}
            actionTitle="Browse Other Properties"
            onActionPress={() => safeBack(router, '/(public)')}
          />
        </View>
      </SafeAreaView>
    );
  }

  // 3. Error State
  if (error && !property) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.stateWrapper}>
          <ErrorState
            title="Failed to Load Property"
            message={error}
            onRetry={refetch}
          />
        </View>
      </SafeAreaView>
    );
  }

  // 4. Success State (Full Property Details)
  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Full-width Image Gallery with Back Button and Heart Button */}
        <ImageGallery propertyId={property.id} images={property.images} />

        {/* Main Details Body */}
        <View style={styles.body}>
          {/* Status & Feature Badges */}
          <View style={styles.tagRow}>
            {property.verified && (
              <StatusBadge status="verified" label="Verified Listing" />
            )}
            {property.featured && (
              <View style={styles.featurePill}>
                <Icon name="sparkles" size={12} color={colors.primary} />
                <Text style={styles.featurePillText}>Featured</Text>
              </View>
            )}
            {property.isServiced && (
              <StatusBadge status="available" label="Full Service" />
            )}
            {property.isFurnished && (
              <View style={styles.featurePill}>
                <Text style={styles.featurePillText}>Furnished</Text>
              </View>
            )}
          </View>

          {/* Title & Price Display */}
          <Text style={styles.title}>{property.title}</Text>
          <View style={styles.priceRow}>
            <PriceDisplay
              amount={property.price}
              period={property.rentalPeriod}
              size="lg"
            />
          </View>

          {/* Quick Specs Cards */}
          <View style={styles.specsContainer}>
            <View style={styles.specCard}>
              <Icon name="bed" size={20} color={colors.primary} />
              <Text style={styles.specValue}>{property.bedrooms}</Text>
              <Text style={styles.specLabel}>Bedrooms</Text>
            </View>

            <View style={styles.specCard}>
              <Icon name="bath" size={20} color={colors.primary} />
              <Text style={styles.specValue}>{property.bathrooms}</Text>
              <Text style={styles.specLabel}>Bathrooms</Text>
            </View>

            <View style={styles.specCard}>
              <Icon name="check" size={20} color={colors.primary} />
              <Text style={styles.specValue}>{property.toilets}</Text>
              <Text style={styles.specLabel}>Toilets</Text>
            </View>

            <View style={styles.specCard}>
              <Icon name="building" size={20} color={colors.primary} />
              <Text style={styles.specValue}>
                {property.propertyType}
              </Text>
              <Text style={styles.specLabel}>Type</Text>
            </View>
          </View>

          {/* Privacy-Preserving Abstracted Location Map */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Location</Text>
            <PropertyLocationMap
              displayAddress={property.displayAddress}
              neighborhood={property.neighborhood}
              city={property.city}
              state={property.state}
              approxLatitude={property.approxLatitude}
              approxLongitude={property.approxLongitude}
            />
          </View>

          {/* Description Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Overview</Text>
            <Text style={styles.descriptionText}>{property.description}</Text>
          </View>

          {/* Amenities Grid */}
          {property.amenities && property.amenities.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Amenities & Features</Text>
              <View style={styles.amenitiesGrid}>
                {property.amenities.map((amenity) => (
                  <View key={amenity.id} style={styles.amenityItem}>
                    <View style={styles.amenityIconCircle}>
                      <Icon name="check" size={14} color={colors.primary} />
                    </View>
                    <Text style={styles.amenityLabel}>{amenity.name}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {/* Host Card (Adheres to privacy rules: no direct phone/email on public view) */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Listing Host</Text>
            <View style={styles.hostCard}>
              <View style={styles.hostAvatar}>
                <Text style={styles.hostAvatarText}>
                  {property.owner.name.charAt(0).toUpperCase()}
                </Text>
              </View>

              <View style={styles.hostInfo}>
                <View style={styles.hostNameRow}>
                  <Text style={styles.hostName}>{property.owner.name}</Text>
                </View>
                <Text style={styles.hostRole}>Verified Property Host</Text>
                <Text style={styles.hostPrivacyNote}>
                  Contact details are protected and shared upon accepted viewing.
                </Text>
              </View>
            </View>

            {/* Report Listing Action */}
            <View style={styles.reportListingSection}>
              <TouchableOpacity
                style={styles.reportListingButton}
                onPress={handleReportPress}
                activeOpacity={0.7}
              >
                <Icon name="flag" size={16} color={colors.textMuted} />
                <Text style={styles.reportListingText}>Report this property listing</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Fixed Sticky Bottom Action Bar */}
      <SafeAreaView edges={['bottom']} style={styles.bottomBar}>
        <View style={styles.bottomBarContent}>
          <TouchableOpacity
            style={styles.contactIconButton}
            onPress={handleContactButtonPress}
            accessibilityRole="button"
            accessibilityLabel="Message host"
          >
            <Icon name="mail" size={20} color={colors.primary} />
          </TouchableOpacity>

          <Button
            title="Schedule a Viewing"
            variant="primary"
            size="lg"
            leftIcon={<Icon name="calendar" size={18} color={colors.onPrimarySolid} />}
            onPress={handleViewingButtonPress}
            style={styles.bookButton}
          />
        </View>
      </SafeAreaView>

      {/* Guest Authentication Prompt Modal */}
      <BottomSheet
        visible={guestAuthModalVisible}
        onClose={() => setGuestAuthModalVisible(false)}
        title="Sign In Required"
      >
        <View style={styles.modalContent}>
          <Text style={styles.modalSubtitle}>
            To schedule viewings and communicate with hosts, please sign in or create a free House Rental account.
          </Text>
          <Button
            title="Sign In to Continue"
            variant="primary"
            size="lg"
            onPress={() => {
              setGuestAuthModalVisible(false);
              router.push('/(auth)/login');
            }}
            fullWidth
            style={{ marginBottom: spacing.sm }}
          />
          <Button
            title="Create an Account"
            variant="outline"
            size="lg"
            onPress={() => {
              setGuestAuthModalVisible(false);
              router.push('/(auth)/register');
            }}
            fullWidth
          />
        </View>
      </BottomSheet>
    </View>
  );
}

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  stateWrapper: {
    flex: 1,
    padding: spacing.lg,
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: 110, // Avoid bottom bar overlap
  },
  body: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  featurePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  featurePillText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
    fontSize: 11,
  },
  title: {
    ...typography.h2,
    color: colors.textPrimary,
    lineHeight: 30,
    marginBottom: spacing.xs,
  },
  priceRow: {
    marginBottom: spacing.md,
  },
  specsContainer: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  specCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    alignItems: 'center',
    gap: 4,
    ...shadows.subtle,
  },
  specValue: {
    ...typography.bodyLargeSemiBold,
    color: colors.textPrimary,
    fontSize: 14,
  },
  specLabel: {
    ...typography.caption,
    color: colors.textMuted,
    fontSize: 11,
  },
  section: {
    marginBottom: spacing.xl,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  descriptionText: {
    ...typography.body,
    color: colors.textMuted,
    lineHeight: 24,
  },
  amenitiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  amenityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  amenityIconCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.primarySurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amenityLabel: {
    ...typography.body,
    color: colors.textPrimary,
    fontSize: 13,
  },
  hostCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    ...shadows.subtle,
  },
  hostAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.accentWarm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: colors.primaryLight,
  },
  hostAvatarText: {
    ...typography.h3,
    color: colors.onAccentWarm,
  },
  hostInfo: {
    flex: 1,
  },
  hostNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  hostName: {
    ...typography.h3,
    color: colors.textPrimary,
  },
  hostRole: {
    ...typography.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  hostPrivacyNote: {
    ...typography.caption,
    fontSize: 10,
    color: colors.textMuted,
    marginTop: 4,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    ...shadows.card,
  },
  bottomBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  contactIconButton: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySurface,
    borderWidth: 1,
    borderColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookButton: {
    flex: 1,
  },
  modalContent: {
    paddingBottom: spacing['2xl'],
  },
  modalSubtitle: {
    ...typography.body,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  reportListingSection: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing.md,
  },
  reportListingButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  reportListingText: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '500',
  },
  fieldLabel: {
    ...typography.label,
    color: colors.textPrimary,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
});
