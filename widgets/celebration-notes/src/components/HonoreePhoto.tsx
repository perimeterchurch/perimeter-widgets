import * as React from 'react';
import { cn } from '@perimeter/ui/utils/cn';
import { initialsOf, type Honoree } from '../honorees';

/** The person's photo, or their initials in a circle when no photo was supplied or it fails to load. */
export function HonoreePhoto({
  honoree,
  className,
}: {
  honoree: Honoree;
  className?: string;
}): React.JSX.Element {
  const [failed, setFailed] = React.useState(false);

  if (honoree.photoUrl === undefined || failed) {
    return (
      <div
        aria-hidden
        className={cn(
          'flex items-center justify-center rounded-full bg-muted font-sans font-bold text-muted-fg',
          className,
        )}
      >
        {initialsOf(honoree.name)}
      </div>
    );
  }

  return (
    <img
      src={honoree.photoUrl}
      alt=""
      onError={() => setFailed(true)}
      className={cn('rounded-full object-cover', className)}
    />
  );
}
