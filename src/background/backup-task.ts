import { AppRegistry } from 'react-native';
import { runScheduledDailyBackup } from '@/utils/backup';

export const BACKUP_HEADLESS_TASK_NAME = 'BenSaadDailyBackup';

AppRegistry.registerHeadlessTask(BACKUP_HEADLESS_TASK_NAME, () => async () => {
  await runScheduledDailyBackup();
});
