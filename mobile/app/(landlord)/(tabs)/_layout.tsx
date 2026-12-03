import React from 'react';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet } from 'react-native';
import { ThemeColors } from '../../../src/theme/colors';
import { typography } from '../../../src/theme/typography';
import { Icon, IconName } from '../../../src/components/ui/Icon';
import { useAuth } from '../../../src/context/AuthContext';
import { ScreenContainer } from '../../../src/components/ui/ScreenContainer';
import { EmailVerificationPrompt } from '../../../src/components/auth/EmailVerificationPrompt';
import { useTheme, useThemedStyles } from '../../../src/context/ThemeContext';

export default function LandlordTabLayout() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  if (user?.isEmailVerified === false) {
    return (
      <ScreenContainer scrollable padded>
        <EmailVerificationPrompt email={user.email} userName={user.name} />
      </ScreenContainer>
    );
  }

  const renderTabIcon = (name: IconName, color?: unknown) => {
    return <Icon name={name} size={22} color={color ? String(color) : colors.primary} />;
  };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabBarLabel,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ color }) => renderTabIcon('sliders', color),
        }}
      />
      <Tabs.Screen
        name="listings"
        options={{
          title: 'My Listings',
          tabBarIcon: ({ color }) => renderTabIcon('home', color),
        }}
      />
      <Tabs.Screen
        name="requests"
        options={{
          title: 'Inbound',
          tabBarIcon: ({ color }) => renderTabIcon('calendar', color),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color }) => renderTabIcon('user', color),
        }}
      />
    </Tabs>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    tabBar: {
      backgroundColor: colors.surface,
      borderTopColor: colors.border,
      borderTopWidth: 1,
      height: Platform.OS === 'ios' ? 88 : 64,
      paddingTop: 8,
      paddingBottom: Platform.OS === 'ios' ? 28 : 10,
      elevation: 8,
      shadowColor: colors.charcoal,
      shadowOffset: { width: 0, height: -2 },
      shadowOpacity: 0.04,
      shadowRadius: 8,
    },
    tabBarLabel: {
      ...typography.caption,
      fontSize: 11,
      fontWeight: '600',
      marginTop: 2,
    },
  });
