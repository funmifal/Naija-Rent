import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
} from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing } from '../../theme/spacing';
import { radius } from '../../theme/radius';
import { BottomSheet } from '../ui/BottomSheet';
import { FilterChip } from '../ui/FilterChip';
import { Button } from '../ui/Button';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import {
  PropertyFilterParams,
  BackendPropertyType,
  BackendRentalPeriod,
  PropertyAmenityDto,
} from '../../types/property.types';
import { propertyService } from '../../services/api/propertyService';

export interface FilterBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  filters: PropertyFilterParams;
  onApply: (newFilters: PropertyFilterParams) => void;
  onReset: () => void;
}

const PROPERTY_TYPES: { label: string; value: BackendPropertyType }[] = [
  { label: 'Apartment', value: 'APARTMENT' },
  { label: 'House', value: 'HOUSE' },
  { label: 'Duplex', value: 'DUPLEX' },
  { label: 'Terrace', value: 'TERRACE' },
  { label: 'Studio', value: 'STUDIO' },
  { label: 'Penthouse', value: 'PENTHOUSE' },
  { label: 'Commercial', value: 'COMMERCIAL' },
];

const POPULAR_CITIES = [
  'Lagos',
  'Abuja',
  'Port Harcourt',
  'Ibadan',
  'Enugu',
];

const BED_OPTIONS = [0, 1, 2, 3, 4, 5];
const BATH_OPTIONS = [0, 1, 2, 3, 4];

export const FilterBottomSheet: React.FC<FilterBottomSheetProps> = ({
  visible,
  onClose,
  filters,
  onApply,
  onReset,
}) => {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [selectedCity, setSelectedCity] = useState<string>(filters.city || '');
  const [selectedType, setSelectedType] = useState<BackendPropertyType | undefined>(
    filters.propertyType
  );
  const [rentalPeriod, setRentalPeriod] = useState<BackendRentalPeriod | undefined>(
    filters.rentalPeriod
  );
  const [minPriceText, setMinPriceText] = useState<string>(
    filters.minPrice !== undefined ? String(filters.minPrice) : ''
  );
  const [maxPriceText, setMaxPriceText] = useState<string>(
    filters.maxPrice !== undefined ? String(filters.maxPrice) : ''
  );
  const [selectedBeds, setSelectedBeds] = useState<number | undefined>(
    filters.bedrooms
  );
  const [selectedBaths, setSelectedBaths] = useState<number | undefined>(
    filters.bathrooms
  );
  const [isFurnished, setIsFurnished] = useState<boolean | undefined>(
    filters.isFurnished
  );
  const [isServiced, setIsServiced] = useState<boolean | undefined>(
    filters.isServiced
  );
  const [sortBy, setSortBy] = useState<'createdAt' | 'price' | 'bedrooms'>(
    filters.sortBy || 'createdAt'
  );
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>(
    filters.sortOrder || 'desc'
  );

  // Amenities list
  const [availableAmenities, setAvailableAmenities] = useState<PropertyAmenityDto[]>([]);
  const [selectedAmenityIds, setSelectedAmenityIds] = useState<Set<string>>(() => {
    if (!filters.amenityIds) return new Set();
    return new Set(filters.amenityIds.split(',').map((id) => id.trim()).filter(Boolean));
  });

  const [priceError, setPriceError] = useState<string | null>(null);

  // Sync state when filters prop changes or modal opens
  useEffect(() => {
    if (visible) {
      setSelectedCity(filters.city || '');
      setSelectedType(filters.propertyType);
      setRentalPeriod(filters.rentalPeriod);
      setMinPriceText(filters.minPrice !== undefined ? String(filters.minPrice) : '');
      setMaxPriceText(filters.maxPrice !== undefined ? String(filters.maxPrice) : '');
      setSelectedBeds(filters.bedrooms);
      setSelectedBaths(filters.bathrooms);
      setIsFurnished(filters.isFurnished);
      setIsServiced(filters.isServiced);
      setSortBy(filters.sortBy || 'createdAt');
      setSortOrder(filters.sortOrder || 'desc');
      if (filters.amenityIds) {
        setSelectedAmenityIds(
          new Set(filters.amenityIds.split(',').map((id) => id.trim()).filter(Boolean))
        );
      } else {
        setSelectedAmenityIds(new Set());
      }
      setPriceError(null);
    }
  }, [visible, filters]);

  // Fetch amenities on mount
  useEffect(() => {
    let active = true;
    propertyService.listAmenities().then((res) => {
      if (active && res.success && res.data) {
        setAvailableAmenities(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleAmenity = (id: string) => {
    setSelectedAmenityIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleApply = () => {
    const minP = minPriceText.trim() ? Number(minPriceText.trim()) : undefined;
    const maxP = maxPriceText.trim() ? Number(maxPriceText.trim()) : undefined;

    if (minP !== undefined && maxP !== undefined && minP > maxP) {
      setPriceError('Minimum price cannot exceed maximum price');
      return;
    }
    setPriceError(null);

    const updated: PropertyFilterParams = {
      ...filters,
      page: 1,
      city: selectedCity.trim() ? selectedCity.trim() : undefined,
      propertyType: selectedType,
      rentalPeriod: rentalPeriod,
      minPrice: minP,
      maxPrice: maxP,
      bedrooms: selectedBeds !== undefined && selectedBeds > 0 ? selectedBeds : undefined,
      bathrooms: selectedBaths !== undefined && selectedBaths > 0 ? selectedBaths : undefined,
      isFurnished: isFurnished,
      isServiced: isServiced,
      sortBy: sortBy,
      sortOrder: sortOrder,
      amenityIds:
        selectedAmenityIds.size > 0 ? Array.from(selectedAmenityIds).join(',') : undefined,
    };

    onApply(updated);
    onClose();
  };

  const handleReset = () => {
    setSelectedCity('');
    setSelectedType(undefined);
    setRentalPeriod(undefined);
    setMinPriceText('');
    setMaxPriceText('');
    setSelectedBeds(undefined);
    setSelectedBaths(undefined);
    setIsFurnished(undefined);
    setIsServiced(undefined);
    setSortBy('createdAt');
    setSortOrder('desc');
    setSelectedAmenityIds(new Set());
    setPriceError(null);
    onReset();
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Filter Listings"
      rightActionText="Reset All"
      onRightActionPress={handleReset}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Sort By Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Sort Results</Text>
          <View style={styles.chipRow}>
            <FilterChip
              label="Newest"
              selected={sortBy === 'createdAt' && sortOrder === 'desc'}
              onPress={() => {
                setSortBy('createdAt');
                setSortOrder('desc');
              }}
            />
            <FilterChip
              label="Price: Low to High"
              selected={sortBy === 'price' && sortOrder === 'asc'}
              onPress={() => {
                setSortBy('price');
                setSortOrder('asc');
              }}
            />
            <FilterChip
              label="Price: High to Low"
              selected={sortBy === 'price' && sortOrder === 'desc'}
              onPress={() => {
                setSortBy('price');
                setSortOrder('desc');
              }}
            />
          </View>
        </View>

        {/* City Filter */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>City</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
            <View style={styles.chipRow}>
              <FilterChip
                label="All Cities"
                selected={!selectedCity}
                onPress={() => setSelectedCity('')}
              />
              {POPULAR_CITIES.map((c) => (
                <FilterChip
                  key={c}
                  label={c}
                  selected={selectedCity.toLowerCase() === c.toLowerCase()}
                  onPress={() => setSelectedCity(c)}
                />
              ))}
            </View>
          </ScrollView>
        </View>

        {/* Property Type Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Property Type</Text>
          <View style={styles.wrapGrid}>
            <FilterChip
              label="All Types"
              selected={!selectedType}
              onPress={() => setSelectedType(undefined)}
            />
            {PROPERTY_TYPES.map((type) => (
              <FilterChip
                key={type.value}
                label={type.label}
                selected={selectedType === type.value}
                onPress={() => setSelectedType(type.value)}
              />
            ))}
          </View>
        </View>

        {/* Price Range Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Price Range (₦)</Text>
          <View style={styles.priceInputsRow}>
            <View style={styles.priceInputWrapper}>
              <Text style={styles.inputLabel}>Min Price</Text>
              <TextInput
                style={styles.priceInput}
                keyboardType="numeric"
                placeholder="₦ Min"
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.primary}
                keyboardAppearance={isDark ? 'dark' : 'light'}
                value={minPriceText}
                onChangeText={(t) => {
                  setMinPriceText(t.replace(/[^0-9]/g, ''));
                  setPriceError(null);
                }}
              />
            </View>
            <Text style={styles.priceDivider}>—</Text>
            <View style={styles.priceInputWrapper}>
              <Text style={styles.inputLabel}>Max Price</Text>
              <TextInput
                style={styles.priceInput}
                keyboardType="numeric"
                placeholder="₦ Max"
                placeholderTextColor={colors.textMuted}
                selectionColor={colors.primary}
                keyboardAppearance={isDark ? 'dark' : 'light'}
                value={maxPriceText}
                onChangeText={(t) => {
                  setMaxPriceText(t.replace(/[^0-9]/g, ''));
                  setPriceError(null);
                }}
              />
            </View>
          </View>
          {priceError && <Text style={styles.errorText}>{priceError}</Text>}
        </View>

        {/* Rental Period */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Rental Period</Text>
          <View style={styles.chipRow}>
            <FilterChip
              label="Any Period"
              selected={!rentalPeriod}
              onPress={() => setRentalPeriod(undefined)}
            />
            <FilterChip
              label="Yearly"
              selected={rentalPeriod === 'YEARLY'}
              onPress={() => setRentalPeriod('YEARLY')}
            />
            <FilterChip
              label="Monthly"
              selected={rentalPeriod === 'MONTHLY'}
              onPress={() => setRentalPeriod('MONTHLY')}
            />
          </View>
        </View>

        {/* Bedrooms Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Minimum Bedrooms</Text>
          <View style={styles.chipRow}>
            {BED_OPTIONS.map((beds) => (
              <FilterChip
                key={beds}
                label={beds === 0 ? 'Any' : `${beds}+`}
                selected={beds === 0 ? selectedBeds === undefined || selectedBeds === 0 : selectedBeds === beds}
                onPress={() => setSelectedBeds(beds === 0 ? undefined : beds)}
              />
            ))}
          </View>
        </View>

        {/* Bathrooms Section */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Minimum Bathrooms</Text>
          <View style={styles.chipRow}>
            {BATH_OPTIONS.map((baths) => (
              <FilterChip
                key={baths}
                label={baths === 0 ? 'Any' : `${baths}+`}
                selected={baths === 0 ? selectedBaths === undefined || selectedBaths === 0 : selectedBaths === baths}
                onPress={() => setSelectedBaths(baths === 0 ? undefined : baths)}
              />
            ))}
          </View>
        </View>

        {/* Furnished & Serviced Features */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Features</Text>
          <View style={styles.chipRow}>
            <FilterChip
              label="Serviced Only"
              selected={isServiced === true}
              onPress={() => setIsServiced(isServiced === true ? undefined : true)}
            />
            <FilterChip
              label="Furnished Only"
              selected={isFurnished === true}
              onPress={() => setIsFurnished(isFurnished === true ? undefined : true)}
            />
          </View>
        </View>

        {/* Amenities Selection */}
        {availableAmenities.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Amenities</Text>
            <View style={styles.wrapGrid}>
              {availableAmenities.map((amenity) => {
                const isSelected = selectedAmenityIds.has(amenity.id);
                return (
                  <FilterChip
                    key={amenity.id}
                    label={amenity.name}
                    selected={isSelected}
                    onPress={() => toggleAmenity(amenity.id)}
                  />
                );
              })}
            </View>
          </View>
        )}

        {/* Apply CTA */}
        <View style={styles.footer}>
          <Button
            title="Apply Filters"
            variant="primary"
            size="lg"
            onPress={handleApply}
            style={styles.applyButton}
          />
        </View>
      </ScrollView>
    </BottomSheet>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
  scrollContainer: {
    paddingBottom: spacing['4xl'],
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  chipsScroll: {
    marginHorizontal: -spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  wrapGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  priceInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  priceInputWrapper: {
    flex: 1,
  },
  inputLabel: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: 4,
  },
  priceInput: {
    height: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: 15,
    color: colors.textPrimary,
    backgroundColor: colors.surface,
  },
  priceDivider: {
    marginTop: 20,
    fontSize: 16,
    color: colors.textMuted,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
    marginTop: spacing.xs,
  },
  footer: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  applyButton: {
    width: '100%',
  },
});
