import { Navigate } from "react-router";

/** Legacy route — Nexus lives at /home now. */
export default function Dashboard() {
  return <Navigate to="/home" replace />;
}