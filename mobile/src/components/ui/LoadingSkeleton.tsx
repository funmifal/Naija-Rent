import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { ThemeShadows } from '../../theme/shadows';
import { useThemedStyles } from '../../context/ThemeContext';

export interface LoadingSkeletonProps {
  style?: ViewStyle;
}

export const SkeletonPropertyCard: React.FC<LoadingSkeletonProps> = ({ style }) => {
  const styles = useThemedStyles(createStyles);

  return (
    <View style={[styles.card, style]}>
      <View style={styles.imagePlaceholder} />
      <View style={styles.content}>
        <View style={styles.priceRow}>
          <View style={[styles.box, { width: 140, height: 24 }]} />
          <View style={[styles.box, { width: 60, height: 16 }]} />
        </View>
        <View style={[styles.box, { width: '85%', height: 18, marginTop: 8 }]} />
        <View style={[styles.box, { width: '50%', height: 14, marginTop: 8 }]} />
        <View style={styles.factsRow}>
          <View style={[styles.box, { width: 70, height: 16 }]} />
          <View style={[styles.box, { width: 70, height: 16 }]} />
          <View style={[styles.box, { width: 70, height: 16 }]} />
        </View>
      </View>
    </View>
  );
};

export const SkeletonText: React.FC<{ width?: number | string; height?: number; style?: ViewStyle }> = ({
  width = '100%',
  height = 16,
  style,
}) => {
  const styles = useThemedStyles(createStyles);
  return <View style={[styles.box, { width: width as ViewStyle['width'], height }, style]} />;
};

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card, // 20px
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
      marginBottom: spacing.lg,
      ...shadows.card,
    },
    imagePlaceholder: {
      width: '100%',
      aspectRatio: 16 / 10,
      backgroundColor: colors.surfaceMuted,
    },
    content: {
      padding: spacing.lg,
    },
    priceRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    factsRow: {
      flexDirection: 'row',
      gap: spacing.md,
      marginTop: spacing.md,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    box: {
      backgroundColor: colors.surfaceMuted,
      borderRadius: radius.sm,
    },
  });
