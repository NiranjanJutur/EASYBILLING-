import MobileTabBar from '../components/MobileTabBar';
import React from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { ROLES } from '../config/constants';
import { COLORS, COMPONENT, FONT_SIZE, FONT_WEIGHT } from '../config/theme';
import { TRANSLATIONS, Language } from '../utils/i18n';
import { useIsDesktop } from '../hooks/useIsDesktop';
import DesktopSidebar from './DesktopSidebar';

import HomeScreen from '../screens/home/HomeScreen';
import InventoryScreen from '../screens/stock/InventoryScreen';
import BillingScreen from '../screens/cashier/BillingScreen';
import CustomersScreen from '../screens/customers/CustomersScreen';
import OwnerDashboard from '../screens/owner/OwnerDashboard';
import AccountantDashboard from '../screens/accountant/AccountantDashboard';
import ReportsScreen from '../screens/accountant/ReportsScreen';
import BillsHistoryScreen from '../screens/bills/BillsHistoryScreen';
import GodownScreen from '../screens/godown/GodownScreen';
import PurchasesListScreen from '../screens/purchases/PurchasesListScreen';
import NewPurchaseScreen from '../screens/purchases/NewPurchaseScreen';
import PurchaseDetailScreen from '../screens/purchases/PurchaseDetailScreen';
import SuppliersListScreen from '../screens/purchases/SuppliersListScreen';
import StaffPinsScreen from '../screens/owner/StaffPinsScreen';
import ShopBackupScreen from '../screens/owner/ShopBackupScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, string> = {
    home: '🏠',
    items: '📦',
    billing: '🧾',
    customers: '👥',
    dashboard: '📊',
    reports: '📈',
    compliance: '📋',
    godown: '🏢',
    purchases: '🛒',
};

const getTabOptions = (t: any, routeName: string, isDesktop: boolean) => ({
    tabBarActiveTintColor: COLORS.PRIMARY,
    tabBarInactiveTintColor: '#6c7a89',
    tabBarLabel: (t?.tabs?.[routeName.toLowerCase()] || (routeName === 'purchases' ? 'Purchases' : routeName)).replace(/^[^\p{L}]+/u, ''),
    tabBarIcon: ({ color, size, focused }: any) => (
        <Text style={{ fontSize: size + (focused ? 2 : 0) }}>
            {TAB_ICONS[routeName.toLowerCase()] || '⚪'}
        </Text>
    ),
    headerShown: false,
    tabBarLabelStyle: { fontSize: 11, fontWeight: '600' as any },
    tabBarStyle: isDesktop ? { display: 'none' as const } : {
        height: 62,
        paddingBottom: 8,
        paddingTop: 6,
        backgroundColor: '#ffffff',
        borderTopWidth: 1,
        borderTopColor: '#e0e0e0',
        // @ts-ignore — web-only: make tabs scroll horizontally when they overflow
        overflowX: 'auto' as any,
        flexWrap: 'nowrap' as any,
    },
    tabBarItemStyle: { flex: 1, minWidth: 0, paddingHorizontal: 1 },
});

const hideOnMobile = (isDesktop: boolean) => isDesktop
    ? undefined
    : { tabBarItemStyle: { display: 'none' as const } };

const NAV_ITEMS: Record<string, Array<{ name: string; icon: string; label: string }>> = {
    OWNER: [
        { name: 'home', icon: '⌂', label: 'Overview' },
        { name: 'items', icon: '□', label: 'Inventory' },
        { name: 'billing', icon: '↗', label: 'Billing' },
        { name: 'purchases', icon: '↓', label: 'Purchases' },
        { name: 'customers', icon: '◉', label: 'Customers' },
        { name: 'dashboard', icon: '◫', label: 'Insights' },
    ],
    CASHIER: [
        { name: 'home', icon: '⌂', label: 'Overview' },
        { name: 'items', icon: '□', label: 'Inventory' },
        { name: 'billing', icon: '↗', label: 'Billing' },
        { name: 'customers', icon: '◉', label: 'Customers' },
    ],
    STOCK_MANAGER: [
        { name: 'home', icon: '⌂', label: 'Overview' },
        { name: 'items', icon: '□', label: 'Inventory' },
        { name: 'purchases', icon: '↓', label: 'Purchases' },
        { name: 'godown', icon: '▦', label: 'Godown' },
        { name: 'customers', icon: '◉', label: 'Customers' },
    ],
    ACCOUNTANT: [
        { name: 'dashboard', icon: '◫', label: 'Overview' },
        { name: 'items', icon: '□', label: 'Inventory' },
        { name: 'customers', icon: '◉', label: 'Customers' },
        { name: 'reports', icon: '⌁', label: 'Reports' },
    ],
};

const navItemsForRole = (role: string) => NAV_ITEMS[role] || NAV_ITEMS.CASHIER;

const OwnerTabs = ({ role, lang, isDesktop }: { role: string; lang: Language; isDesktop: boolean }) => {
    const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
    return (
        <Tab.Navigator tabBar={props => isDesktop ? null : <MobileTabBar {...props} lang={lang} />} screenOptions={({ route }) => getTabOptions(t, route.name, isDesktop)}>
            <Tab.Screen name="home">{(props) => <HomeScreen {...props} role={role} lang={lang} />}</Tab.Screen>
            <Tab.Screen name="items" component={InventoryScreen} />
            <Tab.Screen name="godown" component={GodownScreen} options={hideOnMobile(isDesktop)} />
            <Tab.Screen name="billing" component={BillingScreen} />
            <Tab.Screen name="purchases" component={PurchasesListScreen} />
            <Tab.Screen name="customers" component={CustomersScreen} />
            <Tab.Screen name="dashboard" component={OwnerDashboard} />
        </Tab.Navigator>
    );
};

const CashierTabs = ({ role, lang, isDesktop }: { role: string; lang: Language; isDesktop: boolean }) => {
    const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
    return (
        <Tab.Navigator tabBar={props => isDesktop ? null : <MobileTabBar {...props} lang={lang} />} screenOptions={({ route }) => getTabOptions(t, route.name, isDesktop)}>
            <Tab.Screen name="home">{(props) => <HomeScreen {...props} role={role} lang={lang} />}</Tab.Screen>
            <Tab.Screen name="items" component={InventoryScreen} />
            <Tab.Screen name="billing" component={BillingScreen} />
            <Tab.Screen name="customers" component={CustomersScreen} />
        </Tab.Navigator>
    );
};

const StockTabs = ({ role, lang, isDesktop }: { role: string; lang: Language; isDesktop: boolean }) => {
    const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
    return (
        <Tab.Navigator tabBar={props => isDesktop ? null : <MobileTabBar {...props} lang={lang} />} screenOptions={({ route }) => getTabOptions(t, route.name, isDesktop)}>
            <Tab.Screen name="home">{(props) => <HomeScreen {...props} role={role} lang={lang} />}</Tab.Screen>
            <Tab.Screen name="items" component={InventoryScreen} />
            <Tab.Screen name="purchases" component={PurchasesListScreen} />
            <Tab.Screen name="godown" component={GodownScreen} options={hideOnMobile(isDesktop)} />
            <Tab.Screen name="customers" component={CustomersScreen} />
        </Tab.Navigator>
    );
};

const AccountantTabs = ({ role, lang, isDesktop }: { role: string; lang: Language; isDesktop: boolean }) => {
    const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
    return (
        <Tab.Navigator tabBar={props => isDesktop ? null : <MobileTabBar {...props} lang={lang} />} screenOptions={({ route }) => getTabOptions(t, route.name, isDesktop)}>
            <Tab.Screen name="dashboard" component={AccountantDashboard} />
            <Tab.Screen name="items" component={InventoryScreen} />
            <Tab.Screen name="customers" component={CustomersScreen} />
            <Tab.Screen name="reports" component={ReportsScreen} />
        </Tab.Navigator>
    );
};

const TabNavigator = ({ role, lang }: { role: string; lang: Language }) => {
    const isDesktop = useIsDesktop();
    const tabContent = (() => {
    switch (role) {
        case ROLES.OWNER: return <OwnerTabs role={role} lang={lang} isDesktop={isDesktop} />;
        case ROLES.CASHIER: return <CashierTabs role={role} lang={lang} isDesktop={isDesktop} />;
        case ROLES.STOCK_MANAGER: return <StockTabs role={role} lang={lang} isDesktop={isDesktop} />;
        case ROLES.ACCOUNTANT: return <AccountantTabs role={role} lang={lang} isDesktop={isDesktop} />;
        default: return <CashierTabs role={role} lang={lang} isDesktop={isDesktop} />;
    }
    })();

    if (!isDesktop) return tabContent;

    return (
        <View style={styles.desktopShell}>
            <DesktopSidebar items={navItemsForRole(role)} />
            <View style={styles.desktopContent}>{tabContent}</View>
        </View>
    );
};

const AppNavigator = ({ role, lang }: { role: string; lang: Language }) => {
    return (
        <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' as any }}>
                <Stack.Screen name="MainTabs">
                    {() => <TabNavigator role={role} lang={lang} />}
                </Stack.Screen>
                <Stack.Screen name="Bills" component={BillsHistoryScreen} options={{ headerShown: true, title: 'Bills History' }} />
                <Stack.Screen name="NewPurchase" component={NewPurchaseScreen} options={{ headerShown: false }} />
                <Stack.Screen name="PurchaseDetail" component={PurchaseDetailScreen} options={{ headerShown: false }} />
                <Stack.Screen name="SuppliersList" component={SuppliersListScreen} options={{ headerShown: false }} />
                {role === ROLES.OWNER && <>
                    <Stack.Screen name="StaffPins" component={StaffPinsScreen} options={{ headerShown: false }} />
                    <Stack.Screen name="ShopBackup" component={ShopBackupScreen} options={{ headerShown: true, title: 'Shop backup' }} />
                </>}
            </Stack.Navigator>
        </NavigationContainer>
    );
};

export default AppNavigator;

const styles = StyleSheet.create({
    desktopShell: { flex: 1, flexDirection: 'row', backgroundColor: COLORS.BACKGROUND },
    desktopContent: { flex: 1, overflow: 'hidden' },
});
