import { createContext, useContext, useState, useCallback } from 'react';

const RIDER_KEY = 'swiftride_rider_session';
const RIDER_TOKEN_KEY = 'swiftride_rider_access_token';
const RIDER_TOKEN_EXPIRY_KEY = 'swiftride_rider_token_expires_at';
const CAPTAIN_KEY = 'swiftride_captain_session';
const CAPTAIN_META_KEY = 'swiftride_captain_meta';
const ADMIN_KEY_STORAGE = 'swiftride_admin_key';

function readJson(storage, key, fallback = null) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [rider, setRiderState] = useState(() => readJson(localStorage, RIDER_KEY));
  const [riderAccessToken, setRiderAccessToken] = useState(
    () => sessionStorage.getItem(RIDER_TOKEN_KEY) || ''
  );
  const [riderTokenExpiresAt, setRiderTokenExpiresAt] = useState(
    () => sessionStorage.getItem(RIDER_TOKEN_EXPIRY_KEY) || ''
  );
  const [captain, setCaptainState] = useState(() => readJson(localStorage, CAPTAIN_KEY));
  const [captainMeta, setCaptainMetaState] = useState(() =>
    readJson(localStorage, CAPTAIN_META_KEY, { online: false, latitude: null, longitude: null })
  );
  const [adminKey, setAdminKeyState] = useState(
    () => sessionStorage.getItem(ADMIN_KEY_STORAGE) || ''
  );

  const setRider = useCallback((account) => {
    if (account) {
      const { accessToken, expiresAt, ...safeAccount } = account;
      setRiderState(safeAccount);
      localStorage.setItem(RIDER_KEY, JSON.stringify(safeAccount));
      const token = accessToken || '';
      setRiderAccessToken(token);
      setRiderTokenExpiresAt(expiresAt || '');
      if (token) sessionStorage.setItem(RIDER_TOKEN_KEY, token);
      else sessionStorage.removeItem(RIDER_TOKEN_KEY);
      if (expiresAt) sessionStorage.setItem(RIDER_TOKEN_EXPIRY_KEY, expiresAt);
      else sessionStorage.removeItem(RIDER_TOKEN_EXPIRY_KEY);
    } else {
      setRiderState(null);
      localStorage.removeItem(RIDER_KEY);
      setRiderAccessToken('');
      setRiderTokenExpiresAt('');
      sessionStorage.removeItem(RIDER_TOKEN_KEY);
      sessionStorage.removeItem(RIDER_TOKEN_EXPIRY_KEY);
    }
  }, []);

  const setCaptain = useCallback((account) => {
    setCaptainState(account);
    if (account) {
      localStorage.setItem(CAPTAIN_KEY, JSON.stringify(account));
    } else {
      localStorage.removeItem(CAPTAIN_KEY);
      localStorage.removeItem(CAPTAIN_META_KEY);
      setCaptainMetaState({ online: false, latitude: null, longitude: null });
    }
  }, []);

  const updateCaptainMeta = useCallback((patch) => {
    setCaptainMetaState((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(CAPTAIN_META_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const setAdminKey = useCallback((key) => {
    const cleaned = (key || '').trim();
    setAdminKeyState(cleaned);
    if (cleaned) {
      sessionStorage.setItem(ADMIN_KEY_STORAGE, cleaned);
    } else {
      sessionStorage.removeItem(ADMIN_KEY_STORAGE);
    }
  }, []);

  return (
    <SessionContext.Provider
      value={{
        rider,
        setRider,
        riderAccessToken,
        riderTokenExpiresAt,
        captain,
        setCaptain,
        captainMeta,
        updateCaptainMeta,
        adminKey,
        setAdminKey,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used inside SessionProvider');
  }
  return ctx;
}
