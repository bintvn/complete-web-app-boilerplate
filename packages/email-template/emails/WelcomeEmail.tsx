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

interface WelcomeEmailProps {
  userName: string;
  appName: string;
  loginUrl?: string;
}

export function WelcomeEmail({
  appName = 'App',
  userName = 'Alex Rivera',
  loginUrl,
}: WelcomeEmailProps) {
  return (
    <Html lang="en">
      <Tailwind>
        <Head />
        <Preview>
          Welcome to {appName}, {userName} — your account is ready.
        </Preview>
        <Body className="bg-slate-50 px-[16px] py-[48px] font-sans antialiased">
          <Container className="mx-auto max-w-[520px] rounded-[12px] border border-solid border-slate-200 bg-white px-[36px] py-[40px] shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <Header
              appName={appName}
              logoUrl="https://office.relo.ai.id/assets/logo.png"
            />

            {/* Main Greeting */}
            <Heading className="m-0 mb-[12px] text-[24px] font-bold leading-[1.3] tracking-[-0.02em] text-slate-900">
              Welcome to {appName}!
            </Heading>
            <Text className="m-0 mb-[24px] text-[15px] leading-[1.6] text-slate-600">
              Hi <strong>{userName}</strong>, we’re glad to have you on board.
              Your account has been created and is ready whenever you are.
            </Text>

            {/* Quick-Start Card */}
            <Section className="mb-[24px] rounded-[10px] border border-solid border-slate-200 bg-slate-50 px-[20px] pb-[22px] pt-[20px]">
              <Text className="m-0 mb-[14px] text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                Getting started
              </Text>

              <Row className="py-[6px]">
                <Column className="w-[34px] align-top">
                  <div className="mt-[2px] h-[22px] w-[22px] rounded-full bg-slate-200 text-center leading-[22px]">
                    <Text className="m-0 text-[12px] font-bold leading-[22px] text-slate-900">
                      1
                    </Text>
                  </div>
                </Column>
                <Column className="align-top">
                  <Text className="m-0 mb-[2px] text-[14px] font-semibold leading-[1.4] text-slate-900">
                    Complete your profile
                  </Text>
                  <Text className="m-0 text-[13px] leading-[1.5] text-slate-500">
                    Personalize your workspace preferences and account details.
                  </Text>
                </Column>
              </Row>

              <Hr className="my-[10px] border-t-0 border-slate-200" />

              <Row className="py-[6px]">
                <Column className="w-[34px] align-top">
                  <div className="mt-[2px] h-[22px] w-[22px] rounded-full bg-slate-200 text-center leading-[22px]">
                    <Text className="m-0 text-[12px] font-bold leading-[22px] text-slate-900">
                      2
                    </Text>
                  </div>
                </Column>
                <Column className="align-top">
                  <Text className="m-0 mb-[2px] text-[14px] font-semibold leading-[1.4] text-slate-900">
                    Explore your dashboard
                  </Text>
                  <Text className="m-0 text-[13px] leading-[1.5] text-slate-500">
                    Sign in to discover all the tools available for your
                    account.
                  </Text>
                </Column>
              </Row>

              {loginUrl && (
                <Section className="mt-[18px]">
                  <Button
                    href={loginUrl}
                    className="inline-block rounded-[6px] bg-slate-900 px-[20px] py-[11px] text-[14px] font-semibold text-white no-underline"
                  >
                    Go to {appName} →
                  </Button>
                </Section>
              )}
            </Section>

            <Text className="m-0 text-[14px] leading-[1.6] text-slate-500">
              Have questions or need a hand getting set up? Just reply to this
              email—our team is always happy to help.
            </Text>

            <Hr className="mb-[20px] mt-[32px] border-slate-200" />

            <Footer
              appName={appName}
              additionalText={
                <>
                  Warm regards, <strong>The {appName} Team</strong>
                </>
              }
            />
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}

export default WelcomeEmail;
