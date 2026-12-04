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

export function EmailChangedNotificationEmail({
  appName = 'App',
  oldEmail,
  newEmail,
  changedAt,
}: {
  appName?: string;
  oldEmail: string;
  newEmail: string;
  changedAt: string;
}) {
  return (
    <Html>
      <Head />
      <Preview>Your {appName} account email was changed</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading>Account email changed</Heading>
          <Text style={text}>
            Your {appName} account email was changed successfully.
          </Text>
          <Text style={text}>Previous email: {oldEmail}</Text>
          <Text style={text}>New email: {newEmail}</Text>
          <Text style={text}>Time (UTC): {changedAt}</Text>
          <Text style={text}>
            If you did not make this change, secure your account immediately by
            changing your password and revoking unfamiliar sessions.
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
const hr = { borderColor: '#e6ebf1', margin: '28px 0 20px' };
const footer = { color: '#8898aa', fontSize: '12px', margin: '0' };
