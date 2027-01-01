import { Component, ErrorInfo, ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: "",
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected UI error occurred.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Photos UI boundary caught error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            height: "100%",
            padding: 32,
            textAlign: "center",
            background: "var(--bg-canvas)",
            color: "var(--text-primary)",
            gap: 12,
          }}
        >
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>Something went wrong</h1>
          <p style={{ maxWidth: 420, fontSize: 13.5, color: "var(--text-muted)" }}>
            {this.state.message}
          </p>
          <button
            type="button"
            className="secondary-btn"
            style={{ marginTop: 8 }}
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            Recover view
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
