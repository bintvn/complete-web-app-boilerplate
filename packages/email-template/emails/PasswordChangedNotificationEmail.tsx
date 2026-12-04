import {
  Body,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Row,
  Section,
  Text,
} from '@react-email/components';
import * as React from 'react';

export function PasswordChangedNotificationEmail({
  appName = 'App',
  changedAt,
}: {
  appName?: string;
  changedAt: Date;
}) {
  const formattedTime = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(changedAt);

  return (
    <Html>
      <Head />
      <Preview>Your {appName} account password was updated</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={headerSection}>
            <div style={brandBadge}>
              <Text style={brandInitial}>
                {appName.charAt(0).toUpperCase()}
              </Text>
            </div>
            <Text style={brandName}>{appName}</Text>
          </Section>
          <Heading style={heading}>Account password updated</Heading>
          <Text style={paragraph}>
            The password for your <strong>{appName}</strong> account has been
            changed successfully.
          </Text>
          <Section style={detailsCard}>
            <Row style={detailRow}>
              <Column style={detailLabelCol}>
                <Text style={detailLabel}>Time</Text>
              </Column>
              <Column>
                <Text style={detailValue}>{formattedTime} UTC</Text>
              </Column>
            </Row>
          </Section>
          <Section style={warningBox}>
            <Text style={warningTitle}>Didn’t authorize this change?</Text>
            <Text style={warningText}>
              If you did not change your password, reset it immediately and
              revoke unfamiliar sessions.
            </Text>
          </Section>
          <Hr style={hr} />
          <Section>
            <Text style={footerText}>
              Sent automatically by <strong>{appName} Security</strong>. Please
              do not reply directly to this email.
            </Text>
            <Text style={footerCopyright}>
              © {new Date().getFullYear()} {appName}. All rights reserved.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export default PasswordChangedNotificationEmail;

const main: React.CSSProperties = {
  backgroundColor: '#f8fafc',
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  padding: '48px 16px',
  WebkitFontSmoothing: 'antialiased',
};
const container: React.CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '12px',
  boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)',
  margin: '0 auto',
  maxWidth: '520px',
  padding: '40px 36px',
};
const headerSection: React.CSSProperties = { marginBottom: '28px' };
const brandBadge: React.CSSProperties = {
  backgroundColor: '#0f172a',
  borderRadius: '8px',
  display: 'inline-block',
  height: '32px',
  lineHeight: '32px',
  marginRight: '10px',
  textAlign: 'center',
  verticalAlign: 'middle',
  width: '32px',
};
const brandInitial: React.CSSProperties = {
  color: '#ffffff',
  fontSize: '15px',
  fontWeight: 700,
  lineHeight: '32px',
  margin: 0,
};
const brandName: React.CSSProperties = {
  color: '#0f172a',
  display: 'inline-block',
  fontSize: '16px',
  fontWeight: 600,
  letterSpacing: '-0.01em',
  margin: 0,
  verticalAlign: 'middle',
};
const heading: React.CSSProperties = {
  color: '#0f172a',
  fontSize: '22px',
  fontWeight: 700,
  letterSpacing: '-0.02em',
  lineHeight: '1.3',
  margin: '0 0 12px',
};
const paragraph: React.CSSProperties = {
  color: '#475569',
  fontSize: '15px',
  lineHeight: '1.6',
  margin: '0 0 24px',
};
const detailsCard: React.CSSProperties = {
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  marginBottom: '24px',
  padding: '6px 18px',
};
const detailRow: React.CSSProperties = { padding: '10px 0' };
const detailLabelCol: React.CSSProperties = {
  verticalAlign: 'top',
  width: '100px',
};
const detailLabel: React.CSSProperties = {
  color: '#64748b',
  fontSize: '13px',
  fontWeight: 500,
  margin: 0,
};
const detailValue: React.CSSProperties = {
  color: '#0f172a',
  fontSize: '13px',
  fontWeight: 500,
  lineHeight: '1.5',
  margin: 0,
  wordBreak: 'break-word',
};
const warningBox: React.CSSProperties = {
  backgroundColor: '#fffbeb',
  border: '1px solid #fde68a',
  borderLeft: '4px solid #f59e0b',
  borderRadius: '8px',
  padding: '16px 18px',
};
const warningTitle: React.CSSProperties = {
  color: '#92400e',
  fontSize: '14px',
  fontWeight: 600,
  margin: '0 0 4px',
};
const warningText: React.CSSProperties = {
  color: '#78350f',
  fontSize: '13px',
  lineHeight: '1.5',
  margin: 0,
};
const hr: React.CSSProperties = {
  borderColor: '#e2e8f0',
  margin: '32px 0 20px',
};
const footerText: React.CSSProperties = {
  color: '#94a3b8',
  fontSize: '12px',
  lineHeight: '1.5',
  margin: '0 0 6px',
};
const footerCopyright: React.CSSProperties = {
  color: '#cbd5e1',
  fontSize: '12px',
  margin: 0,
};
