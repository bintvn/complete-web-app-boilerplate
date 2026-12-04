import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from '@react-email/components';
import * as React from 'react';

interface VerificationCodeEmailProps {
  validationCode: string;
  appName?: string;
  expiryMinutes?: number;
  subject?: string;
  title?: string;
  message?: string;
}

export const VerificationCodeEmail = ({
  validationCode = '482910',
  appName = 'App',
  expiryMinutes = 10,
  title = 'Verify your email address',
  message = 'Enter the following verification code to continue.',
}: VerificationCodeEmailProps) => {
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
      <Head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </Head>
      <Preview>
        {`${validationCode} is your ${appName} verification code`}
      </Preview>
      <Body style={main}>
        <Container style={container}>
          {/* Brand Header */}
          <Section style={headerSection}>
            <div style={brandBadge}>
              <Text style={brandInitial}>
                {appName.charAt(0).toUpperCase()}
              </Text>
            </div>
            <Text style={brandName}>{appName}</Text>
          </Section>

          {/* Title & Message */}
          <Heading style={heading}>{title}</Heading>
          <Text style={paragraph}>{message}</Text>

          {/* OTP Code Card */}
          <Section style={codeCard}>
            <Text style={codeLabel}>VERIFICATION CODE</Text>
            <Text style={codeText}>{validationCode}</Text>
            <Text style={expiryText}>
              Expires in <strong>{expiryMinutes} minutes</strong>
            </Text>
          </Section>

          {/* Security Notice */}
          <Section style={noticeBox}>
            <Text style={noticeText}>
              If you didn’t request this code, you can safely ignore this email.
              For your security, never share this code with anyone—even{' '}
              {appName} support.
            </Text>
          </Section>

          <Hr style={hr} />

          {/* Footer */}
          <Section style={footerSection}>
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
};

export default VerificationCodeEmail;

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

const codeCard: React.CSSProperties = {
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  marginBottom: '24px',
  padding: '24px 20px',
  textAlign: 'center',
};

const codeLabel: React.CSSProperties = {
  color: '#64748b',
  fontSize: '11px',
  fontWeight: 600,
  letterSpacing: '0.08em',
  margin: '0 0 8px',
  textTransform: 'uppercase',
};

const codeText: React.CSSProperties = {
  color: '#0f172a',
  fontFamily:
    'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
  fontSize: '34px',
  fontWeight: 700,
  letterSpacing: '0.22em',
  lineHeight: '1.2',
  margin: '0 0 10px',
  paddingLeft: '0.22em', // Menyeimbangkan visual letter-spacing di tengah
};

const expiryText: React.CSSProperties = {
  color: '#64748b',
  fontSize: '13px',
  margin: 0,
};

const noticeBox: React.CSSProperties = {
  backgroundColor: '#f8fafc',
  borderLeft: '3px solid #cbd5e1',
  borderRadius: '4px',
  padding: '12px 16px',
};

const noticeText: React.CSSProperties = {
  color: '#64748b',
  fontSize: '13px',
  lineHeight: '1.5',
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
