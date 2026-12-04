import { Section, Text } from '@react-email/components';

export type FooterProps = {
  appName: string;
  additionalText?: React.ReactNode;
};

export function Footer({ appName, additionalText }: FooterProps) {
  return (
    <Section
      style={{
        textAlign: 'left',
      }}
    >
      <Text
        style={{
          color: '#94a3b8',
          fontSize: '12px',
          lineHeight: '1.5',
          margin: '0 0 6px',
        }}
      >
        {additionalText ?? (
          <>
            Sent automatically by <strong>{appName} Security</strong>. Please do
            not reply directly to this email.
          </>
        )}
      </Text>
      <Text
        style={{
          color: '#cbd5e1',
          fontSize: '12px',
          margin: 0,
        }}
      >
        © {new Date().getFullYear()} {appName}. All rights reserved.
      </Text>
    </Section>
  );
}
