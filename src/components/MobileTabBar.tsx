import React from 'react';
import { ScrollView, View, Text, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../config/theme';
import { TRANSLATIONS, type Language } from '../utils/i18n';

const icons: Record<string, string> = { home: '⌂', items: '▣', billing: '▤', purchases: '↓', customers: '♙', dashboard: '▥', reports: '▥', godown: '▦' };
const labels: Record<string, string> = { home: 'Home', items: 'Items', billing: 'Billing', purchases: 'Purchases', customers: 'Customers', dashboard: 'Dashboard', reports: 'Reports', godown: 'Godown' };

export default function MobileTabBar({ state, descriptors, navigation, lang }: BottomTabBarProps & { lang: Language }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const routes = state.routes.filter(route => StyleSheet.flatten(descriptors[route.key].options.tabBarItemStyle)?.display !== 'none');
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  return <View style={{ backgroundColor: COLORS.WHITE, borderTopWidth: 1, borderTopColor: COLORS.BORDER, paddingBottom: insets.bottom }}>
    <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ minWidth: '100%' }} keyboardShouldPersistTaps="handled">
      {routes.map(route => {
        const focused = state.routes[state.index].key === route.key;
        const label = ((t.tabs as Record<string, string>)?.[route.name] || labels[route.name] || route.name).replace(/^[^\p{L}]+/u, '');
        const color = focused ? COLORS.PRIMARY : COLORS.TEXT_BODY;
        return <TouchableOpacity key={route.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={label}
          onPress={() => { const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true }); if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params); }}
          onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
          style={{ flexGrow: 1, minWidth: Math.max(76, width / routes.length), paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center', justifyContent: 'center', minHeight: 64, backgroundColor: focused ? COLORS.PRIMARY_BG : COLORS.WHITE }}>
          <Text style={{ color, fontSize: 22 }} accessibilityElementsHidden>{icons[route.name] || '○'}</Text>
          <Text style={{ color, fontSize: 12, fontWeight: focused ? '700' : '500', marginTop: 2 }}>{label}</Text>
        </TouchableOpacity>;
      })}
    </ScrollView>
  </View>;
}
