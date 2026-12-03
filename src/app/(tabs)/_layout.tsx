import { Tabs, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '@/constants/company';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, 8);
  const tabBarHeight = 66 + bottomInset;

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: COLORS.accent,
        tabBarInactiveTintColor: '#A8B8C6',
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: COLORS.primary,
          borderTopColor: COLORS.primary,
          borderTopWidth: 0,
          height: tabBarHeight - 4,
          marginHorizontal: 10,
          marginBottom: Math.max(bottomInset - 2, 4),
          borderRadius: 20,
          paddingTop: 7,
          paddingBottom: bottomInset + 2,
          elevation: 10,
          shadowColor: '#06111D',
          shadowOpacity: 0.2,
          shadowRadius: 12,
        },
        tabBarItemStyle: {
          minHeight: 50,
          justifyContent: 'center',
        },
        tabBarLabelStyle: {
          fontSize: 10,
          lineHeight: 14,
          fontWeight: '600',
          marginBottom: 0,
        },
        tabBarIconStyle: {
          marginTop: 0,
          marginBottom: 1,
        },
        headerShown: false,
      }}
      tabBar={props => <BottomNavigation {...props} />}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'الرئيسية',
          tabBarLabel: 'الرئيسية',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>🏠</Text>,
        }}
      />
      <Tabs.Screen
        name="invoices"
        options={{
          title: 'الفواتير',
          tabBarLabel: 'الفواتير',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>📋</Text>,
        }}
      />
      <Tabs.Screen
        name="customers"
        options={{
          title: 'العملاء',
          tabBarLabel: 'العملاء',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>👥</Text>,
        }}
      />
      <Tabs.Screen
        name="equipment"
        options={{
          title: 'المعدات',
          tabBarLabel: 'المعدات',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>🔧</Text>,
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: 'التقارير',
          tabBarLabel: 'التقارير',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>📊</Text>,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'الإعدادات',
          tabBarLabel: 'الإعدادات',
          tabBarIcon: ({ color }) => <Text style={{ fontSize: 20, color }}>⚙️</Text>,
        }}
      />
    </Tabs>
  );
}

function BottomNavigation({ state, descriptors, navigation }: any) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.navigation, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      <Pressable
        style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        onPress={() => {
          if (state.index !== 0) navigation.navigate('index');
          else if (router.canGoBack()) router.back();
        }}
        accessibilityRole="button"
        accessibilityLabel="رجوع"
      >
        <Text style={styles.backText}>← رجوع</Text>
      </Pressable>
      <View style={styles.tabsRow}>
        {state.routes.map((route: any, index: number) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const color = focused ? COLORS.accent : '#A8B8C6';
          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };
          return (
            <Pressable key={route.key} onPress={onPress} style={styles.tab} accessibilityRole="tab" accessibilityState={{ selected: focused }}>
              {options.tabBarIcon?.({ focused, color, size: 20 })}
              <Text style={[styles.label, { color }]}>{options.tabBarLabel ?? options.title ?? route.name}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  navigation: { backgroundColor: COLORS.primary, marginHorizontal: 10, marginBottom: 4, borderRadius: 20, elevation: 10, shadowColor: '#06111D', shadowOpacity: 0.2, shadowRadius: 12, paddingTop: 6 },
  backButton: { alignSelf: 'flex-start', marginLeft: 12, paddingHorizontal: 13, paddingVertical: 7, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)' },
  pressed: { opacity: 0.65 },
  backText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  tabsRow: { flexDirection: 'row', minHeight: 56, alignItems: 'center' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 3 },
  label: { fontSize: 10, lineHeight: 14, fontWeight: '600', marginTop: 1 },
});
