import React, { useState } from 'react';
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
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { radius } from '../../../src/theme/radius';
import { Icon } from '../../../src/components/ui/Icon';
import { Input } from '../../../src/components/ui/Input';
import { Button } from '../../../src/components/ui/Button';
import { useHostProperties } from '../../../src/context/HostPropertiesContext';
import { createPropertySchema } from '../../../src/utils/validation/property.schemas';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';
import {
  BackendPropertyType,
  BackendRentalPeriod,
  CreatePropertyInput,
} from '../../../src/types/property.types';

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

export default function CreatePropertyScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { createProperty } = useHostProperties();

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [propertyType, setPropertyType] = useState<BackendPropertyType>('APARTMENT');
  const [rentalPeriod, setRentalPeriod] = useState<BackendRentalPeriod>('YEARLY');
  const [price, setPrice] = useState('');
  const [displayAddress, setDisplayAddress] = useState('');
  const [exactAddress, setExactAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('Lekki Phase 1');
  const [city, setCity] = useState('Lekki');
  const [state, setState] = useState('Lagos');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('2');
  const [toilets, setToilets] = useState('2');
  const [isFurnished, setIsFurnished] = useState(false);
  const [isServiced, setIsServiced] = useState(false);

  const handleNumericStepper = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    current: string,
    delta: number,
    minVal: number = 0
  ) => {
    const val = Math.max(minVal, (parseInt(current, 10) || minVal) + delta);
    setter(String(val));
  };

  const handleSubmit = async () => {
    setFormErrors({});

    const rawPayload: CreatePropertyInput = {
      title: title.trim(),
      description: description.trim(),
      propertyType,
      rentalPeriod,
      price: parseInt(price.replace(/,/g, ''), 10) || 0,
      displayAddress: displayAddress.trim(),
      exactAddress: exactAddress.trim(),
      neighborhood: neighborhood.trim(),
      city: city.trim(),
      state: state.trim(),
      bedrooms: parseInt(bedrooms, 10) || 0,
      bathrooms: parseInt(bathrooms, 10) || 1,
      toilets: parseInt(toilets, 10) || 1,
      isFurnished,
      isServiced,
      approxLatitude: 6.4474,
      approxLongitude: 3.4739,
      exactLatitude: 6.4474,
      exactLongitude: 3.4739,
    };

    // Client-side Zod validation
    const validation = createPropertySchema.safeParse(rawPayload);
    if (!validation.success) {
      const errors: Record<string, string> = {};
      validation.error.errors.forEach((err) => {
        const path = err.path.join('.');
        errors[path] = err.message;
      });
      setFormErrors(errors);

      const firstError = validation.error.errors[0]?.message || 'Please check the form inputs.';
      Alert.alert('Validation Error', firstError);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createProperty(validation.data);
      if (res.success && res.data) {
        const createdId = res.data.id;
        Alert.alert(
          'Listing Created!',
          'Your property has been saved as a draft. Now add photos to complete your listing before submitting for review.',
          [
            {
              text: 'Add Photos Now',
              onPress: () =>
                router.replace({
                  pathname: '/(landlord)/property/[id]/photos',
                  params: { id: createdId },
                }),
            },
          ]
        );
      } else {
        Alert.alert('Creation Failed', res.error || 'Could not create property.');
      }
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unexpected error');
    } finally {
      setIsSubmitting(false);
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
        <Text style={styles.topBarTitle}>New Property Listing</Text>
        <View style={styles.backButtonPlaceholder} />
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
          {/* Section 1: Overview */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>1. Basic Details</Text>
            <Text style={styles.sectionSubtitle}>
              Give your rental property an attractive title and description.
            </Text>

            <Input
              label="Listing Title *"
              placeholder="e.g. Luxury 3 Bedroom Apartment in Lekki Phase 1"
              value={title}
              onChangeText={setTitle}
              error={formErrors['title']}
            />

            <Input
              label="Description *"
              placeholder="Describe the property features, neighborhood, access roads, and amenities (min 20 characters)..."
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              error={formErrors['description']}
            />

            {/* Property Type Picker */}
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

            {/* Rental Period Picker */}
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
            <Text style={styles.sectionHeader}>2. Pricing</Text>
            <Text style={styles.sectionSubtitle}>
              Set the rental rate in Nigerian Naira (₦).
            </Text>

            <Input
              label="Rent Price (₦) *"
              placeholder="e.g. 2500000"
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
              error={formErrors['price']}
            />
          </View>

          {/* Section 3: Specs */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>3. Room & Property Specifications</Text>

            {/* Bedrooms Stepper */}
            <View style={styles.stepperRow}>
              <View>
                <Text style={styles.stepperLabel}>Bedrooms</Text>
                <Text style={styles.stepperSubtext}>Number of sleeping rooms</Text>
              </View>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setBedrooms, bedrooms, -1, 0)}
                >
                  <Icon name="minus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.stepperValue}>{bedrooms}</Text>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setBedrooms, bedrooms, 1, 0)}
                >
                  <Icon name="plus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Bathrooms Stepper */}
            <View style={styles.stepperRow}>
              <View>
                <Text style={styles.stepperLabel}>Bathrooms *</Text>
                <Text style={styles.stepperSubtext}>At least 1 bathroom required</Text>
              </View>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setBathrooms, bathrooms, -1, 1)}
                >
                  <Icon name="minus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.stepperValue}>{bathrooms}</Text>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setBathrooms, bathrooms, 1, 1)}
                >
                  <Icon name="plus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Toilets Stepper */}
            <View style={styles.stepperRow}>
              <View>
                <Text style={styles.stepperLabel}>Toilets *</Text>
                <Text style={styles.stepperSubtext}>At least 1 toilet required</Text>
              </View>
              <View style={styles.stepperControls}>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setToilets, toilets, -1, 1)}
                >
                  <Icon name="minus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.stepperValue}>{toilets}</Text>
                <TouchableOpacity
                  style={styles.stepperButton}
                  onPress={() => handleNumericStepper(setToilets, toilets, 1, 1)}
                >
                  <Icon name="plus" size={16} color={colors.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Furnished Switch */}
            <View style={styles.switchRow}>
              <View style={styles.switchTextGroup}>
                <Text style={styles.switchLabel}>Furnished</Text>
                <Text style={styles.switchSubtext}>Includes furniture and appliances</Text>
              </View>
              <Switch
                value={isFurnished}
                onValueChange={setIsFurnished}
                trackColor={{ false: colors.border, true: colors.primarySolid }}
                thumbColor={colors.onPrimarySolid}
              />
            </View>

            {/* Serviced Switch */}
            <View style={styles.switchRow}>
              <View style={styles.switchTextGroup}>
                <Text style={styles.switchLabel}>Serviced</Text>
                <Text style={styles.switchSubtext}>Power, security, waste & maintenance covered</Text>
              </View>
              <Switch
                value={isServiced}
                onValueChange={setIsServiced}
                trackColor={{ false: colors.border, true: colors.primarySolid }}
                thumbColor={colors.onPrimarySolid}
              />
            </View>
          </View>

          {/* Section 4: Location */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>4. Location & Address</Text>
            <Text style={styles.sectionSubtitle}>
              Public display address protects privacy. Exact address is only shared upon confirmed viewing.
            </Text>

            <Input
              label="Public Display Address *"
              placeholder="e.g. Admiralty Way, Lekki Phase 1"
              value={displayAddress}
              onChangeText={setDisplayAddress}
              error={formErrors['displayAddress']}
            />

            <Input
              label="Exact Street Address *"
              placeholder="e.g. Flat 3B, Plot 14, Admiralty Way"
              value={exactAddress}
              onChangeText={setExactAddress}
              error={formErrors['exactAddress']}
            />

            <Input
              label="Neighborhood *"
              placeholder="e.g. Lekki Phase 1"
              value={neighborhood}
              onChangeText={setNeighborhood}
              error={formErrors['neighborhood']}
            />

            <View style={styles.inlineInputsRow}>
              <View style={styles.inlineInputFlex}>
                <Input
                  label="City *"
                  placeholder="e.g. Lekki"
                  value={city}
                  onChangeText={setCity}
                  error={formErrors['city']}
                />
              </View>
              <View style={styles.inlineInputFlex}>
                <Input
                  label="State *"
                  placeholder="e.g. Lagos"
                  value={state}
                  onChangeText={setState}
                  error={formErrors['state']}
                />
              </View>
            </View>
          </View>

          {/* Save Action */}
          <Button
            title="Save as Draft & Continue to Photos"
            onPress={handleSubmit}
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            style={styles.submitButton}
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
  backButtonPlaceholder: {
    width: 36,
  },
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: spacing.md,
    paddingBottom: spacing['4xl'],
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
    marginBottom: 2,
  },
  sectionSubtitle: {
    ...typography.caption,
    color: colors.textMuted,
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
  submitButton: {
    marginTop: spacing.md,
  },
});
