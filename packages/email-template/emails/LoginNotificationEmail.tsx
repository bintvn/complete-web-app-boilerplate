import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Text,
} from '@react-email/components';
import * as React from 'react';

export function LoginNotificationEmail({
  appName = 'App',
  loginTime,
  ipAddress,
  userAgent,
}: {
  appName?: string;
  loginTime: string;
  ipAddress: string;
  userAgent: string;
}) {
  return (
    <Html>
      <Head />
      <Preview>New sign-in to {appName}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading>New sign-in to {appName}</Heading>
          <Text style={text}>Your account was signed in successfully.</Text>
          <Text style={text}>Time (UTC): {loginTime}</Text>
          <Text style={text}>IP address: {ipAddress}</Text>
          <Text style={text}>Device / user agent: {userAgent}</Text>
          <Text style={text}>
            If you do not recognize this sign-in, change your password and
            revoke unfamiliar sessions immediately.
          </Text>

          <Hr style={hr} />
          <Text style={footer}>{appName} Security Team</Text>
        </Container>
      </Body>
    </Html>
  );
}

const main = {
  backgroundColor: '#f6f9fc',
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Ubuntu, sans-serif',
  padding: '40px 0',
};

const container = {
  backgroundColor: '#ffffff',
  border: '1px solid #e6ebf1',
  borderRadius: '8px',
  margin: '0 auto',
  padding: '40px 32px',
  maxWidth: '480px',
};

const text = {
  color: '#3c4257',
  fontSize: '15px',
  lineHeight: '1.6',
  margin: '0 0 24px',
};

const hr = {
  borderColor: '#e6ebf1',
  margin: '28px 0 20px',
};

const footer = {
  color: '#8898aa',
  fontSize: '12px',
  margin: '0',
};
