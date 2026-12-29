import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Check } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { evaluatePasswordStrength } from "../../utils/format";

const signupSchema = z
  .object({
    first_name: z.string().trim().min(1, "First name is required").max(80),
    last_name: z.string().trim().max(80).optional(),
    email: z.string().trim().email("Enter a valid email address"),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters")
      .regex(/[A-Z]/, "Include at least one uppercase letter")
      .regex(/[a-z]/, "Include at least one lowercase letter")
      .regex(/\d/, "Include at least one number")
      .regex(/[^A-Za-z0-9]/, "Include at least one special character"),
    confirm_password: z.string(),
    accepted_terms: z.literal(true, {
      errorMap: () => ({ message: "You must accept the Terms of Service" }),
    }),
    accepted_privacy: z.literal(true, {
      errorMap: () => ({ message: "You must acknowledge the Privacy Policy" }),
    }),
  })
  .refine((d) => d.password === d.confirm_password, {
    path: ["confirm_password"],
    message: "Passwords do not match",
  });

export default function SignupPage() {
  const { register: registerAccount } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();
  const [showPw, setShowPw] = useState(false);
  const [serverError, setServerError] = useState("");

  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      first_name: "",
      last_name: "",
      email: "",
      password: "",
      confirm_password: "",
      accepted_terms: false,
      accepted_privacy: false,
    },
  });

  const passwordVal = watch("password");
  const strength = evaluatePasswordStrength(passwordVal);

  const onSubmit = async (values) => {
    setServerError("");
    try {
      await registerAccount({
        first_name: values.first_name,
        last_name: values.last_name || null,
        email: values.email.toLowerCase(),
        password: values.password,
        accepted_terms: values.accepted_terms,
        accepted_privacy: values.accepted_privacy,
      });
      success("Account created! Let's personalize your HomieGo profile.");
      navigate("/onboarding", { replace: true });
    } catch (err) {
      setServerError(err.message);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <span className="eyebrow">Join HomieGo</span>
        <h1 style={{ margin: "6px 0 4px", fontSize: "1.65rem" }}>Create your account</h1>
        <p className="text-secondary text-sm" style={{ margin: "0 0 20px" }}>
          Find compatible roommates, shared homes, and organized flatshare living.
        </p>

        {serverError && (
          <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
            {serverError}
          </div>
        )}

        <form className="form-stack" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="field">
              <label htmlFor="s-first">First name</label>
              <input id="s-first" className="input" autoComplete="given-name" {...register("first_name")} />
              {errors.first_name && <span className="field-error">{errors.first_name.message}</span>}
            </div>
            <div className="field">
              <label htmlFor="s-last">Last name</label>
              <input id="s-last" className="input" autoComplete="family-name" {...register("last_name")} />
            </div>
          </div>

          <div className="field">
            <label htmlFor="s-email">Email address</label>
            <input id="s-email" type="email" className="input" autoComplete="email" {...register("email")} />
            {errors.email && <span className="field-error">{errors.email.message}</span>}
          </div>

          <div className="field">
            <label htmlFor="s-password">Password</label>
            <div className="input-password-wrap">
              <input
                id="s-password"
                type={showPw ? "text" : "password"}
                className="input"
                autoComplete="new-password"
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
            {passwordVal && (
              <div style={{ marginTop: 4 }}>
                <div className="flex-between text-xs" style={{ marginBottom: 4 }}>
                  <span className="text-muted">Password strength</span>
                  <strong style={{ color: `var(--${strength.tone})` }}>{strength.label}</strong>
                </div>
                <div className="progress-track">
                  <div className={`progress-fill ${strength.tone}`} style={{ width: `${strength.percentage}%` }} />
                </div>
                <div className="flex-row flex-wrap text-xs text-muted" style={{ marginTop: 6, gap: 8 }}>
                  {strength.checks.map((c) => (
                    <span
                      key={c.label}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 3,
                        color: c.ok ? "var(--success)" : "var(--text-muted)",
                      }}
                    >
                      <Check size={12} /> {c.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {errors.password && <span className="field-error">{errors.password.message}</span>}
          </div>

          <div className="field">
            <label htmlFor="s-confirm">Confirm password</label>
            <input
              id="s-confirm"
              type={showPw ? "text" : "password"}
              className="input"
              autoComplete="new-password"
              {...register("confirm_password")}
            />
            {errors.confirm_password && <span className="field-error">{errors.confirm_password.message}</span>}
          </div>

          <label className="flex-row text-xs" style={{ alignItems: "flex-start", cursor: "pointer" }}>
            <input type="checkbox" {...register("accepted_terms")} style={{ marginTop: 3 }} />
            <span>
              I agree to the{" "}
              <Link to="/terms" style={{ color: "var(--primary)", textDecoration: "underline" }}>
                Terms of Service
              </Link>{" "}
              and confirm I am 18 years or older.
            </span>
          </label>
          {errors.accepted_terms && <span className="field-error">{errors.accepted_terms.message}</span>}

          <label className="flex-row text-xs" style={{ alignItems: "flex-start", cursor: "pointer" }}>
            <input type="checkbox" {...register("accepted_privacy")} style={{ marginTop: 3 }} />
            <span>
              I acknowledge the{" "}
              <Link to="/privacy" style={{ color: "var(--primary)", textDecoration: "underline" }}>
                Privacy Policy
              </Link>
              .
            </span>
          </label>
          {errors.accepted_privacy && <span className="field-error">{errors.accepted_privacy.message}</span>}

          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="text-sm text-secondary" style={{ textAlign: "center", marginTop: 18, marginBottom: 0 }}>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold" style={{ color: "var(--primary)" }}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
