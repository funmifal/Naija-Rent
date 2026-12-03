import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  ScrollView,
  ViewStyle,
} from 'react-native';
import { ThemeColors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { radius } from '../../theme/radius';
import { spacing } from '../../theme/spacing';
import { ThemeShadows } from '../../theme/shadows';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { Icon } from './Icon';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  rightActionText?: string;
  onRightActionPress?: () => void;
  children: React.ReactNode;
  maxHeightRatio?: number;
  contentStyle?: ViewStyle;
}

export const BottomSheet: React.FC<BottomSheetProps> = ({
  visible,
  onClose,
  title,
  rightActionText,
  onRightActionPress,
  children,
  maxHeightRatio = 0.85,
  contentStyle,
}) => {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close bottom sheet"
        />

        <View style={[styles.sheetContainer, { maxHeight: `${maxHeightRatio * 100}%` }]}>
          {/* Drag Handle */}
          <View style={styles.handleContainer}>
            <View style={styles.handle} />
          </View>

          {/* Header */}
          {(title || rightActionText) && (
            <View style={styles.header}>
              <Text style={styles.title}>{title}</Text>
              <View style={styles.headerActions}>
                {rightActionText && onRightActionPress && (
                  <TouchableOpacity
                    onPress={onRightActionPress}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.rightActionText}>{rightActionText}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.closeButton}
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Icon name="x" size={20} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Body */}
          <ScrollView
            contentContainerStyle={[styles.content, contentStyle]}
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const createStyles = (colors: ThemeColors, shadows: ThemeShadows) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: colors.backdrop,
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
    },
    sheetContainer: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.xl, // 24px
      borderTopRightRadius: radius.xl,
      borderTopWidth: 1,
      borderColor: colors.border,
      paddingTop: spacing.sm,
      paddingBottom: spacing['2xl'],
      ...shadows.modal,
    },
    handleContainer: {
      alignItems: 'center',
      paddingVertical: spacing.xs,
    },
    handle: {
      width: 38,
      height: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    title: {
      ...typography.h3,
      color: colors.textPrimary,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    rightActionText: {
      ...typography.button,
      color: colors.primary,
    },
    closeButton: {
      padding: spacing.xs,
      marginLeft: spacing.xs,
    },
    content: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.lg,
    },
  });
