import React from 'react';
import {
  Activity,
  Compass,
  Droplets,
  Flame,
  Gauge,
  Globe,
  MoveRight,
  Orbit,
  Radio,
  RotateCw,
  Ruler,
  Scale,
  TrendingUp,
  Zap,
} from 'lucide-react';

export const SimIcon: React.FC<{ name: string; className?: string }> = ({
  name,
  className = 'w-5 h-5',
}) => {
  switch (name) {
    case 'ruler':
      return <Ruler className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'gauge':
      return <Gauge className={className} />;
    case 'trending':
      return <TrendingUp className={className} />;
    case 'rotate':
      return <RotateCw className={className} />;
    case 'scale':
      return <Scale className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'orbit':
      return <Orbit className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'droplets':
      return <Droplets className={className} />;
    case 'activity':
      return <Activity className={className} />;
    case 'radio':
      return <Radio className={className} />;
    case 'flame':
      return <Flame className={className} />;
    default:
      return <MoveRight className={className} />;
  }
};
