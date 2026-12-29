import { CharacterStats } from '../game/types';

interface RadarChartProps {
  stats: CharacterStats;
  color: string;
  compareStats?: CharacterStats;
  compareColor?: string;
  size?: number;
  compact?: boolean;
}

const AXES: { key: keyof CharacterStats; label: string }[] = [
  { key: 'power', label: 'PWR' },
  { key: 'jump', label: 'JMP' },
  { key: 'speed', label: 'SPD' },
  { key: 'stamina', label: 'STA' },
  { key: 'control', label: 'CTL' },
  { key: 'backhand', label: 'BKH' },
];

export function RadarChart({
  stats,
  color,
  compareStats,
  compareColor = '#94a3b8',
  size = 196,
  compact = false,
}: RadarChartProps) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.34;

  const pointAt = (index: number, value: number) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / AXES.length;
    const r = (value / 100) * radius;
    return {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  };

  const polygonPoints = (s: CharacterStats) =>
    AXES.map((axis, i) => {
      const p = pointAt(i, s[axis.key]);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  const rings = [33, 66, 100];

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="mx-auto block overflow-visible"
      aria-label="Grafik statistik karakter"
    >
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={AXES.map((_, i) => {
            const p = pointAt(i, ring);
            return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          }).join(' ')}
          fill="none"
          stroke="rgba(244,247,246,0.12)"
          strokeWidth={1}
        />
      ))}

      {AXES.map((axis, i) => {
        const end = pointAt(i, 100);
        const labelPos = pointAt(i, compact ? 128 : 126);
        return (
          <g key={axis.key}>
            <line
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              stroke="rgba(244,247,246,0.1)"
              strokeWidth={1}
            />
            <text
              x={labelPos.x}
              y={compact ? labelPos.y : labelPos.y - 3}
              textAnchor="middle"
              dominantBaseline="middle"
              fill="rgba(244,247,246,0.75)"
              fontSize={compact ? '8.5' : '10'}
              fontWeight="600"
              className="font-mono-nums"
            >
              {axis.label}
            </text>
            {!compact && (
              <text
                x={labelPos.x}
                y={labelPos.y + 9}
                textAnchor="middle"
                dominantBaseline="middle"
                fill="#ffffff"
                fontSize="11"
                fontWeight="700"
                className="font-mono-nums"
              >
                {stats[axis.key]}
              </text>
            )}
          </g>
        );
      })}

      {compareStats && (
        <polygon
          points={polygonPoints(compareStats)}
          fill={compareColor}
          fillOpacity={0.12}
          stroke={compareColor}
          strokeOpacity={0.6}
          strokeWidth={1.5}
          strokeDasharray="3 3"
        />
      )}

      <polygon
        points={polygonPoints(stats)}
        fill={color}
        fillOpacity={0.28}
        stroke={color}
        strokeWidth={2.2}
      />

      {AXES.map((axis, i) => {
        const p = pointAt(i, stats[axis.key]);
        return (
          <circle
            key={`dot-${axis.key}`}
            cx={p.x}
            cy={p.y}
            r={3.2}
            fill={color}
            stroke="#081018"
            strokeWidth={1.2}
          />
        );
      })}
    </svg>
  );
}
