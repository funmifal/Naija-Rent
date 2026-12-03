import React, { useState } from 'react';
import { View, Image, StyleSheet, ActivityIndicator, ViewStyle, ImageStyle } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { Icon } from '../ui/Icon';

interface PropertyImageProps {
  uri: string;
  style?: ImageStyle;
  containerStyle?: ViewStyle;
  borderRadius?: number;
}

export const PropertyImage: React.FC<PropertyImageProps> = ({
  uri,
  style,
  containerStyle,
  borderRadius = radius.card,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  return (
    <View style={[styles.container, { borderRadius }, containerStyle]}>
      {loading && !error && (
        <View style={styles.placeholder}>
          <ActivityIndicator size="small" color={colors.primary} />
        </View>
      )}

      {error ? (
        <View style={styles.errorContainer}>
          <Icon name="home" size={28} color={colors.textMuted} />
        </View>
      ) : (
        <Image
          source={{ uri }}
          style={[styles.image, { borderRadius }, style]}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setError(true);
          }}
          resizeMode="cover"
        />
      )}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      overflow: 'hidden',
      backgroundColor: colors.surfaceMuted,
    },
    image: {
      width: '100%',
      height: '100%',
    },
    placeholder: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
    errorContainer: {
      ...StyleSheet.absoluteFill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceMuted,
    },
  });
