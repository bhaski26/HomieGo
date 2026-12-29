import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { Menu, Moon, Sun, X } from "lucide-react";
import Logo from "../components/Logo";
import { useAuth } from "../context/AuthContext";

export default function PublicLayout() {
  const { isAuthenticated, theme, setTheme } = useAuth();
  const [mobileMenu, setMobileMenu] = useState(false);

  const toggleTheme = () => setTheme(theme === "dark" ? "light" : "dark");

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header className="pub-header">
        <div className="container pub-header-inner">
          <Link to="/" aria-label="HomieGo Home">
            <Logo />
          </Link>

          <nav className="pub-nav" aria-label="Primary navigation">
            <NavLink to="/features">Features</NavLink>
            <NavLink to="/how-it-works">How it works</NavLink>
            <NavLink to="/about">About</NavLink>
            <NavLink to="/safety">Safety</NavLink>
            <NavLink to="/faq">Help & FAQ</NavLink>
            <NavLink to="/contact">Contact</NavLink>
          </nav>

          <div className="flex-row">
            <button
              type="button"
              className="btn btn-ghost btn-icon"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn btn-primary btn-sm">
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-ghost btn-sm">
                  Login
                </Link>
                <Link to="/signup" className="btn btn-primary btn-sm">
                  Get started
                </Link>
              </>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-icon mobile-menu-btn"
              onClick={() => setMobileMenu((v) => !v)}
              aria-label="Toggle menu"
            >
              {mobileMenu ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div
            style={{
              borderTop: "1px solid var(--border)",
              background: "var(--surface)",
              padding: "12px 20px 18px",
            }}
          >
            <div className="form-stack" style={{ gap: 10 }}>
              {[
                ["/features", "Features"],
                ["/how-it-works", "How it works"],
                ["/about", "About"],
                ["/safety", "Safety"],
                ["/faq", "Help & FAQ"],
                ["/contact", "Contact"],
              ].map(([to, label]) => (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMobileMenu(false)}
                  style={{ padding: "6px 0", fontWeight: 500 }}
                >
                  {label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </header>

      <main style={{ flex: 1 }}>
        <Outlet />
      </main>

      <footer className="pub-footer">
        <div className="container">
          <div className="pub-footer-grid">
            <div>
              <Logo />
              <p className="text-secondary text-sm" style={{ marginTop: 12, maxWidth: 290 }}>
                Find your people. Make yourself at home. Discover compatible roommates, shared homes,
                and calm household organization in one place.
              </p>
            </div>
            <div>
              <h4>Product</h4>
              <ul>
                <li><Link to="/features">Features</Link></li>
                <li><Link to="/how-it-works">How it works</Link></li>
                <li><Link to="/signup">Create account</Link></li>
                <li><Link to="/login">Sign in</Link></li>
              </ul>
            </div>
            <div>
              <h4>Trust & Support</h4>
              <ul>
                <li><Link to="/safety">Safety guide</Link></li>
                <li><Link to="/community-guidelines">Community guidelines</Link></li>
                <li><Link to="/faq">Help center & FAQ</Link></li>
                <li><Link to="/contact">Contact us</Link></li>
              </ul>
            </div>
            <div>
              <h4>Legal (Drafts)</h4>
              <ul>
                <li><Link to="/about">About HomieGo</Link></li>
                <li><Link to="/privacy">Privacy Policy</Link></li>
                <li><Link to="/terms">Terms of Service</Link></li>
              </ul>
            </div>
          </div>
          <div
            className="flex-between flex-wrap text-xs text-muted"
            style={{ marginTop: 32, paddingTop: 20, borderTop: "1px solid var(--border)" }}
          >
            <span>© {new Date().getFullYear()} HomieGo. All rights reserved.</span>
            <span>Built for Bengaluru shared living and ready to scale globally.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
