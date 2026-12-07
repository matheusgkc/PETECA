'use client';

import { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';

interface PrivacyContextType {
  valuesHidden: boolean;
  isHidden: boolean;
  togglePrivacy: () => void;
}

const PrivacyContext = createContext<PrivacyContextType>({
  valuesHidden: false,
  isHidden: false,
  togglePrivacy: () => {},
});

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [valuesHidden, setValuesHidden] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('anota_privacy');
    if (saved === 'true') {
      setValuesHidden(true);
      document.body.classList.add('hide-values');
    }
  }, []);

  const togglePrivacy = useCallback(() => {
    setValuesHidden((prev) => {
      const next = !prev;
      localStorage.setItem('anota_privacy', String(next));
      if (next) document.body.classList.add('hide-values');
      else document.body.classList.remove('hide-values');
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ valuesHidden, isHidden: valuesHidden, togglePrivacy }),
    [valuesHidden, togglePrivacy]
  );

  return (
    <PrivacyContext.Provider value={value}>
      {children}
    </PrivacyContext.Provider>
  );
}

export const usePrivacy = () => useContext(PrivacyContext);
