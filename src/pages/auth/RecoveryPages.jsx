import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, MailCheck } from "lucide-react";
import { api } from "../../services/api";
import { evaluatePasswordStrength } from "../../utils/format";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      await api.auth.forgotPassword(email.trim().toLowerCase());
      setSent(true);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <span className="eyebrow">Account recovery</span>
        <h1 style={{ margin: "6px 0 8px", fontSize: "1.6rem" }}>Reset your password</h1>
        {sent ? (
          <div className="form-stack">
            <div className="alert alert-success">
              <CheckCircle2 size={18} />
              <span>If an account exists for that email, a password reset link has been sent.</span>
            </div>
            <Link to="/login" className="btn btn-primary">Return to sign in</Link>
          </div>
        ) : (
          <form className="form-stack" onSubmit={onSubmit}>
            <p className="text-sm text-secondary" style={{ margin: 0 }}>
              Enter your account email and we will issue a secure time-limited reset link.
            </p>
            {err && <div className="alert alert-error">{err}</div>}
            <div className="field">
              <label htmlFor="fp-email">Email address</label>
              <input
                id="fp-email"
                type="email"
                required
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? "Sending..." : "Send reset link"}
            </button>
            <Link to="/login" className="text-sm text-secondary" style={{ textAlign: "center" }}>
              Back to sign in
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const [token, setToken] = useState(params.get("token") || "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const strength = evaluatePasswordStrength(password);

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr("");
    if (password !== confirm) {
      setErr("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await api.auth.resetPassword(token.trim(), password);
      setDone(true);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <span className="eyebrow">Account security</span>
        <h1 style={{ margin: "6px 0 8px", fontSize: "1.6rem" }}>Choose a new password</h1>
        {done ? (
          <div className="form-stack">
            <div className="alert alert-success">
              Your password has been updated and previous sessions were signed out.
            </div>
            <Link to="/login" className="btn btn-primary">Sign in with new password</Link>
          </div>
        ) : (
          <form className="form-stack" onSubmit={onSubmit}>
            {err && <div className="alert alert-error">{err}</div>}
            {!params.get("token") && (
              <div className="field">
                <label htmlFor="rp-token">Reset token</label>
                <input
                  id="rp-token"
                  className="input"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
              </div>
            )}
            <div className="field">
              <label htmlFor="rp-pw">New password</label>
              <input
                id="rp-pw"
                type="password"
                className="input"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {password && (
                <div className="progress-track" style={{ marginTop: 4 }}>
                  <div className={`progress-fill ${strength.tone}`} style={{ width: `${strength.percentage}%` }} />
                </div>
              )}
            </div>
            <div className="field">
              <label htmlFor="rp-confirm">Confirm new password</label>
              <input
                id="rp-confirm"
                type="password"
                className="input"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? "Updating..." : "Reset password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [status, setStatus] = useState(token ? "verifying" : "missing");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) return;
    api.auth
      .verifyEmail(token)
      .then((res) => {
        setStatus("success");
        setMessage(res.message || "Email verified!");
      })
      .catch((ex) => {
        setStatus("error");
        setMessage(ex.message);
      });
  }, [token]);

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ textAlign: "center" }}>
        <MailCheck size={36} style={{ color: "var(--primary)", margin: "0 auto 12px" }} />
        <h1 style={{ margin: "0 0 8px", fontSize: "1.55rem" }}>Email verification</h1>
        {status === "verifying" && <p className="text-secondary">Verifying your email link...</p>}
        {status === "success" && (
          <div className="form-stack">
            <div className="alert alert-success">{message}</div>
            <Link to="/dashboard" className="btn btn-primary">Continue to Dashboard</Link>
          </div>
        )}
        {status === "error" && (
          <div className="form-stack">
            <div className="alert alert-error">{message}</div>
            <Link to="/login" className="btn btn-secondary">Back to Sign in</Link>
          </div>
        )}
        {status === "missing" && (
          <p className="text-secondary text-sm">
            No verification token was found in the URL. Open the link from your verification email.
          </p>
        )}
      </div>
    </div>
  );
}
