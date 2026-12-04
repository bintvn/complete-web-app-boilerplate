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
import * as React from 'react';
import { Footer } from './components/footer.js';
import { Header } from './components/header.js';

interface LoginNotificationEmailProps {
  appName?: string;
  loginTime: Date;
  ipAddress: string;
  userAgent: string;
  location?: string;
  securityUrl?: string;
}

export function LoginNotificationEmail({
  appName = 'App',
  loginTime,
  ipAddress,
  userAgent,
  location,
  securityUrl,
}: LoginNotificationEmailProps) {
  const formattedTime = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(loginTime);

  return (
    <Html>
      <Tailwind>
        <Head />
        <Preview>
          New sign-in detected for your {appName} account ({ipAddress})
        </Preview>
        <Body className="bg-slate-50 px-[16px] py-[48px] font-sans antialiased">
          <Container className="mx-auto max-w-[520px] rounded-[12px] border border-solid border-slate-200 bg-white px-[36px] py-[40px] shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <Header appName={appName} />

            <Heading className="m-0 mb-[12px] text-[22px] font-bold leading-[1.3] tracking-[-0.02em] text-slate-900">
              New sign-in to your account
            </Heading>

            <Text className="m-0 mb-[24px] text-[15px] leading-[1.6] text-slate-600">
              We noticed a recent sign-in to your <strong>{appName}</strong>{' '}
              account. If this was you, you can safely disregard this email.
            </Text>

            <Section className="mb-[24px] rounded-[10px] border border-solid border-slate-200 bg-slate-50 px-[18px] py-[6px]">
              <Row>
                <Column className="w-[110px] align-top">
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

              <Hr className="m-0 border-t-0 border-slate-200" />

              <Row>
                <Column className="w-[110px] align-top">
                  <Text className="m-0 text-[13px] font-medium text-slate-500">
                    IP Address
                  </Text>
                </Column>
                <Column className="align-top">
                  <Text className="m-0 break-words font-mono text-[13px] font-medium leading-[1.5] text-slate-900">
                    {ipAddress}
                  </Text>
                </Column>
              </Row>

              {location && (
                <>
                  <Hr className="m-0 border-t-0 border-slate-200" />
                  <Row>
                    <Column className="w-[110px] align-top">
                      <Text className="m-0 text-[13px] font-medium text-slate-500">
                        Location
                      </Text>
                    </Column>
                    <Column className="align-top">
                      <Text className="m-0 break-words text-[13px] font-medium leading-[1.5] text-slate-900">
                        {location}
                      </Text>
                    </Column>
                  </Row>
                </>
              )}

              <Hr className="m-0 border-t-0 border-slate-200" />

              <Row>
                <Column className="w-[110px] align-top">
                  <Text className="m-0 text-[13px] font-medium text-slate-500">
                    Device
                  </Text>
                </Column>
                <Column className="align-top">
                  <Text className="m-0 break-words text-[13px] font-medium leading-[1.5] text-slate-900">
                    {userAgent}
                  </Text>
                </Column>
              </Row>
            </Section>

            <Section className="rounded-[8px] border border-l-[4px] border-solid border-amber-200 border-l-amber-500 bg-amber-50 px-[18px] py-[16px]">
              <Text className="m-0 mb-[4px] text-[14px] font-semibold text-amber-800">
                Don’t recognize this activity?
              </Text>
              <Text className="m-0 text-[13px] leading-[1.5] text-amber-900">
                Your account may be compromised. Change your password and revoke
                unfamiliar active sessions immediately.
              </Text>
              {securityUrl && (
                <Button
                  href={securityUrl}
                  className="mt-[14px] inline-block rounded-[6px] bg-slate-900 px-[16px] py-[10px] text-[13px] font-semibold text-white no-underline"
                >
                  Review Account Security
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

export default LoginNotificationEmail;
