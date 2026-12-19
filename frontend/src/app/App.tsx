import { ErrorBoundary } from "../components/ui/ErrorBoundary";
import { AuthProvider } from "../features/auth/authContext";
import { WorkspaceProvider } from "../features/workspace/workspaceContext";
import { AppRouter } from "./router";

export function App() {
  return (
    <ErrorBoundary fullScreen>
      <AuthProvider>
        <WorkspaceProvider>
          <AppRouter />
        </WorkspaceProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
