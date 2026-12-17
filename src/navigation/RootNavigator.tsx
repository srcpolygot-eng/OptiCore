/**
 * Bottom-tab navigation for the five main areas plus a root stack for the
 * Device Health and Settings screens reachable from the Dashboard.
 */
import React from 'react';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from '../theme/ThemeContext';
import {
  AppsIcon,
  DashboardIcon,
  DuplicatesIcon,
  JunkIcon,
  StorageIcon,
} from '../components/Icons';
import DashboardScreen from '../screens/DashboardScreen';
import StorageScreen from '../screens/StorageScreen';
import DuplicatesScreen from '../screens/DuplicatesScreen';
import JunkScreen from '../screens/JunkScreen';
import AppsScreen from '../screens/AppsScreen';
import HealthScreen from '../screens/HealthScreen';
import SettingsScreen from '../screens/SettingsScreen';
import type { RootStackParamList, TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

function Tabs() {
  const { colors } = useTheme();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: { fontSize: 10.5, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <DashboardIcon color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Storage"
        component={StorageScreen}
        options={{
          title: 'Storage',
          tabBarIcon: ({ color, size }) => (
            <StorageIcon color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Duplicates"
        component={DuplicatesScreen}
        options={{
          title: 'Duplicates',
          tabBarIcon: ({ color, size }) => (
            <DuplicatesIcon color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Junk"
        component={JunkScreen}
        options={{
          title: 'Junk',
          tabBarIcon: ({ color, size }) => (
            <JunkIcon color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Apps"
        component={AppsScreen}
        options={{
          title: 'Apps',
          tabBarIcon: ({ color, size }) => <AppsIcon color={color} size={size} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { colors, isDark } = useTheme();
  const base = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    dark: isDark,
    colors: {
      ...base.colors,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      primary: colors.accent,
      border: colors.border,
    },
  };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen
          name="Health"
          component={HealthScreen}
          options={{ title: 'Device Health' }}
        />
        <Stack.Screen
          name="Settings"
          component={SettingsScreen}
          options={{ title: 'Settings' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
