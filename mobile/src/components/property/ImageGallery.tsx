import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { ThemeShadows } from '../../theme/shadows';
import { PropertyImage } from './PropertyImage';
import { Icon } from '../ui/Icon';
import { useSavedProperties } from '../../context/SavedPropertiesContext';
import { PropertyImageDto } from '../../types/property.types';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export interface ImageGalleryProps {
  propertyId: string;
  images?: string[] | PropertyImageDto[];
}

export const ImageGallery: React.FC<ImageGalleryProps> = ({ propertyId, images = [] }) => {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [activeIndex, setActiveIndex] = useState(0);
  const { isSaved, toggleSave, isMutating } = useSavedProperties();
  const saved = isSaved(propertyId);
  const mutating = isMutating(propertyId);

  // Normalize images to array of URLs, fallback to empty string if none
  const imageUris: string[] = (images || []).map((img) =>
    typeof img === 'string' ? img : img.imageUrl
  );
  const displayUris = imageUris.length > 0 ? imageUris : [''];

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const contentOffsetX = event.nativeEvent.contentOffset.x;
    const index = Math.round(contentOffsetX / SCREEN_WIDTH);
    setActiveIndex(index);
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={styles.scrollView}
      >
        {displayUris.map((imgUri, index) => (
          <View key={index} style={styles.imageWrapper}>
            <PropertyImage
              uri={imgUri}
              style={styles.image}
              borderRadius={0}
            />
          </View>
        ))}
      </ScrollView>

      {/* Floating Top Controls */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Icon name="arrow-left" size={20} color={colors.textPrimary} />
        </TouchableOpacity>

        <View style={styles.topRightActions}>
          <TouchableOpacity
            testID={`property-detail-heart-${propertyId}`}
            style={[styles.iconButton, saved && styles.heartButtonActive]}
            onPress={() => !mutating && toggleSave(propertyId)}
            disabled={mutating}
            accessibilityRole="button"
            accessibilityState={{ selected: saved, busy: mutating }}
            accessibilityLabel={saved ? 'Remove from saved' : 'Save property'}
          >
            <Icon
              name="heart"
              size={20}
              color={saved ? colors.onPrimarySolid : colors.textPrimary}
              fill={saved ? colors.onPrimarySolid : 'none'}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Counter Badge */}
      <View style={styles.counterBadge}>
        <Text style={styles.counterText}>
          {Math.min(activeIndex + 1, displayUris.length)} / {displayUris.length}
        </Text>
      </View>
    </View>
  );
};

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
  container: {
    position: 'relative',
    width: '100%',
    height: 320,
    backgroundColor: colors.surfaceMuted,
  },
  scrollView: {
    width: SCREEN_WIDTH,
    height: 320,
  },
  imageWrapper: {
    width: SCREEN_WIDTH,
    height: 320,
  },
  image: {
    width: SCREEN_WIDTH,
    height: 320,
  },
  topBar: {
    position: 'absolute',
    top: 48,
    left: spacing.lg,
    right: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 10,
  },
  topRightActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.floatingSurface,
    borderWidth: 1,
    borderColor: colors.floatingBorder,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  heartButtonActive: {
    backgroundColor: colors.accentTerracottaSolid,
    borderColor: colors.accentTerracottaSolid,
  },
  counterBadge: {
    position: 'absolute',
    bottom: spacing.md,
    right: spacing.lg,
    backgroundColor: colors.imageOverlay,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  counterText: {
    ...typography.caption,
    color: colors.onImageOverlay,
    fontWeight: '600',
    fontSize: 12,
  },
});
