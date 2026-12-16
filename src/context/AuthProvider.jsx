import { useState } from "react";
import { AuthContext } from "./AuthContext";

function readStoredUser() {
  const token = localStorage.getItem("token");
  const userData = localStorage.getItem("user");

  if (!token || !userData) return null;

  try {
    return JSON.parse(userData);
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  // Restore the saved session during the first render, so protected routes
  // don't redirect to the login page before the user has been loaded.
  const [user, setUser] = useState(readStoredUser);

  const login = (token, userData) => {
    localStorage.setItem("token", token);
    localStorage.setItem("user", JSON.stringify(userData));
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
