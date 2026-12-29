import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
  remember_me: z.boolean().optional(),
});

export default function LoginPage() {
  const { login } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPw, setShowPw] = useState(false);
  const [serverError, setServerError] = useState("");

  const {
    register,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "", remember_me: false },
  });

  const onSubmit = async (values) => {
    setServerError("");
    try {
      const user = await login({
        email: values.email.toLowerCase(),
        password: values.password,
        remember_me: Boolean(values.remember_me),
      });
      success(`Welcome back, ${user.first_name || "there"}!`);
      const dest = location.state?.from || (user.onboarding_completed ? "/dashboard" : "/onboarding");
      navigate(dest, { replace: true });
    } catch (err) {
      setServerError(err.message);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <span className="eyebrow">Welcome back</span>
        <h1 style={{ margin: "6px 0 4px", fontSize: "1.65rem" }}>Sign in to HomieGo</h1>
        <p className="text-secondary text-sm" style={{ margin: "0 0 20px" }}>
          Pick up your roommate search, messages, and household workspace.
        </p>

        {serverError && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
            {serverError}
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="field">
            <label htmlFor="l-email">Email address</label>
            <input id="l-email" type="email" className="input" autoComplete="email" {...register("email")} />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
          </div>

          <div className="field">
            <div className="flex-between">
              <label htmlFor="l-password">Password</label>
              <Link to="/forgot-password" className="text-xs font-semibold" style={{ color: "var(--primary)" }}>
                Forgot password?
              </Link>
            </div>
            <div className="input-password-wrap">
              <input
                id="l-password"
                type={showPw ? "text" : "password"}
                className="input"
                autoComplete="current-password"
                {...register("password")}
              />
              <button
                type="button"
                className="input-password-toggle"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? "Hide password" : "Show password"}
              >
                {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {errors.password && <span className="field-error">{errors.password.message}</span>}
          </div>

          <label className="flex-row text-sm" style={{ cursor: "pointer" }}>
            <input type="checkbox" {...register("remember_me")} />
            <span>Keep me signed in on this device</span>
          </label>

          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        {import.meta.env.VITE_DEMO_MODE !== "false" && (
          <div className="card card-compact" style={{ marginTop: 18, background: "var(--surface-alt)" }}>
            <div className="flex-between">
              <div>
                <div className="text-xs font-bold">Local seeded demo account</div>
                <div className="text-xs text-secondary">aanya@demo.homiego.example.com</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setValue("email", "aanya@demo.homiego.example.com");
                  setValue("password", "DemoPass123!");
                }}
              >
                Fill demo
              </button>
            </div>
          </div>
        )}

        <p className="text-sm text-secondary" style={{ textAlign: "center", marginTop: 18, marginBottom: 0 }}>
          New to HomieGo?{" "}
          <Link to="/signup" className="font-semibold" style={{ color: "var(--primary)" }}>
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
