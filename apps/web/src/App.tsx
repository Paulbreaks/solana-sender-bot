import type { CSSProperties } from "react";
import { Card } from "primereact/card";
import { Divider } from "primereact/divider";
import { Tag } from "primereact/tag";

const containerStyle: CSSProperties = {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  minHeight: "100vh",
  padding: "2rem",
  background:
    "radial-gradient(circle at 10% 10%, rgba(56, 189, 248, 0.2), transparent 40%), #f8fafc",
};

const cardStyle: CSSProperties = {
  width: "min(560px, 100%)",
};

const titleStyle: CSSProperties = {
  margin: 0,
  fontSize: "2rem",
  lineHeight: 1.1,
};

const subtitleStyle: CSSProperties = {
  margin: "0.5rem 0 0",
  color: "#64748b",
};

export default function App() {
  return (
    <main style={containerStyle}>
      <Card style={cardStyle}>
        <Tag value="PrimeReact" severity="info" rounded />
        <h1 style={titleStyle}>usdtx</h1>
        <p style={subtitleStyle}>Template frontend is ready.</p>
        <Divider />
        <p style={{ margin: 0, color: "#475569" }}>
          Start building your UI from this component.
        </p>
      </Card>
    </main>
  );
}
