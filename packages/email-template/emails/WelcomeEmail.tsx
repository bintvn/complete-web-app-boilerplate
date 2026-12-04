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
  Text,
} from '@react-email/components';
import * as React from 'react';

interface WelcomeEmailProps {
  userName: string;
  appName: string;
  loginUrl?: string;
}

export const WelcomeEmail = ({
  appName = 'App',
  userName,
  loginUrl,
}: WelcomeEmailProps) => (
  <Html lang="en">
    <Head />
    <Preview>
      Welcome to {appName}, {userName} — your account is ready.
    </Preview>
    <Body style={main}>
      <Container style={container}>
        {/* Brand Header */}
        <Section style={headerSection}>
          <div style={brandBadge}>
            <Text style={brandInitial}>{appName.charAt(0).toUpperCase()}</Text>
          </div>
          <Text style={brandName}>{appName}</Text>
        </Section>

        {/* Main Greeting */}
        <Heading style={heading}>Welcome to {appName}!</Heading>
        <Text style={paragraph}>
          Hi <strong>{userName}</strong>, we’re glad to have you on board. Your
          account has been created and is ready whenever you are.
        </Text>

        {/* Quick-Start Card */}
        <Section style={startCard}>
          <Text style={startCardTitle}>Getting started</Text>

          <Row style={stepRow}>
            <Column style={stepNumberCol}>
              <div style={stepBadge}>
                <Text style={stepNumber}>1</Text>
              </div>
            </Column>
            <Column style={stepContentCol}>
              <Text style={stepTitle}>Complete your profile</Text>
              <Text style={stepDesc}>
                Personalize your workspace preferences and account details.
              </Text>
            </Column>
          </Row>

          <Hr style={innerHr} />

          <Row style={stepRow}>
            <Column style={stepNumberCol}>
              <div style={stepBadge}>
                <Text style={stepNumber}>2</Text>
              </div>
            </Column>
            <Column style={stepContentCol}>
              <Text style={stepTitle}>Explore your dashboard</Text>
              <Text style={stepDesc}>
                Sign in to discover all the tools available for your account.
              </Text>
            </Column>
          </Row>

          {loginUrl && (
            <Section style={ctaWrapper}>
              <Button href={loginUrl} style={primaryButton}>
                Go to {appName} →
              </Button>
            </Section>
          )}
        </Section>

        <Text style={helpText}>
          Have questions or need a hand getting set up? Just reply to this
          email—our team is always happy to help.
        </Text>

        <Hr style={hr} />

        {/* Footer */}
        <Section style={footerSection}>
          <Text style={footerText}>
            Warm regards, <strong>The {appName} Team</strong>
          </Text>
          <Text style={footerCopyright}>
            © {new Date().getFullYear()} {appName}. All rights reserved.
          </Text>
        </Section>
      </Container>
    </Body>
  </Html>
);

WelcomeEmail.PreviewProps = {
  appName: 'App',
  userName: 'Alex Rivera',
  loginUrl: 'https://example.com/login',
} satisfies WelcomeEmailProps;

export default WelcomeEmail;

// --- Styles ---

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

const headerSection: React.CSSProperties = {
  marginBottom: '28px',
};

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
  fontSize: '24px',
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

const startCard: React.CSSProperties = {
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  marginBottom: '24px',
  padding: '20px 20px 22px',
};

const startCardTitle: React.CSSProperties = {
  color: '#64748b',
  fontSize: '11px',
  fontWeight: 600,
  letterSpacing: '0.08em',
  margin: '0 0 14px',
  textTransform: 'uppercase',
};

const stepRow: React.CSSProperties = {
  padding: '6px 0',
};

const stepNumberCol: React.CSSProperties = {
  verticalAlign: 'top',
  width: '34px',
};

const stepBadge: React.CSSProperties = {
  backgroundColor: '#e2e8f0',
  borderRadius: '999px',
  height: '22px',
  lineHeight: '22px',
  marginTop: '2px',
  textAlign: 'center',
  width: '22px',
};

const stepNumber: React.CSSProperties = {
  color: '#0f172a',
  fontSize: '12px',
  fontWeight: 700,
  lineHeight: '22px',
  margin: 0,
};

const stepContentCol: React.CSSProperties = {
  verticalAlign: 'top',
};

const stepTitle: React.CSSProperties = {
  color: '#0f172a',
  fontSize: '14px',
  fontWeight: 600,
  lineHeight: '1.4',
  margin: '0 0 2px',
};

const stepDesc: React.CSSProperties = {
  color: '#64748b',
  fontSize: '13px',
  lineHeight: '1.5',
  margin: 0,
};

const innerHr: React.CSSProperties = {
  borderColor: '#e2e8f0',
  borderTop: 'none',
  margin: '10px 0',
};

const ctaWrapper: React.CSSProperties = {
  marginTop: '18px',
};

const primaryButton: React.CSSProperties = {
  backgroundColor: '#0f172a',
  borderRadius: '6px',
  color: '#ffffff',
  display: 'inline-block',
  fontSize: '14px',
  fontWeight: 600,
  padding: '11px 20px',
  textDecoration: 'none',
};

const helpText: React.CSSProperties = {
  color: '#64748b',
  fontSize: '14px',
  lineHeight: '1.6',
  margin: 0,
};

const hr: React.CSSProperties = {
  borderColor: '#e2e8f0',
  margin: '32px 0 20px',
};

const footerSection: React.CSSProperties = {
  textAlign: 'left',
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
