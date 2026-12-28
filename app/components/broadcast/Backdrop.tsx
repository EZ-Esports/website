import styles from './broadcast.module.css';

const HEIGHT = 1080;
const RUN = HEIGHT * 0.5475;

/** One full-height slash: `x` is its left edge at the top, `w` its width. */
const slash = (x: number, w: number) =>
  `${x},0 ${x + w},0 ${x + w - RUN},${HEIGHT} ${x - RUN},${HEIGHT}`;

/** The hero's light: the EZ slashes at full-bleed scale, in deep red and pink over graphite. */
export default function Backdrop() {
  return (
    <div className={styles.backdrop} aria-hidden="true">
      <svg viewBox={`0 0 1440 ${HEIGHT}`} preserveAspectRatio="xMidYMin slice">
        <defs>
          <linearGradient id="hub-base" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2b0b12" />
            <stop offset="0.55" stopColor="#5e1120" />
            <stop offset="1" stopColor="#1a0a0e" />
          </linearGradient>
          <linearGradient id="hub-red" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ff5a66" />
            <stop offset="0.45" stopColor="#d92b3d" />
            <stop offset="1" stopColor="#5a0f1c" />
          </linearGradient>
          <linearGradient id="hub-pink" x1="1" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fbe3e3" />
            <stop offset="0.5" stopColor="#f4cccc" />
            <stop offset="1" stopColor="#b0596a" />
          </linearGradient>
          <linearGradient id="hub-shade" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#12060a" stopOpacity="0.85" />
            <stop offset="1" stopColor="#12060a" stopOpacity="0" />
          </linearGradient>
          <pattern id="hub-hatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(28.7)">
            <rect width="3" height="14" fill="#2b0610" fillOpacity="0.45" />
          </pattern>
          <filter id="hub-blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="70" />
          </filter>
        </defs>
        <rect width="1440" height={HEIGHT} fill="url(#hub-base)" />
        <ellipse cx="980" cy="120" rx="420" ry="260" fill="#ff4655" fillOpacity="0.55" filter="url(#hub-blur)" />
        <ellipse cx="180" cy="760" rx="360" ry="240" fill="#a3203a" fillOpacity="0.6" filter="url(#hub-blur)" />
        <polygon points={slash(560, 150)} fill="#7d1728" fillOpacity="0.75" />
        <polygon points={slash(880, 160)} fill="url(#hub-pink)" fillOpacity="0.22" />
        <polygon points={slash(1060, 18)} fill="#ff4655" fillOpacity="0.7" />
        <polygon points={slash(1110, 330)} fill="url(#hub-red)" fillOpacity="0.42" />
        <polygon points={slash(1110, 330)} fill="url(#hub-hatch)" fillOpacity="0.42" />
        <polygon points={slash(1520, 320)} fill="#8c1a2c" />
        <polygon points={slash(1960, 150)} fill="url(#hub-pink)" fillOpacity="0.35" />
        <rect width="700" height={HEIGHT} fill="url(#hub-shade)" />
      </svg>
    </div>
  );
}
