/**
 * DesktopSidebar.tsx — Left navigation sidebar shown on screens ≥ 768px.
 *
 * Replaces the bottom tab bar on desktop/tablet without touching the
 * mobile layout. Navigation is driven by the React Navigation tab state
 * so all existing routes, back-stacks, and deep-links continue to work.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { useNavigationState, useNavigation, NavigationProp } from '@react-navigation/native';
import { COLORS, SPACING, RADIUS, FONT_SIZE, FONT_WEIGHT, SHADOW } from '../config/theme';
import { useSession } from '../context/SessionContext';
import { useStore } from '../context/StoreContext';

// ─── Types ────────────────────────────────────────────────────────────────────

interface NavItem {
  name: string;
  icon: string;
  label: string;
}

interface DesktopSidebarProps {
  items: NavItem[];
  onLogout?: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

const DesktopSidebar: React.FC<DesktopSidebarProps> = ({ items, onLogout }) => {
  const navigation = useNavigation<NavigationProp<any>>();
  const { activeStore } = useStore();
  const { staff, logout } = useSession();

  // Get current route name from tab navigator state
  const activeRoute = useNavigationState(state => {
    // The tab navigator is at index 0 of the stack (MainTabs screen)
    const tabState = state?.routes?.[state.index]?.state;
    if (!tabState) return '';
    const idx = tabState.index ?? 0;
    return (tabState.routes?.[idx] as any)?.name ?? '';
  });

  const handleLogout = () => {
    if (onLogout) onLogout();
    else logout?.();
  };

  return (
    <View style={styles.sidebar}>
      {/* Store header */}
      <View style={styles.storeHeader}>
        <View style={styles.logoCircle}>
          <Text style={styles.logoText}>
            {(activeStore?.name ?? 'S').charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.storeInfo}>
          <Text style={styles.storeName} numberOfLines={1}>
            {activeStore?.name ?? 'ShopLedger'}
          </Text>
          <Text style={styles.storeRole} numberOfLines={1}>
            {staff?.name ?? 'Owner'} · {staff?.role ?? ''}
          </Text>
        </View>
      </View>

      <View style={styles.divider} />

      {/* Navigation items */}
      <ScrollView style={styles.navList} showsVerticalScrollIndicator={false}>
        <Text style={styles.navSectionLabel}>WORKSPACE</Text>
        {items.map(item => {
          const isActive = activeRoute.toLowerCase() === item.name.toLowerCase();
          return (
            <TouchableOpacity
              key={item.name}
              style={[styles.navItem, isActive && styles.navItemActive]}
              onPress={() => navigation.navigate('MainTabs', { screen: item.name })}
              activeOpacity={0.75}
            >
              <View style={[styles.navIconWrap, isActive && styles.navIconWrapActive]}>
                <Text style={[styles.navIcon, isActive && styles.navIconActive]}>{item.icon}</Text>
              </View>
              <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                {item.label}
              </Text>
              {isActive && <View style={styles.activeIndicator} />}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* The sidebar is the single, consistent place to end a session on desktop. */}
      <View style={styles.divider} />
      <View style={styles.accountArea}>
        <View style={styles.accountIdentity}>
          <View style={styles.accountAvatar}><Text style={styles.accountAvatarText}>{(staff?.name ?? 'O').charAt(0).toUpperCase()}</Text></View>
          <View style={styles.accountCopy}>
            <Text style={styles.accountName} numberOfLines={1}>{staff?.name ?? 'Owner'}</Text>
            <Text style={styles.accountRole} numberOfLines={1}>{staff?.role ?? 'Store owner'}</Text>
          </View>
        </View>
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.8} accessibilityRole="button" accessibilityLabel="Log out">
          <Text style={styles.logoutIcon}>↪</Text>
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  sidebar: {
    width: 264,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderRightColor: COLORS.BORDER,
    flexDirection: 'column',
    ...SHADOW.LIGHT,
    shadowOffset: { width: 2, height: 0 },
  },
  storeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
    gap: SPACING.MD,
  },
  logoCircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.PRIMARY,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  logoText: {
    color: COLORS.WHITE,
    fontSize: 18,
    fontWeight: FONT_WEIGHT.BLACK,
  },
  storeInfo: {
    flex: 1,
    overflow: 'hidden',
  },
  storeName: {
    fontSize: 16,
    fontWeight: FONT_WEIGHT.EXTRABOLD,
    color: COLORS.TEXT_HEADING,
  },
  storeRole: {
    fontSize: FONT_SIZE.XS,
    color: COLORS.TEXT_DIM,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.BORDER,
    marginHorizontal: 20,
  },
  navList: {
    flex: 1,
    paddingVertical: 14,
  },
  navSectionLabel: {
    color: COLORS.TEXT_DIM,
    fontSize: 10,
    fontWeight: FONT_WEIGHT.BOLD,
    letterSpacing: 1.25,
    marginLeft: 24,
    marginBottom: 8,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginHorizontal: 12,
    marginBottom: 3,
    borderRadius: 12,
    gap: 10,
    position: 'relative',
  },
  navItemActive: {
    backgroundColor: '#EAF5EC',
  },
  navIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F6F3',
  },
  navIconWrapActive: { backgroundColor: COLORS.PRIMARY },
  navIcon: {
    fontSize: 16,
    color: COLORS.TEXT_BODY,
  },
  navIconActive: {
    color: COLORS.WHITE,
  },
  navLabel: {
    flex: 1,
    fontSize: FONT_SIZE.SM,
    fontWeight: FONT_WEIGHT.SEMIBOLD,
    color: COLORS.TEXT_BODY,
  },
  navLabelActive: {
    color: COLORS.PRIMARY,
    fontWeight: FONT_WEIGHT.BOLD,
  },
  activeIndicator: {
    position: 'absolute',
    right: 14,
    width: 5,
    height: 5,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.PRIMARY_LIGHT,
  },
  accountArea: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 16 },
  accountIdentity: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, marginBottom: 10 },
  accountAvatar: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#EAF5EC', alignItems: 'center', justifyContent: 'center' },
  accountAvatarText: { color: COLORS.PRIMARY, fontSize: 12, fontWeight: FONT_WEIGHT.BOLD },
  accountCopy: { flex: 1, minWidth: 0 },
  accountName: { color: COLORS.TEXT_HEADING, fontSize: 12, fontWeight: FONT_WEIGHT.BOLD },
  accountRole: { color: COLORS.TEXT_DIM, fontSize: 10, marginTop: 1, textTransform: 'capitalize' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF6F4',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  logoutIcon: {
    fontSize: 17,
  },
  logoutText: {
    fontSize: FONT_SIZE.SM,
    color: COLORS.ERROR,
    fontWeight: FONT_WEIGHT.SEMIBOLD,
  },
});

export default DesktopSidebar;
