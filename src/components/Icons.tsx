import type { ReactNode, SVGProps } from 'react';

type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'>;

function Icon({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconSliders(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7h8.5" />
      <circle cx="15.2" cy="7" r="2.3" />
      <path d="M17.5 7H20" />
      <path d="M20 17h-8.5" />
      <circle cx="8.8" cy="17" r="2.3" />
      <path d="M6.5 17H4" />
    </Icon>
  );
}

export function IconSparkles(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M11.5 3.5c.6 4.1 2.4 5.9 6.5 6.5-4.1.6-5.9 2.4-6.5 6.5-.6-4.1-2.4-5.9-6.5-6.5 4.1-.6 5.9-2.4 6.5-6.5Z" />
      <path d="M18.4 15.2c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z" />
    </Icon>
  );
}

export function IconBook(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 6.6C10.3 5.2 8.2 4.7 5.4 4.8H4v13h1.6c2.7 0 4.7.5 6.4 1.7 1.7-1.2 3.7-1.7 6.4-1.7H20v-13h-1.4c-2.8-.1-4.9.4-6.6 1.8Z" />
      <path d="M12 6.6v12.9" />
    </Icon>
  );
}

export function IconUser(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M5 20v-1.2a4.2 4.2 0 0 1 4.2-4.2h5.6a4.2 4.2 0 0 1 4.2 4.2V20" />
    </Icon>
  );
}

export function IconUsers(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M15.5 20v-1.5a3.7 3.7 0 0 0-3.7-3.7H6.7A3.7 3.7 0 0 0 3 18.5V20" />
      <circle cx="9.2" cy="8" r="3.4" />
      <path d="M21 20v-1.5a3.7 3.7 0 0 0-2.8-3.6" />
      <path d="M15.4 4.8a3.4 3.4 0 0 1 0 6.4" />
    </Icon>
  );
}

export function IconX(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Icon>
  );
}

export function IconSend(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 19V5" />
      <path d="m6 11 6-6 6 6" />
    </Icon>
  );
}

export function IconEye(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 12s3.5-6.2 9.5-6.2 9.5 6.2 9.5 6.2-3.5 6.2-9.5 6.2S2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </Icon>
  );
}

export function IconEyeOff(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.2 4.2 19.8 19.8" />
      <path d="M9.9 5.9A10 10 0 0 1 12 5.8c6 0 9.5 6.2 9.5 6.2a16.7 16.7 0 0 1-2.7 3.6" />
      <path d="M6.2 7.3A16.4 16.4 0 0 0 2.5 12s3.5 6.2 9.5 6.2c1.3 0 2.5-.3 3.6-.7" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </Icon>
  );
}

export function IconCheck(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m4.8 12.6 4.8 4.8 9.6-10.6" />
    </Icon>
  );
}

export function IconAlert(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.6 21.2 19.8H2.8L12 3.6Z" />
      <path d="M12 9.5v4.4" />
      <path d="M12 16.9h.01" strokeWidth={2.4} />
    </Icon>
  );
}

export function IconLock(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4.8" y="10.4" width="14.4" height="10" rx="2.2" />
      <path d="M8.2 10.4V8a3.8 3.8 0 0 1 7.6 0v2.4" />
    </Icon>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 9 6 6 6-6" />
    </Icon>
  );
}

export function IconExternal(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M14 4h6v6" />
      <path d="m20 4-9 9" />
      <path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" />
    </Icon>
  );
}

export function IconShieldCheck(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.2 5 6.1v5.3c0 4.2 2.8 7.6 7 9.4 4.2-1.8 7-5.2 7-9.4V6.1l-7-2.9Z" />
      <path d="m9 12.1 2.1 2.1 4-4.2" />
    </Icon>
  );
}

export function IconTrash(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 7h15" />
      <path d="M9.2 7V4.8h5.6V7" />
      <path d="M6.4 7 7.2 19a1.6 1.6 0 0 0 1.6 1.5h6.4a1.6 1.6 0 0 0 1.6-1.5L17.6 7" />
      <path d="M10.2 11v5.5M13.8 11v5.5" />
    </Icon>
  );
}

export function IconInfo(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="8.8" />
      <path d="M12 11v5.3" />
      <path d="M12 7.8h.01" strokeWidth={2.4} />
    </Icon>
  );
}

export function IconD20(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 2.8 20.4 7.6v8.8L12 21.2 3.6 16.4V7.6L12 2.8Z" />
      <path d="M12 7.2 16.3 14.8H7.7L12 7.2Z" />
      <path d="M12 2.8v4.4M3.6 16.4l4.1-1.6M20.4 16.4l-4.1-1.6" />
    </Icon>
  );
}

export function IconInstall(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 3.5v11" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M5 19.5h14" />
    </Icon>
  );
}

export function IconWifiOff(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3.5 4.5 20.5 20.5" />
      <path d="M5.2 10.4a11 11 0 0 1 3.6-2.1" />
      <path d="M2.8 7.3a15.5 15.5 0 0 1 4.4-2.7" />
      <path d="M10.5 5.2a15.4 15.4 0 0 1 10.7 2.1" />
      <path d="M8.8 13.8a6.6 6.6 0 0 1 6.4-.4" />
      <path d="M12 19.2h.01" strokeWidth={2.6} />
      <path d="M15.7 10.8a10.8 10.8 0 0 1 3.2 2.1" />
    </Icon>
  );
}

export function IconKey(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="8.2" cy="15.8" r="3.7" />
      <path d="m10.9 13.1 9.1-9.1" />
      <path d="m16.2 7.8 2.8 2.8" />
      <path d="m13.6 10.4 2.2 2.2" />
    </Icon>
  );
}

export function IconRetry(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M19.5 11.2A7.8 7.8 0 1 0 17.2 17" />
      <path d="M19.5 5v6.2h-6.2" />
    </Icon>
  );
}

export function IconArchive(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7.5h16v11.7H4z" />
      <path d="M3 4.8h18v2.7H3z" />
      <path d="M9.5 11.7h5" />
    </Icon>
  );
}

export function IconDownload(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 4v10" />
      <path d="m8 10 4 4 4-4" />
      <path d="M5 19.5h14" />
    </Icon>
  );
}

export function IconUpload(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 15V5" />
      <path d="m8 9 4-4 4 4" />
      <path d="M5 19.5h14" />
    </Icon>
  );
}
