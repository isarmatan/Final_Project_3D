import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import "./AppLayout.css";

type Props = {
  children: ReactNode;
  variant?: "cinematic" | "workspace" | "dashboard";
};

export default function AppLayout({ children, variant = "workspace" }: Props) {
  return (
    <div className={`appLayout appLayout--${variant}`}>
      <header className="appLayout__header">
        <Link to="/" className="appLayout__home">← Home</Link>
        <span className="appLayout__title">Autonomous Parking Simulator</span>
      </header>

      <main className="appLayout__content">
        {children}
      </main>
    </div>
  );
}
