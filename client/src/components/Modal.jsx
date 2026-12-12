import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

// Uses the browser's built-in <dialog>, which handles Esc, focus and the backdrop for us
export default function Modal({ open, onClose, title, description, children, width = 460 }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="modal"
      style={{ width }}
      onClose={onClose}
      // Clicking the dark backdrop (outside the panel) closes the modal
      onClick={(e) => e.target === ref.current && onClose()}
    >
      {open && (
        <div className="modal-panel">
          <header className="modal-head">
            <div>
              <h2>{title}</h2>
              {description && <p className="text-muted">{description}</p>}
            </div>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmModal({ open, title, message, confirmLabel = 'Delete', onConfirm, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={title} width={400}>
      <p className="modal-message">{message}</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
