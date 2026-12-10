import { Link } from "react-router-dom";
import { Card, Logo } from "@/components/app-ui";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="max-w-md text-center">
        <div className="flex justify-center"><Logo /></div>
        <h1 className="mt-6 text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">The page you are looking for does not exist.</p>
        <Link to="/" className="mt-6 inline-block font-semibold text-primary">Go to your portal</Link>
      </Card>
    </div>
  );
}
