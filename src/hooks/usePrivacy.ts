'use client';

import { useState, useEffect, useCallback } from 'react';

export function usePrivacy() {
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
      if (next) {
        document.body.classList.add('hide-values');
      } else {
        document.body.classList.remove('hide-values');
      }
      return next;
    });
  }, []);

  return { valuesHidden, togglePrivacy };
}
