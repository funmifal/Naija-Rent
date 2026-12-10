import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../src/theme/colors';
import { typography } from '../../src/theme/typography';
import { spacing } from '../../src/theme/spacing';
import { radius } from '../../src/theme/radius';
import { SearchBar } from '../../src/components/ui/SearchBar';
import { FilterChip } from '../../src/components/ui/FilterChip';
import { EmptyState } from '../../src/components/ui/EmptyState';
import { ErrorState } from '../../src/components/ui/ErrorState';
import { SkeletonPropertyCard } from '../../src/components/ui/LoadingSkeleton';
import { PropertyCard } from '../../src/components/property/PropertyCard';
import { FilterBottomSheet } from '../../src/components/property/FilterBottomSheet';
import { Icon } from '../../src/components/ui/Icon';
import { useProperties } from '../../src/hooks/useProperties';
import { BackendPropertyType, PublicPropertyDto } from '../../src/types/property.types';
import { useTheme, useThemedStyles } from '../../src/context/ThemeContext';

const CATEGORY_CHIPS: { label: string; value?: BackendPropertyType }[] = [
  { label: 'All' },
  { label: 'Apartments', value: 'APARTMENT' },
  { label: 'Houses', value: 'HOUSE' },
  { label: 'Duplexes', value: 'DUPLEX' },
  { label: 'Terraces', value: 'TERRACE' },
  { label: 'Studios', value: 'STUDIO' },
  { label: 'Penthouses', value: 'PENTHOUSE' },
  { label: 'Commercial', value: 'COMMERCIAL' },
];

export default function PublicDiscoveryScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [searchTextInput, setSearchTextInput] = useState('');

  const {
    properties,
    isLoading,
    isRefreshing,
    isLoadingMore,
    error,
    params,
    activeFilterCount,
    setSearchQuery,
    setFilters,
    resetFilters,
    refresh,
    loadMore,
    retry,
  } = useProperties();

  const handleSearchSubmit = () => {
    setSearchQuery(searchTextInput);
  };

  const handleClearSearch = () => {
    setSearchTextInput('');
    setSearchQuery('');
  };

  const handleCategorySelect = (category?: BackendPropertyType) => {
    setFilters({ propertyType: category });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Top Header Bar with Guest Brand & Sign-In CTA */}
      <View style={styles.header}>
        <View>
          <View style={styles.brandRow}>
            <View style={styles.brandBadge}>
              <Icon name="home" size={16} color={colors.primary} />
            </View>
            <Text style={styles.brandTitle}>House Rental</Text>
          </View>
          <Text style={styles.greetingTitle}>Discover rental sanctuaries</Text>
        </View>

        <TouchableOpacity
          style={styles.signInButton}
          onPress={() => router.push('/(auth)/login')}
          accessibilityRole="button"
          accessibilityLabel="Sign In"
        >
          <Icon name="user" size={16} color={colors.primary} />
          <Text style={styles.signInText}>Sign In</Text>
        </TouchableOpacity>
      </View>

      {/* Search Bar & Active Filter Trigger */}
      <View style={styles.searchSection}>
        <SearchBar
          value={searchTextInput}
          onChangeText={setSearchTextInput}
          onFilterPress={() => setFilterModalVisible(true)}
          placeholder="Search by city, neighborhood, title..."
        />
        {searchTextInput.trim().length > 0 && (
          <TouchableOpacity
            style={styles.searchSubmitPill}
            onPress={handleSearchSubmit}
          >
            <Text style={styles.searchSubmitText}>Search</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Category Pills Horizontal Scroll */}
      <View style={styles.categorySection}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScroll}
          data={CATEGORY_CHIPS}
          keyExtractor={(item) => item.label}
          renderItem={({ item }) => (
            <FilterChip
              label={item.label}
              selected={params.propertyType === item.value}
              onPress={() => handleCategorySelect(item.value)}
            />
          )}
        />
      </View>

      {/* Active Filter Counter Tag */}
      {activeFilterCount > 0 && (
        <View style={styles.activeFiltersBanner}>
          <Text style={styles.activeFiltersText}>
            {activeFilterCount} active {activeFilterCount === 1 ? 'filter' : 'filters'} applied
          </Text>
          <TouchableOpacity onPress={resetFilters}>
            <Text style={styles.clearFiltersText}>Reset All</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Main Body: 4 Mandatory UI States */}
      {isLoading ? (
        <View style={styles.stateContainer}>
          <SkeletonPropertyCard style={styles.skeletonCard} />
          <SkeletonPropertyCard style={styles.skeletonCard} />
        </View>
      ) : error ? (
        <View style={styles.stateContainer}>
          <ErrorState
            title="Unable to load listings"
            message={error}
            onRetry={retry}
          />
        </View>
      ) : properties.length === 0 ? (
        <View style={styles.stateContainer}>
          <EmptyState
            title="No properties found"
            description="No listings matched your criteria. Try adjusting your search query, city, or price filters."
            actionTitle="Reset Filters"
            onActionPress={() => {
              handleClearSearch();
              resetFilters();
            }}
          />
        </View>
      ) : (
        <FlatList
          data={properties}
          keyExtractor={(item: PublicPropertyDto) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={refresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <PropertyCard
              property={item}
              onPress={() => router.push(`/property/${item.id}`)}
            />
          )}
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.loadingMoreWrapper}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingMoreText}>Loading more properties...</Text>
              </View>
            ) : undefined
          }
        />
      )}

      {/* Filter Bottom Sheet Modal */}
      <FilterBottomSheet
        visible={filterModalVisible}
        onClose={() => setFilterModalVisible(false)}
        filters={params}
        onApply={(newFilters) => {
          setFilters(newFilters);
        }}
        onReset={resetFilters}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    contentWrap: {
      flex: 1,
      width: '100%',
      maxWidth: 1100,
      alignSelf: 'center',
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: 2,
    },
    brandBadge: {
      width: 24,
      height: 24,
      borderRadius: radius.pill,
      backgroundColor: colors.primarySurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    brandTitle: {
      ...typography.caption,
      fontWeight: '700',
      color: colors.primary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    greetingTitle: {
      ...typography.h2,
      color: colors.textPrimary,
    },
    signInButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: colors.primarySurface,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
    },
    signInText: {
      ...typography.caption,
      fontWeight: '600',
      color: colors.primary,
    },
    searchSection: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.xs,
      paddingBottom: spacing.xs,
    },
    searchSubmitPill: {
      alignSelf: 'flex-end',
      marginTop: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: 4,
      backgroundColor: colors.primarySolid,
      borderRadius: radius.pill,
    },
    searchSubmitText: {
      ...typography.caption,
      color: colors.onPrimarySolid,
      fontWeight: '600',
    },
    categorySection: {
      paddingVertical: spacing.xs,
    },
    categoryScroll: {
      paddingHorizontal: spacing.lg,
      gap: spacing.xs,
    },
    activeFiltersBanner: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginHorizontal: spacing.lg,
      marginVertical: spacing.xs,
      backgroundColor: colors.surfaceMuted,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.md,
    },
    activeFiltersText: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '600',
    },
    clearFiltersText: {
      ...typography.caption,
      color: colors.textMuted,
      textDecorationLine: 'underline',
    },
    stateContainer: {
      flex: 1,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
    },
    skeletonCard: {
      marginBottom: spacing.lg,
    },
    listContent: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing['4xl'],
    },
    loadingMoreWrapper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.lg,
    },
    loadingMoreText: {
      ...typography.caption,
      color: colors.textMuted,
    },
  });
