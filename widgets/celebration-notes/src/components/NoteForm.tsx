import * as React from 'react';
import { Label } from '@perimeter/ui/label';
import { Textarea } from '@perimeter/ui/textarea';
import { Button } from '@perimeter/ui/button';
import { Spinner } from '@perimeter/ui/spinner';
import { useSubmitCelebrationNote } from '../use-submit-celebration-note';
import type { Honoree } from '../honorees';
import type { NoteDraft } from '../note-in-progress';
import { HonoreePhoto } from './HonoreePhoto';

/** Matches Feedback_Entries.Description, which the endpoint also enforces. */
const NOTE_MAX_LENGTH = 2000;

export interface NoteFormProps {
  honoree: Honoree;
  /** The text and anonymous choice so far; held by the App so it outlives this form. */
  draft: NoteDraft;
  onDraftChange: (draft: NoteDraft) => void;
  /** The note is on its way: stop keeping a copy to come back to. */
  onSending: () => void;
  /** Sending failed while this form was still up: keep the copy again. */
  onSendFailed: () => void;
  /** Back to the picker — from "Back" before sending, or "Send another note" after. */
  onDone: () => void;
}

/**
 * The note form for one person, and its thank-you state. The sender comes from
 * the sign-in token, so there are no name fields. "Anonymous" hides the sender
 * from the note staff read, not from MP's audit history — the label says so
 * rather than promising more.
 */
export function NoteForm({
  honoree,
  draft,
  onDraftChange,
  onSending,
  onSendFailed,
  onDone,
}: NoteFormProps): React.JSX.Element {
  const { message, anonymous } = draft;
  const setMessage = (next: string): void => onDraftChange({ message: next, anonymous });
  const toggleAnonymous = (): void => onDraftChange({ message, anonymous: !anonymous });
  const submit = useSubmitCelebrationNote();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    onSending();
    submit.mutate(
      { honoree: honoree.id, message: message.trim(), anonymous },
      { onError: onSendFailed },
    );
  }

  if (submit.isSuccess) {
    return (
      <div className="grid gap-4" role="status">
        <p className="font-sans text-xl font-bold text-fg">Thank you!</p>
        <p className="font-sans text-base text-muted-fg">
          Your note to {honoree.name} has been sent.
        </p>
        <div>
          <Button type="button" variant="secondary" size="lg" onClick={onDone}>
            Send another note
          </Button>
        </div>
      </div>
    );
  }

  const messageId = `celebration-notes-message-${honoree.id}`;
  const anonymousId = `celebration-notes-anonymous-${honoree.id}`;

  return (
    <form onSubmit={handleSubmit} className="grid gap-5">
      <div className="flex items-center gap-4">
        <HonoreePhoto honoree={honoree} className="size-16 shrink-0 text-xl" />
        <p className="font-sans text-xl font-bold text-fg">To {honoree.name}</p>
      </div>

      <div className="grid gap-2">
        <Label htmlFor={messageId}>Your note</Label>
        <Textarea
          id={messageId}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
          maxLength={NOTE_MAX_LENGTH}
          rows={6}
          className="min-h-40"
        />
        <p className="font-sans text-xs text-muted-fg">
          {message.length} / {NOTE_MAX_LENGTH}
        </p>
      </div>

      <label
        htmlFor={anonymousId}
        className="inline-flex cursor-pointer items-start gap-2 font-sans text-base text-fg select-none"
      >
        <input
          id={anonymousId}
          type="checkbox"
          checked={anonymous}
          onChange={toggleAnonymous}
          className="mt-1 size-4 shrink-0 cursor-pointer accent-primary"
        />
        <span>
          Send anonymously
          <span className="block text-sm text-muted-fg">
            Your name won&apos;t be shown with your note.
          </span>
        </span>
      </label>

      {submit.isError && (
        <p className="font-sans text-sm text-destructive" role="alert">
          Something went wrong sending your note. Please try again.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={submit.isPending || message.trim() === ''}>
          {submit.isPending ? (
            <>
              <Spinner className="mr-2" />
              Sending…
            </>
          ) : (
            'Send note'
          )}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          onClick={onDone}
          disabled={submit.isPending}
        >
          Back
        </Button>
      </div>
    </form>
  );
}
