import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Card, Logo, PrimaryButton } from "@/components/app-ui";

/** Friendly fallback for errors thrown while rendering or loading a route. */
export function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : "Unknown error";

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="max-w-md text-center">
        <div className="flex justify-center"><Logo /></div>
        <TriangleAlert className="mx-auto mt-6 h-10 w-10 text-primary" />
        <h1 className="mt-4 text-xl font-bold">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The page could not be displayed. Reloading usually fixes this, especially right after an update.
        </p>
        <p className="mt-3 break-words rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">{message}</p>
        <div className="mt-6 flex items-center justify-center gap-4">
          <PrimaryButton onClick={() => window.location.reload()}><RefreshCw className="h-4 w-4" />Reload</PrimaryButton>
          <Link to="/" className="font-semibold text-primary">Go home</Link>
        </div>
      </Card>
    </div>
  );
}
