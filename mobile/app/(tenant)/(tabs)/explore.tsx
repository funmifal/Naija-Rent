import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { radius } from '../../../src/theme/radius';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';
import { SearchBar } from '../../../src/components/ui/SearchBar';
import { FilterChip } from '../../../src/components/ui/FilterChip';
import { EmptyState } from '../../../src/components/ui/EmptyState';
import { ErrorState } from '../../../src/components/ui/ErrorState';
import { SkeletonPropertyCard } from '../../../src/components/ui/LoadingSkeleton';
import { PropertyCard } from '../../../src/components/property/PropertyCard';
import { FilterBottomSheet } from '../../../src/components/property/FilterBottomSheet';
import { useProperties } from '../../../src/hooks/useProperties';
import { BackendPropertyType, PublicPropertyDto } from '../../../src/types/property.types';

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

export default function ExploreScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const routeParams = useLocalSearchParams<{ q?: string }>();

  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [searchTextInput, setSearchTextInput] = useState(routeParams.q || '');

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
  } = useProperties({
    q: routeParams.q || undefined,
  });

  // Sync if route params change
  useEffect(() => {
    if (routeParams.q !== undefined) {
      setSearchTextInput(routeParams.q);
      setSearchQuery(routeParams.q);
    }
  }, [routeParams.q, setSearchQuery]);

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
      {/* Search Header */}
      <View style={styles.searchHeader}>
        <Text style={styles.screenTitle}>Explore Properties</Text>
        <SearchBar
          value={searchTextInput}
          onChangeText={setSearchTextInput}
          onFilterPress={() => setFilterModalVisible(true)}
          hasActiveFilters={activeFilterCount > 0}
          placeholder="Filter by city, area, price..."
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

      {/* Quick Category Chips */}
      <View style={styles.categoryScrollWrapper}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryChips}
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

      {/* Results Header Bar */}
      <View style={styles.resultsBar}>
        <Text style={styles.resultsCount}>
          Showing <Text style={styles.countHighlight}>{properties.length}</Text>{' '}
          {properties.length === 1 ? 'home' : 'homes'}
        </Text>
        {activeFilterCount > 0 && (
          <TouchableOpacity onPress={resetFilters}>
            <Text style={styles.activeFilterNote}>
              {activeFilterCount} active {activeFilterCount === 1 ? 'filter' : 'filters'} • Reset
            </Text>
          </TouchableOpacity>
        )}
      </View>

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
            title="No Properties Found"
            description="We couldn't find any homes matching your search criteria. Try adjusting your filters or location."
            actionTitle="Reset All Filters"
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
              variant="vertical"
              onPress={() => router.push(`/property/${item.id}`)}
            />
          )}
          ListFooterComponent={
            isLoadingMore ? (
              <View style={styles.loadingMoreWrapper}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.loadingMoreText}>Loading more listings...</Text>
              </View>
            ) : undefined
          }
        />
      )}

      {/* Filter Bottom Sheet Drawer */}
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
    searchHeader: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xs,
    },
    screenTitle: {
      ...typography.h1,
      fontSize: 26,
      color: colors.textPrimary,
      marginBottom: spacing.xs,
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
    categoryScrollWrapper: {
      paddingVertical: spacing.xs,
    },
    categoryChips: {
      paddingHorizontal: spacing.lg,
      gap: spacing.xs,
    },
    resultsBar: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    resultsCount: {
      ...typography.caption,
      color: colors.textMuted,
      fontSize: 13,
    },
    countHighlight: {
      color: colors.primary,
      fontWeight: '700',
    },
    activeFilterNote: {
      ...typography.caption,
      color: colors.primary,
      fontWeight: '600',
      fontSize: 11,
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
