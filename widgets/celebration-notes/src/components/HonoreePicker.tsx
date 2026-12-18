import * as React from 'react';
import type { Honoree } from '../honorees';
import { HonoreePhoto } from './HonoreePhoto';

export interface HonoreePickerProps {
  honorees: Honoree[];
  onChoose: (honoree: Honoree) => void;
}

/** One large button per person: photo, name, and a "Write a note" prompt. */
export function HonoreePicker({ honorees, onChoose }: HonoreePickerProps): React.JSX.Element {
  return (
    <div className="grid grid-cols-1 gap-4 @md:grid-cols-2">
      {honorees.map((honoree) => (
        <button
          key={honoree.id}
          type="button"
          onClick={() => onChoose(honoree)}
          aria-label={`Write a note to ${honoree.name}`}
          className="group grid cursor-pointer justify-items-center gap-4 rounded-lg border border-border bg-card p-6 text-center shadow-sm transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <HonoreePhoto honoree={honoree} className="size-32 text-4xl" />
          <span className="font-sans text-xl font-bold text-fg">{honoree.name}</span>
          <span className="font-sans text-sm font-bold text-primary group-hover:underline">
            Write a note
          </span>
        </button>
      ))}
    </div>
  );
}
