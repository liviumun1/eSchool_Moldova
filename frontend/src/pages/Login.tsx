import UniversalUserForm from "@/components/auth/UniversalUserForm";
import { useAuth } from "@/hooks/AuthProvider";
import { Link, Navigate } from "react-router";

const Login = () => {
  const { user, loading } = useAuth();

  if (user && !loading) {
    return <Navigate to="/dashboard" />;
  }

  return (
    <div className="relative min-h-svh w-full flex items-center justify-center">

      {/* Background image */}
      <img
        src="https://images.unsplash.com/photo-1610962381137-50ef93055125"
        className="absolute inset-0 h-full w-full object-cover opacity-25"
      />

      {/* dark overlay for contrast */}
      <div className="absolute inset-0 bg-black/20" />

      {/* content */}
      <div className="relative z-10 w-full flex flex-col items-center justify-center px-6">

        {/* Logo section */}
        <Link
          to="/"
          className="flex flex-col items-center gap-3 mb-10 text-center"
        >
          <div className="bg-green-700 text-white flex size-20 items-center justify-center rounded-2xl shadow-lg">
            <img src="/school.svg" className="w-10 h-10" alt="School icon" />
          </div>

          <h1 className="text-4xl font-bold text-white drop-shadow">
            eSchool Moldova
          </h1>

          <p className="text-white/80 text-sm">
            Platformă educațională digitală
          </p>
        </Link>

        {/* Form */}
        <div className="w-full max-w-md bg-white/90 backdrop-blur-xl p-8 rounded-2xl shadow-2xl">
          <UniversalUserForm type="login" />
        </div>

      </div>
    </div>
  );
};

export default Login;