import React from 'react';
import { View, Text, StyleSheet, TextStyle, ViewStyle } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { formatNaira } from '../../utils/currency';
import { useThemedStyles } from '../../context/ThemeContext';

export interface PriceDisplayProps {
  amount: number;
  period?: 'YEARLY' | 'MONTHLY';
  size?: 'sm' | 'md' | 'lg';
  style?: ViewStyle;
  priceStyle?: TextStyle;
}

export const PriceDisplay: React.FC<PriceDisplayProps> = ({
  amount,
  period = 'YEARLY',
  size = 'md',
  style,
  priceStyle,
}) => {
  const styles = useThemedStyles(createStyles);
  const periodLabel = period === 'YEARLY' ? '/ year' : '/ month';

  const getPriceTypography = () => {
    switch (size) {
      case 'sm':
        return typography.bodyLargeSemiBold;
      case 'lg':
        return typography.h1;
      case 'md':
      default:
        return typography.h2;
    }
  };

  return (
    <View style={[styles.container, style]}>
      <Text style={[getPriceTypography(), styles.price, priceStyle]}>
        {formatNaira(amount)}
      </Text>
      <Text style={[typography.caption, styles.period]}>
        {periodLabel}
      </Text>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 4,
    },
    price: {
      color: colors.primary,
    },
    period: {
      color: colors.textMuted,
    },
  });
