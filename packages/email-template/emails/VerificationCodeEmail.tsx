import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Tailwind,
  Text,
} from '@react-email/components';
import * as React from 'react';
import { Footer } from './components/footer.js';
import { Header } from './components/header.js';

interface VerificationCodeEmailProps {
  validationCode: string;
  appName?: string;
  expiryMinutes?: number;
  subject?: string;
  title?: string;
  message?: string;
}

export function VerificationCodeEmail({
  validationCode = '482910',
  appName = 'App',
  expiryMinutes = 10,
  title = 'Verify your email address',
  message = 'Enter the following verification code to continue.',
}: VerificationCodeEmailProps) {
  const jsonLd = {
    '@context': 'http://schema.org',
    '@type': 'EmailMessage',
    description: `Your ${appName} verification code is ${validationCode}`,
    potentialAction: {
      '@type': 'ConfirmAction',
      name: 'Copy code',
    },
  };

  return (
    <Html>
      <Tailwind>
        <Head>
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
          />
        </Head>
        <Preview>
          {`${validationCode} is your ${appName} verification code`}
        </Preview>
        <Body className="bg-slate-50 px-[16px] py-[48px] font-sans antialiased">
          <Container className="mx-auto max-w-[520px] rounded-[12px] border border-solid border-slate-200 bg-white px-[36px] py-[40px] shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
            <Header appName={appName} />

            {/* Title & Message */}
            <Heading className="m-0 mb-[12px] text-[22px] font-bold leading-[1.3] tracking-[-0.02em] text-slate-900">
              {title}
            </Heading>
            <Text className="m-0 mb-[24px] text-[15px] leading-[1.6] text-slate-600">
              {message}
            </Text>

            {/* OTP Code Card */}
            <Section className="mb-[24px] rounded-[10px] border border-solid border-slate-200 bg-slate-50 px-[20px] py-[24px] text-center">
              <Text className="m-0 mb-[8px] text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                VERIFICATION CODE
              </Text>
              <Text className="m-0 mb-[10px] pl-[0.22em] font-mono text-[34px] font-bold leading-[1.2] tracking-[0.22em] text-slate-900">
                {validationCode}
              </Text>
              <Text className="m-0 text-[13px] text-slate-500">
                Expires in <strong>{expiryMinutes} minutes</strong>
              </Text>
            </Section>

            {/* Security Notice */}
            <Section className="rounded-[4px] border-0 border-l-[3px] border-solid border-slate-300 bg-slate-50 px-[16px] py-[12px]">
              <Text className="m-0 text-[13px] leading-[1.5] text-slate-500">
                If you didn’t request this code, you can safely ignore this
                email. For your security, never share this code with anyone—even{' '}
                {appName} support.
              </Text>
            </Section>

            <Hr className="mb-[20px] mt-[32px] border-slate-200" />

            <Footer appName={appName} />
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}

export default VerificationCodeEmail;
