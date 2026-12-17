import { describe, it, expect } from 'vitest';
import { EMPTY_DRAFT, noteForReader, writerTag } from '../src/note-in-progress';

describe('writerTag', () => {
  it('gives the same person the same tag, and different people different tags', () => {
    expect(writerTag('sub:alice')).toBe(writerTag('sub:alice'));
    expect(writerTag('sub:alice')).not.toBe(writerTag('sub:bob'));
  });

  it("doesn't contain what it was made from", () => {
    expect(writerTag('token:opaque-bearer-token-123')).not.toContain('opaque');
  });
});

describe('noteForReader', () => {
  const note = { draft: { message: 'Hi', anonymous: true }, writer: writerTag('sub:alice') };

  it('shows the note to its writer and to a signed-out visitor', () => {
    expect(noteForReader(note, writerTag('sub:alice'))).toBe(note);
    expect(noteForReader(note, null)).toBe(note);
  });

  it('empties the note for someone else, keeping the rest', () => {
    expect(noteForReader(note, writerTag('sub:bob'))).toEqual({ draft: EMPTY_DRAFT, writer: null });
  });
});
