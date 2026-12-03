import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ArrowRight, CheckCircle2, LogOut, ShieldCheck } from "lucide-react";
import "../Design/LoggedOut.css";
import Logo from "../assets/Logo.avif";

const REDIRECT_SECONDS = 5;

function LoggedOut() {
  const navigate = useNavigate();
  const [secondsRemaining, setSecondsRemaining] = useState(REDIRECT_SECONDS);

  useEffect(() => {
    const redirectTimer = window.setTimeout(() => {
      navigate("/", { replace: true });
    }, REDIRECT_SECONDS * 1000);

    const countdownTimer = window.setInterval(() => {
      setSecondsRemaining(previous => Math.max(0, previous - 1));
    }, 1000);

    return () => {
      window.clearTimeout(redirectTimer);
      window.clearInterval(countdownTimer);
    };
  }, [navigate]);

  return (
    <main className="logged-out-page">
      <section className="logged-out-card" aria-labelledby="logged-out-title">
        <div className="logged-out-brand">
          <img src={Logo} alt="MAETS" className="logged-out-logo" />
        </div>

  
        <h1 id="logged-out-title">Successfully signed out</h1>
      

        <button
          className="logged-out-return-button"
          type="button"
          onClick={() => navigate("/", { replace: true })}
        >
          <LogOut size={17} strokeWidth={1.9} aria-hidden="true" />
          Return to home
        </button>

        <p className="logged-out-countdown" aria-live="off">
          Redirecting automatically in <strong>{secondsRemaining}</strong> {secondsRemaining === 1 ? "second" : "seconds"}...
        </p>
        <div className="logged-out-progress" aria-hidden="true">
          <div className="logged-out-progress-bar" />
        </div>
      </section>
      <p className="logged-out-footer">MAETS Internal Website</p>
    </main>
  );
}

export default LoggedOut;
