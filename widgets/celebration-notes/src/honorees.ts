import type { CelebrationHonoree } from './use-submit-celebration-note';

/** One person a note can be sent to, with the photo the host page supplied (if any). */
export interface Honoree {
  id: CelebrationHonoree;
  name: string;
  photoUrl: string | undefined;
}

export interface HonoreePhotos {
  bobCarterPhotoUrl: string | undefined;
  randySchlichtingPhotoUrl: string | undefined;
}

/** Bob Carter first, then Randy Schlichting — the order the cards appear in. */
export function honoreesWithPhotos(photos: HonoreePhotos): Honoree[] {
  return [
    { id: 'bob-carter', name: 'Bob Carter', photoUrl: photos.bobCarterPhotoUrl },
    {
      id: 'randy-schlichting',
      name: 'Randy Schlichting',
      photoUrl: photos.randySchlichtingPhotoUrl,
    },
  ];
}

/** "Bob Carter" → "BC", shown in place of a photo the host page didn't supply. */
export function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
