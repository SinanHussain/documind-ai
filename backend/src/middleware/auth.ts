
import { Request, Response, NextFunction } from "express";
import { createUserSupabaseClient } from "../lib/supabase";

export interface AuthenticatedRequest extends Request {
  userId?: string;
  supabase?: ReturnType<typeof createUserSupabaseClient>;
}

export async function authenticateUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;

    // Check whether the Authorization header exists.
    if (!authHeader) {
      res.status(401).json({
        error: "Authentication required. Please provide an access token.",
      });
      return;
    }

    // Validate the Bearer token format.
    const [scheme, accessToken, ...extra] = authHeader
      .trim()
      .split(/\s+/);

    if (
      scheme.toLowerCase() !== "bearer" ||
      !accessToken ||
      extra.length > 0
    ) {
      res.status(401).json({
        error: "Invalid authorization token.",
      });
      return;
    }

    // Create a Supabase client using the user's access token.
    const supabase = createUserSupabaseClient(accessToken);

    // Verify the access token with Supabase Auth.
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(accessToken);

    if (error || !user) {
      res.status(401).json({
        error: "Invalid or expired authentication token.",
      });
      return;
    }

    // Attach the verified user ID and Supabase client to the request.
    const authenticatedRequest = req as AuthenticatedRequest;

    authenticatedRequest.userId = user.id;
    authenticatedRequest.supabase = supabase;

    next();
  } catch (error) {
    console.error("Authentication middleware error:", error);

    res.status(500).json({
      error: "Authentication verification failed.",
    });
  }
}
