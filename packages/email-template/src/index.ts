import { Options, render } from '@react-email/render';
import { createElement, type ComponentType } from 'react';

export { render };
export { VerificationCodeEmail } from '../emails/VerificationCodeEmail.js';
export { LoginNotificationEmail } from '../emails/LoginNotificationEmail.js';
export { EmailChangedNotificationEmail } from '../emails/EmailChangedNotificationEmail.js';
export { PasswordChangedNotificationEmail } from '../emails/PasswordChangedNotificationEmail.js';
export { WelcomeEmail } from '../emails/WelcomeEmail.js';

export function renderEmail<Props extends object>(
  template: ComponentType<Props>,
  props?: NoInfer<Props>,
  options?: Options
): Promise<string> {
  return render(createElement(template, props), options);
}
