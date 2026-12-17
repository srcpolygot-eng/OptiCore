/**
 * Minimal SVG icon set drawn with react-native-svg — no icon-font or
 * extra asset dependency needed.
 */
import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

export interface IconProps {
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}

function base(props: IconProps, children: React.ReactNode) {
  const { size = 24, color = '#9AA3BC', strokeWidth = 1.8, style } = props;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {children}
    </Svg>
  );
}

export const DashboardIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Rect x="3" y="3" width="8" height="8" rx="2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Rect x="13" y="3" width="8" height="5" rx="2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Rect x="13" y="10" width="8" height="11" rx="2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Rect x="3" y="13" width="8" height="8" rx="2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
    </>
  );

export const StorageIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Path
        d="M12 3c4.42 0 8 1.34 8 3s-3.58 3-8 3-8-1.34-8-3 3.58-3 8-3z"
        stroke={p.color ?? '#9AA3BC'}
        strokeWidth={p.strokeWidth ?? 1.8}
      />
      <Path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Path d="M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
    </>
  );

export const DuplicatesIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Rect x="8" y="8" width="13" height="13" rx="3" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Path d="M16 8V6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
    </>
  );

export const JunkIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Path d="M4 7h16" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" />
      <Path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Path d="M10 11v6M14 11v6" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" />
    </>
  );

export const AppsIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Rect x="3.5" y="3.5" width="7" height="7" rx="2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Rect x="13.5" y="3.5" width="7" height="7" rx="2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Rect x="3.5" y="13.5" width="7" height="7" rx="2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Rect x="13.5" y="13.5" width="7" height="7" rx="2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
    </>
  );

export const HealthIcon = (p: IconProps) =>
  base(
    p,
    <Path
      d="M3 12h3.5l2-5 3.5 10 2.5-7 1.5 2h5"
      stroke={p.color ?? '#9AA3BC'}
      strokeWidth={p.strokeWidth ?? 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );

export const SettingsIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Circle cx="12" cy="12" r="3.2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Path
        d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.1-1.55 1.7 1.7 0 0 0-1.88.34l-.05.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .33-1.87 1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.64 8.9a1.7 1.7 0 0 0-.33-1.88l-.06-.05a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.33H9a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.33l.05-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.33 1.87V9a1.7 1.7 0 0 0 1.55 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.55 1z"
        stroke={p.color ?? '#9AA3BC'}
        strokeWidth={p.strokeWidth ?? 1.8}
      />
    </>
  );

export const ImageIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Rect x="3" y="4" width="18" height="16" rx="3" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Circle cx="9" cy="10" r="1.8" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Path d="M4 17l4.5-4.5a2 2 0 0 1 2.8 0L16 17" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" />
      <Path d="M14 15l1.6-1.6a2 2 0 0 1 2.8 0L20 15" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" />
    </>
  );

export const VideoIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Rect x="3" y="5" width="13" height="14" rx="3" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Path d="M16 10.5l5-3v9l-5-3" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinejoin="round" />
    </>
  );

export const AudioIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Path d="M9 18V6l10-2v12" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinejoin="round" />
      <Circle cx="6.5" cy="18" r="2.5" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Circle cx="16.5" cy="16" r="2.5" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
    </>
  );

export const DocumentIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Path d="M6 3h8l4 4v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinejoin="round" />
      <Path d="M14 3v5h5" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinejoin="round" />
      <Path d="M8.5 13h7M8.5 17h7" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" />
    </>
  );

export const EyeIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Path
        d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"
        stroke={p.color ?? '#9AA3BC'}
        strokeWidth={p.strokeWidth ?? 1.8}
      />
      <Circle cx="12" cy="12" r="3" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
    </>
  );

export const SearchIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Circle cx="11" cy="11" r="6.5" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Path d="M16 16l4.5 4.5" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" />
    </>
  );

export const CloseIcon = (p: IconProps) =>
  base(
    p,
    <Path d="M6 6l12 12M18 6L6 18" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 2} strokeLinecap="round" />
  );

export const CheckIcon = (p: IconProps) =>
  base(
    p,
    <Path d="M5 12.5l4.5 4.5L19 7" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 2} strokeLinecap="round" strokeLinejoin="round" />
  );

export const ChevronIcon = (p: IconProps) =>
  base(
    p,
    <Path d="M9 5l7 7-7 7" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" strokeLinejoin="round" />
  );

export const RefreshIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Path d="M20 11a8 8 0 1 0-.7 4.5" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" />
      <Path d="M20 5v6h-6" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" strokeLinejoin="round" />
    </>
  );

export const OpenExternalIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Path d="M14 4h6v6" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M20 4l-9 9" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" />
      <Path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} strokeLinecap="round" />
    </>
  );

export const FolderIcon = (p: IconProps) =>
  base(
    p,
    <Path
      d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"
      stroke={p.color ?? '#9AA3BC'}
      strokeWidth={p.strokeWidth ?? 1.8}
      strokeLinejoin="round"
    />
  );

export const ShieldIcon = (p: IconProps) =>
  base(
    p,
    <Path
      d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z"
      stroke={p.color ?? '#9AA3BC'}
      strokeWidth={p.strokeWidth ?? 1.8}
      strokeLinejoin="round"
    />
  );

export const SparkIcon = (p: IconProps) =>
  base(
    p,
    <Path
      d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z"
      stroke={p.color ?? '#9AA3BC'}
      strokeWidth={p.strokeWidth ?? 1.8}
      strokeLinejoin="round"
    />
  );

export const BatteryIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Rect x="2.5" y="7" width="17" height="10" rx="2.5" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Path d="M22 10.5v3" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 2.4} strokeLinecap="round" />
      <Rect x="5" y="9.5" width="8" height="5" rx="1" fill={p.color ?? '#9AA3BC'} />
    </>
  );

export const ChipIcon = (p: IconProps) =>
  base(
    p,
    <>
      <Rect x="6.5" y="6.5" width="11" height="11" rx="2" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.8} />
      <Rect x="9.8" y="9.8" width="4.4" height="4.4" rx="1" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.6} />
      <Path d="M9 3v3.5M15 3v3.5M9 17.5V21M15 17.5V21M3 9h3.5M3 15h3.5M17.5 9H21M17.5 15H21" stroke={p.color ?? '#9AA3BC'} strokeWidth={p.strokeWidth ?? 1.6} strokeLinecap="round" />
    </>
  );

export const categoryIcon = (category: string, props: IconProps) => {
  switch (category) {
    case 'images':
      return <ImageIcon {...props} />;
    case 'videos':
      return <VideoIcon {...props} />;
    case 'audio':
      return <AudioIcon {...props} />;
    default:
      return <DocumentIcon {...props} />;
  }
};
