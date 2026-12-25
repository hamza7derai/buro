import { createContext, useContext, useState, useEffect } from 'react';
import { auth, db } from '../firebase';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';

const AuthContext = createContext();

export function useAuth() { return useContext(AuthContext); }

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        setLoading(true);
        setUser(firebaseUser);
        // A login without a /users document has no rights until an admin adds one.
        const noRole = { email: firebaseUser.email, role: null, displayName: '' };
        try {
          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          setUserData(userDoc.exists() ? userDoc.data() : noRole);
        } catch (err) {
          console.error(err);
          setUserData({ ...noRole, loadError: true });
        }
      } else {
        setUser(null);
        setUserData(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const login = async (email, password) => {
    const result = await signInWithEmailAndPassword(auth, email, password);
    return result;
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
    setUserData(null);
  };

  // admin: owner + Hamza · manager: senior coworker · cashier: rush helpers
  const isAdmin = userData?.role === 'admin';
  const isManager = isAdmin || userData?.role === 'manager';
  const isStaff = isManager || userData?.role === 'cashier';

  const value = { user, userData, loading, login, logout, isAdmin, isManager, isStaff };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
