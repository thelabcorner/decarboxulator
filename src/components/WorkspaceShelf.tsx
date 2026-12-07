import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { ArrowUpRight, Bookmark, BookmarkPlus, Clock3, FolderOpen, X } from 'lucide-react';
import { saveCalculation, useCalculationHistory } from '../lib/history';

type WorkspaceShelfProps = {
  onClose: () => void;
  onOpenLibrary: (id?: string) => void;
};

/** A live, non-modal summary of the same user-owned library as HistoryDrawer.
 * All editing, deletion, import and export remain in the canonical library.
 */
export function WorkspaceShelf({ onClose, onOpenLibrary }: WorkspaceShelfProps) {
  const records = useCalculationHistory();
  const [bookmarkFailure, setBookmarkFailure] = useState<string | null>(null);
  const recent = [...records].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8);
  const bookmarks = records.filter(record => !record.automatic).length;

  return (
    <aside className="workspace-shelf" aria-label="Saved workspace">
      <header className="workspace-shelf-header">
        <div className="workspace-shelf-heading">
          <FolderOpen size={15} strokeWidth={1.75} aria-hidden="true" />
          <strong>Saved workspace</strong>
        </div>
        <button type="button" className="workspace-shelf-close" onClick={onClose}
          aria-label="Hide saved workspace" title="Hide saved workspace">
          <X size={15} strokeWidth={1.75}/>
        </button>
      </header>
      <div className="workspace-shelf-summary">
        <div><strong>{records.length}</strong><span>Saved calculations</span></div>
        <div><strong>{bookmarks}</strong><span>Bookmarks</span></div>
      </div>
      <div className="workspace-shelf-section">
        <span><Clock3 size={13} aria-hidden="true"/> Recent work</span>
        <button type="button" onClick={() => onOpenLibrary()}>Browse all <ArrowUpRight size={12}/></button>
      </div>
      <div className="workspace-shelf-list">
        {recent.length ? recent.map(record => (
          <div className="workspace-shelf-item" key={record.id}>
            <Link to={record.url} className="workspace-shelf-item-link"
              title={'Reopen ' + record.name}>
              <span className="workspace-shelf-item-icon"><Bookmark size={14} strokeWidth={1.7}/></span>
              <span className="workspace-shelf-item-copy">
                <strong>{record.name}</strong>
                <small>{record.tool} · {record.automatic ? 'Auto saved' : 'Bookmarked'}</small>
                <span>{record.result}</span>
              </span>
            </Link>
            {record.automatic && <button type="button" className="workspace-shelf-detail workspace-shelf-bookmark"
              title={'Bookmark ' + record.name} aria-label={'Bookmark ' + record.name}
              onClick={() => void saveCalculation(record.tool, record.result, record.url)
                .then(ok => setBookmarkFailure(ok ? null : record.id))}>
              <BookmarkPlus size={14} aria-hidden="true"/>
            </button>}
            <button type="button" className="workspace-shelf-detail" title={'Inspect ' + record.name}
              aria-label={'Inspect ' + record.name} onClick={() => onOpenLibrary(record.id)}>
              <ArrowUpRight size={14}/>
            </button>
            {bookmarkFailure === record.id && <span className="sr-only" role="alert">Unable to bookmark this calculation.</span>}
          </div>
        )) : (
          <div className="workspace-shelf-empty">
            <Bookmark size={20} strokeWidth={1.4}/>
            <strong>Nothing saved yet</strong>
            <p>Save a calculation to reopen its exact inputs here.</p>
          </div>
        )}
      </div>
      <div className="workspace-shelf-footer">
        <span>Stored on this device</span>
        <button type="button" onClick={() => onOpenLibrary()}>Manage library <ArrowUpRight size={12}/></button>
      </div>
    </aside>
  );
}
