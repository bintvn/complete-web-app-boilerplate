import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Row,
  Section,
  Tailwind,
  Text,
} from '@react-email/components';
import { Footer } from './components/footer.js';
import { Header } from './components/header.js';

interface EmailChangedNotificationEmailProps {
  appName?: string;
  oldEmail: string;
  newEmail: string;
  changedAt: Date;
  securityUrl?: string;
}

export function EmailChangedNotificationEmail({
  appName = 'App',
  oldEmail,
  newEmail,
  changedAt,
  securityUrl,
}: EmailChangedNotificationEmailProps) {
  const formattedTime = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(changedAt);

  return (
    <Html>
      <Tailwind>
        <Head />
        <Preview>
          Your {appName} account email was updated to {newEmail}
        </Preview>
        <Body className="bg-slate-50 px-[16px] py-[48px] font-sans antialiased">
          <Container className="mx-auto max-w-[520px] rounded-[12px] border border-solid border-slate-200 bg-white px-[36px] py-[40px] shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <Header appName={appName} />

            <Heading className="m-0 mb-[12px] text-[22px] font-bold leading-[1.3] tracking-[-0.02em] text-slate-900">
              Account email updated
            </Heading>
            <Text className="m-0 mb-[24px] text-[15px] leading-[1.6] text-slate-600">
              The email address associated with your <strong>{appName}</strong>{' '}
              account has been changed. Future notifications and sign-in alerts
              will be sent to your new address.
            </Text>

            <Section className="mb-[24px] rounded-[10px] border border-solid border-slate-200 bg-slate-50 px-[18px] py-[6px]">
              <Row>
                <Column className="w-[100px] align-top">
                  <Text className="m-0 text-[13px] font-medium text-slate-500">
                    Previous
                  </Text>
                </Column>
                <Column className="align-top">
                  <Text className="m-0 break-words font-mono text-[13px] font-normal leading-[1.5] text-slate-500 line-through">
                    {oldEmail}
                  </Text>
                </Column>
              </Row>

              <Hr className="m-0 border-t-0 border-slate-200" />

              <Row>
                <Column className="w-[100px] align-top">
                  <Text className="m-0 text-[13px] font-medium text-slate-500">
                    New Email
                  </Text>
                </Column>
                <Column className="align-top">
                  <Text className="m-0 break-words font-mono text-[13px] font-semibold leading-[1.5] text-slate-900">
                    {newEmail}
                  </Text>
                </Column>
              </Row>

              <Hr className="m-0 border-t-0 border-slate-200" />

              <Row>
                <Column className="w-[100px] align-top">
                  <Text className="m-0 text-[13px] font-medium text-slate-500">
                    Time
                  </Text>
                </Column>
                <Column className="align-top">
                  <Text className="m-0 break-words text-[13px] font-medium leading-[1.5] text-slate-900">
                    {formattedTime} UTC
                  </Text>
                </Column>
              </Row>
            </Section>

            {/* Security Warning Callout */}
            <Section className="rounded-[8px] border border-l-[4px] border-solid border-amber-200 border-l-amber-500 bg-amber-50 px-[18px] py-[16px]">
              <Text className="m-0 mb-[4px] text-[14px] font-semibold text-amber-800">
                Didn’t authorize this change?
              </Text>
              <Text className="m-0 text-[13px] leading-[1.5] text-amber-900">
                If you did not update your email address, secure your account
                immediately by resetting your password and revoking active
                sessions.
              </Text>
              {securityUrl && (
                <Button
                  href={securityUrl}
                  className="mt-[14px] inline-block rounded-[6px] bg-slate-900 px-[16px] py-[10px] text-[13px] font-semibold text-white no-underline"
                >
                  Secure Your Account
                </Button>
              )}
            </Section>

            <Hr className="mb-[20px] mt-[32px] border-slate-200" />

            <Footer appName={appName} />
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}

export default EmailChangedNotificationEmail;
