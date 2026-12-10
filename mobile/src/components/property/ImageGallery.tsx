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
  Platform,
  useWindowDimensions,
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
import { safeBack } from '../../utils/navigation';

const FALLBACK_WIDTH = Dimensions.get('window').width;

export interface ImageGalleryProps {
  propertyId: string;
  images?: string[] | PropertyImageDto[];
}

export const ImageGallery: React.FC<ImageGalleryProps> = ({ propertyId, images = [] }) => {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [activeIndex, setActiveIndex] = useState(0);
  const { width: windowWidth } = useWindowDimensions();
  const { isSaved, toggleSave, isMutating } = useSavedProperties();
  const saved = isSaved(propertyId);
  const mutating = isMutating(propertyId);

  // Normalize images to array of URLs, fallback to empty string if none
  const imageUris: string[] = (images || []).map((img) =>
    typeof img === 'string' ? img : img.imageUrl
  );
  const displayUris = imageUris.length > 0 ? imageUris : [''];
  const galleryWidth = Math.min(windowWidth || FALLBACK_WIDTH, 1100);
  const galleryHeight = Platform.OS === 'web' ? Math.min(520, Math.max(320, Math.round(galleryWidth * 0.55))) : 320;

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const contentOffsetX = event.nativeEvent.contentOffset.x;
    const index = Math.round(contentOffsetX / Math.max(galleryWidth, 1));
    setActiveIndex(index);
  };

  const scrollToIndex = (index: number) => {
    const clamped = Math.max(0, Math.min(index, displayUris.length - 1));
    scrollRef.current?.scrollTo?.({ x: clamped * galleryWidth, animated: true });
    setActiveIndex(clamped);
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scrollRef = React.useRef<any>(null);

  return (
    <View style={[styles.container, { height: galleryHeight }]}>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        style={[styles.scrollView, { width: galleryWidth, height: galleryHeight }]}
      >
        {displayUris.map((imgUri, index) => (
          <View key={index} style={[styles.imageWrapper, { width: galleryWidth, height: galleryHeight }]}>
            <PropertyImage
              uri={imgUri}
              style={{ width: galleryWidth, height: galleryHeight }}
              borderRadius={0}
            />
          </View>
        ))}
      </ScrollView>

      {Platform.OS === 'web' && displayUris.length > 1 ? (
        <>
          <TouchableOpacity style={[styles.navArrow, styles.navArrowLeft]} onPress={() => scrollToIndex(activeIndex - 1)} accessibilityRole="button" accessibilityLabel="Previous image">
            <Icon name="chevron-left" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.navArrow, styles.navArrowRight]} onPress={() => scrollToIndex(activeIndex + 1)} accessibilityRole="button" accessibilityLabel="Next image">
            <Icon name="chevron-right" size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </>
      ) : null}

      {/* Floating Top Controls */}
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={() => safeBack(router, '/(public)')}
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
    width: FALLBACK_WIDTH,
    height: 320,
  },
  imageWrapper: {
    width: FALLBACK_WIDTH,
    height: 320,
  },
  image: {
    width: FALLBACK_WIDTH,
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
  navArrow: {
    position: 'absolute',
    top: '50%',
    marginTop: -20,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.floatingSurface,
    borderWidth: 1,
    borderColor: colors.floatingBorder,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  navArrowLeft: { left: spacing.md },
  navArrowRight: { right: spacing.md },
});
