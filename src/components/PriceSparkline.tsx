import type { PricePoint } from '../types';

interface PriceSparklineProps {
  points: PricePoint[];
  targetPrice: number;
}

export function PriceSparkline({ points, targetPrice }: PriceSparklineProps) {
  if (!points || points.length === 0) return null;

  const width = 180;
  const height = 48;
  const padX = 6;
  const padY = 6;

  const values = points.map((p) => p.price);
  const allVals = [...values, targetPrice];
  const minVal = Math.min(...allVals);
  const maxVal = Math.max(...allVals);
  const range = Math.max(1, maxVal - minVal);

  const getY = (val: number) =>
    height - padY - ((val - minVal) / range) * (height - padY * 2);

  const getX = (idx: number) => {
    if (points.length === 1) return width / 2;
    return padX + (idx / (points.length - 1)) * (width - padX * 2);
  };

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.price).toFixed(1)}`)
    .join(' ');

  const targetY = getY(targetPrice);
  const lastPoint = points[points.length - 1];
  const hitTarget = lastPoint.price <= targetPrice;

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      role="img"
      aria-label={`Price history trend across ${points.length} check${points.length === 1 ? '' : 's'}`}
    >
      <line
        x1={padX}
        y1={targetY}
        x2={width - padX}
        y2={targetY}
        stroke="#0f766e"
        strokeWidth="1"
        strokeDasharray="3 3"
        opacity="0.55"
      />
      {points.length > 1 && (
        <path
          d={linePath}
          fill="none"
          stroke={hitTarget ? '#0f766e' : '#475569'}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {points.map((pt, idx) => (
        <circle
          key={`${pt.recordedAt}-${idx}`}
          cx={getX(idx)}
          cy={getY(pt.price)}
          r={idx === points.length - 1 ? 3 : 2}
          fill={idx === points.length - 1 ? (hitTarget ? '#0f766e' : '#0f172a') : '#94a3b8'}
        />
      ))}
    </svg>
  );
}
