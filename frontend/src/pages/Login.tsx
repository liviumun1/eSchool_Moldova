import UniversalUserForm from "@/components/auth/UniversalUserForm";
import { useAuth } from "@/hooks/AuthProvider";
import { Link, Navigate } from "react-router";

const Login = () => {
  const { user, loading } = useAuth();

  if (user && !loading) {
    return <Navigate to="/dashboard" />;
  }

  return (
    <div className="relative flex min-h-svh w-full items-center justify-center overflow-hidden bg-background text-foreground">
      <img
        src="https://images.unsplash.com/photo-1610962381137-50ef93055125"
        className="absolute inset-0 h-full w-full object-cover opacity-10 dark:opacity-5"
        alt=""
      />

      <div className="absolute inset-0 bg-background/85" />
      <div className="absolute inset-x-0 top-0 h-48 bg-primary/10 blur-3xl" />

      <div className="relative z-10 flex w-full flex-col items-center justify-center px-6 py-10">
        <Link
          to="/"
          className="mb-10 flex flex-col items-center gap-3 text-center"
        >
          <div className="flex size-20 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/20">
            <img src="/school.svg" className="h-10 w-10" alt="School icon" />
          </div>

          <h1 className="text-4xl font-bold text-foreground">
            eSchool Moldova
          </h1>

          <p className="text-sm text-muted-foreground">
            Platforma educationala digitala
          </p>
        </Link>

        <div className="w-full max-w-md rounded-lg border bg-card p-8 text-card-foreground shadow-xl">
          <UniversalUserForm type="login" />
        </div>
      </div>
    </div>
  );
};

export default Login;
