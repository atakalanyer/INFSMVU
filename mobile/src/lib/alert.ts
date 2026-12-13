import { Alert as RNAlert, AlertButton } from 'react-native';
import { t } from '../i18n';

/** Alert with Turkish source strings translated to the selected language. */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    RNAlert.alert(
      t(title), message ? t(message) : message,
      buttons?.map((b) => ({ ...b, text: b.text ? t(b.text) : b.text })),
    );
  },
};
