import { createContext, useState, useEffect, useContext } from "react";
import type { academicYear, user } from "@/type";
import { schoolConfig } from "@/config/school";
import { getProfile } from "@/services/users";
import { getCurrentAcademicYear } from "@/services/academicYears";

const AuthContext = createContext<{
  user: user | null;
  setUser: React.Dispatch<React.SetStateAction<user | null>>;
  loading: boolean;
  year: academicYear | null;
}>({
  user: null,
  setUser: () => {},
  loading: true,
  year: null,
});

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<user | null>(null);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState<academicYear | null>(null);

  useEffect(() => {
    document.title = schoolConfig.name;

    const checkAuth = async () => {
      try {
        setLoading(true);
        const profile = await getProfile();
        setUser(profile.user);
      } catch (error) {
        setLoading(false);
        setUser(null);
      }
    };
    
    const fetchYear = async () => {
      try {
        setYear(await getCurrentAcademicYear());
        setLoading(false);
      } catch (error) {
        setLoading(false);
        setYear(null);
      }
    };

    checkAuth();
    fetchYear();
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser, loading, year }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
