import { useEffect, useState } from 'react';
import { getJobByName, type JobOption } from '../constants/jobs';

interface JobIconProps {
  job: JobOption | string;
  sizeClass?: string;
  roundedClass?: string;
  lazy?: boolean;
  className?: string;
}

export function JobIcon({
  job,
  sizeClass = 'w-5 h-5',
  roundedClass = 'rounded-md',
  lazy = false,
  className = '',
}: JobIconProps) {
  const jobMeta = typeof job === 'string' ? getJobByName(job) : job;
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [jobMeta.iconUrl]);

  if (jobMeta.iconUrl && !hasError) {
    return (
      <img
        src={jobMeta.iconUrl}
        alt={`Icon ${jobMeta.name}`}
        referrerPolicy="no-referrer"
        loading={lazy ? 'lazy' : undefined}
        decoding="async"
        onError={() => setHasError(true)}
        className={`${sizeClass} ${roundedClass} object-contain shrink-0 select-none ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={{ backgroundColor: jobMeta.color, color: jobMeta.textColor }}
      className={`${sizeClass} ${roundedClass} shrink-0 inline-flex items-center justify-center text-[10px] font-bold border border-black/10 select-none ${className}`}
    >
      {jobMeta.name.trim().slice(0, 2).toUpperCase() || 'JB'}
    </span>
  );
}
