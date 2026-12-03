import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Switch,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../../src/theme/colors';
import { typography } from '../../../../src/theme/typography';
import { spacing } from '../../../../src/theme/spacing';
import { radius } from '../../../../src/theme/radius';
import { Icon } from '../../../../src/components/ui/Icon';
import { Input } from '../../../../src/components/ui/Input';
import { Button } from '../../../../src/components/ui/Button';
import { StatusBadge, StatusVariant } from '../../../../src/components/ui/StatusBadge';
import { LoadingIndicator } from '../../../../src/components/ui/LoadingIndicator';
import { useHostProperties } from '../../../../src/context/HostPropertiesContext';
import { useTheme, useThemedStyles } from '../../../../src/context/ThemeContext';
import {
  updateDraftPropertySchema,
  submitPendingEditsSchema,
} from '../../../../src/utils/validation/property.schemas';
import {
  BackendPropertyType,
  BackendRentalPeriod,
  PrivatePropertyDto,
} from '../../../../src/types/property.types';

const PROPERTY_TYPES: { label: string; value: BackendPropertyType }[] = [
  { label: 'Apartment', value: 'APARTMENT' },
  { label: 'House', value: 'HOUSE' },
  { label: 'Duplex', value: 'DUPLEX' },
  { label: 'Terrace', value: 'TERRACE' },
  { label: 'Studio', value: 'STUDIO' },
  { label: 'Penthouse', value: 'PENTHOUSE' },
  { label: 'Commercial', value: 'COMMERCIAL' },
];

const RENTAL_PERIODS: { label: string; value: BackendRentalPeriod }[] = [
  { label: 'Yearly (Per Annum)', value: 'YEARLY' },
  { label: 'Monthly', value: 'MONTHLY' },
];

export default function EditPropertyScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    properties,
    getPropertyById,
    updateDraft,
    submitPendingEdits,
    withdrawPendingEdits,
    withdrawSubmission,
  } = useHostProperties();

  const [property, setProperty] = useState<PrivatePropertyDto | null>(null);
  const [isLoadingProperty, setIsLoadingProperty] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Form Fields
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [propertyType, setPropertyType] = useState<BackendPropertyType>('APARTMENT');
  const [rentalPeriod, setRentalPeriod] = useState<BackendRentalPeriod>('YEARLY');
  const [price, setPrice] = useState('');
  const [displayAddress, setDisplayAddress] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('2');
  const [toilets, setToilets] = useState('2');
  const [isFurnished, setIsFurnished] = useState(false);
  const [isServiced, setIsServiced] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadData() {
      if (!id) return;
      setIsLoadingProperty(true);
      const existing = properties.find((p) => p.id === id);
      if (existing) {
        populateFields(existing);
        if (mounted) {
          setProperty(existing);
          setIsLoadingProperty(false);
        }
      } else {
        const fetched = await getPropertyById(id);
        if (mounted) {
          if (fetched) {
            populateFields(fetched);
            setProperty(fetched);
          }
          setIsLoadingProperty(false);
        }
      }
    }
    loadData();
    return () => {
      mounted = false;
    };
  }, [id, properties, getPropertyById]);

  const populateFields = (p: PrivatePropertyDto) => {
    setTitle(p.title);
    setDescription(p.description);
    setPropertyType(p.propertyType);
    setRentalPeriod(p.rentalPeriod);
    setPrice(String(p.price));
    setDisplayAddress(p.displayAddress);
    setExactAddress(p.exactAddress || p.displayAddress);
    setNeighborhood(p.neighborhood);
    setCity(p.city);
    setState(p.state);
    setBedrooms(String(p.bedrooms));
    setBathrooms(String(p.bathrooms));
    setToilets(String(p.toilets));
    setIsFurnished(p.isFurnished);
    setIsServiced(p.isServiced);
  };

  const handleNumericStepper = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    current: string,
    delta: number,
    minVal: number = 0
  ) => {
    const val = Math.max(minVal, (parseInt(current, 10) || minVal) + delta);
    setter(String(val));
  };

  if (isLoadingProperty) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.centerContainer}>
          <LoadingIndicator size="large" />
          <Text style={styles.loadingText}>Loading property details...</Text>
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
  const isPendingReview = property.status === 'PENDING_REVIEW';
  const isActiveListing =
    property.status === 'PUBLISHED' ||
    property.status === 'RENTED' ||
    property.status === 'UNAVAILABLE';

  const handleWithdrawPendingEdits = async () => {
    if (!property.pendingChanges?.submissionId) return;

    Alert.alert(
      'Withdraw Proposed Edits',
      'Are you sure you want to withdraw your proposed changes from admin review?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Withdraw',
          style: 'destructive',
          onPress: async () => {
            setIsSubmitting(true);
            const res = await withdrawPendingEdits(
              property.id,
              property.pendingChanges!.submissionId
            );
            setIsSubmitting(false);
            if (res.success) {
              Alert.alert('Withdrawn', 'Your proposed edits have been withdrawn.');
            } else {
              Alert.alert('Withdrawal Failed', res.error || 'Could not withdraw changes.');
            }
          },
        },
      ]
    );
  };

  const handleWithdrawFromReview = async () => {
    Alert.alert(
      'Withdraw Submission',
      'Withdraw this listing back to draft status so you can edit it directly?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Withdraw to Draft',
          onPress: async () => {
            setIsSubmitting(true);
            const res = await withdrawSubmission(property.id);
            setIsSubmitting(false);
            if (res.success) {
              Alert.alert('Withdrawn', 'Listing is now in draft status and open for editing.');
            } else {
              Alert.alert('Withdrawal Failed', res.error || 'Could not withdraw listing.');
            }
          },
        },
      ]
    );
  };

  const handleSave = async () => {
    setFormErrors({});

    if (isPendingReview) {
      Alert.alert(
        'Listing in Review',
        'Direct edits are disabled while this listing is under admin review. Please withdraw submission to edit.'
      );
      return;
    }

    if (isActiveListing && property.pendingChanges) {
      Alert.alert(
        'Pending Edits In Progress',
        'You already have proposed edits awaiting admin approval. Please withdraw them first if you wish to propose new changes.'
      );
      return;
    }

    const numericPrice = parseInt(price.replace(/,/g, ''), 10) || 0;
    const numericBeds = parseInt(bedrooms, 10) || 0;
    const numericBaths = parseInt(bathrooms, 10) || 1;
    const numericToilets = parseInt(toilets, 10) || 1;

    if (isDraftOrRejected) {
      // Direct update
      const draftPayload = {
        title: title.trim(),
        description: description.trim(),
        propertyType,
        rentalPeriod,
        price: numericPrice,
        displayAddress: displayAddress.trim(),
        exactAddress: exactAddress.trim(),
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        state: state.trim(),
        bedrooms: numericBeds,
        bathrooms: numericBaths,
        toilets: numericToilets,
        isFurnished,
        isServiced,
      };

      const validation = updateDraftPropertySchema.safeParse(draftPayload);
      if (!validation.success) {
        const errors: Record<string, string> = {};
        validation.error.errors.forEach((err) => {
          errors[err.path.join('.')] = err.message;
        });
        setFormErrors(errors);
        Alert.alert('Validation Error', validation.error.errors[0]?.message || 'Please check form.');
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await updateDraft(property.id, validation.data);
        if (res.success) {
          Alert.alert('Changes Saved', 'Listing draft has been updated successfully.');
          router.back();
        } else {
          Alert.alert('Update Failed', res.error || 'Could not update listing.');
        }
      } catch (err) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Update error');
      } finally {
        setIsSubmitting(false);
      }
    } else if (isActiveListing) {
      // Staged edits proposal
      const stagedPayload = {
        title: title.trim(),
        description: description.trim(),
        propertyType,
        rentalPeriod,
        price: numericPrice,
        displayAddress: displayAddress.trim(),
        exactAddress: exactAddress.trim(),
        neighborhood: neighborhood.trim(),
        city: city.trim(),
        state: state.trim(),
        approxLatitude: property.approxLatitude,
        approxLongitude: property.approxLongitude,
        exactLatitude: property.exactLatitude,
        exactLongitude: property.exactLongitude,
        bedrooms: numericBeds,
        bathrooms: numericBaths,
        toilets: numericToilets,
        isFurnished,
        isServiced,
        images: property.images.map((img) => ({
          imageUrl: img.imageUrl,
          displayOrder: img.displayOrder,
          isCover: img.isCover,
        })),
        amenityIds: property.amenities.map((a) => a.id),
      };

      const stagedValidation = submitPendingEditsSchema.safeParse(stagedPayload);
      if (!stagedValidation.success) {
        Alert.alert(
          'Validation Error',
          stagedValidation.error.errors[0]?.message || 'Invalid changes.'
        );
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await submitPendingEdits(property.id, stagedValidation.data);
        if (res.success) {
          Alert.alert(
            'Proposed Changes Submitted',
            'Your proposed edits have been submitted for admin approval. Existing listing remains active until approved.'
          );
          router.back();
        } else {
          Alert.alert('Submission Failed', res.error || 'Could not submit proposed edits.');
        }
      } catch (err) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Submission error');
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Top App Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Icon name="arrow-left" size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.topBarTitle}>Edit Listing</Text>
        <TouchableOpacity
          onPress={() =>
            router.push({
              pathname: '/(landlord)/property/[id]/photos',
              params: { id: property.id },
            })
          }
          style={styles.photosIconBtn}
        >
          <Icon name="camera" size={20} color={colors.primary} />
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
          {/* Status Header Banner */}
          <View style={styles.statusHeaderCard}>
            <View style={styles.statusRow}>
              <Text style={styles.statusLabel}>Current Status:</Text>
              <StatusBadge
                status={property.status.toLowerCase() as StatusVariant}
                label={property.status.replace('_', ' ')}
              />
            </View>

            {/* In Review Warning */}
            {isPendingReview && (
              <View style={styles.bannerAlert}>
                <Icon name="info" size={16} color={colors.warning} />
                <View style={styles.bannerAlertTextGroup}>
                  <Text style={styles.bannerAlertTitle}>Locked Under Admin Review</Text>
                  <Text style={styles.bannerAlertSubtitle}>
                    This listing cannot be edited directly while administrators are reviewing it.
                  </Text>
                  <Button
                    title="Withdraw to Draft"
                    variant="outline"
                    size="sm"
                    onPress={handleWithdrawFromReview}
                    style={{ marginTop: spacing.xs }}
                  />
                </View>
              </View>
            )}

            {/* Pending Staged Changes Banner */}
            {property.pendingChanges && (
              <View style={[styles.bannerAlert, { backgroundColor: colors.warningSurface }]}>
                <Icon name="alert-circle" size={16} color={colors.warning} />
                <View style={styles.bannerAlertTextGroup}>
                  <Text style={[styles.bannerAlertTitle, { color: colors.warning }]}>
                    Proposed Changes Awaiting Approval
                  </Text>
                  <Text style={styles.bannerAlertSubtitle}>
                    You have submitted edits that are currently pending admin review.
                  </Text>
                  <Button
                    title="Withdraw Proposed Changes"
                    variant="outline"
                    size="sm"
                    onPress={handleWithdrawPendingEdits}
                    style={{ marginTop: spacing.xs }}
                  />
                </View>
              </View>
            )}

            {/* Active Listing Note */}
            {isActiveListing && !property.pendingChanges && (
              <View style={styles.activeListingNote}>
                <Icon name="info" size={14} color={colors.primary} />
                <Text style={styles.activeListingNoteText}>
                  Active listing: Edits will be submitted as proposed changes for admin approval.
                </Text>
              </View>
            )}
          </View>

          {/* Form Section 1: Overview */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Basic Details</Text>

            <Input
              label="Listing Title *"
              value={title}
              onChangeText={setTitle}
              error={formErrors['title']}
              editable={!isPendingReview && !property.pendingChanges}
            />

            <Input
              label="Description *"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              error={formErrors['description']}
              editable={!isPendingReview && !property.pendingChanges}
            />

            <Text style={styles.fieldLabel}>Property Type *</Text>
            <View style={styles.pickerPillsContainer}>
              {PROPERTY_TYPES.map((type) => (
                <TouchableOpacity
                  key={type.value}
                  style={[
                    styles.pickerPill,
                    propertyType === type.value && styles.pickerPillSelected,
                  ]}
                  onPress={() => setPropertyType(type.value)}
                  disabled={isPendingReview || Boolean(property.pendingChanges)}
                >
                  <Text
                    style={[
                      styles.pickerPillText,
                      propertyType === type.value && styles.pickerPillTextSelected,
                    ]}
                  >
                    {type.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Rental Period *</Text>
            <View style={styles.pickerPillsContainer}>
              {RENTAL_PERIODS.map((period) => (
                <TouchableOpacity
                  key={period.value}
                  style={[
                    styles.pickerPill,
                    rentalPeriod === period.value && styles.pickerPillSelected,
                  ]}
                  onPress={() => setRentalPeriod(period.value)}
                  disabled={isPendingReview || Boolean(property.pendingChanges)}
                >
                  <Text
                    style={[
                      styles.pickerPillText,
                      rentalPeriod === period.value && styles.pickerPillTextSelected,
                    ]}
                  >
                    {period.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          {/* Section 2: Pricing */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Pricing</Text>

            <Input
              label="Rent Price (₦) *"
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
              error={formErrors['price']}
              editable={!isPendingReview && !property.pendingChanges}
            />
          </View>

          {/* Section 3: Specs */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Specifications</Text>

            {/* Bedrooms Stepper */}
            <View style={styles.stepperRow}>
              <View>
                <Text style={styles.stepperLabel}>Bedrooms</Text>
                <Text style={styles.stepperSubtext}>Sleeping rooms</Text>
              </View>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setBedrooms, bedrooms, -1, 0)}
                  disabled={isPendingReview || Boolean(property.pendingChanges)}
                >
                  <Icon name="minus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.stepperValue}>{bedrooms}</Text>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setBedrooms, bedrooms, 1, 0)}
                  disabled={isPendingReview || Boolean(property.pendingChanges)}
                >
                  <Icon name="plus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Bathrooms Stepper */}
            <View style={styles.stepperRow}>
              <View>
                <Text style={styles.stepperLabel}>Bathrooms *</Text>
                <Text style={styles.stepperSubtext}>At least 1 bathroom</Text>
              </View>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setBathrooms, bathrooms, -1, 1)}
                  disabled={isPendingReview || Boolean(property.pendingChanges)}
                >
                  <Icon name="minus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.stepperValue}>{bathrooms}</Text>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setBathrooms, bathrooms, 1, 1)}
                  disabled={isPendingReview || Boolean(property.pendingChanges)}
                >
                  <Icon name="plus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Toilets Stepper */}
            <View style={styles.stepperRow}>
              <View>
                <Text style={styles.stepperLabel}>Toilets *</Text>
                <Text style={styles.stepperSubtext}>At least 1 toilet</Text>
              </View>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setToilets, toilets, -1, 1)}
                  disabled={isPendingReview || Boolean(property.pendingChanges)}
                >
                  <Icon name="minus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.stepperValue}>{toilets}</Text>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setToilets, toilets, 1, 1)}
                  disabled={isPendingReview || Boolean(property.pendingChanges)}
                >
                  <Icon name="plus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Furnished */}
            <View style={styles.switchRow}>
              <View style={styles.switchTextGroup}>
                <Text style={styles.switchLabel}>Furnished</Text>
                <Text style={styles.switchSubtext}>Includes furniture and appliances</Text>
              </View>
              <Switch
                value={isFurnished}
                onValueChange={setIsFurnished}
                disabled={isPendingReview || Boolean(property.pendingChanges)}
                trackColor={{ false: colors.border, true: colors.primarySolid }}
                thumbColor={colors.onPrimarySolid}
              />
            </View>

            {/* Serviced */}
            <View style={styles.switchRow}>
              <View style={styles.switchTextGroup}>
                <Text style={styles.switchLabel}>Serviced</Text>
                <Text style={styles.switchSubtext}>Security, power, and facilities included</Text>
              </View>
              <Switch
                value={isServiced}
                onValueChange={setIsServiced}
                disabled={isPendingReview || Boolean(property.pendingChanges)}
                trackColor={{ false: colors.border, true: colors.primarySolid }}
                thumbColor={colors.onPrimarySolid}
              />
            </View>
          </View>

          {/* Section 4: Address */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>Address & Location</Text>

            <Input
              label="Public Display Address *"
              value={displayAddress}
              onChangeText={setDisplayAddress}
              error={formErrors['displayAddress']}
              editable={!isPendingReview && !property.pendingChanges}
            />

            <Input
              label="Exact Street Address *"
              value={exactAddress}
              onChangeText={setExactAddress}
              error={formErrors['exactAddress']}
              editable={!isPendingReview && !property.pendingChanges}
            />

            <Input
              label="Neighborhood *"
              value={neighborhood}
              onChangeText={setNeighborhood}
              error={formErrors['neighborhood']}
              editable={!isPendingReview && !property.pendingChanges}
            />

            <View style={styles.inlineInputsRow}>
              <View style={styles.inlineInputFlex}>
                <Input
                  label="City *"
                  value={city}
                  onChangeText={setCity}
                  error={formErrors['city']}
                  editable={!isPendingReview && !property.pendingChanges}
                />
              </View>
              <View style={styles.inlineInputFlex}>
                <Input
                  label="State *"
                  value={state}
                  onChangeText={setState}
                  error={formErrors['state']}
                  editable={!isPendingReview && !property.pendingChanges}
                />
              </View>
            </View>
          </View>

          {/* Save Action */}
          <Button
            title={
              isActiveListing
                ? 'Submit Changes for Admin Review'
                : 'Save Changes'
            }
            onPress={handleSave}
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            disabled={isPendingReview || Boolean(property.pendingChanges)}
            style={styles.saveButton}
          />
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
    keyboardContainer: {
      flex: 1,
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
    photosIconBtn: {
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
    statusHeaderCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.md,
    },
    statusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    statusLabel: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
    },
    bannerAlert: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceMuted,
      padding: spacing.sm,
      borderRadius: radius.md,
      marginTop: spacing.sm,
      gap: spacing.sm,
    },
    bannerAlertTextGroup: {
      flex: 1,
    },
    bannerAlertTitle: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    bannerAlertSubtitle: {
      ...typography.caption,
      color: colors.textMuted,
      lineHeight: 18,
      marginTop: 2,
    },
    activeListingNote: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.primarySurface,
      padding: spacing.xs + 2,
      borderRadius: radius.sm,
      marginTop: spacing.sm,
      gap: spacing.xs,
    },
    activeListingNoteText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '600',
      flex: 1,
    },
    section: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.lg,
    },
    sectionHeader: {
      ...typography.h3,
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    fieldLabel: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: spacing.xs,
      marginTop: spacing.sm,
      textTransform: 'uppercase',
    },
    pickerPillsContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    pickerPill: {
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    pickerPillSelected: {
      backgroundColor: colors.primarySurface,
      borderColor: colors.primary,
    },
    pickerPillText: {
      ...typography.caption,
      color: colors.textMuted,
      fontWeight: '600',
    },
    pickerPillTextSelected: {
      color: colors.primary,
      fontWeight: '700',
    },
    stepperRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    stepperLabel: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
    },
    stepperSubtext: {
      ...typography.caption,
      color: colors.textMuted,
    },
    stepperControls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    stepperButton: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    stepperValue: {
      ...typography.h3,
      color: colors.textPrimary,
      minWidth: 20,
      textAlign: 'center',
    },
    switchRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    switchTextGroup: {
      flex: 1,
      marginRight: spacing.md,
    },
    switchLabel: {
      ...typography.bodySemiBold,
      color: colors.textPrimary,
    },
    switchSubtext: {
      ...typography.caption,
      color: colors.textMuted,
    },
    inlineInputsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    inlineInputFlex: {
      flex: 1,
    },
    saveButton: {
      marginTop: spacing.md,
    },
  });
