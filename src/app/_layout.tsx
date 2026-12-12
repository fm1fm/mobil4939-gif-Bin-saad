import { Stack, usePathname, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler } from 'react-native';
import { runDailyBackupIfDue } from '@/utils/backup';
import '@/background/backup-task';
export default function RootLayout() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    runDailyBackupIfDue();
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pathname.startsWith('/invoice-details/') || pathname.startsWith('/edit-invoice/')) {
        router.replace('/invoices');
      } else if (pathname === '/create-invoice') {
        router.replace('/');
      } else if (pathname !== '/' && pathname !== '/index') {
        // صفحات التبويب: زر Android يعيد دائمًا إلى الرئيسية.
        router.replace('/');
      } else if (router.canGoBack()) {
        router.back();
      }
      return true;
    });
    return () => subscription.remove();
  }, [router, pathname]);

  return <Stack screenOptions={{ headerShown: false }} />;
}
