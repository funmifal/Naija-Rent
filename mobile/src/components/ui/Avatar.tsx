import React from 'react';
import { View, Text, StyleSheet, Image, ViewStyle } from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';

export type AvatarSize = 'sm' | 'md' | 'lg';

export interface AvatarProps {
  source?: string;
  name?: string;
  size?: AvatarSize;
  style?: ViewStyle;
}

export const Avatar: React.FC<AvatarProps> = ({
  source,
  name,
  size = 'md',
  style,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const getDimension = (): number => {
    switch (size) {
      case 'sm':
        return 34;
      case 'lg':
        return 56;
      case 'md':
      default:
        return 44;
    }
  };

  const dim = getDimension();

  const getInitials = (fullName?: string): string => {
    if (!fullName) return 'U';
    const parts = fullName.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return fullName.substring(0, 2).toUpperCase();
  };

  return (
    <View
      style={[
        styles.container,
        { width: dim, height: dim, borderRadius: radius.pill },
        style,
      ]}
    >
      {source ? (
        <Image
          source={{ uri: source }}
          style={{ width: dim, height: dim, borderRadius: radius.pill }}
          resizeMode="cover"
        />
      ) : (
        <View style={styles.fallback}>
          <Text
            style={[
              typography.button,
              { color: colors.onAccentWarm, fontSize: dim * 0.38 },
            ]}
          >
            {getInitials(name)}
          </Text>
        </View>
      )}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.accentWarm,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    fallback: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentWarm,
    },
  });
