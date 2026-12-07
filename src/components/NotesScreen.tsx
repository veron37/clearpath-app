import { useState } from 'react';
import type { NoteItem, OnboardingData } from '../types/onboarding';
import { addDaysToKey, getTodayKey, parseDateKey, toDateKey } from '../utils/mission';
import { UrgeHelpModal } from './UrgeHelpModal';

type DateFilterKind = 'all' | 'today' | '7d' | 'month' | 'exact';
type SortOrder = 'newest' | 'oldest';

interface NotesScreenProps {
  data: OnboardingData;
  onSaveProfile: (patch: Partial<OnboardingData>) => Promise<void>;
  onBack?: () => void;
}

const DRAFT_KEY = 'clearpath_note_draft_v1';

interface NoteDraft {
  composerOpen: boolean;
  editingId: string | null;
  title: string;
  body: string;
}

function loadDraft(): NoteDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as NoteDraft) : null;
  } catch {
    return null;
  }
}

function saveDraft(draft: NoteDraft | null) {
  try {
    if (!draft) {
      window.localStorage.removeItem(DRAFT_KEY);
    } else {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    }
  } catch {
    // Ignore storage errors
  }
}

function formatNoteDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function NotesScreen({ data, onSaveProfile, onBack }: NotesScreenProps) {
  const notes = data.notes ?? [];
  const initialDraft = loadDraft();

  const [composerOpen, setComposerOpen] = useState(
    initialDraft ? initialDraft.composerOpen : notes.length === 0
  );
  const [editingId, setEditingId] = useState<string | null>(
    initialDraft?.editingId ?? null
  );
  const [title, setTitle] = useState(initialDraft?.title ?? '');
  const [body, setBody] = useState(initialDraft?.body ?? '');
  const [dateFilter, setDateFilter] = useState<DateFilterKind>('all');
  const [pickedDate, setPickedDate] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [urgeOpen, setUrgeOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  const persistDraftState = (next: Partial<NoteDraft>) => {
    const current: NoteDraft = {
      composerOpen,
      editingId,
      title,
      body,
      ...next,
    };
    if (!current.composerOpen && !current.title && !current.body) {
      saveDraft(null);
    } else {
      saveDraft(current);
    }
  };

  const resetComposer = () => {
    setEditingId(null);
    setTitle('');
    setBody('');
    setComposerOpen(false);
    saveDraft(null);
  };

  const openNewComposer = () => {
    setEditingId(null);
    setTitle('');
    setBody('');
    setComposerOpen(true);
    setStatusMsg(null);
    saveDraft({
      composerOpen: true,
      editingId: null,
      title: '',
      body: '',
    });
  };

  const openEditComposer = (note: NoteItem) => {
    setEditingId(note.id);
    setTitle(note.title);
    setBody(note.body);
    setComposerOpen(true);
    setStatusMsg(null);
    saveDraft({
      composerOpen: true,
      editingId: note.id,
      title: note.title,
      body: note.body,
    });
  };

  const handleSaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingNote) return;
    const cleanBody = body.trim();
    const cleanTitle = title.trim();
    if (!cleanBody && !cleanTitle) return;

    const now = new Date().toISOString();
    let nextNotes: NoteItem[];
    const wasEditing = Boolean(editingId);

    if (editingId) {
      nextNotes = notes.map((n) =>
        n.id === editingId
          ? {
              ...n,
              title: cleanTitle || 'Private note',
              body: cleanBody,
              updatedAt: now,
            }
          : n
      );
    } else {
      const created: NoteItem = {
        id: `note-${Date.now()}`,
        title: cleanTitle || 'Private note',
        body: cleanBody,
        tag: 'Reflection',
        createdAt: now,
        updatedAt: now,
      };
      nextNotes = [created, ...notes];
    }

    setSavingNote(true);
    try {
      await onSaveProfile({ notes: nextNotes });
      setStatusMsg(wasEditing ? 'Note updated.' : 'Note saved.');
      resetComposer();
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    const nextNotes = notes.filter((n) => n.id !== id);
    await onSaveProfile({ notes: nextNotes });
    if (editingId === id) {
      resetComposer();
    }
    setStatusMsg('Note deleted.');
  };

  const todayKey = getTodayKey();
  const sevenDaysAgoKey = addDaysToKey(todayKey, -6);
  const currentMonthPrefix = todayKey.slice(0, 7);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleNotes = notes
    .filter((n) => {
      if (dateFilter !== 'all') {
        const rawIso = n.updatedAt || n.createdAt;
        const parsed = new Date(rawIso);
        if (Number.isNaN(parsed.getTime())) return false;
        const noteDateKey = toDateKey(parsed);

        if (dateFilter === 'today' && noteDateKey !== todayKey) return false;
        if (dateFilter === '7d' && noteDateKey < sevenDaysAgoKey) return false;
        if (
          dateFilter === 'month' &&
          !noteDateKey.startsWith(currentMonthPrefix)
        ) {
          return false;
        }
        if (dateFilter === 'exact' && pickedDate && noteDateKey !== pickedDate) {
          return false;
        }
      }

      if (!normalizedQuery) return true;
      return (
        n.title.toLowerCase().includes(normalizedQuery) ||
        n.body.toLowerCase().includes(normalizedQuery)
      );
    })
    .sort((a, b) => {
      const aTime = new Date(a.updatedAt || a.createdAt).getTime() || 0;
      const bTime = new Date(b.updatedAt || b.createdAt).getTime() || 0;
      return sortOrder === 'newest' ? bTime - aTime : aTime - bTime;
    });

  return (
    <section className="screen tab-screen" aria-label="Private Recovery Notes">
      <header className="dash-header">
        <div className="dash-brand" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {onBack && (
            <button
              type="button"
              className="icon-pill-btn"
              onClick={onBack}
            >
              &lsaquo; Home
            </button>
          )}
          <span className="dash-badge">
            {notes.length} {notes.length === 1 ? 'note' : 'notes'}
          </span>
        </div>

        <div className="dash-header-actions">
          <button
            type="button"
            className="urge-header-pill"
            onClick={() => setUrgeOpen(true)}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="3.5" />
              <path d="M5.6 5.6l3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" />
            </svg>
            <span>Feeling an urge?</span>
          </button>
        </div>
      </header>

      <div className="tab-intro">
        <div className="card-head-row" style={{ marginBottom: '6px' }}>
          <h2 className="q-title" style={{ marginBottom: 0 }}>
            Private Notes
          </h2>
          <button
            type="button"
            className="icon-pill-btn"
            onClick={() => (composerOpen ? resetComposer() : openNewComposer())}
          >
            {composerOpen ? 'Close' : '+ New Note'}
          </button>
        </div>
        <p className="q-sub" style={{ marginBottom: 0 }}>
          Write down thoughts, triggers, or reminders to your future self.
        </p>
      </div>

      {statusMsg && (
        <div className="auth-info" role="status" style={{ marginBottom: '10px' }}>
          {statusMsg}
        </div>
      )}

      {composerOpen && (
        <form className="note-editor-card" onSubmit={handleSaveNote}>
          <div className="note-editor-head">
            <span className="section-mini-title" style={{ marginBottom: 0 }}>
              {editingId ? 'Edit Note' : 'New Private Note'}
            </span>
          </div>

          <div className="auth-field">
            <label htmlFor="note-title">Title (optional)</label>
            <input
              id="note-title"
              type="text"
              className="note-input"
              placeholder="e.g., How I handled tonight's urge"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                persistDraftState({ title: e.target.value });
              }}
            />
          </div>

          <div className="auth-field">
            <label htmlFor="note-body">Your note</label>
            <textarea
              id="note-body"
              className="note-textarea"
              rows={4}
              placeholder="Write what happened, what helped, or what you're grateful for today..."
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                persistDraftState({ body: e.target.value });
              }}
              required={!title.trim()}
            />
          </div>

          <div className="note-editor-actions">
            <button
              type="button"
              className="icon-pill-btn"
              onClick={resetComposer}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cta"
              style={{ flex: 1 }}
              disabled={savingNote}
            >
              {savingNote
                ? 'Saving...'
                : editingId
                  ? 'Save Changes'
                  : 'Save Note'}
            </button>
          </div>
        </form>
      )}

      {notes.length > 0 && (
        <div className="notes-toolbar">
          <div className="notes-date-bar">
            <div className="notes-date-pills">
              {(
                [
                  { id: 'all', label: 'All dates' },
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: 'Last 7d' },
                  { id: 'month', label: 'This month' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`note-date-pill${dateFilter === preset.id ? ' active' : ''}`}
                  onClick={() => {
                    setDateFilter(preset.id);
                    if (preset.id !== 'all') setPickedDate('');
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="notes-date-actions">
              <div className="notes-date-picker-wrap">
                <span
                  className={`note-date-pill notes-date-trigger${dateFilter === 'exact' && pickedDate ? ' active' : ''}`}
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                  </svg>
                  <span>
                    {dateFilter === 'exact' && pickedDate
                      ? parseDateKey(pickedDate).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })
                      : 'Pick date'}
                  </span>
                  <input
                    type="date"
                    className="notes-date-native-overlay"
                    value={pickedDate}
                    max={todayKey}
                    aria-label="Filter notes by specific date"
                    onChange={(e) => {
                      const val = e.target.value;
                      setPickedDate(val);
                      setDateFilter(val ? 'exact' : 'all');
                    }}
                  />
                </span>
                {dateFilter === 'exact' && pickedDate && (
                  <button
                    type="button"
                    className="notes-date-clear"
                    aria-label="Clear selected date"
                    onClick={() => {
                      setPickedDate('');
                      setDateFilter('all');
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>

              <button
                type="button"
                className="notes-sort-btn"
                onClick={() =>
                  setSortOrder((prev) =>
                    prev === 'newest' ? 'oldest' : 'newest'
                  )
                }
                aria-label="Toggle date sort order"
              >
                {sortOrder === 'newest' ? 'Newest ↓' : 'Oldest ↑'}
              </button>
            </div>
          </div>

          {notes.length >= 3 && (
            <input
              type="search"
              className="notes-search-input"
              placeholder="Search your notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search notes"
            />
          )}
        </div>
      )}

      {visibleNotes.length > 0 ? (
        <div className="notes-grid">
          {visibleNotes.map((note) => (
            <article key={note.id} className="note-card">
              <div className="note-card-top">
                <h3 className="note-card-title">{note.title}</h3>
                <span className="note-card-date">
                  {formatNoteDate(note.updatedAt || note.createdAt)}
                </span>
              </div>

              {note.body && <p className="note-card-body">{note.body}</p>}

              <div className="note-card-footer">
                <button
                  type="button"
                  className="note-action-link"
                  onClick={() => openEditComposer(note)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="note-action-link danger"
                  onClick={() => handleDeleteNote(note.id)}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : notes.length > 0 ? (
        <div className="profile-card">
          <p className="card-head-meta" style={{ margin: 0 }}>
            No notes match that date filter.
          </p>
        </div>
      ) : !composerOpen ? (
        <div className="profile-card" style={{ gap: '10px' }}>
          <div className="section-mini-title" style={{ marginBottom: 0 }}>
            No notes yet
          </div>
          <p className="card-head-meta" style={{ margin: 0, lineHeight: 1.5 }}>
            Capture thoughts, triggers, workout progress, or wins so you can stay
            clear-headed.
          </p>
          <button
            type="button"
            className="cta"
            onClick={openNewComposer}
          >
            Write Your First Note
          </button>
        </div>
      ) : null}

      {urgeOpen && (
        <UrgeHelpModal data={data} onClose={() => setUrgeOpen(false)} />
      )}
    </section>
  );
}
