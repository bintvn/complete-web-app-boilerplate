import { Link, Section, Text } from '@react-email/components';
import * as React from 'react';

export type FooterProps = {
  appName: string;
  appNameLink?: string;
  additionalText?: React.ReactNode;
};

export function Footer({
  appName,
  appNameLink = '#',
  additionalText,
}: FooterProps) {
  return (
    <Section className="text-left">
      <Text className="m-0 mb-[6px] text-[12px] leading-[1.5] text-slate-400">
        {additionalText ?? (
          <>
            Sent automatically by <strong>{appName}</strong>. Please do not
            reply directly to this email.
          </>
        )}
      </Text>
      <Text className="m-0 text-[12px] text-slate-300">
        © {new Date().getFullYear()}{' '}
        {appNameLink ? (
          <Link
            href={appNameLink}
            className="font-bold text-slate-400 hover:underline"
          >
            {appName}
          </Link>
        ) : (
          appName
        )}
        . All rights reserved.
      </Text>
    </Section>
  );
}
