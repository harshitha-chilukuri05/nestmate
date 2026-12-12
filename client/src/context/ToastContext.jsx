import { createContext, useCallback, useContext, useState } from 'react';
import { CircleAlert, CircleCheck, Users } from 'lucide-react';

const ToastContext = createContext(() => {});

const ICONS = { success: CircleCheck, error: CircleAlert, activity: Users };

// Small messages in the corner.
// success: your own action worked. error: something failed. activity: a flatmate did something.
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, tone = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-3), { id, message, tone }]); // keep at most 4 on screen
    const duration = tone === 'error' ? 8000 : tone === 'activity' ? 5000 : 3500; // errors stay longer so they aren't missed
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), duration);
  }, []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icon = ICONS[t.tone] ?? CircleCheck;
          return (
            <div key={t.id} className={`toast toast-${t.tone}`}>
              <Icon size={18} />
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
