import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../../src/theme/colors';
import { typography } from '../../../../src/theme/typography';
import { spacing } from '../../../../src/theme/spacing';
import { radius } from '../../../../src/theme/radius';
import { ThemeShadows } from '../../../../src/theme/shadows';
import { useTheme, useThemedStyles } from '../../../../src/context/ThemeContext';
import { Icon } from '../../../../src/components/ui/Icon';
import { Button } from '../../../../src/components/ui/Button';
import { StatusBadge, StatusVariant } from '../../../../src/components/ui/StatusBadge';
import { LoadingIndicator } from '../../../../src/components/ui/LoadingIndicator';
import { useHostProperties } from '../../../../src/context/HostPropertiesContext';
import { pickAndValidateImage, PickedImageFile } from '../../../../src/utils/imagePicker';
import { PrivatePropertyDto } from '../../../../src/types/property.types';

const MAX_PHOTOS = 25;

export default function PropertyPhotosScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    properties,
    getPropertyById,
    uploadImage,
    stageImage,
    setCoverImage,
    deleteImage,
    submitForReview,
    isMutating,
  } = useHostProperties();

  const [property, setProperty] = useState<PrivatePropertyDto | null>(null);
  const [isLoadingProperty, setIsLoadingProperty] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadData() {
      if (!id) return;
      setIsLoadingProperty(true);
      const existing = properties.find((p) => p.id === id);
      if (existing) {
        if (mounted) {
          setProperty(existing);
          setIsLoadingProperty(false);
        }
      } else {
        const fetched = await getPropertyById(id);
        if (mounted) {
          setProperty(fetched);
          setIsLoadingProperty(false);
        }
      }
    }
    loadData();
    return () => {
      mounted = false;
    };
  }, [id, properties, getPropertyById]);

  if (isLoadingProperty) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <LoadingIndicator size="large" />
          <Text style={styles.loadingText}>Loading property photos...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!property) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <Text style={styles.errorText}>Property not found.</Text>
          <Button title="Back" onPress={() => router.back()} style={{ marginTop: spacing.md }} />
        </View>
      </SafeAreaView>
    );
  }

  const isDraftOrRejected = property.status === 'DRAFT' || property.status === 'REJECTED';
  const isActiveListing =
    property.status === 'PUBLISHED' ||
    property.status === 'RENTED' ||
    property.status === 'UNAVAILABLE';
  const isPendingReview = property.status === 'PENDING_REVIEW';
  const photos = property.images || [];
  const photoCount = photos.length;
  const isMaxReached = photoCount >= MAX_PHOTOS;
  const mutating = isMutating(property.id);

  const handlePickAndUpload = async () => {
    if (isMaxReached) {
      Alert.alert('Limit Reached', `A listing can contain a maximum of ${MAX_PHOTOS} photos.`);
      return;
    }

    if (isPendingReview) {
      Alert.alert(
        'Upload Disabled',
        'Photos cannot be uploaded while this listing is under administrator review.'
      );
      return;
    }

    const picked = await pickAndValidateImage();
    if (picked.cancelled || !picked.file) {
      if (picked.error) {
        Alert.alert('Upload Error', picked.error);
      }
      return;
    }

    const file: PickedImageFile = picked.file;

    setIsUploading(true);
    try {
      if (isDraftOrRejected) {
        // Direct upload to draft
        const res = await uploadImage(property.id, file);
        if (res.success) {
          Alert.alert('Success', 'Photo uploaded successfully.');
        } else {
          Alert.alert('Upload Failed', res.error || 'Failed to upload image.');
        }
      } else if (isActiveListing) {
        // Staged upload for active listing
        const res = await stageImage(property.id, file);
        if (res.success) {
          Alert.alert(
            'Photo Staged',
            'Photo uploaded and staged for administrator review. It will become visible once approved.'
          );
        } else {
          Alert.alert('Staging Failed', res.error || 'Failed to stage image.');
        }
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSetCover = async (imageId: string) => {
    if (!isDraftOrRejected) {
      Alert.alert(
        'Cover Image Locked',
        'Cover photo changes on active listings must be submitted via pending edit proposals.'
      );
      return;
    }

    const res = await setCoverImage(property.id, imageId);
    if (!res.success) {
      Alert.alert('Action Failed', res.error || 'Could not designate cover photo.');
    }
  };

  const handleDeleteImage = (imageId: string) => {
    if (isPendingReview) {
      Alert.alert('Action Disabled', 'Cannot delete photos while listing is in review.');
      return;
    }

    Alert.alert(
      'Delete Photo',
      'Are you sure you want to delete this property photo? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const res = await deleteImage(property.id, imageId);
            if (!res.success) {
              Alert.alert('Delete Failed', res.error || 'Could not delete photo.');
            }
          },
        },
      ]
    );
  };

  const handleSubmitForReview = async () => {
    if (photoCount === 0) {
      Alert.alert(
        'Photo Required',
        'A listing must include at least one photo before submitting for review.'
      );
      return;
    }

    Alert.alert(
      'Submit for Review',
      'Are you sure you want to submit this listing for admin review? Listing will be locked while in review.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit',
          onPress: async () => {
            setIsSubmittingReview(true);
            const res = await submitForReview(property.id);
            setIsSubmittingReview(false);
            if (res.success) {
              Alert.alert(
                'Submitted!',
                'Your listing is now in review by administrators. You will be notified once reviewed.',
                [
                  {
                    text: 'View Listings',
                    onPress: () => router.replace('/(landlord)/(tabs)/listings'),
                  },
                ]
              );
            } else {
              Alert.alert('Submission Failed', res.error || 'Could not submit listing for review.');
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-left" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Property Photos</Text>
        <TouchableOpacity
          onPress={() =>
            router.push({
              pathname: '/(landlord)/property/[id]/edit',
              params: { id: property.id },
            })
          }
          style={styles.editIconBtn}
        >
          <Icon name="edit" size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Overview Card */}
        <View style={styles.overviewCard}>
          <View style={styles.overviewTop}>
            <Text style={styles.propertyTitle} numberOfLines={1}>
              {property.title}
            </Text>
            <StatusBadge
              status={property.status.toLowerCase() as StatusVariant}
              label={property.status.replace('_', ' ')}
            />
          </View>

          <View style={styles.photoCountRow}>
            <Text style={styles.photoCountLabel}>Uploaded Photos:</Text>
            <Text style={styles.photoCountValue}>
              {photoCount} / {MAX_PHOTOS}
            </Text>
          </View>

          {/* Active Listing Staging Info */}
          {isActiveListing && (
            <View style={styles.stagedNotice}>
              <Icon name="info" size={14} color={colors.primary} />
              <Text style={styles.stagedNoticeText}>
                Active listing: Uploaded photos will be staged for administrator verification.
              </Text>
            </View>
          )}

          {/* In Review Info */}
          {isPendingReview && (
            <View style={styles.reviewNotice}>
              <Icon name="info" size={14} color={colors.warning} />
              <Text style={styles.reviewNoticeText}>
                Listing is in review. Photo modifications are locked until review completes.
              </Text>
            </View>
          )}
        </View>

        {/* Upload Action Card */}
        {!isPendingReview && (
          <TouchableOpacity
            style={[styles.uploadCard, isMaxReached && styles.uploadCardDisabled]}
            onPress={handlePickAndUpload}
            disabled={isUploading || isMaxReached || mutating}
            activeOpacity={0.8}
          >
            {isUploading ? (
              <View style={styles.uploadingContainer}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.uploadingText}>Uploading photo...</Text>
              </View>
            ) : (
              <View style={styles.uploadContent}>
                <View style={styles.uploadIconWrapper}>
                  <Icon name="camera" size={24} color={colors.primary} />
                </View>
                <Text style={styles.uploadTitle}>
                  {isMaxReached ? 'Maximum Photos Reached' : 'Upload Property Photo'}
                </Text>
                <Text style={styles.uploadSubtitle}>
                  JPEG, PNG, WebP • Max 5MB per image
                </Text>
              </View>
            )}
          </TouchableOpacity>
        )}

        {/* Photos Grid */}
        <View style={styles.gridSection}>
          <Text style={styles.gridSectionTitle}>Current Gallery</Text>

          {photoCount === 0 ? (
            <View style={styles.emptyGallery}>
              <Icon name="image" size={48} color={colors.textMuted} />
              <Text style={styles.emptyGalleryTitle}>No photos yet</Text>
              <Text style={styles.emptyGallerySubtitle}>
                Add high-quality photos of the living room, bedrooms, kitchen, and exterior to make your listing stand out.
              </Text>
            </View>
          ) : (
            <View style={styles.photosGrid}>
              {photos.map((item) => (
                <View key={item.id} style={styles.gridItem}>
                  <Image source={{ uri: item.imageUrl }} style={styles.gridImage} resizeMode="cover" />

                  {/* Cover Badge */}
                  {item.isCover && (
                    <View style={styles.coverBadge}>
                      <Icon name="check" size={12} color={colors.onPrimarySolid} />
                      <Text style={styles.coverBadgeText}>Cover</Text>
                    </View>
                  )}

                  {/* Action Overlay */}
                  <View style={styles.gridItemActions}>
                    {!item.isCover && isDraftOrRejected && (
                      <TouchableOpacity
                        style={styles.makeCoverBtn}
                        onPress={() => handleSetCover(item.id)}
                        disabled={mutating}
                      >
                        <Text style={styles.makeCoverText}>Make Cover</Text>
                      </TouchableOpacity>
                    )}

                    {!isPendingReview && (
                      <TouchableOpacity
                        style={styles.deletePhotoBtn}
                        onPress={() => handleDeleteImage(item.id)}
                        disabled={mutating}
                      >
                        <Icon name="trash" size={14} color={colors.error} />
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Submit for Review Primary CTA (Draft or Rejected listings) */}
        {isDraftOrRejected && (
          <View style={styles.submitSection}>
            <Button
              title="Submit Listing for Admin Review"
              onPress={handleSubmitForReview}
              variant="primary"
              size="lg"
              isLoading={isSubmittingReview}
              disabled={photoCount === 0 || mutating}
              style={styles.submitButton}
            />
            {photoCount === 0 && (
              <Text style={styles.requirementHint}>
                * At least 1 photo is required before submitting for review
              </Text>
            )}
          </View>
        )}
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
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
    },
    loadingText: {
      ...typography.body,
      color: colors.textMuted,
      marginTop: spacing.sm,
    },
    errorText: {
      ...typography.body,
      color: colors.error,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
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
    },
    topBarTitle: {
      ...typography.h3,
      color: colors.textPrimary,
    },
    editIconBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.primarySurface,
    },
    container: {
      flex: 1,
    },
    contentContainer: {
      padding: spacing.md,
      paddingBottom: spacing['4xl'],
    },
    overviewCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.md,
    },
    overviewTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.xs,
    },
    propertyTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      flex: 1,
      marginRight: spacing.sm,
    },
    photoCountRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: spacing.xs,
    },
    photoCountLabel: {
      ...typography.caption,
      color: colors.textMuted,
      fontWeight: '600',
    },
    photoCountValue: {
      ...typography.caption,
      color: colors.textPrimary,
      fontWeight: '700',
    },
    stagedNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primarySurface,
      padding: spacing.xs + 2,
      borderRadius: radius.sm,
      marginTop: spacing.sm,
      gap: spacing.xs,
    },
    stagedNoticeText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '600',
      flex: 1,
    },
    reviewNotice: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.warningSurface,
      padding: spacing.xs + 2,
      borderRadius: radius.sm,
      marginTop: spacing.sm,
      gap: spacing.xs,
    },
    reviewNoticeText: {
      ...typography.caption,
      color: colors.warning,
      fontWeight: '600',
      flex: 1,
    },
    uploadCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 2,
      borderColor: colors.primaryLight,
      borderStyle: 'dashed',
      padding: spacing.lg,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.lg,
    },
    uploadCardDisabled: {
      borderColor: colors.border,
      backgroundColor: colors.surfaceMuted,
    },
    uploadContent: {
      alignItems: 'center',
    },
    uploadIconWrapper: {
      width: 48,
      height: 48,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xs,
    },
    uploadTitle: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
      marginBottom: 2,
    },
    uploadSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
    },
    uploadingContainer: {
      alignItems: 'center',
      paddingVertical: spacing.sm,
    },
    uploadingText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '600',
      marginTop: spacing.xs,
    },
    gridSection: {
      marginBottom: spacing.xl,
    },
    gridSectionTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    emptyGallery: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.xl,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyGalleryTitle: {
      ...typography.h3,
      color: colors.textPrimary,
      marginTop: spacing.sm,
      marginBottom: spacing.xs,
    },
    emptyGallerySubtitle: {
      ...typography.caption,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 18,
    },
    photosGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    gridItem: {
      width: '47.5%',
      height: 150,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: colors.surfaceMuted,
      position: 'relative',
      borderWidth: 1,
      borderColor: colors.border,
      ...shadows.subtle,
    },
    gridImage: {
      width: '100%',
      height: '100%',
    },
    coverBadge: {
      position: 'absolute',
      top: spacing.xs,
      left: spacing.xs,
      backgroundColor: colors.primarySolid,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.xs + 2,
      paddingVertical: 2,
      borderRadius: radius.pill,
      gap: 2,
    },
    coverBadgeText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.onPrimarySolid,
    },
    gridItemActions: {
      position: 'absolute',
      bottom: spacing.xs,
      left: spacing.xs,
      right: spacing.xs,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    makeCoverBtn: {
      backgroundColor: colors.imageOverlay,
      paddingHorizontal: spacing.xs + 2,
      paddingVertical: 4,
      borderRadius: radius.sm,
    },
    makeCoverText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.onImageOverlay,
    },
    deletePhotoBtn: {
      backgroundColor: colors.floatingSurface,
      borderWidth: 1,
      borderColor: colors.floatingBorder,
      width: 28,
      height: 28,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: 'auto',
    },
    submitSection: {
      marginTop: spacing.md,
    },
    submitButton: {
      width: '100%',
    },
    requirementHint: {
      ...typography.caption,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: spacing.xs,
    },
  });
