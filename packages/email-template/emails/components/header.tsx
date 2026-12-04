import { Img, Section, Text } from '@react-email/components';

export type HeaderProps = {
  appName: string;
  logoUrl?: string;
};

export function Header({ appName, logoUrl }: HeaderProps) {
  return (
    <Section className="mb-[28px]">
      {logoUrl ? (
        <Img
          src={logoUrl}
          alt={`${appName} logo`}
          width="32"
          height="32"
          className="mr-[10px] inline-block h-[32px] w-[32px] rounded-[8px] object-cover align-middle"
        />
      ) : (
        <div className="mr-[10px] inline-block h-[32px] w-[32px] rounded-[8px] bg-slate-900 text-center align-middle leading-[32px]">
          <Text className="m-0 text-[15px] font-bold leading-[32px] text-white">
            {appName.charAt(0).toUpperCase()}
          </Text>
        </div>
      )}

      <Text className="m-0 inline-block align-middle text-[16px] font-semibold tracking-[-0.01em] text-slate-900">
        {appName}
      </Text>
    </Section>
  );
}
