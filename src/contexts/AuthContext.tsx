import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import apiClient from '../utils/apiClient';
import { unsubscribeFromPush } from '../utils/browserNotifications';

interface AuthContextType {
  isAuthenticated: boolean;
  user: User | null;
  token: string | null;
  login: (username: string, password: string) => Promise<User>;
  logout: () => void;
  isLoading: boolean;
}

// interface User {
//   username: string;
//   roles: string[];
// }

export interface User {
  id: number;
  username: string;
  displayName?: string | null;
  email?: string | null;
  extensionNumber?: string | null;
  isActive?: boolean;
  roles: string[];
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // React Query's cache is app-wide and its keys aren't per-user, so a new session must never
  // see the previous user's cached data (e.g. Graphics' list after logging in as Motion).
  const queryClient = useQueryClient();

  useEffect(() => {
    const storedToken = localStorage.getItem('auth_token');
    const storedUser = localStorage.getItem('auth_user');

    if (storedToken && storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        setToken(storedToken);
        setUser(parsedUser);
        setIsAuthenticated(true);

        apiClient.defaults.headers.common['Authorization'] = `Bearer ${storedToken}`;
      } catch (error) {
        console.error('Failed to restore auth state:', error);
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_user');
      }
    }

    setIsLoading(false);
  }, []);

  const login = async (username: string, password: string) => {
    try {
      const response = await apiClient.post(
        'api/users/login',
        { username, password },
        { skipAuthRedirect: true }
      );

      const { token: receivedToken } = response.data;

      const payload = JSON.parse(atob(receivedToken.split('.')[1]));

      let userRoles: string[] = [];
      
      // Handle both roles array and single role
      if (payload.roles && Array.isArray(payload.roles)) {
        userRoles = payload.roles;
      } else if (payload.role) {
        userRoles = Array.isArray(payload.role) ? payload.role : [payload.role];
      } else if (payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role']) {
        const role = payload['http://schemas.microsoft.com/ws/2008/06/identity/claims/role'];
        userRoles = Array.isArray(role) ? role : [role];
      }

      const userId =
        payload.sub ||
        payload.nameid ||
        payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'] ||
        payload.userId ||
        payload.id;

      const userData: User = {
        id: parseInt(userId, 10),
        username: payload.unique_name || payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'] || username,
        displayName: payload.displayName || null,
        roles: userRoles,
      };

      queryClient.clear();
      localStorage.setItem('auth_token', receivedToken);
      localStorage.setItem('auth_user', JSON.stringify(userData));

      setToken(receivedToken);
      setUser(userData);
      setIsAuthenticated(true);

      apiClient.defaults.headers.common['Authorization'] = `Bearer ${receivedToken}`;

      return userData;
    } catch (error: any) {
      console.error('Login failed:', error);
      throw new Error(error.response?.data?.message || 'Invalid username or password');
    }
  };

  const logout = () => {
    // Fire-and-forget: pass the token explicitly because storage is cleared immediately below
    // and axios request interceptors run asynchronously.
    void unsubscribeFromPush(localStorage.getItem('auth_token'));

    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');

    setToken(null);
    setUser(null);
    setIsAuthenticated(false);

    delete apiClient.defaults.headers.common['Authorization'];
    queryClient.clear();
  };

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        user,
        token,
        login,
        logout,
        isLoading
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
