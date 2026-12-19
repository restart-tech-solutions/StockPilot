import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  fullScreen?: boolean;
}

interface ErrorBoundaryState {
  error: Error | null;
}

function isChunkLoadError(error: Error | null) {
  const message = error?.message ?? "";
  return (
    message.includes("Failed to fetch dynamically imported module") ||
    message.includes("Importing a module script failed")
  );
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Unhandled UI error:", error, errorInfo.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.assign("/");
    }
  };

  render() {
    const { error } = this.state;

    if (!error) {
      return this.props.children;
    }

    const chunkError = isChunkLoadError(error);

    const card = (
      <section className="mx-auto w-full max-w-lg rounded-xl border border-stock-border bg-stock-white p-6 text-center">
        <h2 className="text-lg font-semibold text-stock-deep-navy">
          {chunkError
            ? "A new version of the app is available"
            : "Something went wrong on this page"}
        </h2>
        <p className="mt-2 text-sm leading-6 text-stock-secondary-text">
          {chunkError
            ? "This page could not be loaded, usually because the app was updated. Please reload the page to continue."
            : "An unexpected error occurred while showing this page. Try reloading, or go back to the previous page."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={this.handleReload}
            className="h-10 rounded-lg bg-stock-deep-navy px-4 text-sm font-medium text-stock-white"
          >
            Reload page
          </button>
          <button
            type="button"
            onClick={this.handleGoBack}
            className="h-10 rounded-lg border border-stock-border px-4 text-sm font-medium text-stock-primary-text"
          >
            Go back
          </button>
        </div>
      </section>
    );

    if (this.props.fullScreen) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-stock-light-grey px-4 text-stock-primary-text">
          {card}
        </main>
      );
    }

    return <div className="py-10">{card}</div>;
  }
}
