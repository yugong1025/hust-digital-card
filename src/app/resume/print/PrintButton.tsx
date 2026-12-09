"use client";

export default function PrintButton() {
  return (
    <button
      className="no-print"
      onClick={() => window.print()}
      style={{
        position: "fixed",
        top: 12,
        right: 12,
        padding: "8px 16px",
        background: "#1a7f37",
        color: "#fff",
        border: "none",
        borderRadius: 6,
        cursor: "pointer",
        fontSize: 14,
      }}
    >
      打印 / 存为 PDF
    </button>
  );
}