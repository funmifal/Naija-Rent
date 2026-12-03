import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { spacing } from '../../../src/theme/spacing';
import { EmptyState } from '../../../src/components/ui/EmptyState';
import { ErrorState } from '../../../src/components/ui/ErrorState';
import { SkeletonPropertyCard } from '../../../src/components/ui/LoadingSkeleton';
import { PropertyCard } from '../../../src/components/property/PropertyCard';
import { useSavedProperties } from '../../../src/context/SavedPropertiesContext';
import { FavouriteItem } from '../../../src/types/favourite.types';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';

export default function SavedScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { favouriteItems, isLoading, error, refresh } = useSavedProperties();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await refresh();
    setIsRefreshing(false);
  }, [refresh]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Saved Properties</Text>
        <Text style={styles.subtitle}>
          {favouriteItems.length === 0
            ? 'No saved properties'
            : `${favouriteItems.length} ${favouriteItems.length === 1 ? 'home' : 'homes'
            } saved for later`}
        </Text>
      </View>

      {/* Main Body: 4 Mandatory UI States */}
      {isLoading && favouriteItems.length === 0 ? (
        <View style={styles.skeletonContainer}>
          <SkeletonPropertyCard style={styles.skeletonSpacing} />
          <SkeletonPropertyCard style={styles.skeletonSpacing} />
          <SkeletonPropertyCard style={styles.skeletonSpacing} />
        </View>
      ) : error && favouriteItems.length === 0 ? (
        <View style={styles.stateWrapper}>
          <ErrorState
            title="Unable to Load Saved Properties"
            message={error}
            onRetry={refresh}
          />
        </View>
      ) : favouriteItems.length === 0 ? (
        <View style={styles.stateWrapper}>
          <EmptyState
            icon="heart"
            title="No Saved Properties Yet"
            description="When you find a home you like, tap the heart icon to save it here for quick access."
            actionTitle="Discover Homes"
            onActionPress={() => router.push('/explore')}
          />
        </View>
      ) : (
        <FlatList
          data={favouriteItems}
          keyExtractor={(item: FavouriteItem) => item.propertyId}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
              colors={[colors.primary]}
            />
          }
          renderItem={({ item }) => (
            <PropertyCard
              property={item.property}
              variant="vertical"
              style={styles.cardSpacing}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
    },
    screenTitle: {
      ...typography.h1,
      fontSize: 26,
      color: colors.textPrimary,
    },
    subtitle: {
      ...typography.body,
      color: colors.textMuted,
      marginTop: 2,
    },
    skeletonContainer: {
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.md,
    },
    skeletonSpacing: {
      marginBottom: spacing.lg,
    },
    stateWrapper: {
      flex: 1,
      paddingHorizontal: spacing.xl,
      justifyContent: 'center',
      alignItems: 'center',
    },
    listContent: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing['4xl'],
    },
    cardSpacing: {
      marginBottom: spacing.lg,
    },
  });
